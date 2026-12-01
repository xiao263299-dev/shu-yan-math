import { mount, showSheet, hideSheet } from '../shell.js';
import { $, $$, esc, allNodes, bigs, smalls, nodesIn, nodeById,
  isTemplateNode, tagsOf, detailUrl, download, today, siteInfo, toast } from '../core.js';
import { runExport, getFormat } from '../formats.js';
import { openEditor } from '../editor.js';

/* 一张导图，三个视图，一份数据。
   全部 / 大章 / 小节 / 知识点 = 一条 focus path，三视图共用。
   path、open(展开)、pan/scale、滚动位置都只放内存/历史，不写回资料层。 */
const qs = new URLSearchParams(location.search);
const MODES = ['brain', 'tree', 'outline'];
const MODE_LABEL = { brain:'脑图', tree:'树·三级', outline:'大纲' };
const VIEW_KEY = 'syy.kb.v1.mmview';

let mode = MODES.includes(localStorage.getItem(VIEW_KEY)) ? localStorage.getItem(VIEW_KEY) : 'tree';
if (qs.get('mode') === 'graph') mode = 'brain';           // 兼容旧链接
let board = 'all', q = '';
let path = [];                                           // [] | [big] | [big,small] | [big,small,id]
let focusId = qs.get('focus') || '';
let open = new Set();                                    // 树视图展开的分支，切视图 / 回退都不清
let hitId = '';                                          // 搜索定位高亮
let msg = '';
let tx = 0, ty = 0, k = 0.86;                            // 脑图平移 / 缩放（纯视图状态）
const DEFAULT_K = 0.86;
const scrollMemo = new Map();

function boardOk(n) { return board === 'all' || (board === 'template' ? isTemplateNode(n) : !isTemplateNode(n)); }
function pool() { return allNodes().filter(boardOk); }
const BIG = (b, s) => b + '§§' + s;
const clampNum = (v, a, b) => Math.max(a, Math.min(b, v));
const cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1) + '…' : t; };

/* ---------- 初始路径：兼容 ?focus=id、?view=大章 ---------- */
function initPath() {
  if (focusId) {
    const n = allNodes().find(x => x.id === focusId);
    if (n) { hitId = n.id; return [n.big, n.small, n.id]; }
    focusId = '';
  }
  const v = qs.get('view');
  if (v && bigs().includes(v)) return [v];
  return [];
}
path = initPath();
/* 默认展开：每个大章展开到小节、第一个小节展开到知识点，不平铺 261 条 */
function defaultOpen() {
  const a = pool(), s = new Set();
  bigs().filter(b => a.some(n => n.big === b)).forEach(b => {
    s.add('big:' + b);
    const first = smalls(b).filter(x => x[0] === b)[0];
    if (first) s.add(BIG(b, first[1]));
  });
  return s;
}
open = defaultOpen();

/* ---------- 历史：系统返回键逐级退 ---------- */
function initHistory() {
  history.replaceState({ mm:1, d:0, path:[] }, '');
  for (let i = 1; i <= path.length; i++)
    history.pushState({ mm:1, d:i, path:path.slice(0, i) }, '');
}
initHistory();
const curDepth = () => (history.state && history.state.d) || 0;
function go(next, push = true) {
  if (JSON.stringify(next) === JSON.stringify(path)) return;
  cap();
  path = next.slice();
  if (push) history.pushState({ mm:1, d:curDepth() + 1, path:path.slice() }, '');
  render();
}
window.addEventListener('popstate', e => {
  cap();
  path = (e.state && Array.isArray(e.state.path)) ? e.state.path.slice() : [];
  render();
});

/* ---------- 滚动位置：回退不重铺、不跳顶 ---------- */
const keyOf = (p, m) => m + '|' + p.join('§');
function cap() {
  const c = $('#mmCanvas');
  scrollMemo.set(keyOf(path, mode), { y:window.scrollY,
    cx:c ? c.scrollLeft : 0, cy:c ? c.scrollTop : 0 });
}
function res() {
  if (mode === 'brain') return;                    // 脑图由 centerView 居中，不套用旧滚动
  const s = scrollMemo.get(keyOf(path, mode));
  if (!s) return;                                  // 没记录就保持当前位置，不硬拉回顶部
  window.scrollTo(0, s.y);
  const c = $('#mmCanvas'); if (c) { c.scrollLeft = s.cx; c.scrollTop = s.cy; }
}

