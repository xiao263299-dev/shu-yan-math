/* formats.js —— 导入 / 导出的格式注册中心
   加新格式只需 registerFormat({id,ext,label,note,build})，页面不用改结构。
   所有导入都产出「待追加节点」，写进同一份资料后知识库与导图同时出现。 */
import { readZip, buildDocx, docxToText, xlsxToText } from './zip.js';
import { tagsOf } from './core.js';

export const FORMATS = [];
export function registerFormat(f) {
  const i = FORMATS.findIndex(x => x.id === f.id);
  if (i >= 0) FORMATS[i] = f; else FORMATS.push(f);
  return f;
}
export const getFormat = id => FORMATS.find(f => f.id === id);

/** 导出统一中间结构 */
export function rowsFromNodes(nodes) {
  return nodes.map(n => ({
    title: n.twig,
    fields: [
      ['大章节', n.big], ['小章节', n.small], ['标题', n.twig],
      ['正文', n.body || ''], ['标签', tagsOf(n).join(' / ')],
      ['板块', n.board === 'template' ? '模板' : '知识点'],
      ['层级', n.lv], ['类型', n.type], ['来源', n.src], ['原页', n.page],
      ['笔记原文', n.orig || ''], ['流程模板', n.flow || ''],
      ['零基础白话', n.plain || ''], ['对应考纲', n.syl || ''],
      ['创建日期', n.createdAt || '2026-11-30']
    ],
    node: n
  }));
}
const cell = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';

registerFormat({
  id:'md', ext:'md', label:'Markdown .md', mime:'text/markdown;charset=utf-8',
  note:'按大章 / 小节 / 标题分节，可直接再导回本站，公式和图片都保留',
  build(rows, meta) {
    const out = [`# ${meta.title}`, '', `> 导出时间：${meta.generated} · 共 ${rows.length} 条`, ''];
    let big = '', small = '';
    rows.forEach(r => {
      const g = (k) => (r.fields.find(f => f[0] === k) || ['', ''])[1];
      if (g('大章节') !== big) { big = g('大章节'); out.push(`# ${big}`, ''); small = ''; }
      if (g('小章节') !== small) { small = g('小章节'); out.push(`## ${small}`, ''); }
      out.push(`### ${r.title}`, '');
      const body = g('正文') || [g('笔记原文'), g('流程模板'), g('零基础白话'), g('对应考纲')]
        .filter(Boolean).join('\n\n');
      if (body) out.push(String(body), '');
      const tg = g('标签'); if (tg) out.push('标签：' + tg, '');
    });
    return out.join('\n');
  }
});
registerFormat({
  id:'txt', ext:'txt', label:'纯文本 .txt', mime:'text/plain;charset=utf-8',
  note:'按条目分块，手机电脑都能直接看',
  build(rows, meta) {
    const head = [meta.title, '导出时间：' + meta.generated, '共 ' + rows.length + ' 条', '='.repeat(32), ''];
    const body = rows.map((r, i) => {
      const a = [`[${i + 1}] ${r.title}`, '─'.repeat(28)];
      r.fields.forEach(([k, v]) => { if (v != null && String(v).trim()) a.push(k + '：' + String(v).replace(/\n/g, '\n    ')); });
      a.push(''); return a.join('\n');
    });
    return head.concat(body).join('\n');
  }
});
registerFormat({
  id:'csv', ext:'csv', label:'表格 .csv', mime:'text/csv;charset=utf-8',
  note:'带 BOM 的 UTF-8 表格，Excel / WPS 直接开，也能再导回',
  build(rows) {
    const cols = ['大章节','小章节','标题','正文','标签','板块','层级','类型','来源','原页','笔记原文','流程模板','零基础白话','对应考纲','创建日期'];
    const lines = [cols.map(cell).join(',')];
    rows.forEach(r => { const o = {}; r.fields.forEach(([k, v]) => o[k] = v);
      lines.push(cols.map(c => cell(o[c] ?? '')).join(',')); });
    return '\uFEFF' + lines.join('\r\n');
  }
});
registerFormat({
  id:'json', ext:'json', label:'资料数据 .json', mime:'application/json',
  note:'结构化节点数据，可再导回本站；换设备用「设置 → 导出全量备份」',
  build(rows, meta) {
    return JSON.stringify({ v:1, app:'数研知识库', exportedAt:meta.generated,
      scope:meta.scope, nodes:rows.map(r => r.node) }, null, 2);
  }
});
registerFormat({
  id:'docx', ext:'docx', label:'Word .docx', mime:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  note:'真正的 OOXML，Word / WPS / 腾讯文档可直接打开',
  build(rows, meta) { return buildDocx(rows, meta); }
});

