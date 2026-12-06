// نظام الإنجازات (منطق خالص): نقاط وجهد، مستويات، أوسمة إتمام الوحدات، وتحديات أسبوعية.
// كله يُحسب من بيانات هذا الجهاز الفعلية (دروس مكتملة، نتائج، محاولات) بلا تخزين إضافي ولا لوحة ترتيب ولا خسارة نقاط.
export const LEVELS = [
  [0, 'بداية الطريق'], [40, 'متعلم نشيط'], [100, 'مجتهد'], [200, 'متقدم'], [350, 'متمكن'],
  [550, 'متميز'], [800, 'ماهر'], [1100, 'خبير'], [1500, 'رائد'], [2000, 'حكيم'],
];
export const POINTS = { lesson: 10, quiz: 5, quizMastery: 5, unit: 15, day: 5, challenge: 20, answersPerDayCap: 30 };

const pad = n => String(n).padStart(2, '0');
export const dayKey = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
// بداية الأسبوع: السبت (محلي)
export function weekStart(d) {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 1) % 7));
  return x;
}
export const weekId = d => dayKey(weekStart(d));

const POOL = [
  { id: 'lessons3', title: 'أكمل 3 دروس', metric: 'lessons', target: 3 },
  { id: 'lessons5', title: 'أكمل 5 دروس', metric: 'lessons', target: 5 },
  { id: 'quizzes3', title: 'أنهِ 3 اختبارات', metric: 'quizzes', target: 3 },
  { id: 'quizzes5', title: 'أنهِ 5 اختبارات', metric: 'quizzes', target: 5 },
  { id: 'answers30', title: 'أجب عن 30 سؤالًا', metric: 'answers', target: 30 },
  { id: 'answers60', title: 'أجب عن 60 سؤالًا', metric: 'answers', target: 60 },
  { id: 'mastery1', title: 'احصل على 80% أو أكثر في اختبار', metric: 'mastery', target: 1 },
  { id: 'mastery2', title: 'احصل على 80% أو أكثر في اختبارين', metric: 'mastery', target: 2 },
  { id: 'days3', title: 'ادرس في 3 أيام مختلفة', metric: 'days', target: 3 },
  { id: 'days4', title: 'ادرس في 4 أيام مختلفة', metric: 'days', target: 4 },
];
// ثلاثة تحديات متنوعة المقياس، تتحدد من معرّف الأسبوع فقط (ثابتة لمن يفتح الصفحة أكثر من مرة)
export function challengesFor(wid) {
  let h = 0; for (const c of wid) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const byMetric = {}; for (const c of POOL) (byMetric[c.metric] ||= []).push(c);
  const metrics = Object.keys(byMetric);
  const pick = [];
  for (let k = 0; pick.length < 3 && k < 20; k++) {
    const m = metrics[(h + k * 7) % metrics.length];
    if (pick.some(p => p.metric === m)) continue;
    const arr = byMetric[m]; pick.push(arr[(h >>> (k + 1)) % arr.length]);
  }
  return pick;
}

// تجميع الأحداث الفعلية: [{type, at}]
export function eventsFrom({ lessons = {}, results = [], attempts = [] }) {
  const ev = [];
  for (const [id, v] of Object.entries(lessons)) if (v && v.status === 'completed' && v.completedAt) ev.push({ type: 'lesson', at: v.completedAt, id });
  const seen = new Set();
  for (const r of results) {
    if (!r || !r.at || !r.total) continue;
    const k = r.attemptId || r.id; if (seen.has(k)) continue; seen.add(k);
    ev.push({ type: 'quiz', at: r.at, pct: Math.round(100 * r.score / r.total), quizId: r.quizId });
  }
  for (const a of attempts) if (a && a.ts && a.correct) ev.push({ type: 'correct', at: a.ts });
  for (const a of attempts) if (a && a.ts) ev.push({ type: 'answer', at: a.ts });
  return ev;
}
function metricsIn(ev, from, to) {
  const m = { lessons: 0, quizzes: 0, answers: 0, mastery: 0, days: 0 }; const days = new Set();
  for (const e of ev) {
    const t = new Date(e.at).getTime(); if (!(t >= from && t < to)) continue;
    days.add(dayKey(e.at));
    if (e.type === 'lesson') m.lessons++;
    else if (e.type === 'quiz') { m.quizzes++; if (e.pct >= 80) m.mastery++; }
    else if (e.type === 'answer') m.answers++;
  }
  m.days = days.size; return m;
}

