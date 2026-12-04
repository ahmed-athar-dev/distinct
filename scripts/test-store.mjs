// اختبارات آلية لمنطق المرحلة 1 — يشغّل: node scripts/test-store.mjs
// يختبر store.js الحقيقي مع تعويض localStorage (بيئة Node بلا متصفح).
const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: k => mem.delete(k),
};
const { store } = await import('../assets/js/store.js');

let pass = 0, fail = 0;
const t = (name, cond) => { cond ? pass++ : (fail++, console.log('FAIL ' + name)); };
const reset = () => mem.clear();

// 1) محاولة عادية: معرّف محاولة محفوظ
reset();
store.addResult({ quizId: 'q1', attemptId: 'attempt-1', lessonId: 'l1', topicId: 't1', subjectId: 's1', score: 4, total: 5, answers: [] });
t('attemptId persisted', store.getResults()[0].attemptId === 'attempt-1');

// 2) اختبار تحديد مستوى: 4 سجلات بمعرّف محاولة واحد تُعدّ محاولة واحدة
reset();
for (const tp of ['t1', 't2', 't3', 't4'])
  store.addResult({ quizId: 'q-placement-math', attemptId: 'attempt-9', lessonId: null, topicId: tp, subjectId: 's1', score: 1, total: 2, answers: [] });
t('placement 4 records stored', store.getResults().length === 4);
t('placement counts as ONE attempt', store.countAttempts(store.getResults()) === 1);

// 3) إعادة الاختبار نفسه بمعرّف جديد تزيد العدّاد واحدًا
for (const tp of ['t1', 't2', 't3', 't4'])
  store.addResult({ quizId: 'q-placement-math', attemptId: 'attempt-10', lessonId: null, topicId: tp, subjectId: 's1', score: 2, total: 2, answers: [] });
t('retake adds exactly one attempt', store.countAttempts(store.getResults()) === 2);

// 4) سجلات قديمة بلا attemptId تُعدّ كلٌّ على حدة (لا دمج بالتخمين)
reset();
store.addResult({ quizId: 'q-placement-math', lessonId: null, topicId: 't1', subjectId: 's1', score: 1, total: 1, answers: [] });
store.addResult({ quizId: 'q-placement-math', lessonId: null, topicId: 't2', subjectId: 's1', score: 1, total: 1, answers: [] });
t('legacy rows count individually, no guessing', store.countAttempts(store.getResults()) === 2);
t('legacy rows kept attemptId null', store.getResults().every(r => r.attemptId === null));

// 5) خلط قديم وجديد
store.addResult({ quizId: 'q2', attemptId: 'attempt-20', lessonId: 'l2', topicId: 't5', subjectId: 's1', score: 3, total: 5, answers: [] });
t('mixed legacy+new = 3 attempts', store.countAttempts(store.getResults()) === 3);

// 6) تقدم الاختبار: حفظ وقراءة ومسح بمفتاح مستقل لكل اختبار
reset();
store.saveQuizProgress('q-a', { i: 2, answers: [{ qId: 'x', correct: true }], attemptId: 'attempt-a' });
store.saveQuizProgress('q-b', { i: 1, answers: [], attemptId: 'attempt-b' });
t('progress per quiz independent', store.getQuizProgress('q-a').i === 2 && store.getQuizProgress('q-b').i === 1);
store.clearQuizProgress('q-a');
t('clear only target quiz', store.getQuizProgress('q-a') === null && store.getQuizProgress('q-b') !== null);
t('progress keys distinct in storage', mem.has('nabiq.quizprog.q-b') && !mem.has('nabiq.quizprog.q-a'));


// ---- تقدّم الطالب (المرحلة A) ----
reset();
t('progress empty default', store.getProgress().attempts.length === 0 && Object.keys(store.getProgress().lessons).length === 0);
store.markLesson('l1'); store.markLesson('l1', 'started');
t('lesson completed never regresses', store.getProgress().lessons.l1.status === 'completed');
t('markLesson rejects bad status', store.markLesson('l2', 'x') === null);
store.recordAttempt('q1', 'qq1', true, 2); store.recordAttempt('q1', 'qq2', false);
t('attempts recorded', store.getProgress().attempts.length === 2 && store.getProgress().attempts[0].correct === true);
store.saveReviewItem('l1', { dueAt: '2026-12-10' });
t('review item saved', store.getProgress().review.l1.ease === 2.5);
const g = store.saveGoal({ text: 'هدف' }); store.saveGoal({ ...g, done: true });
t('goal upsert', store.getGoals().length === 1 && store.getGoals()[0].done === true);
store.deleteGoal(g.id); t('goal delete', store.getGoals().length === 0);
t('existing results untouched by progress', store.getResults().length === 0);
store.resetAll(); t('resetAll clears progress', store.getProgress().attempts.length === 0);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
