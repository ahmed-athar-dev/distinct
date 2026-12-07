// امتحان المادة (منطق خالص): 15 سؤالًا بمستويات صعوبة (سهل/متوسط/صعب) من أسئلة المادة الموضوعية. النتائج على الجهاز فقط.
export const EXAM_SIZE = 15;
export const EXAM_MINUTES = 30;
export const LEVELS = { 1: 'سهل', 2: 'متوسط', 3: 'صعب' };
const lvl = q => (q.difficulty === 1 || q.difficulty === 3) ? q.difficulty : 2;
function shuffle(a, rnd) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// يوزّع الأسئلة بالتساوي على المستويات؛ إن نقص مستوى يُكمَل من أقرب مستوى. يُرتَّب الامتحان من السهل إلى الصعب.
export function buildExam(questions, size = EXAM_SIZE, rnd = Math.random) {
  const pool = questions.filter(q => q && (q.type === 'mcq' || q.type === 'tf'));
  const by = { 1: shuffle(pool.filter(q => lvl(q) === 1), rnd), 2: shuffle(pool.filter(q => lvl(q) === 2), rnd), 3: shuffle(pool.filter(q => lvl(q) === 3), rnd) };
  const base = Math.floor(size / 3), want = { 1: base, 2: base, 3: size - 2 * base };
  const take = { 1: [], 2: [], 3: [] };
  for (const l of [1, 2, 3]) take[l] = by[l].splice(0, want[l]);
  let missing = size - take[1].length - take[2].length - take[3].length;
  for (const l of [2, 1, 3]) { while (missing > 0 && by[l].length) { take[l].push(by[l].shift()); missing--; } }
  return [...take[1], ...take[2], ...take[3]].map(q => ({ ...q, _lvl: lvl(q) }));
}
export const isCorrect = (q, picked) => q.type === 'tf' ? String(q.answer) === String(picked) : Number(picked) === Number(q.answer);
export function grade(exam, answers) {
  const byLevel = { 1: { ok: 0, n: 0 }, 2: { ok: 0, n: 0 }, 3: { ok: 0, n: 0 } };
  let score = 0;
  exam.forEach((q, i) => { const ok = answers[i] != null && isCorrect(q, answers[i]); byLevel[q._lvl].n++; if (ok) { byLevel[q._lvl].ok++; score++; } });
  return { score, total: exam.length, pct: exam.length ? Math.round(score * 100 / exam.length) : 0, byLevel };
}
// يحفظ آخر 30 محاولة امتحان على الجهاز
export function addHistory(hist, rec) { return [rec, ...(hist || [])].slice(0, 30); }
