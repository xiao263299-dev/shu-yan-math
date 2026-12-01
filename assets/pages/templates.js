import { mount } from '../shell.js';
import { $, $$, esc, allNodes, bigs, smalls, isTemplateNode, tagsOf,
  detailUrl, searchBox, bindSearch } from '../core.js';
import { plainSummary } from '../md.js';

let q = '', openBig = null;
export function render() {
  let pool = allNodes().filter(isTemplateNode);
  if (q.trim()) {
    const s = q.trim().toLowerCase();
    pool = pool.filter(n => (n.twig + ' ' + n.small + ' ' + n.big + ' ' + (n.body || '') +
      ' ' + (n.orig || '') + ' ' + (n.flow || '')).toLowerCase().includes(s));
  }
  let h = `<div class="kb-top" style="margin-top:12px">
    <a class="btn pri" href="content.html?board=template">＋ 加一条模板</a>
    <a class="btn" href="export.html?scope=templates">↥ 导出模板</a></div>`;
  h += `<div class="mm-stat" style="margin-top:10px"><span>模板 <b>${allNodes().filter(isTemplateNode).length}</b> 条</span>
    <span>独立一栏 · 纯查看</span></div>`;
  h += `<div class="hint"><span>⌘</span><div><b>答题模板 / 大题模板单独放这儿。</b>
    主要是看：看书上也行，站里翻着方便；也可以随手加。它和知识点用的是同一份资料，
    在知识库里改归类，这里和导图都会同步。</div></div>`;
  h += searchBox('搜例题、大题、解题套路…', q);
  h += `<div class="sec-h"><h2>${q ? '搜索结果' : '按章节'}</h2><span class="sub">${pool.length} 条</span></div>`;
  if (!pool.length) {
    h += `<div class="empty"><div class="orb">⌘</div><h3>这里还没有模板</h3>
      <p>换个关键词，或去「加内容」写一条大题模板。</p>
      <div class="acts"><a class="btn pri sm" href="content.html?board=template">＋ 加一条模板</a></div></div>`;
  } else if (q) {
    h += '<div class="card">' + pool.slice(0, 120).map(row).join('') + '</div>';
  } else {
    bigs().forEach(big => {
      const ns = pool.filter(n => n.big === big); if (!ns.length) return;
      const open = openBig === big;
      h += `<div class="card biggrp ${open ? 'open' : ''}" style="margin-top:10px">
        <button class="bighead" data-bigtpl="${esc(big)}"><span class="arw">›</span>
          <span>${esc(big)}</span><span class="cnt">${ns.length} 条</span></button><div class="inner">`;
      if (open) smalls(big).filter(s => s[0] === big).map(s => s[1]).forEach(sm => {
        const arr = ns.filter(n => n.small === sm); if (!arr.length) return;
        h += `<div class="smallhead">${esc(sm)}</div>`;
        arr.forEach(n => h += row(n));
      });
      h += '</div></div>';
    });
  }
  $('#page').innerHTML = h;
  bindSearch(v => { q = v; render(); });
  $$('[data-bigtpl]').forEach(b => b.onclick = () => { openBig = openBig === b.dataset.bigtpl ? null : b.dataset.bigtpl; render(); });
  const c = $('#qClr'); if (c) c.onclick = () => { q = ''; render(); };
}
function row(n) {
  return `<a class="item" href="${detailUrl(n.id)}">
    <span class="lv ${n.lv === '★★★' ? 'lv3' : n.lv === '★★' ? 'lv2' : 'lv1'}" style="margin-top:7px"></span>
    <div class="body"><div class="t">${esc(n.twig)}</div>
      <div class="p">${esc(n.small)} · ${esc(n.type)}</div>
      ${n.flow ? `<div class="snippet">${esc(plainSummary(n.flow, 76))}</div>` : ''}</div>
    <span class="go">›</span></a>`;
}
mount('templates', { title:'题型模板',
  hint:'这页单独放答题模板、大题和完整推导，按章节翻，纯查看；知识点在「知识库」里。',
  start:'点大章展开 → 点模板看详情；「＋ 加一条模板」在最上面' });
render();
