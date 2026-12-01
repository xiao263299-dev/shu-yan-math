/* md.js —— 零依赖 Markdown / 富文本渲染
   支持：标题、粗斜体、列表、引用、代码块、图片、链接、[[双向链接]]、$公式$。
   先转义再生成标签；公式片段交给 math.js 正规排版。 */
import { esc, detailUrl, resolveWiki } from './core.js';
import { mathInline } from './math.js';

function inline(raw) {
  let s = String(raw == null ? '' : raw);
  const parts = s.split(/(\$[^$\n]+\$)/g);
  return parts.map(p => {
    if (/^\$[^$]+\$$/.test(p)) return mathInline(p.slice(1, -1));
    let t = esc(p);
    /* 代码先用占位符保护 */
    const gaps = [];
    t = t.replace(/`([^`]+)`/g, (m, c) => { gaps.push('<code class="mdcode">' + c + '</code>'); return '\u0001' + (gaps.length - 1) + '\u0001'; });
    t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, a, u) =>
      `<img class="mdimg" src="${u}" alt="${a}" loading="lazy">`);
    t = t.replace(/\[\[([^\]]+)\]\]/g, (m, inner) => {
      const [name, label] = String(inner).split('|');
      const node = resolveWiki(name);
      const txt = esc((label || name).trim());
      return node
        ? `<a class="wiki" href="${detailUrl(node.id)}">${txt}</a>`
        : `<span class="wiki miss" title="还没这个条目">${txt}</span>`;
    });
    t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, a, u) =>
      `<a href="${u}" target="_blank" rel="noopener">${a}</a>`);
    t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>');
    t = t.replace(/\u0001(\d+)\u0001/g, (m, i) => gaps[Number(i)] || '');
    return t;
  }).join('');
}

export function mdHtml(raw) {
  const lines = String(raw == null ? '' : raw).replace(/\r/g, '').split('\n');
  const out = [];
  let para = [], list = null, code = null, quote = [];
  const flushPara = () => { if (para.length) { out.push('<p class="mdp">' + para.map(inline).join('<br>') + '</p>'); para = []; } };
  const flushList = () => { if (list) { out.push('<' + list.tag + ' class="mdlist">' + list.items.map(x => '<li>' + inline(x) + '</li>').join('') + '</' + list.tag + '>'); list = null; } };
  const flushQuote = () => { if (quote.length) { out.push('<blockquote class="mdquote">' + quote.map(inline).join('<br>') + '</blockquote>'); quote = []; } };
  const flushAll = () => { flushPara(); flushList(); flushQuote(); };

  lines.forEach(line => {
    if (code !== null) {
      if (/^```/.test(line.trim())) { out.push('<pre class="mdpre"><code>' + esc(code.join('\n')) + '</code></pre>'); code = null; }
      else code.push(line);
      return;
    }
    if (/^```/.test(line.trim())) { flushAll(); code = []; return; }
    const l = line.trim();
    if (!l) { flushAll(); return; }
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.+)$/))) { flushAll(); const n = Math.min(4, m[1].length);
      out.push(`<h${n} class="mdh">${inline(m[2])}</h${n}>`); return; }
    if ((m = l.match(/^[-*•]\s+(.+)$/))) { flushPara(); flushQuote();
      if (!list || list.tag !== 'ul') { flushList(); list = { tag:'ul', items:[] }; }
      list.items.push(m[1]); return; }
    if ((m = l.match(/^\d+[.)、]\s+(.+)$/))) { flushPara(); flushQuote();
      if (!list || list.tag !== 'ol') { flushList(); list = { tag:'ol', items:[] }; }
      list.items.push(m[1]); return; }
    if ((m = l.match(/^&gt;\s*(.*)$/)) || (m = l.match(/^>\s*(.*)$/))) { flushPara(); flushList(); quote.push(m[1]); return; }
    if (/^(---|___|\*\*\*)$/.test(l)) { flushAll(); out.push('<hr class="mdhr">'); return; }
    flushList(); flushQuote(); para.push(l);
  });
  if (code !== null) out.push('<pre class="mdpre"><code>' + esc(code.join('\n')) + '</code></pre>');
  flushAll();
  return out.join('\n') || '<p class="mdp muted">这条还没有正文，点「编辑」补上。</p>';
}

/** 纯文本摘要：搜索结果 / 导图节点用 */
export function plainSummary(raw, n = 90) {
  const s = String(raw == null ? '' : raw)
    .replace(/```[\s\S]*?```/g, ' ').replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[\[([^\]]+)\]\]/g, (m, x) => String(x).split('|')[1] || String(x).split('|')[0])
    .replace(/[#>*`$\[\]()]/g, ' ').replace(/\s+/g, ' ').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
