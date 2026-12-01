import { mount } from '../shell.js';
import { $, $$, esc, allNodes, bigs, smalls, addNodes, importBackup, siteInfo,
  download, today, toast } from '../core.js';
import { parseImport, IMPORT_ACCEPT, importHint } from '../formats.js';
import { shrink } from '../editor.js';

const qs = new URLSearchParams(location.search);
let pending = [], pendingBackup = null, pendingNote = '', imgs = [];
let resultMsg = '', impWarn = '';

function insertAt(ta, text) {
  const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
  ta.value = v.slice(0, s) + text + v.slice(e);
  ta.focus(); ta.setSelectionRange(s + text.length, s + text.length);
}
function drawImgs() {
  const box = $('#c_imgs');
  if (!box) return;
  box.innerHTML = imgs.length ? imgs.map((src, i) =>
    `<div><img src="${src}" alt="附件 ${i + 1}"><span class="del" data-rmimg="${i}">移除</span></div>`).join('') : '';
  $$('[data-rmimg]').forEach(b => b.onclick = () => { imgs.splice(Number(b.dataset.rmimg), 1); drawImgs(); });
  const n = $('#c_imgn'); if (n) n.textContent = '已附 ' + imgs.length + ' 张';
}

export function render() {
  const st = siteInfo();
  let h = `<div class="hint" style="margin-top:12px"><span>＋</span><div><b>一次写入，两边同步。</b>
    加一条 / 导一批之后，知识库目录树和思维导图节点会同时出现，按「大章节 → 小章节 → 知识点」自动挂好；
    不用重新部署，也不会动已有资料。</div></div>`;
  h += `<div class="mm-stat" style="margin-top:10px"><span>资料 <b>${st.nodes}</b> 条</span>
    <span>我加的 <b>${st.added}</b> 条</span><span>大章 <b>${st.bigs}</b></span>
    <span>模板 <b>${st.templates}</b></span></div>`;
  if (resultMsg) h += `<div class="hint" style="margin-top:12px;background:var(--pri2);border-color:var(--priLine)"><span>✓</span><div>${esc(resultMsg)}</div></div>`;

  h += `<div class="sec-h"><h2>一条条加</h2><span class="sub">随手补一个知识点 / 一道大题模板</span></div>
    <div class="card pad"><div class="formgrid">
      <div class="fld"><label>大章节</label><input id="c_big" list="dl_big" placeholder="如：G 函数极限与连续">
        <datalist id="dl_big">${bigs().map(b => `<option value="${esc(b)}"></option>`).join('')}</datalist>
        <div class="hint">填已有名字就挂到原章节，填新名字会新建大章</div></div>
      <div class="fld"><label>小章节</label><input id="c_small" list="dl_small" placeholder="如：§G5 洛必达法则">
        <datalist id="dl_small">${smalls().map(s => `<option value="${esc(s[1])}"></option>`).join('')}</datalist></div>
      <div class="fld full"><label>标题 / 知识点名称（必填）</label>
        <input id="c_twig" placeholder="如：0/0 型洛必达的使用条件"></div>
      <div class="fld"><label>归到哪一栏</label><select id="c_board">
        <option value="knowledge">知识点（知识库主目录）</option>
        <option value="template">题型模板（独立一栏）</option></select></div>
      <div class="fld"><label>标签（逗号分开）</label><input id="c_tags" placeholder="极限, 必背, 易错"></div>
      <div class="fld"><label>层级</label><select id="c_lv">
        <option>★★★</option><option selected>★★</option><option>★</option><option>○</option></select></div>
      <div class="fld"><label>来源 / 原页</label><input id="c_src" value="自行新增" placeholder="第3批 / p12"></div>
      <div class="fld full"><label>正文（Markdown、图片、[[双向链接]]、$公式$ 都支持）</label>
        <div class="toolrow">
          <button type="button" data-ins="**加粗**">加粗</button>
          <button type="button" data-ins="\n- 列表项">列表</button>
          <button type="button" data-ins="\n## 小标题">小标题</button>
          <button type="button" data-ins="[[知识点名称]]">双向链接</button>
          <button type="button" data-ins="$a^2+b^2$">公式</button>
        </div>
        <textarea id="c_body" placeholder="写正文…"></textarea></div>
      <div class="fld full"><label>图片附件</label>
        <div class="imgbar"><label class="btn sm">＋ 选图片<input id="c_file" type="file" accept="image/*" multiple style="display:none"></label>
          <span class="tiny" id="c_imgn">已附 0 张</span></div>
        <div class="attachgrid" id="c_imgs"></div></div>
      <div class="fld full"><label>笔记原文（可选，公式会排版）</label><textarea id="c_orig" style="min-height:56px"></textarea></div>
      <div class="fld full"><label>流程 / 答题步骤（可选）</label><textarea id="c_flow" style="min-height:56px" placeholder="① … ② … ③ …"></textarea></div>
    </div>
    <div class="row" style="margin-top:14px;gap:9px">
      <button class="btn pri" id="addOne" style="flex:1">＋ 加一条（知识库和导图同步出现）</button>
      <button class="btn ghost sm" id="resetForm">清空</button></div></div>`;

  h += `<div class="sec-h"><h2>批量导入</h2><span class="sub">Word / Markdown / txt / csv / 表格 / 备份</span></div>
    <div class="card pad"><div class="drop" id="drop">
      <div class="orb">↧</div><div style="font-size:14px;font-weight:700;margin-bottom:5px">把文件拖进来，或点下面选文件</div>
      <div class="tiny" style="line-height:1.8">${esc(importHint)}<br>
        .md 用 <code># 大章 / ## 小节 / ### 标题</code> 分层；表格用「大章节,小章节,标题,正文,标签」表头。
        导进来会按章节自动挂到导图。</div>
      <div class="row" style="margin-top:13px;gap:9px;justify-content:center">
        <button class="btn sm" id="pickFile">选择文件</button>
        <button class="btn ghost sm" id="tplCsv">下载 CSV 模板</button></div>
      <input type="file" id="impFile" accept="${esc(IMPORT_ACCEPT)}" multiple style="display:none"></div>
      <div id="impResult"></div></div>`;

  if (pending.length || pendingBackup) {
    const n = pendingBackup ? (pendingBackup.snapshot || []).length : pending.length;
    h += `<div class="sec-h"><h2>待导入预览</h2><span class="sub">${n} 条 · ${esc(pendingNote)}</span></div>
      <div class="card pad">${impWarn ? `<div class="tiny" style="color:var(--danger);margin-bottom:8px">${esc(impWarn)}</div>` : ''}
        <div class="tiny" style="margin-bottom:10px">确认后写入同一份资料；
        ${pendingBackup ? '备份会<b>合并追加</b>，现有资料一条不删。' : '已有资料一条不动，新条目自己挂到对应章节。'}</div>
      <div class="preview">${pending.slice(0, 8).map(x => `<div class="res">
        <span class="lv lv2" style="margin-top:7px"></span><div class="body">
          <div class="t">${esc(x.twig || x.title || '')}</div>
          <div class="p">${esc(x.big || '')} / ${esc(x.small || '')} · ${esc(x.board || '知识点')}</div></div></div>`).join('')
        || '<div class="mm-nodata">备份文件（含资料与本机书签），确认后合并导入。</div>'}</div>
      <div class="row" style="margin-top:12px;gap:9px">
        <button class="btn pri" id="confirmImp" style="flex:1">确认导入</button>
        <button class="btn ghost sm" id="cancelImp">取消</button></div></div>`;
  }

  h += `<div class="todayfoot" style="text-align:left;line-height:1.9;margin-top:18px">
    导入只写资料，不产生任何学习状态。导完去「知识库」看目录，或去「思维导图」看新长出来的叶子。</div>`;
  $('#page').innerHTML = h;
  if (qs.get('board') === 'template') { const b = $('#c_board'); if (b) b.value = 'template'; }
  drawImgs(); bind();
}

