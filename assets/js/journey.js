// رحلة الإتقان (المرحلة C): منطق خالص بلا DOM، يقرأ بيانات الطالب الفعلية فقط.
// لا يعتبر فتح الدرس دليل فهم. كل حالة قابلة للتفسير بقاعدة مكتوبة في RULES.
import { egRelatedLessonIds } from './eg-legacy.js';
import { store } from './store.js';

export const RULES = {
  weak: 60,      // أقل من 60% في آخر محاولة: يحتاج مراجعة
  mastered: 80,  // 80% فأكثر في آخر محاولة مع محاولتين على الأقل: متقن (نفس قاعدة getMastery)
};
export const STATES = {
  new: 'لم تبدأ', studied: 'شاهدت الشرح', review: 'يحتاج مراجعة', practice: 'قيد التدريب',
  almost: 'قوي — أعد الاختبار للتأكيد', mastered: 'متقن',
};

// فترات المراجعة المتباعدة بالأيام حسب النتيجة (تبسيط من SM-2): تتضاعف مع كل مراجعة ناجحة
export function nextInterval(pct, prev = { intervalDays: 0, reps: 0, ease: 2.5 }) {
  if (pct < RULES.weak) return { intervalDays: 1, reps: 0, ease: Math.max(1.3, (prev.ease || 2.5) - 0.2) };
  if (pct < RULES.mastered) return { intervalDays: 2, reps: prev.reps || 0, ease: prev.ease || 2.5 };
  const reps = (prev.reps || 0) + 1;
  const days = reps === 1 ? 3 : Math.round((prev.intervalDays || 3) * (prev.ease || 2.5));
  return { intervalDays: Math.min(days, 90), reps, ease: Math.min(3, (prev.ease || 2.5) + 0.05) };
}

// يجدول مراجعة لاحقة بعد اختبار درس (خطوة 7 من الرحلة)
export function scheduleReview(lessonId, pct, now = Date.now()) {
  if (!lessonId || !Number.isFinite(pct)) return null;
  const prev = store.getProgress().review['lesson:' + lessonId];
  const n = nextInterval(pct, prev);
  return store.saveReviewItem('lesson:' + lessonId, { dueAt: new Date(now + n.intervalDays * 86400000).toISOString(), ...n });
}

// حالة كل درس في مادة: [{lesson, topic, state, pct, attempts, wrong, due, ...}]
export function buildJourney(subject, { results, progress, activity = [], quizzes = [], now = Date.now() }) {
  const byLesson = {};
  for (const r of results) {
    if (!r.lessonId || !r.total) continue;
    (byLesson[r.lessonId] ||= []).push(r);
  }
  const viewed = new Set(activity.filter(a => a.kind === 'lesson').map(a => a.id));
  const quizOf = {};
  for (const q of quizzes) if (q.lessonId && !quizOf[q.lessonId]) quizOf[q.lessonId] = q;
  const lastAnswer = {}; // سؤال -> آخر إجابة
  for (const a of progress.attempts || []) lastAnswer[a.quizId + '|' + a.questionId] = a;
  const wrongOf = {};
  for (const a of Object.values(lastAnswer)) if (!a.correct) wrongOf[a.quizId] = (wrongOf[a.quizId] || 0) + 1;

  const items = [];
  for (const topic of subject.topics || []) for (const lesson of topic.lessons || []) {
    const rs = egRelatedLessonIds(lesson.id).flatMap(id => byLesson[id] || []).sort((x, y) => String(x.at).localeCompare(String(y.at)));
    const attempts = store.countAttempts(rs);
    const last = rs[rs.length - 1];
    const pct = last ? Math.round(100 * last.score / last.total) : null;
    const best = rs.length ? Math.max(...rs.map(r => Math.round(100 * r.score / r.total))) : null;
    let state = 'new';
    if (last) state = pct < RULES.weak ? 'review' : pct < RULES.mastered ? 'practice' : attempts >= 2 ? 'mastered' : 'almost';
    else if (viewed.has(lesson.id)) state = 'studied';
    const quiz = quizOf[lesson.id] || null;
    const rv = progress.review['lesson:' + lesson.id];
    const due = rv && new Date(rv.dueAt).getTime() <= now ? new Date(rv.dueAt).getTime() : null;
    items.push({
      lesson, topic, quiz, state, pct, best, attempts, due, nextReviewAt: rv?.dueAt || null,
      wrong: quiz ? (wrongOf[quiz.id] || 0) : 0,
      completed: egRelatedLessonIds(lesson.id).some(id => progress.lessons[id]?.status === 'completed'),
      prereqMissing: (lesson.requires || []).filter(id => progress.lessons[id]?.status !== 'completed'),
    });
  }
  return items;
}