/* ---------- 当前层级的子节点（三视图共用） ---------- */
function levelData() {
  const a = pool(), lvl = path.length;
  let rootLabel, rootSub, children = [];
  if (lvl === 0) {
    rootLabel = '数研 · 全部资料';
    rootSub = `${a.length} 条 · ${bigs().filter(b => a.some(n => n.big === b)).length} 大章`;
    children = bigs().filter(b => a.some(n => n.big === b)).map(b => {
      const ns = a.filter(n => n.big === b);
      const sms = smalls(b).filter(s => s[0] === b && ns.some(n => n.small === s[1])).map(s => s[1]);
      return { label:b, sub:`${ns.length} 条 · ${sms.length} 小节`, next:[b], kind:'big',
        total:ns.length, subCount:sms.length,
        kids:sms.map(sm => ({ label:sm, sub:`${ns.filter(n => n.small === sm).length} 条`,
          next:[b, sm], kind:'small', total:ns.filter(n => n.small === sm).length })) };
    });
  } else if (lvl === 1) {
    const b = path[0];
    const ns = a.filter(n => n.big === b);
    rootLabel = b; rootSub = `${ns.length} 条 · ${smalls(b).filter(s => s[0] === b).length} 小节`;
    children = smalls(b).filter(s => s[0] === b).map(s => s[1]).map(sm => {
      const arr = ns.filter(n => n.small === sm);
      return { label:sm, sub:`${arr.length} 条`, next:[b, sm], kind:'small',
        total:arr.length, subCount:arr.length,
        kids:arr.map(n => ({ label:n.twig, sub:n.small, next:[b, sm, n.id], id:n.id,
          kind:isTemplateNode(n) ? 'tpl' : 'kn', fresh:n.origin === 'added', total:1 })) };
    }).filter(c => c.kids.length);
  } else if (lvl === 2) {
    const [b, sm] = path;
    const arr = nodesIn(b, sm).filter(boardOk);
    rootLabel = sm; rootSub = `${arr.length} 条 · ${b}`;
    children = arr.map(n => ({ label:n.twig, sub:n.type || '知识点',
      next:[b, sm, n.id], id:n.id, kind:isTemplateNode(n) ? 'tpl' : 'kn',
      fresh:n.origin === 'added', total:1, kids:[] }));
  } else {
    const n = nodeById(path[2]);
    rootLabel = n ? n.twig : '知识点';
    rootSub = n ? `${n.big} / ${n.small}` : '';
    if (n) children = [{ label:n.twig, sub:n.type || '知识点', next:path.slice(),
      id:n.id, kind:isTemplateNode(n) ? 'tpl' : 'kn', total:1, kids:[] }];
  }
  return { rootLabel, rootSub, children, lvl };
}

/* ---------- 横向脑图布局：中心向左右发散，两级分叉 ---------- */
const RW = 136, W1 = 150, W2 = 158, NH = 32, STEP = 38, GAP = 26;
function brainData() {
  const { rootLabel, rootSub, children, lvl } = levelData();
  const left = [], right = [];
  children.forEach((c, i) => (i % 2 ? right : left).push(c));
  const col = { '-1':{ x1:-(RW/2 + GAP + W1), x2:-(RW/2 + GAP + W1 + GAP + W2) },
                '1':{ x1:RW/2 + GAP, x2:RW/2 + GAP + W1 + GAP } };
  const place = (list, sign) => {
    let y = 0;
    list.forEach(c => {
      const shown = c.kids.slice(0, 4), more = c.kids.length - shown.length;
      const rows = 1 + shown.length + (more > 0 ? 1 : 0);
      c.y = y + rows * STEP / 2; c.sign = sign; c.x = col[sign].x1;
      c.shown = shown.map((kid, i) => ({ ...kid, y:y + STEP * (1 + i), x:col[sign].x2, sign }));
      if (more > 0) c.more = { y:y + STEP * (1 + shown.length), x:col[sign].x2, sign,
        label:`⋯ 还有 ${more} 条` };
      y += rows * STEP + 12;
    });
    return y - 12;
  };
  const H = Math.max(place(left, -1), place(right, 1), 190);
  const off = -H / 2;
  const all = [left, right].flat();
  all.forEach(c => { c.y += off; c.shown.forEach(s => s.y += off); if (c.more) c.more.y += off; });
  const rootY = 0;
  const nodes = [{ x:-RW/2, y:rootY - NH/2, w:RW, kind:'root', label:rootLabel, sub:rootSub, next:null }];
  const links = [];
  all.forEach(c => {
    nodes.push({ x:c.x, y:c.y - NH/2, w:W1, kind:c.kind, label:c.label, sub:c.sub,
      next:c.next, id:c.id, fresh:c.fresh, sign:c.sign });
    const fromX = c.sign > 0 ? RW/2 : -RW/2, toX = c.sign > 0 ? c.x : c.x + W1;
    const mid = (fromX + toX) / 2;
    links.push({ d:`M${fromX} ${rootY} C${mid} ${rootY}, ${mid} ${c.y}, ${toX} ${c.y}`, kind:c.kind });
    c.shown.forEach(s => {
      nodes.push({ x:s.x, y:s.y - NH/2, w:W2, kind:s.kind, label:s.label, sub:s.sub,
        next:s.next, id:s.id, fresh:s.fresh, sign:s.sign });
      const fx = s.sign > 0 ? c.x + W1 : c.x, tx2 = s.sign > 0 ? s.x : s.x + W2;
      const mx = (fx + tx2) / 2;
      links.push({ d:`M${fx} ${c.y} C${mx} ${c.y}, ${mx} ${s.y}, ${tx2} ${s.y}`, kind:s.kind });
    });
    if (c.more) nodes.push({ x:c.more.x, y:c.more.y - NH/2, w:W2, kind:'more',
      label:c.more.label, sub:'', next:null, sign:c.sign });
  });
  return { nodes, links, W:900, H:H + 56, minY:-H/2 - 28,
    count:pool().length, lvl, rootLabel };
}
const SVG_VARS = { '--pri':'#2f61f6','--pri2':'#eef3ff','--priLine':'#c9d8ff',
  '--acc':'#06a9b8','--acc2':'#e3f8fa','--ok':'#16a34a','--tx':'#16203a',
  '--tx2':'#5c6a86','--tx3':'#8b97ad','--card':'#ffffff','--card2':'#f9fbff',
  '--line2':'#eef2f8','--line':'#e5eaf3','--warn':'#fff2cc','--lv3':'#ef8a17' };
