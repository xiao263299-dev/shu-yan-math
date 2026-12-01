import { mount } from '../shell.js';
import { $, esc, allTags, nodesByTag, detailUrl, rowHtml } from '../core.js';

const qs = new URLSearchParams(location.search);
const cur = qs.get('tag') || '';
export function render() {
  const tags = allTags();
  let h = `<div class="hint" style="margin-top:12px"><span>#</span><div>
    标签把不同章节的知识点串起来。点标签看对应条目；想加标签，去详情页点「✎ 编辑这条」。</div></div>`;
  if (!tags.length) {
    h += `<div class="empty"><div class="orb">#</div><h3>还没有标签</h3>
      <p>内置 261 条笔记保持原样，没硬塞标签；你可以给常看的条目加几个。</p>
      <div class="acts"><a class="btn pri sm" href="index.html">去知识库挑一条</a>
        <a class="btn ghost sm" href="content.html">＋ 加内容时顺手打标签</a></div></div>`;
  } else {
    h += `<div class="sec-h"><h2>全部标签</h2><span class="sub">${tags.length} 个</span></div>
      <div class="tagcloud">${tags.map(([t, n]) =>
        `<a class="${cur === t ? 'on' : ''}" href="tags.html?tag=${encodeURIComponent(t)}" style="${cur === t ? 'background:var(--pri);color:#fff' : ''}">#${esc(t)}<span class="n">${n}</span></a>`).join('')}</div>`;
    if (cur) {
      const arr = nodesByTag(cur);
      h += `<div class="sec-h"><h2>#${esc(cur)}</h2><span class="sub">${arr.length} 条 · <a href="tags.html">看全部标签</a></span></div>`;
      h += `<div class="card">${arr.length ? arr.map(n => rowHtml(n)).join('')
        : '<div class="mm-nodata">这个标签下暂时没有条目。</div>'}</div>`;
    } else {
      h += `<div class="tiny" style="margin-top:12px">点上面任意一个标签，看挂在这个标签下的知识点。</div>`;
    }
  }
  $('#page').innerHTML = h;
}
mount('tags', { title:'标签',
  hint:'这页按标签串知识点：点标签看条目，去详情页「✎ 编辑这条」可以加标签。',
  start:'点一个标签；或回知识库挑条目加标签' });
render();
