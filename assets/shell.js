/* shell.js —— 多页面统一导航：知识库 / 思维导图 / 题型模板 三主视图 */
import { $, esc, applyTheme, setTheme, themeNow, cnDate, toast } from './core.js';

export const NAV = [
  { key:'index',      url:'index.html',      ic:'▤', label:'知识库' },
  { key:'mindmap',    url:'mindmap.html',    ic:'◇', label:'思维导图' },
  { key:'templates',  url:'templates.html',  ic:'⌘', label:'题型模板' },
  { key:'favorites',  url:'favorites.html',  ic:'★', label:'收藏与最近' },
  { key:'search',     url:'search.html',     ic:'⌕', label:'全文搜索' },
  { key:'tags',       url:'tags.html',       ic:'#', label:'标签' },
  { key:'content',    url:'content.html',    ic:'＋', label:'加内容 / 导入' },
  { key:'export',     url:'export.html',     ic:'↥', label:'导出' },
  { key:'settings',   url:'settings.html',   ic:'⚙', label:'设置' },
  { key:'more',       url:'more.html',       ic:'⋯', label:'全部功能' },
  { key:'detail',     url:'detail.html',     ic:'◇', label:'知识点详情', hidden:true }
];
const TABS = [
  { key:'index',     url:'index.html',     ic:'▤', label:'知识库' },
  { key:'mindmap',   url:'mindmap.html',   ic:'◇', label:'思维导图' },
  { key:'templates', url:'templates.html', ic:'⌘', label:'模板' },
  { key:'favorites', url:'favorites.html', ic:'★', label:'收藏' },
  { key:'more',      url:'more.html',      ic:'⋯', label:'更多' }
];

export function mount(page, opts = {}) {
  const cur = NAV.find(n => n.key === page) || NAV[0];
  const title = opts.title || cur.label;
  const side = NAV.filter(n => !n.hidden).map(n =>
    `<a class="navi ${n.key === page ? 'on' : ''}" href="${n.url}"><span class="ic">${n.ic}</span>${esc(n.label)}</a>`).join('');
  const tab = TABS.map(t =>
    `<a href="${t.url}" class="${t.key === page ? 'on' : ''}"><span class="ic">${t.ic}</span>${esc(t.label)}</a>`).join('');
  let hint = '';
  if (opts.hint) {
    hint = `<div class="hintbar">
      <div class="hb-what"><span class="hb-dot"></span><span>${esc(opts.hint)}</span></div>
      ${opts.start ? `<div class="hb-start">点哪开始：<b>${esc(opts.start)}</b></div>` : ''}
      ${page === 'more' ? '' : '<a class="hb-all" href="more.html">全部功能 →</a>'}
    </div>`;
  }
  document.body.innerHTML = `
<div id="app">
  <aside class="side">
    <div class="brand"><span class="logo">∑</span><span>数研 · 知识库</span></div>
    ${side}
    <div class="sidefoot">纯查看资料库<br>只看资料 · 不记录学习状态</div>
  </aside>
  <main>
    <div class="topbar"><div class="topin">
      ${opts.back ? `<a class="iconbtn" id="backBtn" href="${esc(opts.back)}" title="返回">‹</a>` : ''}
      <h1 id="pageTitle">${esc(title)}</h1>
      <span class="today-str" id="dateStr"></span>
      <a class="iconbtn" href="search.html" title="全文搜索">⌕</a>
      <button class="iconbtn" id="themeBtn" title="切换外观">◐</button>
    </div></div>
    <div class="wrap">${hint}<section class="view on" id="page"></section></div>
  </main>
  <nav class="tabbar">${tab}</nav>
</div>
<div class="mask" id="mask"></div>
<div class="sheet" id="sheet">
  <div class="bar"></div>
  <div class="sheethead" id="sheetHead"></div>
  <div class="sheetbody" id="sheetBody"></div>
  <div class="sheetfoot" id="sheetFoot"><button class="btn block sm ghost" id="closeSheet">关闭</button></div>
</div>
<div class="toast" id="toast"></div>`;

  $('#dateStr').textContent = cnDate(new Date().toISOString().slice(0, 10)) + ' · ' +
    ['周日','周一','周二','周三','周四','周五','周六'][new Date().getDay()];
  applyTheme();
  $('#themeBtn').onclick = () => {
    const order = ['auto','light','dark'], i = order.indexOf(themeNow());
    setTheme(order[(i + 1) % 3]);
    toast('外观：' + ({ auto:'跟随系统', light:'浅色', dark:'深色' }[themeNow()]));
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (themeNow() === 'auto') applyTheme();
  });
  $('#closeSheet').onclick = hideSheet;
  $('#mask').onclick = hideSheet;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideSheet(); });
  return $('#page');
}
export function setTitle(t) { const e = $('#pageTitle'); if (e) e.textContent = t; }
export function showSheet(head, body, foot) {
  if (head != null) $('#sheetHead').innerHTML = head;
  if (body != null) $('#sheetBody').innerHTML = body;
  if (foot != null) $('#sheetFoot').innerHTML = foot;
  $('#sheet').classList.add('on'); $('#mask').classList.add('on');
  document.body.style.overflow = 'hidden';
}
export function hideSheet() {
  $('#sheet').classList.remove('on'); $('#mask').classList.remove('on');
  document.body.style.overflow = '';
}
