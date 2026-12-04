// اختبارات مسارات /api/progress: عزل المستخدمين، التحقق، الحدود
import worker from '../src/worker.js';
import { makeEnv, call } from './harness.mjs';
let pass = 0, fail = 0;
const t = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); };
const env = makeEnv();
const mk = async (email) => (await call(worker, env, 'POST', '/api/auth/register', { body: { email, password: 'password123', name: 'طالب' } })).data.token;
const a = await mk('a@prog.ps'), b = await mk('b@prog.ps');
const P = (token, body) => call(worker, env, 'POST', '/api/progress', { token, body });
const G = token => call(worker, env, 'GET', '/api/progress', { token });

t('GET without token 401', (await call(worker, env, 'GET', '/api/progress')).status === 401);
t('POST without token 401', (await call(worker, env, 'POST', '/api/progress', { body: { goals: [] } })).status === 401);
let r = await G(a); t('empty GET', r.status === 200 && r.data.lesson_progress.length === 0 && r.data.goals.length === 0);
r = await P(a, { lesson_progress: [{ lesson_id: 'les-x', status: 'completed' }], question_attempts: [{ id: 'att1', quiz_id: 'qz-x', question_id: 'q1', correct: true, chosen: '2' }], review_queue: [{ item_id: 'les-x', due_at: '2026-12-10', interval_days: 1, ease: 2.5, reps: 0 }], goals: [{ id: 'g1', text: 'أتقن الفصل الأول', target_date: '2026-12-31', done: false }] });
t('write all four kinds', r.status === 200 && r.data.written === 4, JSON.stringify(r.data));
r = await G(a);
t('read back', r.data.lesson_progress[0]?.status === 'completed' && r.data.lesson_progress[0].completed_at && r.data.question_attempts[0]?.correct === 1 && r.data.review_queue[0]?.reps === 0 && r.data.goals[0]?.text.startsWith('أتقن'));
r = await G(b); t('user B isolated', r.data.lesson_progress.length === 0 && r.data.question_attempts.length === 0 && r.data.goals.length === 0);
// completed never regresses; duplicate attempt id ignored; same goal id for other user does not collide
await P(a, { lesson_progress: [{ lesson_id: 'les-x', status: 'started' }], question_attempts: [{ id: 'att1', quiz_id: 'qz-x', question_id: 'q1', correct: false }] });
r = await G(a); t('completed does not regress', r.data.lesson_progress[0].status === 'completed');
t('duplicate attempt ignored', r.data.question_attempts.length === 1 && r.data.question_attempts[0].correct === 1);
r = await P(b, { goals: [{ id: 'g1', text: 'هدف ب' }] }); t('same goal id other user ok', r.status === 200);
r = await G(a); t('A goal untouched', r.data.goals[0].text.startsWith('أتقن'));
await P(a, { goals: [{ id: 'g1', deleted: true }] }); r = await G(a); t('goal delete', r.data.goals.length === 0);
r = await G(b); t('B goal survives A delete', r.data.goals.length === 1);
// validation
t('bad status 400', (await P(a, { lesson_progress: [{ lesson_id: 'l', status: 'done' }] })).status === 400);
t('reserved id 400', (await P(a, { question_attempts: [{ id: '__ai__', quiz_id: 'q', question_id: 'q', correct: 1 }] })).status === 400);
t('non-array 400', (await P(a, { goals: 'x' })).status === 400);
t('empty 400', (await P(a, {})).status === 400);
t('ease out of range 400', (await P(a, { review_queue: [{ item_id: 'i', due_at: '2026-12-10', interval_days: 1, ease: 99, reps: 0 }] })).status === 400);
t('bad date 400', (await P(a, { goals: [{ id: 'g9', text: 'x', target_date: 'tomorrow' }] })).status === 400);
t('>50 items 413', (await P(a, { goals: Array.from({ length: 51 }, (_, i) => ({ id: 'g' + i, text: 'x' })) })).status === 413);
t('oversized body 413', (await P(a, { goals: [{ id: 'g', text: 'x'.repeat(70000) }] })).status === 413);
// rate limit: 200 writes / minute
for (let i = 0; i < 4; i++) await P(b, { question_attempts: Array.from({ length: 50 }, (_, j) => ({ id: `r${i}-${j}`, quiz_id: 'q', question_id: 'q', correct: 1 })) });
r = await P(b, { question_attempts: Array.from({ length: 50 }, (_, j) => ({ id: `z-${j}`, quiz_id: 'q', question_id: 'q', correct: 1 })) });
t('rate limit 429 after 200/min', r.status === 429);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
