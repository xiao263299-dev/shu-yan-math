/* core.js —— 纯查看型知识库的唯一数据层
   全站只有一份资料：SEED(内置 261 条) + added(新增) + overrides(编辑) - deleted(移除)。
   知识库目录树、思维导图、题型模板、搜索、标签、相关条目、导出，全部从 allNodes() 现算。
   本机只存「书签」(收藏 / 最近浏览)，不存任何学习状态、不写任何学习记录。 */
export const SEED = window.SEED;
const K_CONTENT = 'syy.kb.v1.content';
const K_MARKS   = 'syy.kb.v1.marks';
const LEGACY_CONTENT = 'syy.v4.content';   // 旧版内容层：只迁移资料，旧学习记录一概不读

export const $  = s => document.querySelector(s);
export const $$ = s => Array.from(document.querySelectorAll(s));
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const pad = n => String(n).padStart(2, '0');
export const fmt = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => fmt(new Date());
export function addDays(str, n) { const d = new Date(str + 'T00:00:00'); d.setDate(d.getDate() + n); return fmt(d); }
export function cnDate(str) { const d = new Date(str + 'T00:00:00'); return (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lvClass = lv => lv === '★★★' ? 'lv3' : lv === '★★' ? 'lv2' : lv === '★' ? 'lv1' : 'lv0';
export const tagClass = lv => lv === '★★★' ? 't3' : lv === '★★' ? 't2' : lv === '★' ? 't1' : 't0';
export const isPlain = n => n.lv === '○';
export const LV_ORDER = { '★★★': 0, '★★': 1, '★': 2, '○': 3 };
export const detailUrl = (id, extra) => 'detail.html?id=' + encodeURIComponent(id) + (extra || '');

/* ---------- 存储 ---------- */
function read(k, fallback) { try { const x = JSON.parse(localStorage.getItem(k)); return x || fallback; } catch (e) { return fallback; } }
function write(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; }
  catch (e) { toast('本机空间满了：先去「导出」存一份完整备份，再删掉几张大图片'); return false; }
}
const defContent = () => ({ v: 1, added: [], overrides: {}, deleted: [] });
const defMarks   = () => ({ v: 1, favorites: [], recent: [] });

/** 旧站资料原样搬过来：added / overrides / deleted / mind，一条不丢；旧状态数据不读、不搬。 */
function migrateLegacy() {
  if (localStorage.getItem(K_CONTENT)) return;
  const old = read(LEGACY_CONTENT, null);
  if (!old || typeof old !== 'object') return;
  const c = defContent();
  c.added = Array.isArray(old.added) ? old.added : [];
  c.overrides = old.overrides && typeof old.overrides === 'object' ? old.overrides : {};
  c.deleted = Array.isArray(old.deleted) ? old.deleted : [];
  if (Array.isArray(old.mind) && old.mind.length) {
    old.mind.forEach((m, i) => {
      c.added.push({
        id: 'm_' + Date.now().toString(36) + '_' + i,
        big: String(m.big || 'J 附录·页面信息').trim(),
        small: String(m.small || '§J9 导入内容').trim(),
        twig: String(m.twig || '导图条目').trim(),
        body: String(m.note || ''), tags: [], images: [], board: 'knowledge',
        lv: '★★', type: '导图导入', src: '旧版导图', page: '—',
        orig: '', flow: '', plain: '', syl: '', tpl: false, kind: '知识点',
        createdAt: today(), origin: 'added'
      });
    });
  }
  write(K_CONTENT, c);
}
migrateLegacy();

export let C = Object.assign(defContent(), read(K_CONTENT, {}));
export let M = Object.assign(defMarks(), read(K_MARKS, {}));
export const saveC = () => write(K_CONTENT, C);
export const saveM = () => write(K_MARKS, M);
export const save = () => { saveC(); saveM(); };

/* ---------- 板块判定：知识点 / 答题模板 ---------- */
const TPL_TYPE = /例题|推导|模板|大题|解法|引例/i;
export function boardOf(n) {
  if (!n) return 'knowledge';
  if (n.board === 'template' || n.board === 'knowledge') return n.board;
  return (TPL_TYPE.test(n.type || '') || n.kind === '例题') ? 'template' : 'knowledge';
}
export const isTemplateNode = n => boardOf(n) === 'template';
export const isKnowledgeNode = n => !isTemplateNode(n);
export const tagsOf = n => Array.isArray(n.tags) ? n.tags.filter(Boolean)
  : (typeof n.tags === 'string' && n.tags.trim() ? n.tags.split(/[,，;；|]/).map(x => x.trim()).filter(Boolean) : []);
export const imagesOf = n => Array.isArray(n.images) ? n.images.filter(Boolean) : [];

/** 正文：新写的 Markdown 优先，没有就拼旧笔记原文（公式仍走 math 排版） */
export function contentOf(n) {
  return [n.body, n.orig, n.flow, n.plain, n.syl].filter(x => x && String(x).trim()).join('\n\n');
}

/* ---------- 唯一数据源 ---------- */
function normalize(n) {
  return {
    ...n,
    tags: tagsOf(n), images: imagesOf(n),
    board: boardOf(n),
    body: String(n.body || ''),
    createdAt: n.createdAt || '2026-11-30'
  };
}
export function allNodes() {
  const del = new Set(C.deleted || []);
  const map = new Map();
  SEED.nodes.forEach(n => { if (!del.has(n.id)) map.set(n.id, { ...n, origin: 'seed' }); });
  (C.added || []).forEach(n => { if (!del.has(n.id)) map.set(n.id, { ...n, origin: 'added' }); });
  Object.entries(C.overrides || {}).forEach(([id, patch]) => {
    if (map.has(id) && !del.has(id)) {
      const cur = map.get(id);
      map.set(id, { ...cur, ...patch, id, origin: cur.origin });
    }
  });
  return Array.from(map.values()).map(normalize);
}
export const nodeById = id => allNodes().find(n => n.id === id);
export function bigs() { const a = []; allNodes().forEach(n => { if (!a.includes(n.big)) a.push(n.big); }); return a; }
export function smalls(big) {
  const a = [];
  allNodes().forEach(n => {
    if (big && n.big !== big) return;
    if (!a.some(s => s[0] === n.big && s[1] === n.small)) a.push([n.big, n.small]);
  });
  return a;
}
export function nodesIn(big, small) {
  return allNodes().filter(n => n.big === big && (!small || n.small === small));
}
export function nodesOfBoard(b) { return allNodes().filter(n => b === 'all' ? true : boardOf(n) === b); }
function uid() { return 'k_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7); }

/** 一次写入：知识库条目与导图节点同时出现，因为二者都读 allNodes() */
export function addNodes(arr) {
  const exist = new Set(allNodes().map(n => n.id));
  const clean = [];
  arr.forEach(raw => {
    if (!raw || !String(raw.twig || raw.title || '').trim()) return;
    let id = raw.id && !exist.has(raw.id) ? raw.id : uid();
    while (exist.has(id)) id = uid();
    exist.add(id);
    const type = String(raw.type || '知识点');
    const board = raw.board === 'template' || raw.board === 'knowledge' ? raw.board
      : (TPL_TYPE.test(type) || raw.kind === '例题' ? 'template' : 'knowledge');
    clean.push({
      id,
      big: String(raw.big || 'J 附录·页面信息').trim(),
      small: String(raw.small || '§J9 导入内容').trim(),
      twig: String(raw.twig || raw.title).trim(),
      lv: ['★★★', '★★', '★', '○'].includes(raw.lv) ? raw.lv : '★★',
      type, src: String(raw.src || '自行新增'), page: String(raw.page || '—'),
      orig: String(raw.orig || ''), flow: String(raw.flow || ''),
      plain: String(raw.plain || ''), syl: String(raw.syl || ''),
      body: String(raw.body || raw.content || ''),
      tags: tagsOf(raw), images: imagesOf(raw),
      board, tpl: raw.tpl === true || String(raw.flow || '').length > 8,
      kind: raw.kind || (board === 'template' ? '例题' : '知识点'),
      createdAt: raw.createdAt || today(), origin: 'added'
    });
  });
  if (clean.length) { C.added = (C.added || []).concat(clean); saveC(); }
  return clean;
}
/** 改标题 / 正文 / 归类 / 标签：写同一份数据，知识库树和导图一起变 */
export function updateNode(id, patch) {
  const p = { ...patch }; delete p.id; delete p.origin;
  C.overrides = C.overrides || {};
  C.overrides[id] = { ...(C.overrides[id] || {}), ...p, updatedAt: today() };
  saveC();
  return nodeById(id);
}
export function removeNode(id) {
  C.deleted = C.deleted || [];
  if (!C.deleted.includes(id)) C.deleted.push(id);
  C.added = (C.added || []).filter(n => n.id !== id);
  if (C.overrides) delete C.overrides[id];
  M.favorites = (M.favorites || []).filter(x => x !== id);
  M.recent = (M.recent || []).filter(x => x !== id);
  saveC(); saveM();
}
export function siteInfo() {
  const a = allNodes();
  return { nodes: a.length, bigs: bigs().length, smalls: smalls().length,
    knowledge: a.filter(isKnowledgeNode).length, templates: a.filter(isTemplateNode).length,
    added: (C.added || []).length, tags: allTags().length,
    favorites: (M.favorites || []).length, recent: (M.recent || []).length };
}

/* ---------- 本机书签（不是学习状态） ---------- */
export const favIds = () => M.favorites || [];
export const isFav = id => (M.favorites || []).includes(id);
export function toggleFav(id) {
  M.favorites = M.favorites || [];
  const i = M.favorites.indexOf(id);
  if (i >= 0) { M.favorites.splice(i, 1); saveM(); return false; }
  M.favorites.unshift(id); saveM(); return true;
}
export const recentIds = () => M.recent || [];
export function pushRecent(id) {
  if (!nodeById(id)) return;
  M.recent = M.recent || [];
  M.recent = [id, ...M.recent.filter(x => x !== id)].slice(0, 30);
  saveM();
}
export function clearRecent() { M.recent = []; saveM(); }
export function clearMarks() { M = defMarks(); saveM(); }

/* ---------- 导入备份：合并追加，绝不清空现有资料 ---------- */
export function importBackup(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('文件不是本站备份');
  let added = 0, patched = 0, fav = 0, rec = 0;
  C.added = C.added || []; C.overrides = C.overrides || {}; C.deleted = C.deleted || [];
  M.favorites = M.favorites || []; M.recent = M.recent || [];
  const c = obj.content || obj;
  if (Array.isArray(c.added)) {
    const exist = new Set((C.added || []).map(n => n.id));
    c.added.forEach(n => { if (n && n.id && !exist.has(n.id)) { C.added.push(n); exist.add(n.id); added++; } });
  }
  if (c.overrides && typeof c.overrides === 'object') {
    Object.entries(c.overrides).forEach(([id, p]) => {
      if (!C.overrides[id]) { C.overrides[id] = p; patched++; }
      else C.overrides[id] = { ...C.overrides[id], ...p };
    });
  }
  if (Array.isArray(c.deleted)) {
    C.deleted = Array.from(new Set((C.deleted || []).concat(c.deleted)));
  }
  const m = obj.marks || {};
  if (Array.isArray(m.favorites)) m.favorites.forEach(id => {
    if (!M.favorites.includes(id)) { M.favorites.push(id); fav++; }
  });
  if (Array.isArray(m.recent)) m.recent.forEach(id => {
    if (!M.recent.includes(id)) { M.recent.push(id); rec++; }
  });
  save();
  return { added, patched, fav, rec };
}
export function backupObject() {
  return { v: 1, app: '数研知识库', exportedAt: new Date().toLocaleString('zh-CN', { hour12: false }),
    content: { added: C.added || [], overrides: C.overrides || {}, deleted: C.deleted || [] },
    marks: { favorites: M.favorites || [], recent: M.recent || [] },
    snapshot: allNodes().map(n => ({ id:n.id, big:n.big, small:n.small, twig:n.twig,
      body:n.body, orig:n.orig, flow:n.flow, tags:n.tags, board:n.board })) };
}

/* ---------- 全文搜索 / 标签 / 双向链接 / 相关 ---------- */
export function searchNodes(q, board = 'all') {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return [];
  return nodesOfBoard(board).filter(n => (
    n.twig + ' ' + n.small + ' ' + n.big + ' ' + contentOf(n) + ' ' +
    tagsOf(n).join(' ') + ' ' + n.src + ' ' + n.type
  ).toLowerCase().includes(s));
}
export function allTags() {
  const m = new Map();
  allNodes().forEach(n => tagsOf(n).forEach(t => m.set(t, (m.get(t) || 0) + 1)));
  return Array.from(m.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh'));
}
export function nodesByTag(tag) { return allNodes().filter(n => tagsOf(n).includes(tag)); }

/** [[标题]] / [[id]] / [[标题|显示名]] */
export function wikiNames(raw) {
  const out = [];
  String(raw || '').replace(/\[\[([^\]]+)\]\]/g, (m, inner) => {
    out.push(String(inner).split('|')[0].trim()); return m;
  });
  return out;
}
export function resolveWiki(name) {
  const s = String(name || '').trim();
  if (!s) return null;
  const a = allNodes();
  return a.find(n => n.id === s) || a.find(n => n.twig === s) ||
    a.find(n => n.twig.toLowerCase() === s.toLowerCase()) ||
    a.find(n => n.twig.includes(s) || s.includes(n.twig)) || null;
}
export function backlinksOf(id) {
  const n = nodeById(id); if (!n) return [];
  const keys = [n.id, n.twig].filter(Boolean).map(x => String(x).toLowerCase());
  return allNodes().filter(o => o.id !== id && wikiNames(contentOf(o)).some(w => keys.includes(w.toLowerCase())));
}
export function relatedOf(id, limit = 8) {
  const n = nodeById(id); if (!n) return [];
  const out = [], seen = new Set([id]);
  const push = x => { if (x && !seen.has(x.id)) { seen.add(x.id); out.push(x); } };
  nodesIn(n.big, n.small).filter(x => x.id !== id).slice(0, 5).forEach(push);
  const tg = new Set(tagsOf(n));
  if (tg.size) allNodes().filter(x => tagsOf(x).some(t => tg.has(t))).slice(0, 5).forEach(push);
  wikiNames(contentOf(n)).forEach(w => push(resolveWiki(w)));
  backlinksOf(id).forEach(push);
  return out.slice(0, limit);
}

/* ---------- 主题 ---------- */
export function applyTheme() {
  const t = (M && M.theme) || 'auto';
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  const m = document.querySelector('meta[name=theme-color]');
  if (m) m.content = dark ? '#0c1120' : '#f5f7fb';
}
export function setTheme(v) { M.theme = v; saveM(); applyTheme(); }
export const themeNow = () => M.theme || 'auto';

/* ---------- UI 小工具 ---------- */
let toastTimer;
export function toast(msg) {
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}
export function download(blobOrText, name, mime) {
  const b = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type: mime || 'text/plain;charset=utf-8' });
  const u = URL.createObjectURL(b), a = document.createElement('a');
  a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}
export function searchBox(ph, val) {
  return `<div class="search"><span style="color:var(--tx3)">⌕</span>
    <input id="qInput" placeholder="${esc(ph)}" value="${esc(val || '')}">
    ${val ? '<button class="clr" id="qClr">×</button>' : ''}</div>`;
}
export function bindSearch(onChange) {
  const i = $('#qInput'); if (!i) return;
  i.oninput = e => { const pos = e.target.selectionStart; onChange(e.target.value);
    const n = $('#qInput'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} } };
  const c = $('#qClr'); if (c) c.onclick = () => onChange('');
}
export function rowHtml(n, extra = '') {
  if (!n) return '';
  return `<a class="item" href="${detailUrl(n.id)}">
    <span class="lv ${lvClass(n.lv)}" style="margin-top:7px"></span>
    <div class="body"><div class="t math">${esc(n.twig)}</div>
      <div class="p">${esc(n.big)} / ${esc(n.small)} · ${esc(n.type)}${extra ? ' · ' + esc(extra) : ''}</div></div>
    <span class="go">›</span></a>`;
}