/* ---------- 导图导出：和资料导出共用同一套 registerFormat / runExport / download ---------- */
registerFormat({
  id:'mmSvg', ext:'svg', label:'导图 SVG', mime:'image/svg+xml;charset=utf-8',
  note:'矢量图，放大不糊、可打印；独立打开颜色也是实色',
  build(rows, meta) { return meta.mindmap.svg; }
});
registerFormat({
  id:'mmPng', ext:'png', label:'导图 PNG', mime:'image/png',
  note:'位图，手机相册 / 聊天里直接发',
  async build(rows, meta) {
    const { svgText, w, h } = meta.mindmap;
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgText], { type:'image/svg+xml;charset=utf-8' }));
    try {
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
      const k = Math.max(1, Math.min(2, 6000 / Math.max(1, h)));
      const c = document.createElement('canvas');
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      return await new Promise(res => c.toBlob(b => res(b || new Blob([], { type:'image/png' })), 'image/png'));
    } finally { URL.revokeObjectURL(url); }
  }
});
registerFormat({
  id:'mmMd', ext:'md', label:'导图大纲 .md', mime:'text/markdown;charset=utf-8',
  note:'按大章 → 小节 → 知识点排成可复制的大纲，条目可直接点回详情',
  build(rows, meta) { return meta.mindmap.outline; }
});

export async function runExport(fmt, rows, meta) {
  const out = await fmt.build(rows, meta);
  return out instanceof Blob ? out : new Blob([out], { type: fmt.mime || 'text/plain;charset=utf-8' });
}

