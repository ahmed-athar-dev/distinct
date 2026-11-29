// اختبارات الخطط والصلاحيات (free/pro/max): خادم فعلي + SQL حقيقي + AI مقلّد فقط
import worker from '../src/worker.js';
import { makeEnv, call } from './harness.mjs';

let pass = 0, fail = 0;
const t = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); };

async function setup() {
  const env = makeEnv();
  const mk = async (email, name) => {
    const r = await call(worker, env, 'POST', '/api/auth/register', { body: { email, password: 'password123', name } });
    return r.data.token;
  };
  const owner = await mk('owner@plans.ps', 'المالك');
  const student = await mk('student@plans.ps', 'طالب');
  await env.DB.prepare(`UPDATE users SET role='admin' WHERE email='owner@plans.ps'`).run();
  return { env, owner, student };
}
const seedUsage = async (env, email, n) => {
  const u = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  for (let i = 0; i < n; i++)
    await env.DB.prepare(`INSERT INTO results (id, user_id, quiz_id, score, total, created_at) VALUES (lower(hex(randomblob(16))), ?, '__ai__', 0, 0, datetime('now'))`).bind(u.id).run();
};
const tutor = (worker, env, token) => call(worker, env, 'POST', '/api/ai/tutor', { token, body: { question: 'ما هي قوانين نيوتن؟' } });

// 1) الخطة الافتراضية
{
  const { env, student } = await setup();
  const me = await call(worker, env, 'GET', '/api/me', { token: student });
  t('new user defaults to free tier', me.status === 200 && me.data.user.tier === 'free');
}

// 2) حد الخطة المجانية 30
{
  const { env, student } = await setup();
  await seedUsage(env, 'student@plans.ps', 29);
  let r = await tutor(worker, env, student);
  t('free tier: 30th tutor call allowed', r.status === 200);
  r = await tutor(worker, env, student);
  t('free tier: 31st blocked 429', r.status === 429 && r.data.tier_limit === true);
  t('free tier: message names 30', (r.data.error || '').includes('30'));
}

// 3) ترقية إلى pro ترفع الحد إلى 120
{
  const { env, owner, student } = await setup();
  await seedUsage(env, 'student@plans.ps', 30);
  let r = await tutor(worker, env, student);
  t('free cap reached before grant', r.status === 429);
  r = await call(worker, env, 'POST', '/api/admin/users/tier', { token: owner, body: { email: 'student@plans.ps', tier: 'pro' } });
  t('admin grants pro', r.status === 200 && r.data.ok);
  r = await tutor(worker, env, student);
  t('pro: call allowed past free cap', r.status === 200);
  const me = await call(worker, env, 'GET', '/api/me', { token: student });
  t('me reflects pro tier', me.data.user.tier === 'pro');
  await seedUsage(env, 'student@plans.ps', 89); // المجموع 120
  r = await tutor(worker, env, student);
  t('pro: blocked at 120 with correct number', r.status === 429 && (r.data.error || '').includes('120'));
}

// 4) max: حد 300
{
  const { env, owner, student } = await setup();
  await call(worker, env, 'POST', '/api/admin/users/tier', { token: owner, body: { email: 'student@plans.ps', tier: 'max' } });
  await seedUsage(env, 'student@plans.ps', 299);
  let r = await tutor(worker, env, student);
  t('max: 300th call allowed', r.status === 200);
  r = await tutor(worker, env, student);
  t('max: blocked at 300 with correct number', r.status === 429 && (r.data.error || '').includes('300'));
}

// 5) قيمة tier غير معروفة ترجع لحد المجاني (فشل مغلق)
{
  const { env, student } = await setup();
  await env.DB.prepare(`UPDATE users SET tier='platinum' WHERE email='student@plans.ps'`).run();
  await seedUsage(env, 'student@plans.ps', 30);
  const r = await tutor(worker, env, student);
  t('unknown tier falls back to free cap', r.status === 429 && (r.data.error || '').includes('30'));
}

// 6) صلاحيات منح الخطة
{
  const { env, owner, student } = await setup();
  let r = await call(worker, env, 'POST', '/api/admin/users/tier', { token: student, body: { email: 'student@plans.ps', tier: 'pro' } });
  t('student cannot grant tier (403)', r.status === 403);
  r = await call(worker, env, 'POST', '/api/admin/users/tier', { body: { email: 'x', tier: 'pro' } });
  t('unauthenticated grant rejected (401/403)', r.status === 401 || r.status === 403);
  r = await call(worker, env, 'POST', '/api/admin/users/tier', { token: owner, body: { email: 'student@plans.ps', tier: 'vip' } });
  t('invalid tier 400', r.status === 400);
  r = await call(worker, env, 'POST', '/api/admin/users/tier', { token: owner, body: { email: 'ghost@plans.ps', tier: 'pro' } });
  t('unknown user 404', r.status === 404);
  r = await call(worker, env, 'POST', '/api/admin/users/tier', { token: owner, body: { tier: 'pro' } });
  t('missing email 400', r.status === 400);
}

// 7) قائمة المستخدمين للمشرف تتضمن الخطة
{
  const { env, owner } = await setup();
  const r = await call(worker, env, 'GET', '/api/admin/users', { token: owner });
  t('admin users list includes tier', r.status === 200 && r.data.users.every(u => 'tier' in u));
}

// 8) الدفع معطّل: لا مسار ترقية ذاتي
{
  const { env, student } = await setup();
  const r = await call(worker, env, 'POST', '/api/billing/checkout', { token: student, body: {} });
  t('no self-serve billing route exists (404)', r.status === 404);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
