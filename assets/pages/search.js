import { mount } from '../shell.js';
import { $, $$, esc, allNodes, searchNodes, isTemplateNode, tagsOf,
  detailUrl, searchBox, bindSearch } from '../core.js';
import { plainSummary } from '../md.js';

const qs = new URLSearchParams(location.search);
let q = qs.get('q') || '';
let board = ['all','knowledge','template'].includes(qs.get('board')) ? qs.get('board') : 'all';
function hi(text, s) {
  if (!s) return esc(text);
  const t = String(text), i = t.toLowerCase().indexOf(s.toLowerCase());
  if (i < 0) return esc(t);
  return esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + s.length)) + '</mark>' + esc(t.slice(i + s.length));
}
export function render() {
  const s = q.trim();
  let res = s ? searchNodes(q, board) : [];
  let h = `<div class="hint" style="margin-top:12px"><span>⌕</span><div>
    搜<b>标题、正文、笔记原文、标签、章节、来源</b>。输入就出结果；点条目看详情，
    点「◇ 在导图中定位」会跳到导图并把那个节点高亮出来。</div></div>`;
  h += searchBox('搜公式、定义、例题、标签…', q);
  h += `<div class="chips" style="margin-top:10px">${[['all','全部'],['knowledge','知识点'],['template','模板']].map(([v, l]) =>
    `<button class="chip ${board === v ? 'on' : ''}" data-board="${v}">${l}</button>`).join('')}</div>`;
  if (!s) {
    const hot = ['极限','反函数','导数','积分','对数','不等式','行列式','概率'];
    h += `<div class="sec-h"><h2>试试这些词</h2></div><div class="tagcloud">${hot.map(x =>
      `<a href="search.html?q=${encodeURIComponent(x)}">${esc(x)}</a>`).join('')}</div>`;
    h += `<div class="empty" style="margin-top:18px"><div class="orb">⌕</div><h3>还没输入关键词</h3>
      <p>全站 ${allNodes().length} 条资料都能搜；也可以回知识库按章节慢慢翻。</p>
      <div class="acts"><a class="btn ghost sm" href="index.html">按章节翻</a>
        <a class="btn ghost sm" href="tags.html">看标签</a></div></div>`;
  } else {
    h += `<div class="sec-h"><h2>搜「${esc(s)}」</h2><span class="sub">${res.length} 条结果</span></div>`;
    if (!res.length) {
      h += `<div class="empty"><div class="orb">⌕</div><h3>没找到「${esc(s)}」</h3>
        <p>换个短一点的词，或切到另一个板块；也可以把这条补进资料库。</p>
        <div class="acts"><a class="btn pri sm" href="content.html">＋ 加内容</a>
          <a class="btn ghost sm" href="index.html">回知识库</a></div></div>`;
    } else {
      h += '<div class="card">' + res.slice(0, 150).map(n => {
        const body = plainSummary(n.body || n.orig || n.flow || '', 96);
        return `<div class="res-wrap">
          <a class="item" href="${detailUrl(n.id)}">
            <span class="lv ${n.lv === '★★★' ? 'lv3' : 'lv2'}" style="margin-top:7px"></span>
            <div class="body"><div class="t">${hi(n.twig, s)}</div>
              <div class="p">${hi(n.big, s)} / ${hi(n.small, s)}${isTemplateNode(n) ? ' · 模板' : ''}</div>
              ${body ? `<div class="snippet">${hi(body, s)}</div>` : ''}
              ${tagsOf(n).length ? `<div class="tagline">${tagsOf(n).slice(0, 3).map(t => `<span class="tag">#${esc(t)}</span>`).join('')}</div>` : ''}
            </div><span class="go">›</span></a>
          <a class="loc" href="mindmap.html?focus=${encodeURIComponent(n.id)}">◇ 在导图中定位并高亮 ›</a>
        </div>`;
      }).join('') + '</div>';
      if (res.length > 150) h += `<div class="tiny" style="margin-top:8px">只显示前 150 条，换个更准的词。</div>`;
    }
  }
  $('#page').innerHTML = h;
  bindSearch(v => { q = v; history.replaceState(null, '', 'search.html?q=' + encodeURIComponent(v)); render(); });
  $$('[data-board]').forEach(b => b.onclick = () => { board = b.dataset.board; render(); });
  const c = $('#qClr'); if (c) c.onclick = () => { q = ''; render(); };
  if (s) { const i = $('#qInput'); if (i) { i.focus(); try { i.setSelectionRange(s.length, s.length); } catch (x) {} } }
}
mount('search', { title:'全文搜索',
  hint:'这页搜全站：标题、正文、笔记原文、标签、章节都能搜到；输入即出结果。',
  start:'在框里输关键词 → 点结果看详情' });
render();
