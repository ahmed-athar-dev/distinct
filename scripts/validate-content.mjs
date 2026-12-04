// تحقق سلامة محتوى المنصة — يشغّل: node scripts/validate-content.mjs
// يفحص: المراجع المتبادلة، إلزامية الشرح، صحة فهارس الإجابات، تغطية الاختبارات للدروس.
import { readFileSync } from 'node:fs';
const D = process.env.DATA_DIR || 'data'; // data (فلسطين) أو data/eg (مصر)
const cur = JSON.parse(readFileSync(D+'/curriculum.json', 'utf8'));
const qz = JSON.parse(readFileSync(D+'/quizzes.json', 'utf8'));

let pass = 0, fail = 0;
const t = (name, cond) => { cond ? pass++ : (fail++, console.log('FAIL ' + name)); };

const lessons = new Map(), topics = new Set(), subjects = new Set();
for (const st of cur.stages)
  for (const tr of st.tracks || [])
    for (const s of tr.subjects || []) {
      subjects.add(s.id);
      for (const tp of s.topics || []) {
        topics.add(tp.id);
        for (const l of tp.lessons || []) lessons.set(l.id, l);
      }
    }

// فصل الدول: معرفات مصر كلها بـ eg- ولا معرف eg- في فلسطين
{
  const isEg = D.endsWith('/eg') || D === 'eg';
  const ids = [...cur.stages.flatMap(s => [s.id, ...(s.tracks || []).flatMap(t => [t.id, ...(t.subjects || []).flatMap(u => [u.id, ...(u.topics || []).flatMap(tp => [tp.id, ...(tp.lessons || []).map(l => l.id)])])])]), ...qz.quizzes.map(z => z.id)];
  for (const id of ids) t(`country prefix ${id}`, isEg ? id.startsWith('eg-') : !id.startsWith('eg-'));
}
// تفرد معرفات الدروس والاختبارات
t('lesson ids unique', lessons.size === cur.stages.flatMap(s => s.tracks || []).flatMap(t => t.subjects || []).flatMap(s => s.topics || []).flatMap(t => t.lessons || []).length);
t('quiz ids unique', new Set(qz.quizzes.map(z => z.id)).size === qz.quizzes.length);

// كل درس له اختبار (تغطية كاملة)
const quizByLesson = new Map(qz.quizzes.filter(z => z.lessonId).map(z => [z.lessonId, z]));
for (const [id, l] of lessons) t(`lesson ${id} has quiz`, quizByLesson.has(id));

// مراجع الاختبارات
for (const z of qz.quizzes) {
  if (z.lessonId) t(`${z.id}: lesson exists`, lessons.has(z.lessonId));
  if (z.topicId) t(`${z.id}: topic exists`, topics.has(z.topicId));
  if (z.subjectId) t(`${z.id}: subject exists`, subjects.has(z.subjectId));
  const qids = new Set();
  for (const q of z.questions) {
    t(`${z.id}/${q.id}: unique`, !qids.has(q.id)); qids.add(q.id);
    t(`${z.id}/${q.id}: explain present`, typeof q.explain === 'string' && q.explain.length >= 10);
    if (q.type === 'mcq') t(`${z.id}/${q.id}: mcq answer index valid`, Array.isArray(q.choices) && q.choices.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length);
    if (q.type === 'tf') t(`${z.id}/${q.id}: tf answer boolean`, typeof q.answer === 'boolean');
    if (q.type === 'written') t(`${z.id}/${q.id}: written has body and modelAnswer`, typeof q.body === 'string' && q.body.length >= 5 && typeof q.modelAnswer === 'string' && q.modelAnswer.length >= 10);
    t(`${z.id}/${q.id}: type known`, ['mcq', 'tf', 'written'].includes(q.type));
    t(`${z.id}/${q.id}: difficulty 1-3`, [1, 2, 3].includes(q.difficulty));
    if (q.type === 'mcq') t(`${z.id}/${q.id}: choices unique`, new Set(q.choices).size === q.choices.length);
  }
}

// متطلبات الدروس تشير لدروس موجودة
for (const [id, l] of lessons) for (const r of l.requires || []) t(`${id}: requires ${r} exists`, lessons.has(r));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
