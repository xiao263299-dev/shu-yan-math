import { mount } from '../shell.js';
import { $, $$, esc, allNodes, bigs, smalls, siteInfo,
  isTemplateNode, tagsOf, detailUrl, searchBox, bindSearch,
  recentIds, favIds, rowHtml } from '../core.js';

const qs = new URLSearchParams(location.search);
let q = '', board = qs.get('board') || 'all', tag = qs.get('tag') || '';
let openBigs = new Set(qs.get('big') ? [qs.get('big')]
  : (qs.get('board') === 'template' ? bigs() : []));

function pool() {
  let a = allNodes();
  if (board === 'knowledge') a = a.filter(n => !isTemplateNode(n));
  if (board === 'template') a = a.filter(isTemplateNode);
  if (tag) a = a.filter(n => tagsOf(n).includes(tag));
  if (q.trim()) {
    const s = q.trim().toLowerCase();
    a = a.filter(n => (n.twig + ' ' + n.big + ' ' + n.small + ' ' + n.type + ' ' +
      tagsOf(n).join(' ') + ' ' + (n.body || '') + ' ' + (n.orig || '')).toLowerCase().includes(s));
  }
  return a;
}
function itemHtml(n) {
  const fresh = n.origin === 'added';
  return `<a class="item" href="${detailUrl(n.id)}">
    <span class="lv ${n.lv === '★★★' ? 'lv3' : n.lv === '★★' ? 'lv2' : n.lv === '★' ? 'lv1' : 'lv0'}" style="margin-top:7px"></span>
    <div class="body"><div class="t">${esc(n.twig)}</div>
      <div class="p">${esc(n.small)} · ${esc(n.type)}${n.src ? ' · ' + esc(n.src) : ''}</div>
      <div class="tagline">${isTemplateNode(n) ? '<span class="tag acc">模板</span>' : ''}
        ${fresh ? '<span class="tag pri">新增</span>' : ''}
        ${tagsOf(n).slice(0, 3).map(t => `<span class="tag">#${esc(t)}</span>`).join('')}</div></div>
    <span class="go">›</span></a>`;
}

export function render() {
  const st = siteInfo(), a = pool();
  const bgs = bigs().filter(b => a.some(n => n.big === b));
  let h = `<div class="kb-top">
    <a class="btn pri" href="content.html">＋ 加内容</a>
    <a class="btn" href="export.html">↥ 导出</a>
    <a class="btn ghost" href="mindmap.html">◇ 看导图</a></div>`;
  h += `<div class="mm-stat" style="margin-top:10px">
    <span>资料 <b>${st.nodes}</b> 条</span><span>大章 <b>${st.bigs}</b></span>
    <span>小节 <b>${st.smalls}</b></span><span>模板 <b>${st.templates}</b></span>
    ${st.added ? `<span>我加的 <b>${st.added}</b></span>` : ''}
    ${st.favorites ? `<span>收藏 <b>${st.favorites}</b></span>` : ''}</div>`;
  h += searchBox('搜标题、正文、标签、章节…', q);
  h += `<div class="chips" id="kbTabs" style="margin-top:10px">${[
    ['all','全部资料'],['knowledge','知识点'],['template','模板']
  ].map(([v, l]) => `<button class="chip ${board === v ? 'on' : ''}" data-tab="${v}">${l}</button>`).join('')}
    <button class="chip" data-tab="search">⌕ 全文搜索 →</button></div>`;
  if (board === 'template') h += `<div class="tiny" style="margin-top:8px">这 ${a.length} 条和底部「模板」页是<b>同一份资料</b>，直接用同一套条目计数。</div>`;
  if (tag) h += `<div class="hint" style="margin-top:10px"><span>#</span><div>正在看标签 <b>${esc(tag)}</b> ·
    <a href="index.html">清空筛选</a></div></div>`;

  h += `<div class="sec-h" style="margin-top:16px"><h2>${q || tag ? '筛选结果' : board === 'template' ? '模板 · 按章节' : '章节目录'}</h2>
    <span class="sub">${a.length} 条 · ${bgs.length} 大章</span></div>`;
  h += `<div class="row" style="gap:8px;margin-bottom:8px">
    <button class="btn sm ghost" id="openAll">全部展开</button>
    <button class="btn sm ghost" id="closeAll">全部收起</button></div>`;

  if (!a.length) {
    h += `<div class="empty"><div class="orb">⌕</div><h3>没找到内容</h3>
      <p>换个关键词，或清空筛选；也可以直接加一条新知识点。</p>
      <div class="acts"><a class="btn pri sm" href="content.html">＋ 加内容</a>
        <button class="btn ghost sm" id="clrAll">清空筛选</button></div></div>`;
  } else {
    bgs.forEach(big => {
      const ns = a.filter(n => n.big === big), open = openBigs.has(big);
      h += `<div class="card biggrp ${open ? 'open' : ''}" data-grp="${esc(big)}">
        <button class="bighead" data-big="${esc(big)}"><span class="arw">›</span>
          <span>${esc(big)}</span><span class="cnt">${ns.length} 条</span></button><div class="inner">`;
      if (open) {
        smalls(big).filter(s => s[0] === big).map(s => s[1]).forEach(sm => {
          const arr = ns.filter(n => n.small === sm); if (!arr.length) return;
          h += `<div class="smallhead"><a href="mindmap.html?view=${encodeURIComponent(big)}">${esc(sm)}</a></div>`;
          arr.sort((x, y) => ({'★★★':0,'★★':1,'★':2,'○':3}[x.lv] || 3) - ({'★★★':0,'★★':1,'★':2,'○':3}[y.lv] || 3));
          arr.forEach(n => h += itemHtml(n));
        });
      }
      h += '</div></div>';
    });
  }

  const rec = recentIds().map(id => allNodes().find(n => n.id === id)).filter(Boolean).slice(0, 4);
  const fav = favIds().map(id => allNodes().find(n => n.id === id)).filter(Boolean).slice(0, 4);
  if (rec.length || fav.length) {
    h += `<div class="sec-h"><h2>快捷回头看</h2><span class="sub">本机书签</span></div>`;
    if (fav.length) h += `<div class="card">${fav.map(n => rowHtml(n, '★ 收藏')).join('')}</div>`;
    if (rec.length) h += `<div class="card" style="margin-top:9px">${rec.map(n => rowHtml(n, '最近看过')).join('')}</div>`;
    h += `<div class="tiny" style="margin-top:7px"><a href="favorites.html">看全部收藏与最近 →</a> ·
      这些只是本机书签，方便回头找，不是学习记录。</div>`;
  }
  h += `<div class="todayfoot">知识库与思维导图是同一份资料：这里加一条，导图自己长一片叶子。</div>`;
  $('#page').innerHTML = h;
  bind(bgs, a);
}
function bind(bgs, a) {
  bindSearch(v => { q = v; render(); });
  /* 一排四个入口：三个切板块（立刻重绘），一个进全文搜索视图。全部显式绑定，不留死按钮 */
  $$('[data-tab]').forEach(b => b.onclick = () => {
    const t = b.dataset.tab;
    if (t === 'search') { location.href = 'search.html?board=' + encodeURIComponent(board); return; }
    board = t; q = ''; tag = '';
    /* 模板筛选默认摊开到条目，和底部「模板」页看到的是同一 86 条 */
    openBigs = t === 'template' ? new Set(bgs) : new Set();
    history.replaceState(null, '', 'index.html' + (t === 'all' ? '' : '?board=' + t));
    render();
  });
  $$('[data-big]').forEach(b => b.onclick = () => {
    const k = b.dataset.big;
    openBigs.has(k) ? openBigs.delete(k) : openBigs.add(k);
    render();
  });
  $('#openAll').onclick = () => { openBigs = new Set(bgs); render(); };
  $('#closeAll').onclick = () => { openBigs = new Set(); render(); };
  const c = $('#clrAll'); if (c) c.onclick = () => { q = ''; board = 'all'; tag = ''; render(); };
  const c2 = $('#qClr'); if (c2) c2.onclick = () => { q = ''; render(); };
}

mount('index', { title:'知识库',
  hint:'这页按「大章节 → 小章节 → 知识点」翻全部资料，点条目看详情；纯查看，不记录任何学习状态。',
  start:'点大章展开 → 点条目看内容；「＋ 加内容」和「导出」都在最上面' });
render();