const COL = { root:'var(--pri)', big:'var(--pri)', small:'var(--tx2)', kn:'var(--pri)', tpl:'var(--acc)', more:'var(--tx3)' };
const FILL = { root:'var(--pri)', big:'var(--pri2)', small:'var(--card2)', kn:'var(--pri2)', tpl:'var(--acc2)', more:'var(--card2)' };

function svgInner(g) {
  let s = `<rect x="-450" y="${g.minY}" width="${g.W}" height="${g.H}" fill="var(--card)"/>`;
  g.links.forEach(l => s += `<path d="${l.d}" fill="none" stroke="${COL[l.kind] || 'var(--line)'}" stroke-width="1.7" opacity=".5"/>`);
  g.nodes.forEach(o => {
    const hit = hitId && o.id === hitId;
    const focusAttr = o.next ? `data-focus="${esc(JSON.stringify(o.next))}"` : '';
    s += `<g class="mn ${o.kind}${o.fresh ? ' fresh' : ''}${hit ? ' hit' : ''}" transform="translate(${o.x},${o.y})" ${focusAttr}>
      <rect x="0" y="0" width="${o.w}" height="${NH}" rx="9" fill="${FILL[o.kind]}" stroke="${COL[o.kind]}"/>
      <text class="t1" x="10" y="${o.sub ? 12 : 16}" fill="${o.kind === 'root' ? '#fff' : COL[o.kind]}">${esc(cut(o.label, o.w > 150 ? 19 : 16))}</text>
      ${o.sub ? `<text class="t2" x="10" y="24" fill="${o.kind === 'root' ? '#fff' : 'var(--tx3)'}">${esc(cut(o.sub, 22))}</text>` : ''}`;
    if (o.id) s += `<g class="mgo" data-detail="${esc(o.id)}" transform="translate(${o.w - 40},4)">
      <rect x="0" y="0" width="36" height="24" rx="6" fill="var(--pri)" opacity=".92"/>
      <text x="18" y="12" text-anchor="middle" dominant-baseline="middle" fill="#fff" font-size="11" font-weight="700">详情↗</text></g>`;
    s += `<title>${esc(String(o.label) + (o.sub ? ' · ' + o.sub : ''))}</title></g>`;
  });
  return s;
}
function svgCss() { return `<defs><style>
  .mn rect{rx:9;stroke-width:1.3}.mn text{font-family:inherit;dominant-baseline:middle}
  .mn .t1{font-size:12px;font-weight:700}.mn .t2{font-size:9.5px;opacity:.75}
  .mn.fresh > rect{stroke:var(--ok);stroke-width:2.2}
  .mn.hit > rect{stroke:var(--lv3);stroke-width:3}
  .mn[data-focus],.mgo{cursor:pointer}.mgo:hover rect{opacity:1}
  </style></defs>`; }
