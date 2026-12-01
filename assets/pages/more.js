import { mount } from '../shell.js';
import { $, esc, siteInfo } from '../core.js';

const ITEMS = [
  ['index.html','▤','知识库','大章 → 小节 → 知识点，章节目录树，纯查看'],
  ['mindmap.html','◇','思维导图','可展开折叠的树 + 总览大图，点节点跳详情、改归类同步'],
  ['templates.html','⌘','题型模板','答题 / 大题模板独立一栏，按章节翻'],
  ['favorites.html','★','收藏与最近','本机书签，方便回头找'],
  ['search.html','⌕','全文搜索','标题 / 正文 / 标签 / 章节一起搜'],
  ['tags.html','#','标签','按标签把不同章节的知识点串起来'],
  ['content.html','＋','加内容 / 导入','一条条加，或导 Word / Markdown / 表格 / 备份'],
  ['export.html','↥','导出','全部 / 按章节 / 勾中条目 / 只模板，多格式'],
  ['settings.html','⚙','设置','外观、全量备份导出导入、清空书签'],
  ['detail.html?id=n001','◇','知识点详情','原文、正文、图片、标签、相关条目、双向链接']
];
export function render() {
  const st = siteInfo();
  let h = `<div class="funclist">${ITEMS.map(([u, ic, t, d]) =>
    `<a href="${u}"><span class="ic">${ic}</span><span class="body">
      <span class="t">${esc(t)}</span><span class="d">${esc(d)}</span></span><span class="go">›</span></a>`).join('')}</div>`;
  h += `<div class="todayfoot" style="text-align:left;line-height:1.9;margin-top:14px">
    <b>三块主视图：</b>知识库、思维导图、题型模板，底部导航直接进；搜索、标签、导入、导出在每页顶部或这页一次列全，
    没有暗入口。<br>
    <b>一份资料，两边同步：</b>加一条或改一处，知识库目录树和导图节点同时变；站内现在共 ${st.nodes} 条资料、
    ${st.bigs} 个大章、${st.templates} 条模板。<br>
    <b>不记录学习状态：</b>这站只用来看资料；收藏与最近浏览只是本机书签。
    换设备用「设置 → 导出全量备份 / 导入全量备份」。</div>`;
  $('#page').innerHTML = h;
}
mount('more', { title:'全部功能',
  hint:'这页把站里所有功能一次列全，底部导航五个入口，其余都在这儿，不用找暗入口。',
  start:'点任意一行进入；最常用的是「知识库」和「加内容 / 导入」' });
render();