function bind() {
  $$('[data-ins]').forEach(b => b.onclick = () => insertAt($('#c_body'), b.dataset.ins.replace(/\\n/g, '\n')));
  $('#c_file').onchange = async e => {
    for (const f of Array.from(e.target.files || [])) {
      try { const d = await shrink(f); imgs.push(d); insertAt($('#c_body'), `\n![](${d})\n`); }
      catch (err) { toast(err.message || '这张图片没加上'); }
    }
    drawImgs(); e.target.value = '';
  };
  $('#addOne').onclick = () => {
    const twig = $('#c_twig').value.trim();
    if (!twig) { toast('先给这条起个名字'); $('#c_twig').focus(); return; }
    const board = $('#c_board').value;
    const before = siteInfo().nodes;
    const n = addNodes([{
      big: $('#c_big').value.trim(), small: $('#c_small').value.trim(), twig,
      board, lv: $('#c_lv').value, src: $('#c_src').value.trim(),
      tags: $('#c_tags').value, body: $('#c_body').value, images: imgs,
      orig: $('#c_orig').value, flow: $('#c_flow').value,
      type: board === 'template' ? '模板' : '知识点',
      createdAt: today()
    }])[0];
    const after = siteInfo().nodes;
    resultMsg = `已加「${n.twig.slice(0, 16)}」：资料 ${before} → ${after} 条，知识库与导图已同步出现。`;
    ['c_twig','c_body','c_orig','c_flow','c_tags'].forEach(i => $('#' + i).value = '');
    imgs = []; render();
    toast('加好了 · 导图也长出一片新叶子');
  };
  $('#resetForm').onclick = () => {
    ['c_big','c_small','c_twig','c_tags','c_body','c_orig','c_flow'].forEach(i => $('#' + i).value = '');
    imgs = []; render();
  };
  $('#tplCsv').onclick = () => download('\uFEFF' + [
    '大章节,小章节,标题,正文,标签,板块',
    'G 函数极限与连续,§G5 洛必达法则,0/0 型使用条件,"先判型，再对分子分母分别求导","极限,易错",知识点',
    'G 函数极限与连续,§G5 洛必达法则,大题三步走,"① 判型 ② 变形 ③ 取极限","大题",模板'
  ].join('\r\n'), '数研_导入模板.csv', 'text/csv;charset=utf-8');
  $('#pickFile').onclick = () => $('#impFile').click();
  $('#impFile').onchange = e => handleFiles(e.target.files);
  const d = $('#drop');
  d.ondragover = e => { e.preventDefault(); d.style.borderColor = 'var(--pri)'; };
  d.ondragleave = () => d.style.borderColor = '';
  d.ondrop = e => { e.preventDefault(); d.style.borderColor = ''; handleFiles(e.dataTransfer.files); };
  const ok = $('#confirmImp');
  if (ok) ok.onclick = () => {
    const before = siteInfo().nodes;
    let added = 0, extra = '';
    if (pendingBackup) {
      const r = importBackup(pendingBackup);
      added = r.added + r.patched;
      extra = ` · 收藏 ${r.fav} / 最近 ${r.rec} 合并`;
    } else {
      added = addNodes(pending).length;
    }
    pending = []; pendingBackup = null;
    resultMsg = `导入完成：新增 ${added} 条${extra}，资料 ${before} → ${siteInfo().nodes} 条；已有资料原样保留。`;
    render(); toast('导入好了 · 知识库和导图同步');
  };
  const cc = $('#cancelImp'); if (cc) cc.onclick = () => { pending = []; pendingBackup = null; render(); };
}
async function handleFiles(files) {
  if (!files || !files.length) return;
  let acc = [], notes = [], backup = null, err = '';
  for (const f of Array.from(files)) {
    try {
      const r = await parseImport(f);
      if (r.backup) backup = r.backup;
      else if (r.nodes && r.nodes.length) { acc = acc.concat(r.nodes); notes.push(r.note); }
      else err = r.error || '没读到条目';
    } catch (e) { err = e.message || '文件读不出来'; }
  }
  pending = acc; pendingBackup = backup;
  pendingNote = backup ? '全量备份' : (notes.join(' / ') || '—');
  impWarn = err || '';
  render();
}

mount('content', { title:'加内容 / 导入',
  hint:'这页加知识点或模板：填一条，或导 Word / Markdown / 表格；写进去后知识库和思维导图同时出现。',
  start:'填标题点「＋ 加一条」；批量文件拖到下面 → 确认导入' });
render();