function plainSvg(g) {
  let src = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-450 ${g.minY} ${g.W} ${g.H}" width="${g.W}" height="${g.H}" style="background:#fff">${svgCss()}${svgInner(g)}</svg>`;
  Object.entries(SVG_VARS).forEach(([key, v]) => src = src.split('var(' + key + ')').join(v));
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + src;
}
/** Markdown 大纲：当前层级下的完整子树，条目可点回详情 */
function outlineMd() {
  const a = pool(), lvl = path.length;
  let roots = [];
  if (lvl === 0) roots = bigs().filter(b => a.some(n => n.big === b));
  else if (lvl === 1) roots = [path[0]];
  else if (lvl === 2) roots = [path[0]];
  else roots = [path[0]];
  const out = [`# 数研 · 思维导图大纲`, '', `> ${lvl ? '当前层级：' + crumbLabels().slice(1).join(' › ') : '全部资料'} · 共 ${a.length} 条 · ${today()}`, ''];
  roots.forEach(b => {
    const ns = a.filter(n => n.big === b && (lvl < 1 || path[0] === b));
    if (!ns.length) return;
    out.push(`## ${b}（${ns.length} 条）`, '');
    smalls(b).filter(s => s[0] === b && ns.some(n => n.small === s[1])).map(s => s[1]).forEach(sm => {
      let arr = ns.filter(n => n.small === sm);
      if (lvl === 2) arr = arr.filter(n => n.small === path[1]);
      if (lvl === 3) arr = arr.filter(n => n.id === path[2]);
      if (!arr.length) return;
      out.push(`### ${sm}（${arr.length} 条）`, '');
      arr.forEach(n => out.push(`- [${n.twig}](detail.html?id=${encodeURIComponent(n.id)})${isTemplateNode(n) ? ' · 模板' : ''}`));
      out.push('');
    });
  });
  return out.join('\n');
}
function exportMeta() {
  const g = brainData(), svg = plainSvg(g);
  return { title:'数研 · 思维导图', generated:new Date().toLocaleString('zh-CN', { hour12:false }),
    mindmap:{ svg, svgText:svg, w:g.W, h:g.H, outline:outlineMd() } };
}

/* ---------- 面包屑标签 ---------- */
function crumbLabels() {
  const a = ['全部'];
  if (path[0]) a.push(path[0]);
  if (path[1]) a.push(path[1]);
  if (path[2]) { const n = nodeById(path[2]); a.push(n ? n.twig : path[2]); }
  return a;
}
/** 一条横滑层级条 = 面包屑 + 当前层的子级入口（合并原来两排） */
function crumbBar() {
  const labels = crumbLabels();
  const { children } = levelData();
  let h = `<div class="crumbbar">
    <button class="cb-up" id="mmUp" title="上一级">‹</button>
    <div class="crumbscroll" id="mmCrumbScroll">`;
  labels.forEach((l, i) => {
    h += `${i ? '<span class="cb-sep">›</span>' : ''}
      <button class="cb-item ${i === labels.length - 1 ? 'on' : ''}" data-crumb="${i}">${esc(cut(l, i ? 14 : 5))}</button>`;
  });
  if (children.length) {
    h += `<span class="cb-sep cb-more">│</span>`;
    children.slice(0, 12).forEach(c => h +=
      `<button class="cb-item cb-child" data-jump="${esc(JSON.stringify(c.next))}">${esc(cut(c.label, 10))}</button>`);
  }
  h += `</div>
    <button class="cb-tool" id="mmFilter">筛选</button>
    <button class="cb-tool" id="mmMore">⋯</button></div>`;
  return h;
}

