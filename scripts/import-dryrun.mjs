// تشغيل تجريبي لاستيراد محتوى جديد دون كتابة أي ملف.
// الاستخدام: node scripts/import-dryrun.mjs candidate.json
// الصيغة: { "topics":[{"subjectId":"subj-x","topic":{id,name}}],
//            "lessons":[{"topicId":"top-x","lesson":{id,title,minutes,requires,summary}}],
//           "quizzes":[{id,lessonId,title,questions:[...]}] }
// القواعد: لا يُستبدل معرّف موجود، لا حذف، الأسئلة تتبع قواعد validate-content، ولا روابط غير https.
import fs from 'node:fs';
const rd = f => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const cur = rd('curriculum.json'), qz = rd('quizzes.json').quizzes;
const cand = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const lessonIds = new Set(), topicIds = new Set(), subjIds = new Set();
for (const st of cur.stages) for (const tr of st.tracks || []) for (const s of tr.subjects || []) for (const t of (subjIds.add(s.id), s.topics || [])) { topicIds.add(t.id); for (const l of t.lessons || []) lessonIds.add(l.id); }
const quizIds = new Set(qz.map(z => z.id)), qIds = new Set(qz.flatMap(z => z.questions.map(q => q.id)));
const errs = [], ok = { topics: 0, lessons: 0, quizzes: 0, questions: 0 };
const e = m => errs.push(m);
const newLessons = new Set();
for (const it of cand.topics || []) {
  const t = it.topic || {};
  if (!subjIds.has(it.subjectId)) e(`topic ${t.id}: المادة ${it.subjectId} غير موجودة`);
  if (!/^[a-z0-9-]+$/.test(t.id || '')) e(`topic ${t.id}: معرّف غير صالح`);
  else if (topicIds.has(t.id)) e(`topic ${t.id}: المعرّف موجود (لا استبدال)`);
  if (typeof t.name !== 'string' || t.name.length < 3) e(`topic ${t.id}: اسم ناقص`);
  topicIds.add(t.id); ok.topics++;
}
const hasBadUrl = s => /https?:\/\//i.test(s) && /http:\/\//i.test(s);
for (const it of cand.lessons || []) {
  const l = it.lesson || {};
  if (!topicIds.has(it.topicId)) e(`lesson ${l.id}: topic ${it.topicId} غير موجود`);
  if (!/^[a-z0-9-]+$/.test(l.id || '')) e(`lesson ${l.id}: معرّف غير صالح`);
  else if (lessonIds.has(l.id) || newLessons.has(l.id)) e(`lesson ${l.id}: المعرّف موجود (لا استبدال)`);
  if (typeof l.title !== 'string' || l.title.length < 3) e(`lesson ${l.id}: عنوان ناقص`);
  if (!Number.isInteger(l.minutes) || l.minutes < 1 || l.minutes > 240) e(`lesson ${l.id}: minutes غير صالح`);
  if (typeof l.summary !== 'string' || l.summary.length < 40) e(`lesson ${l.id}: الملخص أقصر من 40 حرفًا`);
  if (hasBadUrl(JSON.stringify(l))) e(`lesson ${l.id}: رابط http غير آمن`);
  newLessons.add(l.id); ok.lessons++;
}
for (const z of cand.quizzes || []) {
  if (quizIds.has(z.id)) e(`quiz ${z.id}: المعرّف موجود (لا استبدال)`);
  if (z.lessonId && !lessonIds.has(z.lessonId) && !newLessons.has(z.lessonId)) e(`quiz ${z.id}: الدرس ${z.lessonId} غير موجود`);
  if (!Array.isArray(z.questions) || !z.questions.length) e(`quiz ${z.id}: بلا أسئلة`);
  for (const q of z.questions || []) {
    if (qIds.has(q.id)) e(`${z.id}/${q.id}: معرّف السؤال موجود`);
    qIds.add(q.id);
    if (typeof q.explain !== 'string' || q.explain.length < 10) e(`${z.id}/${q.id}: الشرح ناقص`);
    if (![1, 2, 3].includes(q.difficulty)) e(`${z.id}/${q.id}: difficulty`);
    if (q.type === 'mcq') { if (!Array.isArray(q.choices) || q.choices.length < 2 || new Set(q.choices).size !== q.choices.length || !Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.choices.length) e(`${z.id}/${q.id}: خيارات أو فهرس الإجابة`); }
    else if (q.type === 'tf') { if (typeof q.answer !== 'boolean') e(`${z.id}/${q.id}: tf`); }
    else if (q.type === 'written') { if (typeof q.body !== 'string' || q.body.length < 5 || typeof q.modelAnswer !== 'string' || q.modelAnswer.length < 10) e(`${z.id}/${q.id}: written`); }
    else e(`${z.id}/${q.id}: نوع غير معروف`);
    ok.questions++;
  }
  ok.quizzes++;
}
console.log(errs.length ? errs.map(x => 'خطأ: ' + x).join('\n') : 'لا أخطاء');
console.log(`النتيجة: ${errs.length ? 'مرفوض' : 'صالح'} | وحدات ${ok.topics} | دروس ${ok.lessons} | اختبارات ${ok.quizzes} | أسئلة ${ok.questions} | لم يُكتب أي ملف`);
process.exit(errs.length ? 1 : 0);
