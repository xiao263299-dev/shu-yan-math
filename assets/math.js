/* math.js —— 零依赖公式排版：把笔记里的 ^ _ \frac \sqrt 和 LaTeX 记号渲染成正规排版
   目标：卡面不显示源码。先转义再做纯文本级替换，标签生成后不再碰符号，避免误伤 HTML。 */
import { esc } from './core.js';

const SYM = [
  [/\\times/g,'×'], [/\\div/g,'÷'], [/\\cdot/g,'·'], [/\\le(?!t)/g,'≤'], [/\\ge/g,'≥'],
  [/\\ne/g,'≠'], [/\\neq/g,'≠'], [/\\pm/g,'±'], [/\\mp/g,'∓'], [/\\approx/g,'≈'],
  [/\\infty/g,'∞'], [/\\pi/g,'π'], [/\\alpha/g,'α'], [/\\beta/g,'β'], [/\\gamma/g,'γ'],
  [/\\theta/g,'θ'], [/\\lambda/g,'λ'], [/\\Delta/g,'Δ'], [/\\delta/g,'δ'], [/\\epsilon/g,'ε'],
  [/\\sum/g,'∑'], [/\\prod/g,'∏'], [/\\int/g,'∫'], [/\\lim/g,'lim'], [/\\log/g,'log'],
  [/\\ln/g,'ln'], [/\\to/g,'→'], [/\\rightarrow/g,'→'], [/\\leftarrow/g,'←'],
  [/\\Rightarrow/g,'⇒'], [/\\Leftrightarrow/g,'⇔'], [/\\in(?!t)/g,'∈'], [/\\notin/g,'∉'],
  [/\\subseteq/g,'⊆'], [/\\cup/g,'∪'], [/\\cap/g,'∩'], [/\\forall/g,'∀'], [/\\exists/g,'∃'],
  [/\\partial/g,'∂'], [/\\ldots/g,'…'], [/\\cdots/g,'⋯'], [/\\left/g,''], [/\\right/g,''],
  [/\\quad/g,'  '], [/\\;/g,' '], [/\\,/g,' '], [/\\!/g,''],
  [/\\(?:mathrm|mathbf|text)\{([^{}]*)\}/g,'$1'],
  [/\\sqrt\[3\]/g,'∛'], [/\\sqrt\[4\]/g,'∜']
];

/** 纯文本级替换：只在进入片段时执行一次，之后生成的标签不再参与 */
function pre(s) {
  s = s.replace(/(?<![<>])<=(?!=)/g,'≤')
       .replace(/(?<![<>])>=/g,'≥')
       .replace(/(?<![<>])!=/g,'≠')
       .replace(/->(?=\s|\d|[A-Za-z(])/g,'→');
  SYM.forEach(([re, to]) => { s = s.replace(re, to); });
  return s.replace(/\$\$?/g,'')
          .replace(/\\\(|\\\)/g,'').replace(/\\\[|\\\]/g,'')
          .replace(/\\\\(?=\s|$)/g,' ');
}
function sup(inner) { return `<sup>${frag(inner)}</sup>`; }
function sub(inner) { return `<sub>${frag(inner)}</sub>`; }
function frac(a, b) { return `<span class="frac"><span>${frag(a)}</span><span>${frag(b)}</span></span>`; }
function sqrt(a) { return `<span class="sqrt">√<span class="rad">${frag(a)}</span></span>`; }

function frag(raw) {
  let s = pre(String(raw));
  // 0. 简单分式 1/a、a/b（两侧都是单个字母/数字，避免误伤中文与标签）
  s = s.replace(/(^|[^\w<>])([0-9A-Za-z])\s*\/\s*([0-9A-Za-z])(?![\w])/g,
    (m, p, a, b) => p + frac(a, b));
  // 1. \frac{A}{B}
  s = s.replace(/\\(?:frac|dfrac|tfrac)\{([^{}]*)\}\{([^{}]*)\}/g, (m, a, b) => frac(a, b));
  // 2. \sqrt{A} / sqrt(A)
  s = s.replace(/\\sqrt\{([^{}]*)\}/g, (m, a) => sqrt(a));
  s = s.replace(/\bsqrt\(([^()]*)\)/g, (m, a) => sqrt(a));
  // 3. 上标：明确分组优先；裸上标只吃数字串或单个字母，不吞掉后面的 +ab
  s = s.replace(/\^\{([^{}]*)\}/g, (m, a) => sup(a.replace(/^-/, '−')));
  s = s.replace(/\^\(([^()]*)\)/g, (m, a) => sup(a.replace(/^-/, '−')));
  s = s.replace(/\^([0-9]+|[A-Za-z])(?![0-9A-Za-z])/g, (m, a) => sup(a));
  // 4. 下标
  s = s.replace(/_\{([^{}]*)\}/g, (m, a) => sub(a));
  s = s.replace(/_\(([^()]*)\)/g, (m, a) => sub(a));
  s = s.replace(/_([0-9]+|[A-Za-z])(?![0-9A-Za-z])/g, (m, a) => sub(a));
  return s;
}

/** 文本 → 安全 HTML（公式正规排版） */
export function mathText(raw) {
  return String(raw == null ? '' : raw).split('\n').map(l => frag(esc(l))).join('<br>');
}
export function mathBlock(raw, cls = '') { return `<div class="math ${cls}">${mathText(raw)}</div>`; }
export function mathInline(raw) { return mathText(raw); }