/* ---------- 三个视图的正文 ---------- */
function brainHtml(g) {
  return `<div class="mm-canvas" id="mmCanvas">
    <svg id="mmSvg" xmlns="http://www.w3.org/2000/svg" viewBox="-450 ${g.minY} ${g.W} ${g.H}"
      width="${g.W}" height="${g.H}" role="img" aria-label="横向脑图">
      ${svgCss()}<g id="mmPan" transform="translate(${tx},${ty}) scale(${k})">${svgInner(g)}</g></svg>
    <div class="mm-canvas-tip">单指拖 · 双指缩放 · 双击空白复位</div></div>`;
}
function rowTree(o, lvl, key, badge) {
  const isLeaf = !!o.id;
  const isOpen = open.has(key);
  const arrow = badge ? `<button class="tw" data-toggle="${esc(key)}">${isOpen ? '⌄' : '›'}</button>` : '<span class="tw">•</span>';
  return `<div class="mm-trow lv${lvl} ${hitId && o.id === hitId ? 'hit' : ''}">
    ${arrow}
    <button class="nm" data-focus="${esc(JSON.stringify(o.next))}">${esc(o.label)}${badge ? `<span class="cnt">${esc(badge)}</span>` : ''}</button>
    ${isLeaf ? `<button class="mm-detail" data-detail="${esc(o.id)}">详情↗</button>` : ''}
    ${isLeaf ? `<button class="mm-edit" data-edit="${esc(o.id)}" title="改归类">✎</button>` : ''}</div>`;
}
function treeHtml() {
  const { rootLabel, children, lvl } = levelData();
  let h = `<div class="mm-treebox"><div class="mm-trow lv0"><span class="tw">◈</span>
    <div class="nm">${esc(rootLabel)}</div></div>`;
  if (!children.length) h += '<div class="mm-nodata">这一层没有子条目了。点面包屑「上一级」退回，或点「详情↗」看内容。</div>';
  children.forEach(c => {
    const key = lvl === 0 ? 'big:' + c.next[0]
      : lvl === 1 ? BIG(c.next[0], c.next[1]) : 'leaf:' + (c.id || '');
    const badge = lvl === 0 ? `${c.total} 条 · ${c.subCount} 小节`
      : lvl === 1 ? `${c.total} 条` : '';
    h += rowTree(c, lvl === 0 ? 0 : lvl === 1 ? 1 : 2, key, badge);
    if (!open.has(key) || !c.kids.length) return;
    c.kids.forEach(k2 => {
      /* 总览下：小节行再展开到知识点，保持「大章 → 小节 → 知识点」三级 */
      const grand = lvl === 0
        ? nodesIn(c.next[0], k2.next[1]).filter(boardOk).map(n => ({ label:n.twig,
            next:[c.next[0], k2.next[1], n.id], id:n.id,
            kind:isTemplateNode(n) ? 'tpl' : 'kn', fresh:n.origin === 'added' }))
        : [];
      const k2key = lvl === 0 ? BIG(c.next[0], k2.next[1]) : 'leaf:' + (k2.id || '');
      h += rowTree(k2, lvl === 0 ? 1 : 2, k2key, lvl === 0 ? `${grand.length} 条` : '');
      if (open.has(k2key) && grand.length) grand.forEach(g3 =>
        h += rowTree(g3, 2, 'leaf:' + g3.id, ''));
    });
  });
  return h + '</div>';
}
function outlineHtml() {
  const { rootLabel, children } = levelData();
  let h = `<div class="mm-outline"><div class="ol-root">${esc(rootLabel)}</div>`;
  if (!children.length) h += '<div class="mm-nodata">这一层没有子条目了，点「上一级」退回。</div>';
  children.forEach((c, i) => {
    h += `<div class="ol-l1 ${hitId && c.id === hitId ? 'hit' : ''}">
      <button data-focus="${esc(JSON.stringify(c.next))}"><span class="ol-n">${String(i + 1).padStart(2, '0')}</span>${esc(c.label)}</button>
      <span class="ol-c">${c.total ? c.total + ' 条' : ''}</span>
      ${c.id ? `<button class="mm-detail" data-detail="${esc(c.id)}">详情↗</button>` : ''}</div>`;
    c.kids.slice(0, 8).forEach(k2 =>
      h += `<div class="ol-l2 ${hitId && k2.id === hitId ? 'hit' : ''}">
        <button data-focus="${esc(JSON.stringify(k2.next))}">${esc(k2.label)}</button>
        ${k2.id ? `<button class="mm-detail" data-detail="${esc(k2.id)}">详情↗</button>` : ''}</div>`);
    if (c.kids.length > 8) h += `<div class="ol-l2 ol-more" data-focus="${esc(JSON.stringify(c.next))}">⋯ 还有 ${c.kids.length - 8} 条 · 点上面聚焦看全部</div>`;
  });
  return h + '</div>';
}
function searchHtml() {
  if (!q.trim()) return '';
  const s = q.trim().toLowerCase();
  const hits = pool().filter(n => (n.twig + ' ' + n.big + ' ' + n.small + ' ' + tagsOf(n).join(' ')).toLowerCase().includes(s));
  return `<div class="mm-searchres"><div class="tiny">导图内搜到 ${hits.length} 条 · 点条目定位</div>
    ${hits.slice(0, 40).map(n => `<button class="sr" data-focus="${esc(JSON.stringify([n.big, n.small, n.id]))}">
      <span>${esc(n.twig)}</span><small>${esc(n.small)}</small></button>`).join('')}
    ${hits.length ? '' : '<div class="mm-nodata">没找到，换个词试试。</div>'}</div>`;
}

