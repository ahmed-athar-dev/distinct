// اختبارات أدوات المحتوى: تشغيل: node scripts/test-cms.mjs
import { readFileSync } from 'node:fs';
import { validateCandidate, mergeCandidate, buildCandidateFromForm } from '../assets/js/cms.js';
const rd = n => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const cur = rd('curriculum'), qz = rd('quizzes'), res = rd('resources');
let pass = 0, fail = 0;
const t = (n, c) => { if (c) pass++; else { fail++; console.log('FAIL', n); } };
const clone = x => JSON.parse(JSON.stringify(x));
// 1) البيانات الحالية (فيها معرّفات أسئلة مكررة قديمة بين اختبارين) تمر في الاستيراد دون تعديل
const all = qz.quizzes.flatMap(z => z.questions.map(q => q.id));
const dup = [...new Set(all.filter((x, i) => all.indexOf(x) !== i))];
t('legacy duplicates exist (8)', dup.length === 8);
const empty = mergeCandidate(cur, qz, {}, res);
t('empty candidate round-trips', empty.errs.length === 0);
t('round-trip curriculum identical', JSON.stringify(empty.merged.curriculum) === JSON.stringify(cur));
t('round-trip quizzes identical (legacy ids untouched)', JSON.stringify(empty.merged.quizzes) === JSON.stringify(qz));
t('round-trip resources identical', JSON.stringify(empty.merged.resources) === JSON.stringify(res));
// 2) مرشح صالح
const subj = 'subj-bio', topic = 'top-bio-cell-dna';
const good = () => ({
  topics: [{ subjectId: subj, topic: { id: 'top-test-new', name: 'وحدة اختبار' } }],
  lessons: [{ topicId: 'top-test-new', lesson: { id: 'les-test-new', title: 'درس اختبار', minutes: 20, requires: [], summary: 'ملخص تجريبي أطول من أربعين حرفًا ليمر فحص الطول المطلوب.', points: ['نقطة'], terms: [], examples: [], reviewStatus: 'original-intro', refs: ['res-test-new'] } }],
  quizzes: [{ id: 'q-test-new', lessonId: 'les-test-new', topicId: 'top-test-new', subjectId: subj, title: 'اختبار', questions: [{ id: 'qtn1', type: 'tf', body: 'عبارة صحيحة.', answer: true, explain: 'شرح كاف للسؤال.', difficulty: 1 }] }],
  resources: [{ id: 'res-test-new', title: 'مصدر', org: 'جهة', type: 'مرجع', language: 'العربية', url: 'https://example.org/page', description: 'وصف المصدر', subjects: [subj], license: 'ترخيص مقروء', verified: 'fetched', verified_at: '2026-11-30' }],
});
const ok = mergeCandidate(cur, qz, good(), res);
t('good candidate accepted', ok.errs.length === 0 && ok.ok.resources === 1 && ok.ok.questions === 1);
t('merge keeps legacy and adds', ok.merged.quizzes.quizzes.length === qz.quizzes.length + 1 && ok.merged.resources.resources.length === res.resources.length + 1);
t('inputs not mutated', JSON.stringify(cur) === JSON.stringify(rd('curriculum')));
// 3) رفض تصادم معرّفات الأسئلة الجديدة
const rej = (name, mut, frag) => { const c = good(); mut(c); const v = validateCandidate(cur, qz, c, res); t(name, v.errs.length > 0 && (!frag || v.errs.some(x => x.includes(frag)))); };
rej('new question id colliding with a legacy shared id', c => { c.quizzes[0].questions[0].id = 'qim1'; }, 'معرّف السؤال موجود');
rej('new question id colliding with an ordinary existing id', c => { c.quizzes[0].questions[0].id = 'qbge1'; }, 'معرّف السؤال موجود');
rej('duplicate new question id inside candidate', c => { c.quizzes[0].questions.push({ ...c.quizzes[0].questions[0] }); }, 'معرّف السؤال موجود');
rej('duplicate new question id across two new quizzes', c => { c.quizzes.push({ ...clone(c.quizzes[0]), id: 'q-test-new2' }); }, 'معرّف السؤال موجود');
rej('existing quiz id', c => { c.quizzes[0].id = 'q-bio-cell-parts'; }, 'المعرّف موجود');
// 4) مصادر ومراجع وحالة المراجعة
rej('lesson ref to missing resource', c => { c.lessons[0].lesson.refs = ['res-nope']; }, 'غير موجود');
rej('reviewStatus other than original-intro', c => { c.lessons[0].lesson.reviewStatus = 'teacher-reviewed'; }, 'original-intro');
rej('missing reviewStatus', c => { delete c.lessons[0].lesson.reviewStatus; }, 'original-intro');
rej('resource http url', c => { c.resources[0].url = 'http://example.org/'; }, 'https');
rej('resource without license', c => { c.resources[0].license = ''; }, 'license');
rej('resource unverified', c => { c.resources[0].verified = 'maybe'; }, 'fetched');
rej('resource without date', c => { delete c.resources[0].verified_at; }, 'تاريخ');
rej('resource id exists', c => { c.resources[0].id = 'res-medlineplus-dna'; c.lessons[0].lesson.refs = ['res-medlineplus-dna']; }, 'المعرّف موجود');
rej('resource unknown subject', c => { c.resources[0].subjects = ['subj-x']; }, 'المواد');
rej('lesson id exists', c => { c.lessons[0].lesson.id = 'les-bio-cell-parts'; }, 'المعرّف موجود');
rej('lesson requires missing', c => { c.lessons[0].lesson.requires = ['les-nope']; }, 'المتطلب');
rej('mcq duplicate choices', c => { c.quizzes[0].questions[0] = { id: 'qtn1', type: 'mcq', body: 'س', choices: ['أ', 'أ'], answer: 0, explain: 'شرح كاف للسؤال.', difficulty: 1 }; }, 'الخيارات');
// 5) مرشح بمصدر يشير إليه درس موجود بدل جديد
{ const c = { lessons: [], quizzes: [], resources: [good().resources[0]] }; t('resource-only candidate accepted', mergeCandidate(cur, qz, c, res).errs.length === 0); }
// 6) النموذج يبني الصيغة نفسها
{ const c = buildCandidateFromForm({ subjectId: subj, topicId: topic, newTopic: null,
  lesson: { id: 'les-test-f', title: 'درس نموذج', minutes: '25', summary: 'ملخص تجريبي أطول من أربعين حرفًا ليمر فحص الطول المطلوب.', points: 'أ\nب', terms: 'مصطلح | تعريف', examples: '', requires: 'les-bio-cell-parts', refs: 'res-medlineplus-cell' },
  quiz: { id: 'q-test-f', title: 'اختبار', questions: [{ id: 'qzx1', type: 'mcq', body: 'س؟', choices: 'أ\nب\nج', answer: '2', explain: 'شرح كاف للسؤال.', difficulty: '2' }, { id: 'qzx2', type: 'written', body: 'اشرح ذلك', modelAnswer: 'إجابة نموذجية كافية', explain: 'شرح كاف للسؤال.', difficulty: '3' }] }, resource: {} });
  const m = mergeCandidate(cur, qz, c, res);
  t('form output valid', m.errs.length === 0); if (m.errs.length) console.log(m.errs); t('form output unpublished flag', c.published === false);
  t('form mcq answer is zero-based', c.quizzes[0].questions[0].answer === 1);
  t('form lesson always original-intro', c.lessons[0].lesson.reviewStatus === 'original-intro'); }
console.log(`test-cms: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
