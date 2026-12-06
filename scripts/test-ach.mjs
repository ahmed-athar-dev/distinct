import { compute, challengesFor, weekStart, weekId, LEVELS } from '../assets/js/achcore.js';
let p = 0, f = 0; const ok = (c, m) => { c ? p++ : (f++, console.log('FAIL', m)); };
// 2026-12-05 كان السبت (بداية الأسبوع)، و2026-12-06 الأحد
ok(weekId(new Date(2026, 11, 6, 15)) === '2026-12-05', 'sunday -> saturday start ' + weekId(new Date(2026, 11, 6)));
ok(weekId(new Date(2026, 11, 5, 1)) === '2026-12-05', 'saturday itself');
ok(weekId(new Date(2026, 11, 4, 23)) === '2026-11-28', 'friday belongs to previous week');
const c1 = challengesFor('2026-12-05'), c2 = challengesFor('2026-12-05');
ok(c1.length === 3 && JSON.stringify(c1) === JSON.stringify(c2), 'deterministic 3');
ok(new Set(c1.map(c => c.metric)).size === 3, 'distinct metrics');
const now = new Date(2026, 11, 6, 12);
const e = compute({}, [], now); ok(e.points === 0 && e.level.index === 1 && e.badges.every(b => !b.earned), 'empty state');
const iso = (d, h = 10) => new Date(2026, 11, d, h).toISOString();
const data = {
  lessons: { l1: { status: 'completed', completedAt: iso(5) }, l2: { status: 'completed', completedAt: iso(6) }, l3: { status: 'started' } },
  results: [{ id: 'a', attemptId: 'x', quizId: 'q1', score: 9, total: 10, at: iso(6) }, { id: 'b', attemptId: 'x', quizId: 'q1', score: 9, total: 10, at: iso(6) }],
  attempts: Array.from({ length: 40 }, (_, i) => ({ id: 'z' + i, correct: i % 2 === 0, ts: iso(6, 11) })),
};
const r = compute(data, [{ id: 't1', name: 'وحدة', lessonIds: ['l1', 'l2'] }, { id: 't2', name: 'ب', lessonIds: ['l1', 'l3'] }], now);
ok(r.stats.lessonsDone === 2, 'lessons');
ok(r.stats.quizzes === 1, 'attempt dedupe by attemptId');
ok(r.units.length === 1 && r.units[0].id === 't1', 'unit badge only when all lessons done');
// 2 دروس 20 + اختبار 5 + إتقان 5 + وحدة 15 + يومان 10 + إجابات (40 بحد 30) 30 + تحديات
ok(r.points >= 85, 'points base ' + r.points);
ok(r.badges.find(b => b.id === 'first-lesson').earned && !r.badges.find(b => b.id === 'lessons-10').earned, 'badges');
ok(r.level.index >= 2 && r.level.pct >= 0 && r.level.pct <= 100, 'level');
ok(LEVELS.every((l, i) => i === 0 || l[0] > LEVELS[i - 1][0]), 'levels ascending');
const far = compute(data, [], new Date(2027, 5, 1)); ok(far.points >= r.points - 15 && far.challenges.length === 3, 'later week keeps past points, new challenges');
console.log(`ach tests: ${p} passed, ${f} failed`);