/* ---------- 页面 ---------- */
export function render() {
  const st = siteInfo(), g = brainData(), labels = crumbLabels();
  let h = `<div class="mm-top">
    <div class="mm-seg" id="mmSeg">${MODES.map(m =>
      `<button class="${mode === m ? 'on' : ''}" data-mode="${m}">${MODE_LABEL[m]}</button>`).join('')}</div>
    <div class="search mm-search"><span>⌕</span><input id="mmQ" placeholder="导图内找…" value="${esc(q)}">
      ${q ? '<button class="clr" id="mmQClr">×</button>' : ''}</div></div>`;
  h += crumbBar();
  const ld = levelData();
  const unit = ld.lvl === 0 ? '大章' : ld.lvl === 1 ? '小节' : '条';
  h += `<div class="mm-statline">全站 <b>${st.nodes}</b> 条 · <b>${st.bigs}</b> 大章 · <b>${st.smalls}</b> 小节 · <b>${st.templates}</b> 模板
    ｜ 当前「${esc(labels[labels.length - 1])}」<b>${ld.children.length}</b> ${unit}${board !== 'all' ? ' · 已筛选' : ''}
    ｜ <b>${g.count}</b> 条资料</div>`;
  if (hitId) h += `<div class="hint mm-hitmsg" style="margin-top:8px"><span>◎</span><div>已定位并高亮 <b>${esc((nodeById(hitId) || {}).twig || '')}</b> ·
    <a href="mindmap.html">清掉定位</a></div></div>`;
  if (msg) h += `<div class="hint" style="margin-top:8px"><span>✓</span><div>${esc(msg)}</div></div>`;
  h += `<div class="mm-stage" id="mmStage">${searchHtml()}${
    mode === 'brain' ? brainHtml(g) : mode === 'outline' ? outlineHtml() : treeHtml()}</div>`;
  h += `<div class="mm-footnote">同一份数据 · 点节点聚焦看子结构，「详情↗」才跳知识点；面包屑 / ‹ / 系统返回逐级退。
    展开、收起、缩放只是视图状态，不写回资料。导出在「⋯」里。</div>`;
  $('#page').innerHTML = h;
  bind(g);
  requestAnimationFrame(res);
}

function bind(g) {
  $$('[data-mode]').forEach(b => b.onclick = () => {
    if (b.dataset.mode === mode) return;
    mode = b.dataset.mode; localStorage.setItem(VIEW_KEY, mode); render();
  });
  $$('[data-crumb]').forEach(b => b.onclick = () => go(path.slice(0, Number(b.dataset.crumb))));
  $$('[data-jump]').forEach(b => b.onclick = () => { try { go(JSON.parse(b.dataset.jump)); } catch (e) {} });
  $('#mmUp').onclick = () => {
    if (!path.length) { toast('已经在最顶层了'); return; }
    history.back();                                  // 和系统返回键同一条回退链
  };
  $('#mmFilter').onclick = openFilter;
  $('#mmMore').onclick = () => openTools(g);
  const qi = $('#mmQ');
  if (qi) qi.oninput = e => {
    const p = e.target.selectionStart; q = e.target.value; render();
    const n = $('#mmQ'); if (n) { n.focus(); try { n.setSelectionRange(p, p); } catch (x) {} }
  };
  const qc = $('#mmQClr'); if (qc) qc.onclick = () => { q = ''; render(); };

  /* 单击节点 = 聚焦；「详情↗」才跳详情；✎ 改归类。
     SVG 里的节点由脑图手势统一处理，这里只绑 HTML 节点，避免一次点击走两遍。 */
  const htmlOnly = el => !(typeof SVGElement !== 'undefined' && el instanceof SVGElement);
  $$('[data-focus]').filter(htmlOnly).forEach(el => el.onclick = e => {
    e.stopPropagation();
    try {
      const next = JSON.parse(el.dataset.focus);
      if (next && next.join('§') !== path.join('§')) go(next);
    } catch (x) {}
  });
  $$('[data-detail]').filter(htmlOnly).forEach(el => el.onclick = e => {
    e.stopPropagation(); location.href = detailUrl(el.dataset.detail);
  });
  $$('[data-edit]').filter(htmlOnly).forEach(el => el.onclick = e => {
    e.stopPropagation(); hideSheet();
    openEditor(el.dataset.edit, () => { msg = '已改这条：知识库目录树和导图都同步了。'; render(); });
  });
  $$('[data-toggle]').filter(htmlOnly).forEach(b => b.onclick = e => {
    e.stopPropagation();
    const key = b.dataset.toggle;
    open.has(key) ? open.delete(key) : open.add(key);
    render();
  });

  if (mode === 'brain') bindBrain(g);
  /* 定位高亮滚到可见 */
  const hit = $('.mm-stage .hit');
  if (hit) setTimeout(() => { try { hit.scrollIntoView({ block:'center', behavior:'smooth' }); } catch (e) {} }, 130);
}

