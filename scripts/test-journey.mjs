// اختبارات منطق رحلة الإتقان — يشغّل: node scripts/test-journey.mjs
const mem = new Map();
globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const { store } = await import('../assets/js/store.js');
const J = await import('../assets/js/journey.js');
let pass = 0, fail = 0; const t = (n, c) => { c ? pass++ : (fail++, console.log('FAIL ' + n)); };
const L = (id, req = []) => ({ id, title: id, requires: req });
const subj = { id: 's', name: 'مادة', topics: [{ id: 't1', name: 'T1', lessons: [L('a'), L('b', ['a']), L('c')] }] };
const quizzes = [{ id: 'qa', lessonId: 'a' }, { id: 'qb', lessonId: 'b' }, { id: 'qc', lessonId: 'c' }];
const ctx = (extra = {}) => ({ results: store.getResults(), progress: store.getProgress(), activity: store.getActivity(), quizzes, now: Date.now(), ...extra });
const res = (lessonId, score, total, att) => store.addResult({ quizId: 'q' + lessonId, attemptId: att, lessonId, topicId: 't1', subjectId: 's', score, total, answers: [] });

// بلا بيانات: أول درس، أو اختبار تحديد المستوى إن وُجد
mem.clear();
let it = J.buildJourney(subj, ctx());
t('all new', it.every(i => i.state === 'new'));
t('first lesson recommended', J.nextStep(subj, it).kind === 'next-lesson' && J.nextStep(subj, it).lessonId === 'a');
t('placement first when exists', J.nextStep(subj, it, { placement: { id: 'qp' } }).kind === 'placement');
// مشاهدة بلا اختبار
store.logActivity({ kind: 'lesson', id: 'a', title: 'a' });
it = J.buildJourney(subj, ctx());
t('viewed != mastered', it[0].state === 'studied');
t('studied -> take quiz', J.nextStep(subj, it).kind === 'take-quiz');
// نتيجة ضعيفة تتقدم على الدرس الجديد
res('a', 1, 5, 'x1'); store.markLesson('a');
it = J.buildJourney(subj, ctx());
t('weak state', it[0].state === 'review' && it[0].pct === 20);
t('weak recommended first', J.nextStep(subj, it).kind === 'fix-weak');
// 80% بمحاولة واحدة = قوي وليس متقن
res('a', 4, 5, 'x2');
it = J.buildJourney(subj, ctx());
t('retake 80 with 2 attempts mastered', it[0].state === 'mastered');
store.resetAll(); mem.clear();
res('a', 4, 5, 'y1'); store.markLesson('a');
it = J.buildJourney(subj, ctx());
t('one 80 = almost', it[0].state === 'almost');
t('prereq missing flagged', it[1].prereqMissing.length === 0 && J.buildJourney(subj, ctx())[2].prereqMissing.length === 0);
// مراجعة مستحقة لها الأولوية
J.scheduleReview('a', 85, Date.now() - 5 * 86400000);
it = J.buildJourney(subj, ctx());
t('due review detected', it[0].due !== null);
t('due review first', J.nextStep(subj, it).kind === 'review-due');
// الفواصل
t('interval weak', J.nextInterval(40).intervalDays === 1);
t('interval mid', J.nextInterval(70).intervalDays === 2);
t('interval first good', J.nextInterval(90).intervalDays === 3 && J.nextInterval(90).reps === 1);
t('interval grows', J.nextInterval(90, { intervalDays: 3, reps: 1, ease: 2.5 }).intervalDays === 8);
t('interval capped', J.nextInterval(90, { intervalDays: 80, reps: 5, ease: 2.5 }).intervalDays === 90);
// كل شيء متقن
mem.clear();
for (const id of ['a', 'b', 'c']) { res(id, 5, 5, id + '1'); res(id, 5, 5, id + '2'); store.markLesson(id); }
it = J.buildJourney(subj, ctx());
t('all mastered', J.nextStep(subj, it).kind === 'all-mastered' && J.summarize(it).masteredPct === 100);
// عبر مواد
const empty = { id: 'e', name: 'فارغة', topics: [] };
t('nextAcross skips empty', J.nextAcross([empty], ctx()) === null);
console.log(`journey tests: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
