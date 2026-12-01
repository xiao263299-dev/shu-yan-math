import { mount } from '../shell.js';
import { $, $$, esc, siteInfo, themeNow, setTheme, clearMarks,
  backupObject, importBackup, download, today, toast } from '../core.js';

let hint = '';
export function render() {
  const st = siteInfo(), t = themeNow();
  let h = `<div class="statgrid">
    <div class="k"><div class="n">${st.nodes}</div><div class="l">资料条数</div></div>
    <div class="k"><div class="n">${st.bigs}</div><div class="l">大章节</div></div>
    <div class="k"><div class="n">${st.templates}</div><div class="l">题型模板</div></div>
    <div class="k"><div class="n">${st.added}</div><div class="l">我加的</div></div>
    <div class="k"><div class="n">${st.tags}</div><div class="l">标签</div></div>
    <div class="k"><div class="n">${st.favorites}</div><div class="l">收藏</div></div>
  </div>`;
  if (hint) h += `<div class="hint" style="margin-top:12px;background:var(--pri2);border-color:var(--priLine)"><span>✓</span><div>${esc(hint)}</div></div>`;

  h += `<div class="sec-h"><h2>外观</h2></div><div class="card">
    <div class="field"><div><div class="lb">主题</div><div class="ds">手机上跟随系统最省事</div></div>
      <div class="seg">${[['auto','跟随'],['light','浅色'],['dark','深色']].map(([v, l]) =>
        `<button class="${t === v ? 'on' : ''}" data-theme="${v}">${l}</button>`).join('')}</div></div></div>`;

  h += `<div class="sec-h"><h2>本机备份</h2><span class="sub">换设备 / 留底用</span></div>
    <div class="card pad">
      <div class="tiny" style="line-height:1.9">这台设备的资料改动、收藏与最近浏览都存本机浏览器。
        <b>导出全量备份</b>存成 JSON；到新设备点<b>导入全量备份</b>会合并追加，<b>不清空、不覆盖</b>已有资料。</div>
      <div class="row" style="margin-top:12px;gap:9px">
        <button class="btn pri" id="expAll" style="flex:1">↥ 导出全量备份</button>
        <button class="btn" id="impAll" style="flex:1">↧ 导入全量备份</button></div>
      <input type="file" id="bakFile" accept=".json,application/json" style="display:none">
      <div class="tiny" style="margin-top:9px">也可以直接把备份 JSON 拖到「加内容 / 导入」页，会按合并方式导入。</div></div>`;

  h += `<div class="sec-h"><h2>本机书签</h2></div><div class="card">
    <div class="field"><div><div class="lb">清空收藏与最近浏览</div>
      <div class="ds">只清书签，资料一条不动</div></div>
      <button class="btn sm ghost" id="clrMarks">清空</button></div></div>`;

  h += `<div class="sec-h"><h2>关于这个站</h2></div><div class="card pad"><div class="note">
    <b>纯查看型知识库 / 思维导图站。</b><b>全站不记录任何学习状态</b>；收藏与最近浏览只是本机书签。<br>
    知识库目录树、思维导图、题型模板、搜索与导出，都读<b>同一份资料</b>：一次导入两边同步，改一处两边都变。<br>
    纯静态（原生 HTML / CSS / JS，零构建零依赖）：手机浏览器直接打开网址即可，上线后加内容走「加内容 / 导入」，
    <b>不用重新部署</b>。内置 ${st.nodes - st.added} 条笔记随站点发布，新增内容与书签分两层存本机。</div></div>`;
  h += `<div class="todayfoot">数研 · 本机离线可用 · 本地备份，不云同步</div>`;
  $('#page').innerHTML = h;
  bind();
}
function bind() {
  $$('button[data-theme]').forEach(b => b.onclick = () => { setTheme(b.dataset.theme); render(); });
  $('#expAll').onclick = () => {
    download(JSON.stringify(backupObject(), null, 2), '数研_全量备份_' + today() + '.json', 'application/json');
    hint = '全量备份已导出：资料 + 收藏 / 最近书签都在里面。'; render(); toast('备份已导出');
  };
  $('#impAll').onclick = () => $('#bakFile').click();
  $('#bakFile').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const r = importBackup(JSON.parse(String(rd.result)));
        hint = `导入完成：合并 ${r.added + r.patched} 条资料、${r.fav} 个收藏、${r.rec} 条最近浏览；现有资料一条没删。`;
        render(); toast('备份已合并导入');
      } catch (err) { toast(err.message || '这个文件不是本站备份'); }
      e.target.value = '';
    };
    rd.readAsText(f);
  };
  $('#clrMarks').onclick = () => {
    if (!confirm('清空收藏与最近浏览？资料一条都不动。')) return;
    clearMarks(); hint = '本机书签已清空，资料没动。'; render(); toast('书签已清空');
  };
}
mount('settings', { title:'设置',
  hint:'这页调外观、导出/导入全量备份、清空本机书签；本站不记录任何学习状态。',
  start:'换设备点「导出全量备份」→ 新设备「导入全量备份」' });
render();