/* ---------- 脑图手势：拖 / 双指缩放 / 双击复位 / 点节点 ---------- */
function bindBrain(g) {
  const cv = $('#mmCanvas'), svg = $('#mmSvg'), pan = $('#mmPan');
  if (!cv || !pan) return;
  const paint = () => pan.setAttribute('transform', `translate(${tx},${ty}) scale(${k})`);
  /* viewBox 从 -450 起、宽 900，坐标系 x=0 正好在 svg 的一半处；
     把画布滚到那儿，中心主题才真正在手机竖屏中间，而不是被裁到屏幕外。 */
  const centerView = () => {
    cv.scrollLeft = g.W / 2 - cv.clientWidth / 2;
    cv.scrollTop = Math.max(0, -g.minY - cv.clientHeight / 2);
  };
  const resetView = quiet => {
    tx = 0; ty = 0; k = DEFAULT_K; paint(); centerView();
    if (!quiet) toast('已回中心');
  };
  window.__mmReset = resetView;
  window.__mmCenter = centerView;
  requestAnimationFrame(centerView);
  window.__mmZoom = d => { k = clampNum(Math.round((k + d) * 100) / 100, .4, 2.4); paint(); };
  window.__mmScale = () => k;

  cv.addEventListener('wheel', e => { if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault(); window.__mmZoom(e.deltaY < 0 ? .1 : -.1); }, { passive:false });
  cv.addEventListener('dblclick', e => { if (e.target.closest('[data-focus],[data-detail]')) return;
    e.preventDefault(); resetView(false); });

  let sx = 0, sy = 0, px = 0, py = 0, down = false, moved = false;
  const act = t => {
    const d = t && t.closest('[data-detail]');
    if (d) { location.href = detailUrl(d.dataset.detail); return; }
    const f = t && t.closest('[data-focus]');
    if (f) { try {
      const next = JSON.parse(f.dataset.focus);
      if (next && next.join('§') !== path.join('§')) go(next);
    } catch (x) {} }
  };
  svg.addEventListener('pointerdown', e => {
    down = true; moved = false; sx = e.clientX; sy = e.clientY; px = tx; py = ty;
  });
  cv.addEventListener('pointermove', e => {
    if (!down) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved && Math.hypot(dx, dy) < 7) return;
    moved = true; tx = px + dx; ty = py + dy; paint();
  });
  cv.addEventListener('pointerup', () => { down = false; });
  cv.addEventListener('pointercancel', () => { down = false; });
  /* 单击走 click 委托：鼠标 / 触屏都有效；拖动过就跳过，不误跳详情 */
  svg.addEventListener('click', e => {
    if (moved) { moved = false; return; }
    act(e.target);
  });

  let pd = 0, pk = k;
  const dist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  cv.addEventListener('touchstart', e => {
    if (e.touches.length === 2) { pd = dist(e.touches); pk = k; e.preventDefault(); }
  }, { passive:false });
  cv.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && pd) {
      k = clampNum(Math.round(pk * dist(e.touches) / pd * 100) / 100, .4, 2.4);
      paint(); e.preventDefault();
    }
  }, { passive:false });
  cv.addEventListener('touchend', e => { if (e.touches.length < 2) pd = 0; });
}

/* ---------- 「筛选」小面板 ---------- */
function openFilter() {
  const cur = { all:'全部资料', knowledge:'知识点', template:'题型模板' }[board];
  showSheet('筛选 · 当前 ' + cur, `<div class="picklist">${[
    ['all','全部资料','261 条，不筛选'],['knowledge','知识点','只看知识点'],
    ['template','题型模板','只看模板栏']
  ].map(([v, t, d]) => `<button class="pick ${board === v ? 'on' : ''}" data-pick="${v}">
    <span class="t">${t}</span><span class="d">${d}</span></button>`).join('')}</div>
    <div class="edithint" style="margin-top:10px">筛选只改当前视图，不重置层级、不丢展开状态。</div>`,
    `<button class="btn block sm ghost" id="pkClose">关闭</button>`);
  $$('[data-pick]').forEach(b => b.onclick = () => {
    board = b.dataset.pick; hideSheet(); render();
    toast('已筛选：' + ({ all:'全部资料', knowledge:'知识点', template:'题型模板' }[board]));
  });
  $('#pkClose').onclick = hideSheet;
}

