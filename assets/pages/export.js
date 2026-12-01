import { mount } from '../shell.js';
import { $, $$, esc, allNodes, bigs, smalls, siteInfo, isTemplateNode,
  backupObject, download, today, toast } from '../core.js';
import { FORMATS, getFormat, rowsFromNodes, runExport } from '../formats.js';

const qs = new URLSearchParams(location.search);
let mode = qs.get('scope') === 'templates' ? 'templates' : 'all';
let selBigs = new Set(), selIds = new Set(), expanded = new Set();
let fmtId = 'md', hint = '';

function inScope(n) {
  if (mode === 'templates') return isTemplateNode(n);
  if (mode === 'chapters') return selBigs.has(n.big) || selIds.has(n.id);
  if (mode === 'picked') return selIds.has(n.id);
  return true;
}
function selected() { return allNodes().filter(inScope); }

export function render() {
  const all = allNodes(), list = selected(), f = getFormat(fmtId) || FORMATS[0];
  let h = `<div class="hint" style="margin-top:12px"><span>↥</span><div>
    导出只是<b>复制一份资料</b>，不会改动站内任何内容。可以全量，也可以只导勾中的章节 / 条目 / 模板。</div></div>`;
  h += `<div class="card pad" style="margin-top:11px">
    <div style="font-size:13px;font-weight:700">◇ 导思维导图（SVG / PNG / Markdown 大纲）</div>
    <div class="tiny" style="margin-top:4px">和这里的资料导出共用同一套格式注册；三种按钮就在「思维导图」页一屏内，不用进更多。</div>
    <a class="btn sm pri" href="mindmap.html" style="margin-top:9px">去导图页导出 →</a></div>`;
  h += `<div class="chips" style="margin-top:12px">${[
    ['all','全部导出'],['chapters','按章节'],['picked','按勾选条目'],['templates','只导模板栏']
  ].map(([v, l]) => `<button class="chip ${mode === v ? 'on' : ''}" data-mode="${v}">${l}</button>`).join('')}</div>`;

  if (mode === 'chapters') {
    h += `<div class="card" style="margin-top:11px"><div class="treebox">`;
    bigs().forEach(big => {
      const on = selBigs.has(big), ex = expanded.has(big);
      h += `<div class="selrow"><span class="box ${on ? 'on' : ''}" data-big="${esc(big)}">${on ? '✓' : ''}</span>
        <div class="body"><div class="t">${esc(big)}</div>
          <div class="p">${all.filter(n => n.big === big).length} 条 · 勾大章自动带出下面全部</div></div>
        <button class="chip" data-ex="${esc(big)}">${ex ? '收起' : '展开'}</button></div>`;
      if (ex) smalls(big).filter(s => s[0] === big).map(s => s[1]).forEach(sm => {
        h += `<div class="subrow"><span class="tag pri">${esc(sm)}</span></div>`;
        all.filter(n => n.big === big && n.small === sm).forEach(n => {
          const c = selIds.has(n.id);
          h += `<button class="subrow" data-one="${esc(n.id)}" style="padding-left:36px">
            <span class="box ${c ? 'on' : ''}" style="width:14px;height:14px;font-size:9px">${c ? '✓' : ''}</span>
            <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(n.twig)}</span></button>`;
        });
      });
    });
    h += `</div></div><div class="row" style="margin-top:9px;gap:8px">
      <button class="btn sm ghost" id="selAll">全选大章</button>
      <button class="btn sm ghost" id="selNone">清空勾选</button></div>`;
  }
  if (mode === 'picked') {
    h += `<div class="card" style="margin-top:11px"><div class="treebox">`;
    bigs().forEach(big => {
      const ex = expanded.has(big);
      h += `<div class="selrow"><span class="box" data-big="${esc(big)}"></span>
        <div class="body"><div class="t">${esc(big)}</div><div class="p">展开后逐条勾</div></div>
        <button class="chip" data-ex="${esc(big)}">${ex ? '收起' : '展开'}</button></div>`;
      if (ex) all.filter(n => n.big === big).forEach(n => {
        const c = selIds.has(n.id);
        h += `<button class="subrow" data-one="${esc(n.id)}" style="padding-left:36px">
          <span class="box ${c ? 'on' : ''}" style="width:14px;height:14px;font-size:9px">${c ? '✓' : ''}</span>
          <span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(n.twig)}</span></button>`;
      });
    });
    h += `</div></div><div class="row" style="margin-top:9px"><button class="btn sm ghost" id="selNone">清空勾选</button></div>`;
  }
  if (mode === 'templates') h += `<div class="hint"><span>⌘</span><div>只导出「题型模板」栏的 ${all.filter(isTemplateNode).length} 条，按原章节顺序排。</div></div>`;

  h += `<div class="sec-h"><h2>选格式</h2><span class="sub">以后加格式会自动出现在这里</span></div>
    <div class="fmtgrid">${FORMATS.filter(x => !x.id.startsWith('mm')).map(x => `<button class="fmtcard ${x.id === fmtId ? 'on' : ''}" data-fmt="${x.id}">
      <div class="t">${esc(x.label)}</div><div class="d">${esc(x.note)}</div></button>`).join('')}</div>`;

  h += `<div class="card pad" style="margin-top:14px">
    <div style="font-size:13px;font-weight:700">这次将导出 <span style="color:var(--pri)">${list.length}</span> 条</div>
    <div class="tiny" style="margin-top:4px">格式：${esc(f.label)} · 范围：${esc({all:'全部',chapters:'勾选章节',picked:'勾中条目',templates:'模板栏'}[mode])}</div>
    <div class="row" style="margin-top:12px;gap:9px">
      <button class="btn pri" id="doExport" style="flex:1" ${list.length ? '' : 'disabled'}>↥ 导出到本机</button>
      <button class="btn" id="doBackup" style="flex:1">全量备份 JSON</button></div>
    <div class="tiny" style="margin-top:8px">「全量备份」含这台设备新增/编辑的全部资料 + 收藏/最近书签，换设备用「设置 → 导入全量备份」搬回去。</div></div>`;
  if (hint) h += `<div class="hint" style="margin-top:12px;background:var(--pri2);border-color:var(--priLine)"><span>✓</span><div>${esc(hint)}</div></div>`;
  h += `<div class="todayfoot" style="text-align:left;line-height:1.9;margin-top:16px">
    导出的 .md / .csv / .json 都能再从「加内容 / 导入」导回本站；Word 和 txt 方便直接看或打印。</div>`;
  $('#page').innerHTML = h;
  bind(list);
}
function bind(list) {
  $$('[data-mode]').forEach(b => b.onclick = () => { mode = b.dataset.mode; hint = ''; render(); });
  $$('[data-fmt]').forEach(b => b.onclick = () => { fmtId = b.dataset.fmt; render(); });
  $$('[data-big]').forEach(b => b.onclick = () => {
    const k = b.dataset.big;
    selBigs.has(k) ? selBigs.delete(k) : selBigs.add(k); render();
  });
  $$('[data-ex]').forEach(b => b.onclick = e => { e.stopPropagation();
    const k = b.dataset.ex; expanded.has(k) ? expanded.delete(k) : expanded.add(k); render(); });
  $$('[data-one]').forEach(b => b.onclick = () => {
    const k = b.dataset.one; selIds.has(k) ? selIds.delete(k) : selIds.add(k); render();
  });
  const sa = $('#selAll'); if (sa) sa.onclick = () => { selBigs = new Set(bigs()); render(); };
  const sn = $('#selNone'); if (sn) sn.onclick = () => { selBigs = new Set(); selIds = new Set(); render(); };
  $('#doExport').onclick = async () => {
    const f = getFormat(fmtId); if (!f || !list.length) return;
    const buf = await runExport(f, rowsFromNodes(list), {
      title:'数研 · 知识库', generated:new Date().toLocaleString('zh-CN', { hour12:false }),
      scope:{all:'全部',chapters:'勾选章节',picked:'勾中条目',templates:'模板栏'}[mode]
    });
    download(buf, '数研_' + ({all:'全部',chapters:'章节',picked:'勾中',templates:'模板'}[mode]) + '_' + today() + '.' + f.ext, f.mime);
    hint = `已导出 ${list.length} 条为 ${f.label}；站内内容没动。`; render();
    toast('已导出到本机');
  };
  $('#doBackup').onclick = () => {
    download(JSON.stringify(backupObject(), null, 2), '数研_全量备份_' + today() + '.json', 'application/json');
    hint = '全量备份已导出：资料 + 收藏 / 最近书签都在里面。'; render();
    toast('全量备份已导出');
  };
}
mount('export', { title:'导出',
  hint:'这页复制资料到本机：全部、按章节、按勾中条目或只导模板；也能一键导出全量备份。',
  start:'先挑要导的内容 → 选格式 → 点「导出到本机」' });
render();
