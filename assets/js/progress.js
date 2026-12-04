// حسابات صفحة «ملفي» من البيانات الحقيقية فقط — لا أرقام وهمية ولا إنجازات بلا حدث فعلي
import { store } from './store.js';

export function walkLessons(cur) {
  const map = {};
  for (const st of cur.stages || []) for (const tr of st.tracks || []) for (const sub of tr.subjects || [])
    for (const tp of sub.topics || []) for (const l of tp.lessons || [])
      map[l.id] ||= { id: l.id, title: l.title, subjectId: sub.id, subject: sub.name, topicId: tp.id, topic: tp.name };
  return map;
}

export function buildProfile(cur) {
  const profile = store.getProfile();
  const stage = cur.stages.find(s => s.id === profile?.stageId);
  const track = stage?.tracks?.find(t => t.id === profile?.trackId);
  const mySubjects = (track?.subjects || []).filter(s => profile?.subjects?.includes(s.id));
  const lessons = walkLessons(cur);
  const prog = store.getProgress();
  const results = store.getResults();
  const mastery = store.getMastery();
  const topicName = {};
  for (const l of Object.values(lessons)) topicName[l.topicId] ||= { name: l.topic, subject: l.subject };

  // سجل الدروس المكتملة (حدث فعلي: إنهاء اختبار الدرس)
  const completed = Object.entries(prog.lessons)
    .filter(([, v]) => v.status === 'completed')
    .map(([id, v]) => ({ id, at: v.completedAt, ...(lessons[id] || { title: id, subject: '' }) }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));

  // إتقان لكل درس من نتائجه الفعلية (أفضل/آخر نسبة)
  const perLesson = {};
  for (const r of results) {
    if (!r.lessonId || !r.total) continue;
    const e = perLesson[r.lessonId] ||= { attempts: 0, correct: 0, total: 0, lastAt: null };
    e.attempts++; e.correct += r.score; e.total += r.total; e.lastAt = r.at;
  }
  const lessonMastery = Object.entries(perLesson).map(([id, e]) => {
    const pct = Math.round(100 * e.correct / e.total);
    return { id, pct, attempts: e.attempts, ...(lessons[id] || { title: id, subject: '' }) };
  });

  const topics = Object.entries(mastery).map(([id, m]) => ({ id, ...m, ...(topicName[id] || { name: id, subject: '' }) }));
  const strengths = topics.filter(t => t.status === 'mastered').sort((a, b) => b.pct - a.pct).slice(0, 5);
  const weaknesses = topics.filter(t => t.status === 'review').sort((a, b) => a.pct - b.pct).slice(0, 5);

  const quizRows = results.slice(-10).reverse().map(r => ({ title: lessons[r.lessonId]?.title || (topicName[r.topicId]?.name) || 'اختبار', pct: r.total ? Math.round(100 * r.score / r.total) : 0, score: r.score, total: r.total, at: r.at }));

  const attemptCount = store.countAttempts(results);
  const goals = prog.goals;
  const achievements = [
    { id: 'first-quiz', title: 'أول اختبار', desc: 'أنهيت اختبارك الأول', done: attemptCount >= 1 },
    { id: 'five-quizzes', title: 'خمسة اختبارات', desc: 'أنهيت 5 اختبارات', done: attemptCount >= 5 },
    { id: 'first-lesson', title: 'أول درس مكتمل', desc: 'أنهيت اختبار درس كامل', done: completed.length >= 1 },
    { id: 'ten-lessons', title: 'عشرة دروس', desc: 'أكملت 10 دروس', done: completed.length >= 10 },
    { id: 'first-mastered', title: 'أول موضوع متقن', desc: 'وصلت إلى 80% أو أكثر في موضوع بمحاولتين على الأقل', done: strengths.length >= 1 },
    { id: 'first-goal', title: 'أول هدف منجز', desc: 'أنجزت هدفًا وضعته بنفسك', done: goals.some(g => g.done) },
  ];
  return { profile, stage, track, mySubjects, completed, lessonMastery, topics, strengths, weaknesses, quizRows, attemptCount, goals, achievements };
}
