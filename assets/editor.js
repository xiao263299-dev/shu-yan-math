/* editor.js —— 全站共用的「编辑这条」面板
   详情页、思维导图、内容管理都调它；只写同一份资料，保存后树和导图一起变。 */
import { showSheet, hideSheet } from './shell.js';
import { $, $$, esc, nodeById, updateNode, removeNode, bigs, smalls,
  tagsOf, imagesOf, toast } from './core.js';

/** 图片压缩：最长边 1280、JPEG 0.8，避免本机空间被大图撑满 */
export function shrink(file) {
  return new Promise((resolve, reject) => {
    const rd = new FileReader();
    rd.onerror = () => reject(new Error('图片读不出来'));
    rd.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片打不开'));
      img.onload = () => {
        const max = 1280, k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', 0.8));
      };
      img.src = String(rd.result);
    };
    rd.readAsDataURL(file);
  });
}

function insertAt(ta, text) {
  const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
  ta.value = v.slice(0, s) + text + v.slice(e);
  ta.focus();
  ta.setSelectionRange(s + text.length, s + text.length);
}

export function openEditor(id, onDone) {
  const n = nodeById(id);
  if (!n) { toast('找不到这条内容'); return; }
  let imgs = imagesOf(n).slice();

  const body = () => `
    <div class="editrow"><label>标题 / 知识点名称</label>
      <input id="ed_twig" value="${esc(n.twig)}" placeholder="如：0/0 型洛必达的使用条件"></div>
    <div class="editrow"><label>大章节</label>
      <input id="ed_big" list="ed_bigs" value="${esc(n.big)}">
      <datalist id="ed_bigs">${bigs().map(b => `<option value="${esc(b)}"></option>`).join('')}</datalist>
      <div class="edithint">改大章/小节，知识库目录树和导图会一起挪过去</div></div>
    <div class="editrow"><label>小章节</label>
      <input id="ed_small" list="ed_smalls" value="${esc(n.small)}">
      <datalist id="ed_smalls">${smalls().map(s => `<option value="${esc(s[1])}"></option>`).join('')}</datalist></div>
    <div class="editrow"><label>归到哪一栏</label>
      <select id="ed_board">
        <option value="knowledge" ${n.board === 'knowledge' ? 'selected' : ''}>知识点（知识库主目录）</option>
        <option value="template" ${n.board === 'template' ? 'selected' : ''}>题型模板（独立一栏）</option>
      </select></div>
    <div class="editrow"><label>标签（用逗号分开）</label>
      <input id="ed_tags" value="${esc(tagsOf(n).join(', '))}" placeholder="极限, 必背, 易错"></div>
    <div class="editrow"><label>正文（支持 Markdown、图片、[[双向链接]]、$公式$）</label>
      <div class="toolrow">
        <button type="button" data-ins="**加粗**">加粗</button>
        <button type="button" data-ins="\n- 列表项">列表</button>
        <button type="button" data-ins="\n## 小标题">小标题</button>
        <button type="button" data-ins="[[知识点名称]]">双向链接</button>
        <button type="button" data-ins="$a^2+b^2$">公式</button>
        <button type="button" data-ins="> 引用">引用</button>
      </div>
      <textarea id="ed_body" placeholder="写正文…">${esc(n.body || '')}</textarea>
      <div class="edithint">留空也行：原有的「笔记原文 / 流程模板」会照常显示</div></div>
    <div class="editrow"><label>图片附件</label>
      <div class="imgbar"><label class="btn sm">＋ 选图片<input id="ed_file" type="file" accept="image/*" multiple style="display:none"></label>
        <span class="tiny" id="ed_imgn">已附 ${imgs.length} 张</span></div>
      <div class="attachgrid" id="ed_imgs"></div>
      <div class="edithint">图片会压到最长边 1280 存本机；换设备用「导出全量备份」一起搬</div></div>
    <div class="editrow"><label>笔记原文（旧笔记的可选补充，公式会排版）</label>
      <textarea id="ed_orig" style="min-height:64px">${esc(n.orig || '')}</textarea></div>
    <div class="editrow"><label>流程模板 / 答题步骤</label>
      <textarea id="ed_flow" style="min-height:64px">${esc(n.flow || '')}</textarea></div>`;

  const foot = () => `<div class="row" style="gap:8px">
      <button class="btn sm ghost" id="ed_del" style="color:var(--danger);flex:0 0 auto">删除</button>
      <button class="btn sm" id="ed_cancel" style="flex:0 0 auto">取消</button>
      <button class="btn pri sm" id="ed_save" style="flex:1">保存（两边同步）</button></div>`;

  showSheet('✎ 编辑这条', body(), foot());

  const drawImgs = () => {
    $('#ed_imgs').innerHTML = imgs.length ? imgs.map((src, i) =>
      `<div><img src="${src}" alt="附件 ${i + 1}"><span class="del" data-rmimg="${i}">移除这张</span></div>`).join('') : '';
    $$('[data-rmimg]').forEach(b => b.onclick = () => {
      imgs.splice(Number(b.dataset.rmimg), 1); drawImgs();
      $('#ed_imgn').textContent = '已附 ' + imgs.length + ' 张';
    });
  };
  drawImgs();
  $$('[data-ins]').forEach(b => b.onclick = () => insertAt($('#ed_body'), b.dataset.ins.replace(/\\n/g, '\n')));
  $('#ed_file').onchange = async e => {
    const fs = Array.from(e.target.files || []);
    for (const f of fs) {
      try { const d = await shrink(f); imgs.push(d);
        insertAt($('#ed_body'), `\n![](${d})\n`); }
      catch (err) { toast(err.message || '这张图片没加上'); }
    }
    drawImgs(); $('#ed_imgn').textContent = '已附 ' + imgs.length + ' 张';
    e.target.value = '';
    if (fs.length) toast('图片已附上，点「插入正文」可放进正文');
  };
  $('#ed_cancel').onclick = hideSheet;
  $('#ed_save').onclick = () => {
    const twig = $('#ed_twig').value.trim();
    if (!twig) { toast('标题不能空'); $('#ed_twig').focus(); return; }
    const patch = {
      twig,
      big: $('#ed_big').value.trim() || 'J 附录·页面信息',
      small: $('#ed_small').value.trim() || '§J9 导入内容',
      board: $('#ed_board').value,
      type: $('#ed_board').value === 'template' ? '模板' : (n.type || '知识点'),
      tags: $('#ed_tags').value.split(/[,，;；|]/).map(x => x.trim()).filter(Boolean),
      body: $('#ed_body').value, images: imgs,
      orig: $('#ed_orig').value, flow: $('#ed_flow').value
    };
    updateNode(id, patch);
    hideSheet(); toast('已保存：知识库和导图都跟着变了');
    if (onDone) onDone();
  };
  $('#ed_del').onclick = () => {
    if (!confirm('删除「' + n.twig.slice(0, 18) + '」？只删这一条，其他资料和本机书签不动。')) return;
    removeNode(id); hideSheet(); toast('已删除这条');
    if (onDone) onDone(); else location.href = 'index.html';
  };
}
