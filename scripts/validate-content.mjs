// تحقق سلامة محتوى المنصة — يشغّل: node scripts/validate-content.mjs
// يفحص: المراجع المتبادلة، إلزامية الشرح، صحة فهارس الإجابات، تغطية الاختبارات للدروس.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { findWrittenCuts, newWrittenCuts, retiredWrittenCuts, readWrittenCutBaseline, createWrittenShardCheck } from './written-cut-guard.mjs';
const D = process.env.DATA_DIR || 'data'; // data (فلسطين) أو data/eg (مصر)
const cur = JSON.parse(readFileSync(D+'/curriculum.json', 'utf8'));
const qz = JSON.parse(readFileSync(D+'/quizzes.json', 'utf8'));

let pass = 0, fail = 0;
const t = (name, cond) => { cond ? pass++ : (fail++, console.log('FAIL ' + name)); };

const lessons = new Map(), lessonSubjects = new Map(), topics = new Set(), subjects = new Set();
for (const st of cur.stages)
  for (const tr of st.tracks || [])
    for (const s of tr.subjects || []) {
      subjects.add(s.id);
      for (const tp of s.topics || []) {
        topics.add(tp.id);
        for (const l of tp.lessons || []) { lessons.set(l.id, l); lessonSubjects.set(l.id, s.id); }
      }
    }

// فصل الدول: معرفات مصر كلها بـ eg- ولا معرف eg- في فلسطين
{
  const isEg = D.endsWith('/eg') || D === 'eg', isJo = D.endsWith('/jo') || D === 'jo';
  const ids = [...cur.stages.flatMap(s => [s.id, ...(s.tracks || []).flatMap(t => [t.id, ...(t.subjects || []).flatMap(u => [u.id, ...(u.topics || []).flatMap(tp => [tp.id, ...(tp.lessons || []).map(l => l.id)])])])]), ...qz.quizzes.map(z => z.id)];
  for (const id of isJo ? ids.slice(0, ids.length - qz.quizzes.length) : ids) t(`country prefix ${id}`, isEg ? id.startsWith('eg-') : isJo ? id.startsWith('jo-') : !id.startsWith('eg-') && !id.startsWith('jo-'));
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
    if (q.type === 'written' || q.type === 'essay') t(`${z.id}/${q.id}: written has body and modelAnswer`, typeof q.body === 'string' && q.body.length >= 5 && typeof q.modelAnswer === 'string' && q.modelAnswer.length >= 10);
    t(`${z.id}/${q.id}: type known`, ['mcq', 'tf', 'written', 'essay'].includes(q.type));
    t(`${z.id}/${q.id}: difficulty 1-3`, [1, 2, 3].includes(q.difficulty));
    if (q.type === 'mcq') t(`${z.id}/${q.id}: choices unique`, new Set(q.choices).size === q.choices.length);
  }
}

// حقول اختيارية (المرحلة A): كلها اختيارية؛ الغائب لا يفشل. القيمة الافتراضية للعناصر القديمة: needs_teacher_review.
const REVIEW = ['approved', 'needs_teacher_review', 'experimental'];
const okSource = v => v === undefined || (typeof v === 'string' && v.length >= 3) || (v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(x => typeof x === 'string' || typeof x === 'number'));
for (const [id, l] of lessons) {
  if (l.review_status !== undefined) t(`${id}: review_status valid`, REVIEW.includes(l.review_status));
  t(`${id}: source valid`, okSource(l.source));
}
for (const z of qz.quizzes) {
  if (z.review_status !== undefined) t(`${z.id}: review_status valid`, REVIEW.includes(z.review_status));
  t(`${z.id}: source valid`, okSource(z.source));
  for (const q of z.questions) {
    if (q.review_status !== undefined) t(`${z.id}/${q.id}: review_status valid`, REVIEW.includes(q.review_status));
    t(`${z.id}/${q.id}: source valid`, okSource(q.source));
    if (q.lesson_id !== undefined) t(`${z.id}/${q.id}: lesson_id exists`, lessons.has(q.lesson_id));
    if (q.unit_id !== undefined) t(`${z.id}/${q.id}: unit_id exists`, topics.has(q.unit_id));
  }
}

