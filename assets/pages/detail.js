import { mount, setTitle } from '../shell.js';
import { $, esc, nodeById, nodesIn, tagsOf, imagesOf, isTemplateNode,
  detailUrl, isFav, toggleFav, pushRecent, relatedOf, backlinksOf, wikiNames,
  contentOf, toast } from '../core.js';
import { mathBlock } from '../math.js';
import { mdHtml } from '../md.js';
import { openEditor } from '../editor.js';

const qs = new URLSearchParams(location.search);
const id = qs.get('id');

export function render() {
  const n = nodeById(id);
  if (!n) {
    $('#page').innerHTML = `<div class="sec"><div class="empty"><div class="orb">◇</div>
      <h3>找不到这条内容</h3><p>它可能已被移除，或链接里的 id 不对。</p>
      <div class="acts"><a class="btn pri sm" href="index.html">回知识库</a>
        <a class="btn ghost sm" href="search.html">去搜索</a></div></div></div>`;
    return;
  }
  pushRecent(id);
  setTitle(n.twig.length > 14 ? n.twig.slice(0, 14) + '…' : n.twig);
  const sibs = nodesIn(n.big, n.small);
  const at = sibs.findIndex(x => x.id === id);
  const prev = at > 0 ? sibs[at - 1] : null, next = at >= 0 ? sibs[at + 1] : null;

  let h = `<div class="crumb"><a href="index.html">知识库</a><span class="sep">›</span>
    <a href="index.html?big=${encodeURIComponent(n.big)}">${esc(n.big)}</a><span class="sep">›</span>
    <a href="mindmap.html?view=${encodeURIComponent(n.big)}">${esc(n.small)}</a></div>`;

  h += `<div class="card detailhead" style="margin-top:10px">
    <h2 class="math">${esc(n.twig)}</h2>
    <div class="meta"><span class="tag ${n.lv === '★★★' ? 't3' : n.lv === '★★' ? 't2' : 't1'}">${esc(n.lv)}</span>
      <span class="tag ${isTemplateNode(n) ? 'acc' : 'pri'}">${isTemplateNode(n) ? '题型模板' : '知识点'}</span>
      <span class="tag src">${esc(n.type)}</span>
      ${n.src ? `<span class="tag src">${esc(n.src)}${n.page && n.page !== '—' ? ' p' + esc(n.page) : ''}</span>` : ''}
      ${n.origin === 'added' ? '<span class="tag pri">我加的</span>' : ''}</div>
    <div class="detailacts">
      <button class="btn sm ${isFav(id) ? 'on' : ''}" id="favBtn">${isFav(id) ? '★ 已收藏' : '☆ 收藏'}</button>
      <button class="btn sm pri" id="editBtn">✎ 编辑这条</button>
      <a class="btn sm" href="mindmap.html?view=${encodeURIComponent(n.big)}">◇ 看导图</a></div></div>`;

  if (n.body && n.body.trim()) {
    h += `<div class="sec"><div class="sec-h"><h2>正文</h2><span class="sub">Markdown · 可点 [[双向链接]]</span></div>
      <div class="card pad md">${mdHtml(n.body)}</div></div>`;
  }
  if (n.orig && n.orig.trim()) {
    h += `<div class="sec"><div class="sec-h"><h2>笔记原文</h2><span class="sub">手写原样 · 公式已排版</span></div>
      <div class="card pad md">${mathBlock(n.orig)}</div></div>`;
  }
  if (n.flow && n.flow.trim()) {
    h += `<div class="sec"><div class="sec-h"><h2>流程 / 答题模板</h2><span class="sub">照着走</span></div>
      <div class="card pad md">${mathBlock(n.flow)}</div></div>`;
  }
  if (n.plain && n.plain.trim()) {
    h += `<div class="sec"><div class="card pad"><details><summary style="font-weight:700;font-size:13px;cursor:pointer">零基础白话（看不懂原文再点）</summary>
      <div class="md" style="margin-top:10px">${mathBlock(n.plain)}</div></details></div></div>`;
  }
  if (n.syl && n.syl.trim()) {
    h += `<div class="sec"><div class="sec-h"><h2>对应考纲</h2></div><div class="card pad md">${mathBlock(n.syl)}</div></div>`;
  }
  const imgs = imagesOf(n);
  if (imgs.length) {
    h += `<div class="sec"><div class="sec-h"><h2>图片附件</h2><span class="sub">${imgs.length} 张</span></div>
      <div class="card pad"><div class="attachgrid">${imgs.map((s, i) =>
        `<div><a href="${s}" target="_blank" rel="noopener"><img src="${s}" alt="附件 ${i + 1}"></a></div>`).join('')}</div></div></div>`;
  }

  /* 标签 */
  h += `<div class="sec"><div class="sec-h"><h2>标签</h2>
    <span class="sub"><a href="tags.html">全部标签 →</a></span></div>
    <div class="card pad">${tagsOf(n).length
      ? `<div class="tagline">${tagsOf(n).map(t => `<a class="tag pri" href="tags.html?tag=${encodeURIComponent(t)}">#${esc(t)}</a>`).join('')}</div>`
      : '<div class="tiny">还没标签。点上面「✎ 编辑这条」加几个，方便按主题串起来。</div>'}</div></div>`;

  /* 相关 / 双向链接 */
  const rel = relatedOf(id, 8), back = backlinksOf(id), wiki = wikiNames(contentOf(n));
  h += `<div class="sec"><div class="sec-h"><h2>相关知识点</h2><span class="sub">同小节 / 同标签 / 双向链接</span></div>
    <div class="relgrid">${rel.length ? rel.map(x =>
      `<a class="relcard" href="${detailUrl(x.id)}"><div class="t">${esc(x.twig)}</div>
        <div class="p">${esc(x.small)}${isTemplateNode(x) ? ' · 模板' : ''}</div></a>`).join('')
      : '<div class="tiny">暂时没有相关条目。在正文里写 [[另一个知识点]] 就能串起来。</div>'}</div></div>`;
  if (back.length || wiki.length) {
    h += `<div class="sec"><div class="sec-h"><h2>双向链接</h2></div><div class="card pad">
      ${wiki.length ? `<div class="tiny">这条指向：${wiki.map(w => `<span class="tag pri">[[${esc(w)}]]</span>`).join(' ')}</div>` : ''}
      ${back.length ? `<div class="tiny" style="margin-top:8px">被这些条目链接到：<br>${back.map(x =>
        `<a href="${detailUrl(x.id)}">${esc(x.twig)}</a>`).join(' · ')}</div>`
        : '<div class="tiny" style="margin-top:8px">还没有别的条目链接到这条。</div>'}
      <div class="tiny" style="margin-top:8px">写法：在正文里输入 <code>[[知识点名称]]</code>，保存后自动变成可点链接。</div></div></div>`;
  }

  /* 相邻条目 */
  if (prev || next) {
    h += `<div class="sec"><div class="sec-h"><h2>同一小节</h2></div><div class="card">
      ${prev ? `<a class="item" href="${detailUrl(prev.id)}"><span class="go">‹</span>
        <div class="body"><div class="t">${esc(prev.twig)}</div><div class="p">上一条</div></div></a>` : ''}
      ${next ? `<a class="item" href="${detailUrl(next.id)}"><div class="body">
        <div class="t">${esc(next.twig)}</div><div class="p">下一条</div></div><span class="go">›</span></a>` : ''}
    </div></div>`;
  }

  h += `<div class="todayfoot" style="text-align:left;line-height:1.9;margin-top:18px">
    这页纯查看：不记录任何学习状态。「收藏 / 最近浏览」只是本机书签，方便你回头找；
    在别台设备用「设置 → 导出全量备份 / 导入全量备份」搬过去。<br>
    改标题、正文或归类点「✎ 编辑这条」：知识库目录树和思维导图会一起变。</div>`;
  $('#page').innerHTML = h;
  bind(n);
}
function bind(n) {
  $('#favBtn').onclick = () => { const on = toggleFav(id); render(); toast(on ? '已收藏，去「收藏」页能找到' : '已取消收藏'); };
  $('#editBtn').onclick = () => openEditor(id, () => {
    if (!nodeById(id)) location.href = 'index.html';
    else render();
  });
}

mount('detail', { title:'知识点详情', back:'index.html',
  hint:'这页看一条知识点的原文、正文、图片、标签和相关条目；纯查看，不记录任何学习状态。',
  start:'往下翻看内容；想改标题或归类点「✎ 编辑这条」，两边会同步' });
render();