/* ---------- 导入 ---------- */
function parseCSV(text, sep) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); if (row.some(x => x.trim())) rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  row.push(cur.replace(/\r$/, '')); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}
const KEYMAP = {
  '大章节':'big','章节':'big','big':'big','小章节':'small','小节':'small','small':'small',
  '标题':'twig','知识点':'twig','小枝节':'twig','题目':'twig','front':'twig','twig':'twig',
  '正文':'body','内容':'body','content':'body','body':'body',
  '标签':'tags','tags':'tags','tag':'tags','板块':'board','board':'board','归到':'board',
  '层级':'lv','lv':'lv','类型':'type','type':'type','来源':'src','原页':'page',
  '笔记原文':'orig','原文':'orig','back':'orig','流程模板':'flow','流程':'flow','套路':'flow',
  '零基础白话':'plain','白话':'plain','对应考纲':'syl','考纲':'syl','创建日期':'createdAt'
};
function tableToNodes(text, sep) {
  const rows = parseCSV(String(text).replace(/^\uFEFF/, ''), sep);
  if (!rows.length) return [];
  const rawHead = rows[0].map(x => x.trim().replace(/^#/, '').toLowerCase());
  const known = rawHead.some(h => KEYMAP[h]);
  const head = known ? rawHead.map(h => KEYMAP[h] || null) : null;
  const body = known ? rows.slice(1) : rows;
  return body.map(cells => {
    const o = {};
    if (head) head.forEach((k, i) => { if (k) o[k] = cells[i] || ''; });
    else { o.twig = cells[0] || ''; o.body = cells.slice(1).join('\n'); }
    if (!o.twig || String(o.twig).trim().length > 120) return null;
    if (!o.big) o.big = 'J 附录·页面信息';
    if (!o.small) o.small = '§J9 导入内容';
    if (o.board === '模板' || o.board === 'template') o.board = 'template';
    else if (o.board === '知识点') o.board = 'knowledge';
    return o;
  }).filter(Boolean);
}

/** Markdown / 带 # 层级的纯文本 → 节点：# 大章 / ## 小节 / ### 标题 + 正文 */
function mdToNodes(text) {
  const lines = String(text).replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n');
  let big = '', small = '', cur = null;
  const out = [];
  const flush = () => { if (cur && cur.twig) { cur.body = cur.body.join('\n').trim(); out.push(cur); } cur = null; };
  lines.forEach(l => {
    const t = l.trim(); let m;
    if ((m = t.match(/^#\s+(.+)$/))) { flush(); big = m[1].trim(); small = ''; return; }
    if ((m = t.match(/^##\s+(.+)$/))) { flush(); small = m[1].trim(); return; }
    if ((m = t.match(/^###+\s+(.+)$/))) {
      flush(); cur = { big, small, twig: m[1].trim().slice(0, 120), body: [],
        board:'knowledge', type:'知识点', src:'Markdown 导入' }; return;
    }
    if (/^(---|___|\*\*\*)$/.test(t)) return;
    if (!cur) {
      if (/^[-*•]\s+\S/.test(t) || /^\d+[.)、]\s+\S/.test(t)) {
        cur = { big, small, twig: t.replace(/^([-*•]|\d+[.)、])\s+/, '').slice(0, 120),
          body: [], board:'knowledge', type:'知识点', src:'Markdown 导入' };
        return;
      }
      if (!t || /^>\s*导出时间/.test(t)) return;
      cur = { big, small, twig: t.replace(/^\[\d+\]\s*/, '').slice(0, 120),
        body: [], board:'knowledge', type:'知识点', src:'文本导入' };
      return;
    }
    cur.body.push(l.replace(/^    /, ''));
  });
  flush();
  return out.filter(n => n.twig && !/^导出时间/.test(n.twig));
}
/** 没有标题层级时按空行 / 编号分块 */
function blocksToNodes(text) {
  const raw = String(text);
  let blocks = raw.split(/\n\s*\n+/);
  if (blocks.length < 2) {
    const lines = raw.split('\n'), idx = [];
    lines.forEach((l, i) => { if (/^\s*(\[\d+\]|\d+[.、])\s*\S/.test(l)) idx.push(i); });
    if (idx.length > 1) blocks = idx.map((s, k) => lines.slice(s, idx[k + 1] || lines.length).join('\n'));
    else {
      /* Word 正文常没有空行：短行（无句末标点）当新条目标题，后面长行当正文 */
      const ls = lines.map(x => x.trim()).filter(Boolean), cuts = [];
      ls.forEach((t, i) => {
        if (i === 0) { cuts.push(i); return; }
        if (t.length <= 36 && !/[。；;，,：:、!?！？]$/.test(t) && !/^\d+[.)]/.test(t)) cuts.push(i);
      });
      if (cuts.length > 1) blocks = cuts.map((s, k) => ls.slice(s, cuts[k + 1] || ls.length).join('\n'));
      else blocks = [raw];
    }
  }
  return blocks.map(b => {
    const lines = b.split('\n').map(x => x.trim()).filter(Boolean);
    if (!lines.length) return null;
    const twig = lines[0].replace(/^\[\d+\]\s*/, '').replace(/^[-#•]\s*/, '').trim();
    if (!twig || twig.length > 120 || /^导出时间[：:]/.test(twig)) return null;
    const rest = lines.slice(1).filter(l => !/^[─=—]+$/.test(l));
    let flow = '', body = [];
    rest.forEach(l => { const m = l.match(/^(流程模板|套路|步骤|流程)\s*[：:]\s*(.*)$/);
      if (m) flow = m[2]; else body.push(l.replace(/^[^：:]+[：:]\s*/, '')); });
    return { twig, body: body.join('\n'), flow, big:'J 附录·页面信息', small:'§J9 导入内容',
      board:'knowledge', type:'知识点', src:'文本导入' };
  }).filter(Boolean);
}
function textToNodes(text, ext) {
  if (ext === 'md' || ext === 'markdown' || /^#\s/m.test(text) || /^##\s/m.test(text)) {
    const a = mdToNodes(text);
    if (a.length) return a;
  }
  return blocksToNodes(text);
}

/** 返回 {nodes, note, backup?}；backup 走设置页的合并导入 */
export async function parseImport(file) {
  const name = file.name || '', ext = (name.split('.').pop() || '').toLowerCase();
  if (ext === 'json') {
    const x = JSON.parse(await file.text());
    if (x && (x.content || x.marks || x.app === '数研知识库')) return { nodes: [], backup: x, note: '全量备份' };
    const arr = Array.isArray(x) ? x : (x.nodes || []);
    return { nodes: arr, note: 'JSON 资料数据' };
  }
  if (['txt','md','markdown','csv','tsv'].includes(ext)) {
    const text = await file.text();
    if (ext === 'csv') return { nodes: tableToNodes(text, ','), note: 'CSV 表格' };
    if (ext === 'tsv') {
      const t = tableToNodes(text, '\t');
      return { nodes: t.length ? t : textToNodes(text, 'txt'), note: 'TSV 表格' };
    }
    return { nodes: textToNodes(text, ext), note: ext === 'md' || ext === 'markdown' ? 'Markdown' : '纯文本' };
  }
  if (['docx','xlsx','zip'].includes(ext)) {
    const entries = await readZip(await file.arrayBuffer());
    if (ext === 'docx') {
      const text = docxToText(entries);
      /* 出现二级/三级标题才按层级挂章；只有一级标题时退化为按段落分块 */
      const layered = /^#{2,4}\s/m.test(text);
      const nodes = layered ? mdToNodes(text) : textToNodes(text.replace(/^#{1,4}\s+/gm, ''), 'txt');
      return { nodes, note: layered ? 'Word 标题样式' : 'Word 正文段落' };
    }
    if (ext === 'xlsx') return { nodes: tableToNodes(xlsxToText(entries), '\t'), note: '表格第一张工作表' };
    const f = entries.find(e => /\.(md|txt|csv|tsv)$/i.test(e.name));
    if (!f) return { nodes: [], note: '', error: '压缩包里没找到 .md / .txt / .csv / .tsv' };
    const sub = (f.name.split('.').pop() || '').toLowerCase();
    return { nodes: sub === 'csv' ? tableToNodes(f.text, ',') : textToNodes(f.text, sub),
      note: '压缩包 · ' + f.name };
  }
  return { nodes: [], note: '', error: '暂不支持 .' + ext + '，可先另存为 .md / .txt / .csv' };
}

export const IMPORT_ACCEPT = '.md,.markdown,.txt,.csv,.tsv,.docx,.xlsx,.json,.zip';
export const importHint = '.md（# 大章 / ## 小节 / ### 标题）· .txt（空行分块）· .csv / .xlsx（大章节,小章节,标题,正文,标签）· .docx（Word 正文）· .json（备份或资料）';
