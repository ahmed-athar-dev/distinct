// تنويع الاختبار في كل محاولة: ترتيب الأسئلة (داخل مستوى الصعوبة نفسه) وترتيب خيارات كل سؤال.
// نفس البذرة تعيد نفس الترتيب تمامًا، فيعمل استئناف المحاولة. بذرة 0 = بلا تغيير (محاولات قديمة محفوظة).
// معرّفات الأسئلة ومعنى الإجابة الصحيحة لا يتغيران؛ فقط موضع العرض.
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const newSeed = () => (Math.floor(Math.random() * 2147483646) + 1);
function shuffle(arr, rand) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// خيارات تشير إلى مواضع أو إلى بقية الخيارات («كل ما سبق»، «كلاهما»، «أ و ب»): لا نغيّر ترتيب سؤالها
const POSITIONAL = /مما سبق|كل ما سبق|جميع (?:الإجابات|الخيارات)|(?<![\u0600-\u06FF])كلا(?![\u0600-\u06FF])|كلاهما|كلتا|الخيارين|الإجابتين|(?:^|\s)[أبجد]\s*و\s*[أبجد](?:\s|$)|all of the above|none of the above|both/i;
export const isPositional = choices => (choices || []).some(c => POSITIONAL.test(String(c)));
const lvl = d => (Number.isFinite(+d) && +d > 0 ? +d : ({ easy: 1, medium: 2, hard: 3, 'سهل': 1, 'متوسط': 2, 'صعب': 3 }[d] ?? 2));

export function variantOf(quiz, seed) {
  if (!seed || !quiz || !Array.isArray(quiz.questions)) return quiz;
  const rand = rng(seed);
  let qs = quiz.questions;
  if (!quiz.placement) {
    // الأسئلة تبقى مجمّعة حسب الصعوبة (الأسهل أولًا) كما كُتب الاختبار، والخلط داخل كل مجموعة
    const groups = new Map();
    qs.forEach(q => { const g = lvl(q.difficulty); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(q); });
    qs = [...groups.keys()].sort((a, b) => a - b).flatMap(g => shuffle(groups.get(g), rand));
  }
  qs = qs.map(q => {
    if (q.type !== 'mcq' || !Array.isArray(q.choices) || q.choices.length < 2 || !Number.isInteger(q.answer) || isPositional(q.choices)) return q;
    const idx = shuffle(q.choices.map((_, k) => k), rand);
    return { ...q, choices: idx.map(k => q.choices[k]), answer: idx.indexOf(q.answer), _perm: idx };
  });
  return { ...quiz, questions: qs };
}
