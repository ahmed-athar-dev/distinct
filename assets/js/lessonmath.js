// Only lesson prose opts in. Existing rich/explicit math fields go through md unchanged.
import { md } from './ui.js';

const digit = '[0-9٠-٩۰-۹]';
const number = `${digit}+(?:[.٫]${digit}+)?`;
const symbol = '(?:[A-Z]{1,3}|[a-zα-ωΑ-Ω](?:[a-zα-ω]{0,2})?)';
const atom = `(?:${number}(?:${symbol})?|${symbol})[²³°]?`;
const operand = `(?:[+−-]?${atom})`;
const binary = '[-+−×÷*/^·]';
const rel = '[=≡≈≠≤≥]';
const ws = '[ \\t]*';
const side = `${operand}(?:${ws}${binary}${ws}${operand})*`;
const core = `(?:${side}(?:${ws}${rel}${ws}${side})+|${operand}(?:${ws}${binary}${ws}${operand})+)`;
const island = new RegExp(`(?<![\\p{Letter}\\p{Number}_٫])${core}(?![\\p{Letter}\\p{Number}_]|[.٫]${digit})`, 'gu');
const hasDigit = new RegExp(digit);
const hasRelation = new RegExp(rel);
// Don't style a fragment of a formula when an adjacent token is outside this grammar.
const continuesBefore = /[=≡≈≠≤≥×÷*^·/()+−-]\s*$/u;
const continuesAfter = /^\s*(?:[=≡≈≠≤≥×÷*^·/()+−-]|(?:mod\b))/u;
const proseAhead = /^\s+[a-z]{2,}\b/u;
const escape = s => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

// اتجاه حقل الدرس يُحسب من محتواه لا من اتجاه الصفحة: نص لاتيني (درس إنجليزي) يأخذ LTR
// فتبقى الفواصل والنقاط في طرفها الصحيح، ويُقرأ المصطلح قبل تعريفه في صفوف المصطلحات.
// النص العربي يبقى RTL كما هو، والنص المختلط يبدأ عربيًا فيبقى RTL مع عزل المقاطع اللاتينية.
export function lessonDir(lesson) {
  const L = lesson || {};
  const parts = [L.summary, ...(Array.isArray(L.points) ? L.points : []), ...(Array.isArray(L.examples) ? L.examples : [])];
  const s = parts.filter(Boolean).join(' ');
  if (/[\u0600-\u06FF]/.test(s)) return 'rtl'; // درس عربي: يبقى RTL كما هو اليوم
  return /[A-Za-z]/.test(s) ? 'ltr' : 'rtl';    // درس إنجليزي: LTR كي تستقر الفواصل والنقاط وترتيب المصطلح
}

export function lessonProse(text) {
  const s = String(text);
  if (s.length > 4096 || !/(?=\p{Letter})\p{Script=Arabic}/u.test(s) || /[`<&]/.test(s)) return md(s);
  let out = '', end = 0;
  for (const hit of s.matchAll(island)) {
    const formula = hit[0];
    const left = s.slice(0,hit.index), right = s.slice(hit.index + formula.length);
    if (continuesBefore.test(left) || continuesAfter.test(right) || proseAhead.test(right)) continue;
    // With no relation, require both digits and a symbol (excludes dates, number ranges, prose).
    if (!hasRelation.test(formula) && (!hasDigit.test(formula) || !/[A-Za-zα-ωΑ-Ω]/.test(formula))) continue;
    // Symbol-only relations need math-like operands. Reject prose such as "a = the value".
    if (!hasDigit.test(formula) && !/[α-ωΑ-Ω²³]/.test(formula) && !/^[A-Z]{1,3}\s*[=≡≈≠≤≥]\s*[A-Z]{1,3}$/.test(formula)) continue;
    if (/^\s*[A-Za-z]/.test(right)) continue;
    out += md(s.slice(end,hit.index)) + `<bdo dir="ltr" style="unicode-bidi:isolate-override;display:inline-block;max-width:100%;overflow-wrap:anywhere">${escape(formula)}</bdo>`;
    end = hit.index + formula.length;
  }
  return out + md(s.slice(end));
}