/* ---------- 「⋯」工具面板：缩放 / 展开 / 回中心 / 导出 ---------- */
function openTools(g) {
  const leaf = path.length === 3 ? nodeById(path[2]) : null;
  const body = `
    <div class="toolgrp"><div class="tl">视图缩放（脑图）</div>
      <div class="toolbtns">
        <button class="btn sm" data-tool="zoomOut">－ 缩小</button>
        <button class="btn sm" data-tool="zoomIn">＋ 放大</button>
        <button class="btn sm" data-tool="reset">复位 100%</button>
        <button class="btn sm" data-tool="center">◎ 一键回中心</button></div>
      <div class="edithint">脑图里也可以单指拖、双指缩放、双击空白复位。</div></div>
    <div class="toolgrp"><div class="tl">层级展开（树 / 大纲）</div>
      <div class="toolbtns">
        <button class="btn sm" data-tool="openAll">全部展开</button>
        <button class="btn sm" data-tool="closeAll">收起到大章</button>
        <button class="btn sm" data-tool="root">回到全部</button></div></div>
    <div class="toolgrp"><div class="tl">导出这张导图 · 复用导出中心</div>
      <div class="toolbtns">
        <button class="btn sm" data-mexp="mmSvg">↧ SVG 矢量</button>
        <button class="btn sm" data-mexp="mmPng">▣ PNG 图片</button>
        <button class="btn sm" data-mexp="mmMd">☰ Markdown 大纲</button></div></div>
    <div class="toolgrp"><div class="tl">资料</div>
      <div class="toolbtns">
        <a class="btn sm" href="content.html">＋ 加一条（导图同步长叶子）</a>
        <a class="btn sm" href="export.html">↥ 导出中心</a>
        ${leaf ? `<button class="btn sm" data-tool="edit">✎ 编辑「${esc(cut(leaf.twig, 10))}」</button>` : ''}</div></div>
    <details class="mm-help"><summary>这张图怎么用 ›</summary>
      <div class="edithint" style="margin-top:8px">知识库和导图是同一份资料：知识库改标题 / 归类 / 加一条，导图立刻同步。
      点节点聚焦看子结构，「详情↗」才跳详情；面包屑 / ‹ / 系统返回逐级退，展开和滚动位置都保留。
      收起 / 展开 / 高亮 / 缩放只算视图状态，不写回资料，也不产生任何学习状态。</div></details>`;
  showSheet('⋯ 导图工具', body, `<button class="btn block sm ghost" id="tkClose">关闭</button>`);
  $('#tkClose').onclick = hideSheet;
  $$('[data-tool]').forEach(b => b.onclick = () => {
    const t = b.dataset.tool;
    if (t === 'zoomIn') { if (mode !== 'brain') { toast('切到「脑图」再缩放'); return; } window.__mmZoom && window.__mmZoom(.2); }
    if (t === 'zoomOut') { if (mode !== 'brain') { toast('切到「脑图」再缩放'); return; } window.__mmZoom && window.__mmZoom(-.2); }
    if (t === 'reset' || t === 'center') { if (mode !== 'brain') { toast('切到「脑图」再回中心'); return; } window.__mmReset && window.__mmReset(false); }
    if (t === 'openAll') { mode = 'tree'; localStorage.setItem(VIEW_KEY, mode);
      open = new Set([...bigs().map(x => 'big:' + x), ...smalls().map(s => BIG(s[0], s[1]))]); hideSheet(); render(); return; }
    if (t === 'closeAll') { open = new Set(); hideSheet(); render(); return; }
    if (t === 'root') { hideSheet(); go([]); return; }
    if (t === 'edit' && leaf) { hideSheet(); openEditor(leaf.id, () => { msg = '已改这条：知识库和导图都同步了。'; render(); }); return; }
  });
  $$('[data-mexp]').forEach(b => b.onclick = async () => {
    const f = getFormat(b.dataset.mexp); if (!f) return;
    try {
      const blob = await runExport(f, [], exportMeta());
      const label = path.length ? crumbLabels().slice(1).join('_').replace(/[\\/:*?"<>|]/g, '') : '总览';
      download(blob, '数研_导图_' + label + '_' + today() + '.' + f.ext, f.mime);
      toast('已导出 ' + f.label);
    } catch (e) { toast(e.message || '这张图导出失败'); }
  });
}

/* 回到这个标签页时重画（只重绘，不写资料） */
let syncing = false;
function resync() { if (syncing || document.hidden) return; syncing = true;
  try { render(); } finally { syncing = false; } }
window.addEventListener('focus', resync);
document.addEventListener('visibilitychange', () => { if (!document.hidden) resync(); });

mount('mindmap', { title:'思维导图',
  hint:'三种视图共用一份数据和一条层级路径：点节点聚焦看子结构，「详情↗」才跳详情；面包屑 / ‹ / 系统返回逐级退。',
  start:'顶部切「脑图 / 树 / 大纲」→ 点层级看子结构 → 用 ‹ 逐级退回' });
render();
