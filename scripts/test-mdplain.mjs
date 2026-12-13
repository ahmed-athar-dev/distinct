// اختبارات عارض الخيارات النصي mdPlain — يشغّل: node scripts/test-mdplain.mjs
// يتحقق من: تطابق النص المعروض مع النص الأصلي لكل خيار في البنوك الثلاثة، عدم تحول أي نص إلى وسوم،
// وبقاء تنسيق الشيفرة والمعادلات وعزل الاتجاه، وعرض الوسوم التعليمية حرفيًا.
import { readFileSync } from 'node:fs';
const mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
globalThis.document = { documentElement: { dataset: {} }, addEventListener() {}, head: { querySelector: () => null, appendChild() {} }, createElement: () => ({ setAttribute() {} }) }; // يكفي لاستيراد country.js و ui.js
globalThis.addEventListener = () => {};
Object.defineProperty(globalThis, 'navigator', { value: { serviceWorker: { register() {} }, onLine: true }, configurable: true });
globalThis.location = { protocol: 'http:', href: 'http://localhost/', search: '' };
const { md, mdPlain } = await import('../assets/js/ui.js');

let pass = 0, fail = 0;
const t = (name, cond) => { cond ? pass++ : (fail++, console.log('FAIL ' + name)); };
const textOf = html => html.replace(/<\/?[a-zA-Z][a-zA-Z0-9]*(\s[^>]*)?>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const noRawMarkup = html => !/<(?!\/?(?:bdi|bdo|code)\b)[^>]*>/.test(html.replace(/&lt;/g, ''));

// نصوص نظيفة: لا فرق عن md إطلاقًا
for (const s of ['ثلاثة', 'We need some information about the trip.', 'Remove “to” and keep “can finish”.', 'إذا كانت ``aᵀz<b`` بالضرورة'])
  t(`clean identical: ${s.slice(0, 30)}`, mdPlain(s) === md(s) && mdPlain(s, { isolateEquations: true }) === md(s, { isolateEquations: true }));

// وسوم تعليمية تظهر حرفيًا ولا تُفسَّر كوسوم
for (const s of ['داخل وسم <section>', 'A & B', 'قََ(س)>0', 'x < −5', 'P(Z<-z)=1-P(Z<z) لتماثل المنحنى'])
  t(`literal: ${s.slice(0, 30)}`, textOf(mdPlain(s)) === s && noRawMarkup(mdPlain(s)));

// مقاطع الشيفرة تبقى منسقة ومحتواها مُهرَّب
t('code kept + escaped', mdPlain('استخدم `print("سلام")` هنا').includes('<code') && mdPlain('استخدم `print("سلام")` هنا').includes('&quot;') && textOf(mdPlain('استخدم `print("سلام")` هنا')) === 'استخدم print("سلام") هنا');
// المعادلات الصريحة تبقى بمحرّك bdo
t('math bdo kept', mdPlain('``N(a)<j≤N(b)``').startsWith('<bdo') && textOf(mdPlain('``N(a)<j≤N(b)``')) === 'N(a)<j≤N(b)');
// عزل الاتجاه للاتيني داخل العربية
t('bdi isolation kept', mdPlain('الجواب information صحيح').includes('<bdi dir="ltr" class="en-iso">information</bdi>'));
// علامات غير متزنة: نص مُهرَّب بلا تفسير
t('unmatched backtick escaped', mdPlain('x `y <z>') === 'x `y &lt;z&gt;');
// معادلة ضمن نص عربي مع isolateEquations
t('equation isolated', mdPlain('الحل x = 5 + 3k لأي k', { isolateEquations: true }).includes('unicode-bidi:isolate-override'));
// تفريغ وnull آمنان
t('empty safe', mdPlain('') === '' && textOf(mdPlain(null)) === 'null');

// Check the exact text after removing balanced formatting delimiters, not against the legacy formatter.
function expectedText(s) {
  const inline = v => {
    const segments = v.split('`');
    return segments.length % 2 ? segments.join('') : v;
  };
  const math = s.split('``');
  return math.length % 2 ? math.map((v, i) => i % 2 ? v : inline(v)).join('') : inline(s);
}
let checked = 0;
for (const dir of ['data', 'data/jo', 'data/eg']) {
  const read = f => JSON.parse(readFileSync(new URL(`../${dir}/${f}`, import.meta.url), 'utf8'));
  const safeCheck = (group, papers) => {
    for (const z of papers) for (const q of z.questions || []) for (const c of q.choices || []) {
      const s = String(c);
      for (const isolateEquations of [false, true]) {
        const html = mdPlain(s, { isolateEquations });
        t(`${group} ${z.id}/${q.id}`, textOf(html) === expectedText(s) && noRawMarkup(html));
      }
      checked++;
    }
  };
  safeCheck(dir, read('quizzes.json').quizzes);
  safeCheck(`${dir} exams`, Object.values(read('exams.json').subjects).flat());
}
console.log(`bank and exam choices checked: ${checked} (two formatting modes each)`);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
