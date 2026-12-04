// المراجعة الذكية (المرحلة E): منطق خالص. بطاقات المصطلحات + مراجعة متباعدة + سجل الأخطاء.
// معرّفات عناصر المراجعة (review_queue.item_id، حتى 100 حرف): lesson:<id> (من المرحلة C) و card:<lessonId>:<index>
import { store } from './store.js';

export const DAY = 86400000;
export const RATINGS = { again: 'لا أعرفها', hard: 'صعبة', good: 'أعرفها' };

// تقييم بطاقة: يعيد الحالة الجديدة {intervalDays, ease, reps, dueAt}
export function rateCard(prev, rating, now = Date.now()) {
  const p = { intervalDays: prev?.intervalDays || 0, ease: prev?.ease || 2.5, reps: prev?.reps || 0 };
  let intervalDays, ease = p.ease, reps = p.reps;
  if (rating === 'again') { intervalDays = 1; ease = Math.max(1.3, ease - 0.2); reps = 0; }
  else if (rating === 'hard') { intervalDays = Math.max(1, Math.round((p.intervalDays || 1) * 1.2)); ease = Math.max(1.3, ease - 0.1); reps = p.reps; }
  else { reps = p.reps + 1; intervalDays = reps === 1 ? 2 : reps === 2 ? 4 : Math.round(Math.max(p.intervalDays, 1) * ease); ease = Math.min(3, ease + 0.05); }
  intervalDays = Math.min(intervalDays, 180);
  return { intervalDays, ease, reps, dueAt: new Date(now + intervalDays * DAY).toISOString() };
}
export function saveCardRating(itemId, rating, now = Date.now()) {
  const prev = store.getProgress().review[itemId];
  return store.saveReviewItem(itemId, rateCard(prev, rating, now));
}

// بطاقات المصطلحات من دروس المادة. lessons: [{id,title,terms:[{t,d}]}]
export function buildDeck(lessons) {
  const cards = [];
  for (const l of lessons) (l.terms || []).forEach((x, i) => {
    if (!x || !x.t || !x.d) return;
    cards.push({ id: `card:${l.id}:${i}`, lessonId: l.id, lessonTitle: l.title, term: String(x.t), def: String(x.d) });
  });
  return cards;
}
// المستحق: بطاقات مجدولة وصل موعدها، ثم بطاقات جديدة (حد أقصى newLimit في الجلسة)
export function pickSession(cards, review, { now = Date.now(), newLimit = 10, max = 30 } = {}) {
  const due = cards.filter(c => review[c.id] && new Date(review[c.id].dueAt).getTime() <= now)
    .sort((a, b) => new Date(review[a.id].dueAt) - new Date(review[b.id].dueAt));
  const fresh = cards.filter(c => !review[c.id]).slice(0, newLimit);
  const out = [...due, ...fresh].slice(0, max);
  return { cards: out, due: due.length, fresh: fresh.length, scheduled: cards.filter(c => review[c.id] && !due.includes(c)).length };
}

// الأسئلة التي كانت آخر إجابة عنها خاطئة: [{quizId, questionId, ts}]
export function currentMistakes(attempts) {
  const last = {};
  for (const a of attempts || []) {
    const k = a.quizId + '|' + a.questionId;
    if (!last[k] || String(a.ts) >= String(last[k].ts)) last[k] = a;
  }
  return Object.values(last).filter(a => !a.correct).sort((x, y) => String(y.ts).localeCompare(String(x.ts)))
    .map(a => ({ quizId: a.quizId, questionId: a.questionId, ts: a.ts }));
}

// جدول المراجعات القادمة والمستحقة (دروس وبطاقات)
export function scheduleSummary(review, now = Date.now()) {
  const rows = Object.entries(review || {}).map(([id, r]) => ({ id, dueAt: r.dueAt, due: new Date(r.dueAt).getTime() <= now, kind: id.startsWith('card:') ? 'card' : id.startsWith('lesson:') ? 'lesson' : 'other' }));
  rows.sort((a, b) => String(a.dueAt).localeCompare(String(b.dueAt)));
  return { rows, dueLessons: rows.filter(r => r.due && r.kind === 'lesson'), dueCards: rows.filter(r => r.due && r.kind === 'card') };
}