// topics: [{id, name, lessonIds}] من المنهاج الحالي
export function compute({ lessons = {}, results = [], attempts = [] }, topics = [], now = new Date()) {
  const ev = eventsFrom({ lessons, results, attempts });
  const lessonsDone = ev.filter(e => e.type === 'lesson').length;
  const quizzes = ev.filter(e => e.type === 'quiz');
  const masteryQuizzes = quizzes.filter(e => e.pct >= 80).length;
  const activeDays = new Set(ev.map(e => dayKey(e.at)));
  const answers = ev.filter(e => e.type === 'answer').length;
  // نقاط الجهد: إجابات بحد يومي كي لا يتحول الأمر إلى تعبئة بلا تعلم
  const perDay = {}; for (const e of ev) if (e.type === 'answer') perDay[dayKey(e.at)] = (perDay[dayKey(e.at)] || 0) + 1;
  const answerPts = Object.values(perDay).reduce((s, n) => s + Math.min(n, POINTS.answersPerDayCap), 0);

  // أوسمة الوحدات
  const done = id => lessons[id] && lessons[id].status === 'completed';
  const units = topics.filter(t => (t.lessonIds || []).length >= 2 && t.lessonIds.every(done)).map(t => ({ id: t.id, name: t.name }));

  // التحديات: الأسبوع الحالي + ما أُنجز في أسابيع سابقة (للنقاط)
  const wsNow = weekStart(now), week = weekId(now), WEEK = 7 * 864e5;
  const first = ev.length ? weekStart(ev.reduce((a, e) => (new Date(e.at) < new Date(a) ? e.at : a), ev[0].at)) : wsNow;
  let doneChallenges = 0, current = [];
  for (let s = new Date(first); s <= wsNow; s = new Date(s.getTime() + WEEK)) {
    s.setHours(0, 0, 0, 0);
    const m = metricsIn(ev, s.getTime(), s.getTime() + WEEK), wid = dayKey(s);
    const list = challengesFor(wid).map(c => ({ ...c, value: Math.min(m[c.metric], c.target), done: m[c.metric] >= c.target }));
    doneChallenges += list.filter(c => c.done).length;
    if (wid === week) current = list;
  }
  if (!current.length) { const m = metricsIn(ev, wsNow.getTime(), wsNow.getTime() + WEEK); current = challengesFor(week).map(c => ({ ...c, value: Math.min(m[c.metric], c.target), done: m[c.metric] >= c.target })); }

  const points = lessonsDone * POINTS.lesson + quizzes.length * POINTS.quiz + masteryQuizzes * POINTS.quizMastery + units.length * POINTS.unit + activeDays.size * POINTS.day + answerPts + doneChallenges * POINTS.challenge;
  let li = 0; for (let i = 0; i < LEVELS.length; i++) if (points >= LEVELS[i][0]) li = i;
  const next = LEVELS[li + 1] || null;
  const level = { index: li + 1, name: LEVELS[li][1], from: LEVELS[li][0], next: next ? next[0] : null, nextName: next ? next[1] : null, pct: next ? Math.round(100 * (points - LEVELS[li][0]) / (next[0] - LEVELS[li][0])) : 100 };

  // shape: شكل الوسام، tier: bronze|silver|gold، value/target: تقدّم الوسام المقفل
  const B = (id, title, desc, value, target, icon, shape, tier) => ({ id, title, desc, earned: value >= target, icon, shape, tier, value: Math.min(value, target), target });
  const badges = [
    B('first-lesson', 'الخطوة الأولى', 'أكمل درسك الأول', lessonsDone, 1, 'rocket', 'star', 'bronze'),
    B('lessons-10', 'عشرة دروس', 'أكمل 10 دروس', lessonsDone, 10, 'book-open', 'medal', 'silver'),
    B('lessons-50', 'خمسون درسًا', 'أكمل 50 درسًا', lessonsDone, 50, 'library', 'trophy', 'gold'),
    B('first-quiz', 'أول اختبار', 'أنهِ اختبارًا واحدًا', quizzes.length, 1, 'clipboard-check', 'medal', 'bronze'),
    B('quizzes-10', 'عشرة اختبارات', 'أنهِ 10 اختبارات', quizzes.length, 10, 'list-checks', 'shield', 'silver'),
    B('mastery-5', 'إتقان', 'احصل على 80% أو أكثر في 5 اختبارات', masteryQuizzes, 5, 'target', 'star', 'gold'),
    B('days-3', 'ثلاثة أيام', 'ادرس في 3 أيام مختلفة', activeDays.size, 3, 'calendar', 'shield', 'bronze'),
    B('days-7', 'أسبوع من الجهد', 'ادرس في 7 أيام مختلفة (ليست بالضرورة متتالية)', activeDays.size, 7, 'calendar-days', 'medal', 'silver'),
    B('answers-100', 'مئة سؤال', 'أجب عن 100 سؤال', answers, 100, 'lightbulb', 'trophy', 'gold'),
    B('challenge-1', 'متحدٍّ', 'أنجز تحديًا أسبوعيًا', doneChallenges, 1, 'flag', 'shield', 'silver'),
  ];
  return { points, level, badges, units, challenges: current, week, stats: { lessonsDone, quizzes: quizzes.length, masteryQuizzes, activeDays: activeDays.size, answers, doneChallenges } };
}
