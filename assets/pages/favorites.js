import { mount } from '../shell.js';
import { $, $$, esc, allNodes, nodeById, favIds, recentIds, toggleFav,
  clearRecent, detailUrl, toast } from '../core.js';

export function render() {
  const fav = favIds().map(id => nodeById(id)).filter(Boolean);
  const rec = recentIds().map(id => nodeById(id)).filter(Boolean);
  let h = `<div class="hint" style="margin-top:12px"><span>★</span><div>
    <b>收藏和最近浏览只是本机书签</b>，方便你回头找；本站不记录任何学习状态。
    换设备用「设置 → 导出全量备份 / 导入全量备份」一起搬。</div></div>`;

  h += `<div class="sec-h"><h2>收藏</h2><span class="sub">${fav.length} 条</span></div>`;
  if (!fav.length) {
    h += `<div class="empty"><div class="orb">☆</div><h3>还没收藏</h3>
      <p>在知识点详情页点「☆ 收藏」，以后从这里一点就到。</p>
      <div class="acts"><a class="btn pri sm" href="index.html">去知识库</a></div></div>`;
  } else {
    h += '<div class="card">' + fav.map(n => `<div class="item" style="align-items:center">
      <span class="favstar">★</span>
      <a class="body" style="color:var(--tx)" href="${detailUrl(n.id)}">
        <div class="t">${esc(n.twig)}</div><div class="p">${esc(n.big)} / ${esc(n.small)}</div></a>
      <button class="btn sm ghost" data-unfav="${esc(n.id)}">取消</button></div>`).join('') + '</div>';
  }

  h += `<div class="sec-h"><h2>最近浏览</h2><span class="sub">${rec.length} 条 · <button class="btn sm ghost" id="clrRecent" ${rec.length ? '' : 'disabled'}>清空</button></span></div>`;
  if (!rec.length) {
    h += `<div class="empty"><div class="orb">◷</div><h3>还没有浏览记录</h3>
      <p>打开任意知识点详情，这里会记下最近看过的 30 条，方便接着看。</p>
      <div class="acts"><a class="btn ghost sm" href="mindmap.html">去看导图</a></div></div>`;
  } else {
    h += '<div class="card">' + rec.map((n, i) => `<a class="item" href="${detailUrl(n.id)}">
      <span class="tag src" style="margin-top:6px">${i + 1}</span>
      <div class="body"><div class="t">${esc(n.twig)}</div>
        <div class="p">${esc(n.big)} / ${esc(n.small)}</div></div><span class="go">›</span></a>`).join('') + '</div>';
  }
  $('#page').innerHTML = h;
  $$('[data-unfav]').forEach(b => b.onclick = () => {
    toggleFav(b.dataset.unfav); render(); toast('已取消收藏');
  });
  const c = $('#clrRecent'); if (c) c.onclick = () => { clearRecent(); render(); toast('最近浏览已清空'); };
}
mount('favorites', { title:'收藏与最近',
  hint:'这页放你收藏的条目和最近看过的页面，都是本机书签，不记录任何学习状态。',
  start:'点条目直接看；想取消收藏点右边「取消」' });
render();
