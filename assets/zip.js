/* zip.js —— 零依赖原生 ZIP（store 写入 / store+deflate 读取）
   用于：.docx 真文件生成、.docx/.xlsx/.apkg/.colpkg 解包取文本 */
const ENC = new TextEncoder(), DEC = new TextDecoder('utf-8');

/* ---------- CRC32 ---------- */
const CRC_T = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; }
  return t;
})();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

function u16(v) { return [v & 255, (v >>> 8) & 255]; }
function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
function stamp() {
  const d = new Date();
  const time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31);
  const date = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
  return { time, date };
}

/** files: [{name, data: string|Uint8Array}] → Blob(application/zip) */
export function makeZip(files) {
  const { time, date } = stamp();
  const locals = [], centrals = [];
  let offset = 0;
  files.forEach(f => {
    const name = ENC.encode(f.name);
    const data = typeof f.data === 'string' ? ENC.encode(f.data) : f.data;
    const crc = crc32(data);
    const lh = new Uint8Array([
      ...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0),
      ...u16(time), ...u16(date), ...u32(crc), ...u32(data.length), ...u32(data.length),
      ...u16(name.length), ...u16(0)
    ]);
    const local = new Uint8Array(lh.length + name.length + data.length);
    local.set(lh, 0); local.set(name, lh.length); local.set(data, lh.length + name.length);
    locals.push(local);
    const ch = new Uint8Array([
      ...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0),
      ...u16(time), ...u16(date), ...u32(crc), ...u32(data.length), ...u32(data.length),
      ...u16(name.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)
    ]);
    const cent = new Uint8Array(ch.length + name.length);
    cent.set(ch, 0); cent.set(name, ch.length);
    centrals.push(cent);
    offset += local.length;
  });
  const cdSize = centrals.reduce((a, b) => a + b.length, 0);
  const eocd = new Uint8Array([
    ...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length),
    ...u32(cdSize), ...u32(offset), ...u16(0)
  ]);
  return new Blob([...locals, ...centrals, eocd], { type: 'application/zip' });
}

/** 解 ZIP → [{name, text, bytes}]；deflate 走浏览器原生 DecompressionStream */
export async function readZip(buf) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer);
  let eo = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65558); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eo = i; break; }
  }
  if (eo < 0) throw new Error('不是有效的 ZIP 包');
  const n = dv.getUint16(eo + 10, true);
  let p = dv.getUint32(eo + 16, true);
  const out = [];
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true), cmtLen = dv.getUint16(p + 32, true);
    const lo = dv.getUint32(p + 42, true);
    const name = DEC.decode(u8.subarray(p + 46, p + 46 + nameLen));
    const lNameLen = dv.getUint16(lo + 26, true), lExtraLen = dv.getUint16(lo + 28, true);
    const start = lo + 30 + lNameLen + lExtraLen;
    const raw = u8.subarray(start, start + csize);
    let bytes;
    if (method === 0) bytes = raw;
    else if (method === 8) {
      if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持解压 deflate，请用 Chrome / Safari 新版');
      const ds = new DecompressionStream('deflate-raw');
      bytes = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer());
    } else throw new Error('不支持的 ZIP 压缩方式 ' + method);
    out.push({ name, bytes, text: DEC.decode(bytes) });
    p += 46 + nameLen + extraLen + cmtLen;
  }
  return out;
}

/* ---------- XML ---------- */
const xe = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
function para(text, opt = {}) {
  const lines = String(text == null ? '' : text).split('\n');
  const runs = lines.map((ln, i) =>
    (i ? '<w:r><w:br/></w:r>' : '') +
    `<w:r>${opt.bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${xe(ln)}</w:t></w:r>`).join('');
  return `<w:p>${opt.before ? '<w:pPr><w:spacing w:before="240"/></w:pPr>' : ''}${runs}</w:p>`;
}

/** rows: [{title, fields:[[label,value],...]}] → 真 .docx Blob */
export function buildDocx(rows, meta = {}) {
  const body = [];
  body.push(para(meta.title || '数研 · 专升本数学导出', { bold: true }));
  if (meta.subtitle) body.push(para(meta.subtitle));
  if (meta.generated) body.push(para('导出时间：' + meta.generated));
  body.push(para('共 ' + rows.length + ' 条', { before: true }));
  rows.forEach((r, i) => {
    body.push(para(''));
    body.push(para(`${i + 1}. ${r.title}`, { bold: true, before: true }));
    (r.fields || []).forEach(([k, v]) => {
      if (v == null || String(v).trim() === '') return;
      body.push(para(k + '：' + v));
    });
  });
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`;
  const files = [
    { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>` },
    { name: 'word/_rels/document.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>` },
    { name: 'word/document.xml', data: doc },
    { name: 'docProps/core.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${xe(meta.title || '数研导出')}</dc:title><dc:creator>数研</dc:creator></cp:coreProperties>` },
    { name: 'docProps/app.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>数研</Application></Properties>` }
  ];
  return makeZip(files);
}

/** 从 .docx 抽纯文本（按段落） */
export function docxToText(entries) {
  const f = entries.find(e => /^word\/document\.xml$/i.test(e.name));
  if (!f) return '';
  const doc = new DOMParser().parseFromString(f.text, 'application/xml');
  return Array.from(doc.getElementsByTagName('w:p')).map(p => {
    const txt = Array.from(p.getElementsByTagName('w:t')).map(t => t.textContent).join('');
    if (!txt.trim()) return '';
    const st = (Array.from(p.getElementsByTagName('w:pStyle'))[0]?.getAttribute('w:val') || '');
    const mark = /Heading1|标题\s*1/i.test(st) ? '# '
      : /Heading2|标题\s*2/i.test(st) ? '## '
      : /Heading3|标题\s*3|Heading4/i.test(st) ? '### ' : '';
    return mark + txt;
  }).join('\n');
}

/** 从 .xlsx 抽第一张表为 TSV（留表格导入口子） */
export function xlsxToText(entries) {
  const ss = entries.find(e => /^xl\/sharedStrings\.xml$/i.test(e.name));
  let shared = [];
  if (ss) {
    const d = new DOMParser().parseFromString(ss.text, 'application/xml');
    shared = Array.from(d.getElementsByTagName('si')).map(si =>
      Array.from(si.getElementsByTagName('t')).map(t => t.textContent).join(''));
  }
  const sh = entries.find(e => /^xl\/worksheets\/sheet1\.xml$/i.test(e.name));
  if (!sh) return '';
  const d = new DOMParser().parseFromString(sh.text, 'application/xml');
  const lines = [];
  Array.from(d.getElementsByTagName('row')).forEach(row => {
    const cells = Array.from(row.getElementsByTagName('c')).map(c => {
      const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
      if (t === 's' && v) return shared[parseInt(v.textContent)] || '';
      if (t === 'inlineStr') return Array.from(c.getElementsByTagName('t')).map(x => x.textContent).join('');
      return v ? v.textContent : '';
    });
    lines.push(cells.join('\t'));
  });
  return lines.join('\n');
}