// متطلبات الدروس تشير لدروس موجودة
for (const [id, l] of lessons) for (const r of l.requires || []) t(`${id}: requires ${r} exists`, lessons.has(r));

// Publication review for literal-looking markup outside code spans. Rendering safety does not depend on this list.
const markupBaseline = JSON.parse(readFileSync(new URL('./choice-markup-baseline.json', import.meta.url), 'utf8')).choices;
const country = /(?:^|\/)(jo|eg)\/?$/.exec(D)?.[1] || 'ps';
const stripCodeSpans = s => s.replace(/``[^`]*``/g, '').replace(/`[^`]*`/g, '');
function validateChoices(source, quizzes) {
  for (const z of quizzes) for (const q of z.questions || []) {
    if (q.type !== 'mcq' || !Array.isArray(q.choices)) continue;
    for (const [ci, c] of q.choices.entries()) {
      const key = `${country}/${z.id}/${q.id}`;
      t(`${source} ${key}: choice #${ci} is text`, typeof c === 'string' && c.trim().length > 0);
      if (typeof c !== 'string' || !/<\/?[a-zA-Z!]/.test(stripCodeSpans(c))) continue;
      const hash = createHash('sha256').update(c).digest('hex');
      t(`${source} ${key}: markup-like text in choice #${ci} reviewed`, (markupBaseline[key] || []).includes(hash));
    }
  }
}
validateChoices('canonical', qz.quizzes);
const readData = file => JSON.parse(readFileSync(`${D}/${file}`, 'utf8'));
const liteLessonSubjects = new Map();
for (const st of readData('curriculum.lite.json').stages) for (const tr of st.tracks || []) for (const s of tr.subjects || []) {
  for (const tp of s.topics || []) for (const l of tp.lessons || []) {
    if (liteLessonSubjects.has(l.id)) throw Error(`Duplicate lite lesson route: ${l.id}`);
    liteLessonSubjects.set(l.id, s.id);
  }
}
const writtenShards = createWrittenShardCheck(qz.quizzes, readData('quizzes.lite.json').quizzes, lessons, lessonSubjects,
  liteLessonSubjects, sid => readData(`lessons/${sid}.json`), t);
for (const file of readdirSync(`${D}/quizzes`).filter(name => name.endsWith('.json'))) {
  const shard = readData(`quizzes/${file}`).quizzes;
  writtenShards.observe(file.slice(0, -5), shard);
  validateChoices(file, shard);
}
writtenShards.finish();
const exams = JSON.parse(readFileSync(`${D}/exams.json`, 'utf8'));
validateChoices('exams', Object.values(exams.subjects).flat());

// Written summary-copy cuts: known debt stays visible, while any new or changed key fails.
const writtenBaseline = readWrittenCutBaseline(() => readFileSync(new URL('./written-cut-baseline.json', import.meta.url), 'utf8'));
const { hits: writtenCuts, covered, unbound } = findWrittenCuts(country, qz.quizzes, lessons);
const writtenNew = newWrittenCuts(writtenCuts, writtenBaseline);
const writtenNewSet = new Set(writtenNew);
for (const key of writtenCuts.keys()) console.log(`${writtenNewSet.has(key) ? 'NEW' : 'KNOWN'} written-cut ${key}`);
const retired = retiredWrittenCuts(country, writtenCuts, writtenBaseline);
for (const key of retired) console.log(`RETIRED written-cut ${key}`);
console.log(`written cuts ${country}: ${writtenCuts.size} findings; ${writtenNew.length} new or changed; ${retired.length} retired; ${covered} bound written items; ${unbound} unbound (not compared)`);
t('no new written summary-copy cuts', writtenNew.length === 0);
// Remove baseline entries alongside their repairs so a later reintroduction cannot pass.
t('no retired written-cut baseline entries', retired.length === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exitCode = fail ? 1 : 0;
