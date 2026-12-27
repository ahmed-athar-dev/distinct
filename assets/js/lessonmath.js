// Only lesson prose opts in. Existing rich/explicit math fields go through md unchanged.
import { md } from './ui.js';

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

// عزل كل جزيرة رياضية/لاتينية داخل فقرة عربية كوحدة LTR واحدة: صيغ تبدأ برقم أو بحرف كبير
// وبمشتقات (′ ″) وبعلاقات (< >) كانت تُقسَّم فينعكس ترتيبها داخل الفقرة العربية.
const mathRun = /[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9\u0370-\u03FF\u2070-\u209F\u00B2\u00B3\u00B9\u00B0\u00BD\u00BC\u00BE\u2150-\u215F\u2212+\-\u00D7\u00F7*/^=<>\u2264\u2265\u2260\u2248\u00B1\u2261|()[\]{}\u221A\u222B\u2211\u221E\u2220\u2032\u2033\u2034,.\s]+/g;
export function lessonProse(text) {
  const s = String(text);
  if (s.length > 4096 || !/(?=\p{Letter})\p{Script=Arabic}/u.test(s)) return md(s);
  if (s.includes('`') || /<\/?[A-Za-z][^>]*>/.test(s) || /&[a-z#0-9]+;/i.test(s)) return md(s); // وسوم/علامات صيغ صريحة: المسار القديم
  let out = '', end = 0;
  for (const hit of s.matchAll(mathRun)) {
    const raw = hit[0];
    const body = raw.replace(/^[\s.,]+/, '').replace(/[\s.,]+$/, '');
    if (!body || !/[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9\u0370-\u03FF]/.test(body)) continue;
    const at = hit.index + raw.indexOf(body);
    out += md(s.slice(end, at)) + `<bdo dir="ltr" style="unicode-bidi:isolate-override;display:inline-block;max-width:100%;overflow-wrap:anywhere">${escape(body)}</bdo>`;
    end = at + body.length;
  }
  return out + md(s.slice(end));
}