// توصية الخطوة التالية. تعيد {kind, priority, title, why, href, cta, lessonId?, subjectId} أو null
export function nextStep(subject, items, { placement = null, now = Date.now() } = {}) {
  const sid = subject.id;
  const mk = (kind, priority, it, title, why, href, cta) => ({ kind, priority, title, why, href, cta, lessonId: it?.lesson.id || null, subjectId: sid, subject: subject.name });
  const lessonHref = it => 'lesson.html?lesson=' + it.lesson.id;
  const quizHref = it => it.quiz ? 'quiz.html?quiz=' + it.quiz.id : lessonHref(it);
  if (!items.length) return null;

  const due = items.filter(i => i.due).sort((a, b) => a.due - b.due)[0];
  if (due) return mk('review-due', 1, due, 'حان موعد مراجعة «' + due.lesson.title + '»', 'موعد المراجعة المجدولة وصل. المراجعة في موعدها تثبّت الفهم.', quizHref(due), 'ابدأ المراجعة');
  const weak = items.filter(i => i.state === 'review').sort((a, b) => a.pct - b.pct)[0];
  if (weak) return mk('fix-weak', 2, weak, 'عالج «' + weak.lesson.title + '»', 'نتيجتك الأخيرة ' + weak.pct + '%، أقل من ' + RULES.weak + '%. ارجع للشرح ثم أعد الاختبار.', lessonHref(weak), 'راجع الشرح');
  const studied = items.find(i => i.state === 'studied');
  if (studied) return mk('take-quiz', 3, studied, 'اختبر فهمك لـ «' + studied.lesson.title + '»', 'شاهدت الشرح لكن لا توجد نتيجة اختبار بعد. فتح الدرس وحده لا يكفي للحكم.', quizHref(studied), studied.quiz ? 'ابدأ الاختبار' : 'افتح الدرس');
  const total = items.reduce((n, i) => n + (i.attempts || 0), 0);
  if (!total && placement) return mk('placement', 3, null, 'ابدأ باختبار تحديد المستوى', 'لا توجد نتائج لك في هذه المادة بعد. الاختبار يحدد من أين تبدأ (اختياري).', 'quiz.html?quiz=' + placement.id, 'ابدأ الاختبار');
  const mid = items.filter(i => i.state === 'practice' || i.state === 'almost').sort((a, b) => a.pct - b.pct)[0];
  const fresh = items.find(i => i.state === 'new' && !i.prereqMissing.length) || items.find(i => i.state === 'new');
  if (mid && (!fresh || mid.state === 'practice')) return mk('practice', 4, mid, (mid.state === 'almost' ? 'ثبّت إتقان «' : 'قوِّ «') + mid.lesson.title + '»', mid.state === 'almost' ? 'نتيجتك ' + mid.pct + '%. محاولة ثانية بنتيجة 80% فأكثر تعني «متقن».' : 'نتيجتك ' + mid.pct + '%. تدرّب مرة أخرى للوصول إلى ' + RULES.mastered + '%.', quizHref(mid), 'أعد الاختبار');
  if (fresh) {
    const missing = fresh.prereqMissing.length ? ' ملاحظة: يتطلب دروسًا سابقة لم تُكمل بعد.' : '';
    return mk('next-lesson', 5, fresh, 'ابدأ «' + fresh.lesson.title + '»', 'أول درس لم تبدأه في هذه المادة.' + missing, lessonHref(fresh), 'ادرس الآن');
  }
  if (mid) return mk('practice', 4, mid, 'ثبّت إتقان «' + mid.lesson.title + '»', 'نتيجتك ' + mid.pct + '%.', quizHref(mid), 'أعد الاختبار');
  return { kind: 'all-mastered', priority: 9, title: 'أتقنت دروس هذه المادة', why: 'كل دروس المادة المتاحة بحالة «متقن». سنجدول لك مراجعات تلقائية.', href: null, cta: null, subjectId: sid, subject: subject.name, lessonId: null };
}

export function summarize(items) {
  const c = { total: items.length, new: 0, studied: 0, review: 0, practice: 0, almost: 0, mastered: 0, due: 0 };
  for (const i of items) { c[i.state]++; if (i.due) c.due++; }
  c.masteredPct = c.total ? Math.round(100 * c.mastered / c.total) : 0;
  c.startedPct = c.total ? Math.round(100 * (c.total - c.new) / c.total) : 0;
  return c;
}

// أفضل توصية عبر عدة مواد (للوحة الطالب): الأعلى أولوية ثم أول مادة
export function nextAcross(subjects, ctx, placementFor = () => null) {
  let best = null;
  for (const s of subjects) {
    if (!(s.topics || []).length) continue;
    const items = buildJourney(s, ctx);
    const ns = nextStep(s, items, { placement: placementFor(s), now: ctx.now });
    if (ns && ns.href && (!best || ns.priority < best.priority)) best = ns;
  }
  return best;
}
