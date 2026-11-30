import worker from '../src/worker.js';
import { makeEnv, call } from './harness.mjs';

let pass = 0, fail = 0;
const t = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); };

// ---------- registration & validation ----------
{
  const env = makeEnv();
  let r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 'password123', name: 'أحمد' } });
  t('register returns token + user', r.status === 200 && r.data.token && r.data.user.role === 'student');
  r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 'password123', name: 'مستخدم' } });
  t('duplicate email rejected 409', r.status === 409);
  r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'bad', password: 'password123', name: 'مستخدم' } });
  t('invalid email 400', r.status === 400);
  r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'b@test.ps', password: 'short', name: 'مستخدم' } });
  t('short password 400', r.status === 400);
  r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'c@test.ps', password: 'password123', name: 'مدير مزيف', role: 'admin' } });
  t('role escalation via register ignored', r.status === 200 && r.data.user.role === 'student');
  const stored = await env.DB.prepare('SELECT pass_hash, salt FROM users WHERE email=?').bind('a@test.ps').first();
  t('password stored hashed (PBKDF2), not plaintext', stored.pass_hash !== 'password123' && stored.pass_hash.length > 40);
  const stored2 = await env.DB.prepare('SELECT salt FROM users WHERE email=?').bind('c@test.ps').first();
  t('unique salts per user', stored.salt !== stored2.salt);
}

// ---------- login, brute force, sessions ----------
{
  const env = makeEnv();
  await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 'password123', name: 'أحمد' } });
  let r = await call(worker, env, 'POST', '/api/auth/login', { body: { email: 'a@test.ps', password: 'wrong' } });
  t('wrong password 401 generic', r.status === 401 && r.data.error === 'بيانات الدخول غير صحيحة');
  r = await call(worker, env, 'POST', '/api/auth/login', { body: { email: 'ghost@test.ps', password: 'x' } });
  t('unknown email same generic 401 (no user enumeration)', r.status === 401 && r.data.error === 'بيانات الدخول غير صحيحة');
  for (let i = 0; i < 4; i++) await call(worker, env, 'POST', '/api/auth/login', { body: { email: 'a@test.ps', password: 'wrong' } });
  r = await call(worker, env, 'POST', '/api/auth/login', { body: { email: 'a@test.ps', password: 'password123' } });
  t('5 fails lock out even correct password (429)', r.status === 429);
  // lift lock manually (simulate time passing)
  await env.DB.prepare('DELETE FROM login_throttle').run();
  r = await call(worker, env, 'POST', '/api/auth/login', { body: { email: 'a@test.ps', password: 'password123' } });
  t('login ok after lock cleared', r.status === 200 && r.data.token);
  const token = r.data.token;
  const srow = await env.DB.prepare('SELECT token_hash FROM sessions').bind().first();
  t('session stored as hash, not raw token', srow.token_hash !== token);
  r = await call(worker, env, 'GET', '/api/me', { token });
  t('/api/me works with token', r.status === 200 && r.data.user.email === 'a@test.ps');
  r = await call(worker, env, 'POST', '/api/auth/logout', { token });
  t('logout 200', r.status === 200);
  r = await call(worker, env, 'GET', '/api/me', { token });
  t('logged-out token rejected 401', r.status === 401);
  // expired session
  await env.DB.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ('x', (SELECT id FROM users LIMIT 1), datetime('now','-1 day'))`).bind().run();
  r = await call(worker, env, 'GET', '/api/me', { headers: { authorization: 'Bearer ' + 'A'.repeat(43) } });
  t('unknown/expired token 401', r.status === 401);
  t('tampered token 401', (await call(worker, env, 'GET', '/api/me', { token: token.slice(0, -2) + 'zz' })).status === 401);
}

// ---------- data isolation ----------
{
  let r;
  const env = makeEnv();
  const ra = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 'password123', name: 'أحمد' } });
  const rb = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'b@test.ps', password: 'password123', name: 'بهاء' } });
  await call(worker, env, 'POST', '/api/sync', { token: ra.data.token, body: { plan: { sessions: [{ title: 'سرّي-A' }] }, profile: { name: 'أحمد' }, result: { quiz_id: 'q1', score: 3, total: 3 } } });
  const syncB = await call(worker, env, 'GET', '/api/sync', { token: rb.data.token });
  t('user B cannot see user A plan/profile/results', !JSON.stringify(syncB.data).includes('سرّي-A') && syncB.data.results.length === 0);
  const syncA = await call(worker, env, 'GET', '/api/sync', { token: ra.data.token });
  t('user A sees own data', JSON.stringify(syncA.data).includes('سرّي-A') && syncA.data.results.length === 1);
  r = await call(worker, env, 'POST', '/api/sync', { body: { plan: {} } });
  t('sync without auth 401', r.status === 401);
  const big = 'x'.repeat(21000);
  r = await call(worker, env, 'POST', '/api/sync', { token: ra.data.token, body: { profile: { blob: big } } });
  t('oversized payload rejected 413 (no silent truncation)', r.status === 413);
}

// ---------- admin & privilege ----------
{
  let r;
  const env = makeEnv();
  const ra = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 'password123', name: 'أحمد' } });
  r = await call(worker, env, 'GET', '/api/admin/reports', { token: ra.data.token });
  t('non-admin blocked from admin routes 403', r.status === 403);
  r = await call(worker, env, 'GET', '/api/admin/reports', {});
  t('anonymous blocked from admin routes 403', r.status === 403);
  await env.DB.prepare(`UPDATE users SET role='admin' WHERE email='a@test.ps'`).bind().run();
  r = await call(worker, env, 'GET', '/api/admin/reports', { token: ra.data.token });
  t('db-granted admin reaches admin route', r.status === 200);
  r = await call(worker, env, 'POST', '/api/admin/reports/status', { token: ra.data.token, body: { id: 'nope', status: 'hacked' } });
  t('admin status whitelist enforced', r.status === 400);
}

// ---------- AI tutor: auth, limits, provider failure ----------
{
  let r;
  const env = makeEnv();
  const ra = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 'password123', name: 'أحمد' } });
  r = await call(worker, env, 'POST', '/api/ai/tutor', { body: { question: 'ما المشتقة؟' } });
  t('AI requires auth 401', r.status === 401);
  r = await call(worker, env, 'POST', '/api/ai/tutor', { token: ra.data.token, body: { question: 'اشرح التفاضل' } });
  t('AI answers when authed', r.status === 200 && r.data.answer.length > 0);
  r = await call(worker, env, 'POST', '/api/ai/tutor', { token: ra.data.token, body: { question: 'x'.repeat(2001) } });
  t('oversized question 400', r.status === 400);
  let last;
  for (let i = 0; i < 29; i++) last = await call(worker, env, 'POST', '/api/ai/tutor', { token: ra.data.token, body: { question: 'س' + i } });
  t('30th question within daily limit ok', last.status === 200);
  r = await call(worker, env, 'POST', '/api/ai/tutor', { token: ra.data.token, body: { question: 'زيادة' } });
  t('31st question rate-limited 429', r.status === 429);
  const envFail = makeEnv({ aiImpl: () => { throw new Error('provider down'); } });
  const rb = await call(worker, envFail, 'POST', '/api/auth/register', { body: { email: 'b@test.ps', password: 'password123', name: 'بهاء' } });
  r = await call(worker, envFail, 'POST', '/api/ai/tutor', { token: rb.data.token, body: { question: 'سؤال' } });
  t('AI provider failure -> graceful 502 Arabic error, no leak', r.status === 502 && r.data.error === 'خدمة المدرس غير متاحة الآن — جرّب لاحقًا');
}

// ---------- injection ----------
{
  const env = makeEnv();
  let r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: "a' OR '1'='1", password: 'password123', name: 'مستخدم' } });
  t('SQL metachars in email rejected by validation', r.status === 400);
  r = await call(worker, env, 'POST', '/api/auth/login', { body: { email: "' OR 1=1 --", password: 'x' } });
  t('injection login attempt fails safely 401', r.status === 401);
  r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'inj@test.ps', password: 'password123', name: "أحمد'; DROP TABLE users;--" } });
  t('hostile name stored as data', r.status === 200);
  r = await call(worker, env, 'POST', '/api/auth/login', { body: { email: 'inj@test.ps', password: 'password123' } });
  t('users table intact after hostile name', r.status === 200);
}

// ---------- CORS ----------
{
  const env = makeEnv();
  const res = await worker.fetch(new Request('https://api.test/api/sync', { method: 'OPTIONS' }), env);
  t('OPTIONS preflight 204', res.status === 204);
  t('CORS origin restricted to Pages origin', res.headers.get('access-control-allow-origin') === 'https://ahmed-athar-dev.github.io');
  const r = await call(worker, env, 'GET', '/api/health');
  t('CORS header on API responses, no wildcard', r.headers.get('access-control-allow-origin') === 'https://ahmed-athar-dev.github.io');
  t('health endpoint ok', r.data.ok === true);
  const nf = await call(worker, env, 'GET', '/api/nope');
  t('unknown route 404', nf.status === 404);
}


// ---------- strict validation & size caps ----------
{
  const env = makeEnv();
  let r;
  r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 123, password: 'password123', name: 'أحمد' } });
  t('non-string email 400 not 500', r.status === 400);
  r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 12345678, name: 'أحمد' } });
  t('non-string password 400 not 500', r.status === 400);
  r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 'password123', name: { x: 1 } } });
  t('non-string name 400 not 500', r.status === 400);
  r = await call(worker, env, 'POST', '/api/auth/login', { body: { email: ['x'], password: null } });
  t('non-string login fields 401 not 500', r.status === 401);
  r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 'password123', name: 'أحمد', blob: 'x'.repeat(70000) } });
  t('body over 64KB rejected 413 before parsing', r.status === 413);
  r = await call(worker, env, 'POST', '/api/auth/login', { headers: { 'content-type': 'application/json' }, body: null });
  t('empty body handled 401/400 not 500', [400, 401].includes(r.status));
}

// ---------- sync integrity ----------
{
  const env = makeEnv();
  const ra = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 'password123', name: 'أحمد' } });
  let r;
  r = await call(worker, env, 'POST', '/api/sync', { token: ra.data.token, body: { result: { quiz_id: '__ai__', score: 1, total: 1 } } });
  t('reserved quiz_id __ai__ rejected 400', r.status === 400);
  r = await call(worker, env, 'POST', '/api/sync', { token: ra.data.token, body: { result: { quiz_id: 'q1', score: 1.5, total: 3 } } });
  t('non-integer score rejected 400', r.status === 400);
  r = await call(worker, env, 'POST', '/api/sync', { token: ra.data.token, body: { result: { quiz_id: 'q1', score: 3, total: 3, note: 'x'.repeat(6000) } } });
  t('oversized result rejected 413 (no truncation)', r.status === 413);
  await call(worker, env, 'POST', '/api/sync', { token: ra.data.token, body: { result: { quiz_id: 'q1', score: 3, total: 3 } } });
  await call(worker, env, 'POST', '/api/ai/tutor', { token: ra.data.token, body: { question: 'سؤال' } });
  const sync = await call(worker, env, 'GET', '/api/sync', { token: ra.data.token });
  t('sync results exclude internal __ai__ usage rows', sync.data.results.length === 1 && sync.data.results[0].quiz_id === 'q1');
}

// ---------- AI: fail-closed quota & global budget ----------
{
  const envFail = makeEnv({ aiImpl: () => { throw new Error('down'); } });
  const ra = await call(worker, envFail, 'POST', '/api/auth/register', { body: { email: 'a@test.ps', password: 'password123', name: 'أحمد' } });
  let r = await call(worker, envFail, 'POST', '/api/ai/tutor', { token: ra.data.token, body: { question: 'س' } });
  t('provider failure 502', r.status === 502);
  const used = await envFail.DB.prepare(`SELECT COUNT(*) c FROM results WHERE quiz_id='__ai__'`).bind().first();
  t('failed provider call still consumed quota (fail-closed)', used.c === 1);
  const envG = makeEnv();
  envG.DAILY_AI_BUDGET = '2';
  const u1 = await call(worker, envG, 'POST', '/api/auth/register', { body: { email: 'u1@test.ps', password: 'password123', name: 'أحمد' } });
  const u2 = await call(worker, envG, 'POST', '/api/auth/register', { body: { email: 'u2@test.ps', password: 'password123', name: 'بهاء' } });
  await call(worker, envG, 'POST', '/api/ai/tutor', { token: u1.data.token, body: { question: '1' } });
  await call(worker, envG, 'POST', '/api/ai/tutor', { token: u2.data.token, body: { question: '2' } });
  r = await call(worker, envG, 'POST', '/api/ai/tutor', { token: u2.data.token, body: { question: '3' } });
  t('project-wide daily AI budget fail-closed 503', r.status === 503);
}

// ---------- registration rate limits ----------
{
  const env = makeEnv();
  let r;
  for (let i = 0; i < 5; i++) r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: `u${i}@t.ps`, password: 'password123', name: 'مستخدم' } });
  t('5 registrations per IP ok', r.status === 200);
  r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'u6@t.ps', password: 'password123', name: 'مستخدم' } });
  t('6th registration same IP blocked 429', r.status === 429);
  const env2 = makeEnv();
  await env2.DB.prepare(`INSERT INTO reg_daily (day, count) VALUES (date('now'), 50)`).bind().run();
  r = await call(worker, env2, 'POST', '/api/auth/register', { body: { email: 'a@t.ps', password: 'password123', name: 'مستخدم' } });
  t('global daily registration cap blocks 429', r.status === 429);
}

// ---------- admin: users management ----------
{
  const env = makeEnv(); env.OWNER_EMAIL = 'owner@test.ps';
  const ra = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'owner@test.ps', password: 'password123', name: 'المالك' } });
  const rb = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 's@test.ps', password: 'password123', name: 'طالب' } });
  let r;
  r = await call(worker, env, 'GET', '/api/admin/users', { token: ra.data.token });
  t('non-admin users list 403', r.status === 403);
  await env.DB.prepare(`UPDATE users SET role='admin' WHERE email='owner@test.ps'`).bind().run();
  r = await call(worker, env, 'GET', '/api/admin/users', { token: ra.data.token });
  t('admin lists users without hashes', r.status === 200 && r.data.users.length === 2 && !JSON.stringify(r.data).includes('pass_hash') && !JSON.stringify(r.data).includes('salt'));
  r = await call(worker, env, 'POST', '/api/admin/users/role', { token: ra.data.token, body: { email: 's@test.ps', role: 'admin' } });
  t('grant admin works', r.status === 200);
  t('role change revokes target sessions', (await call(worker, env, 'GET', '/api/me', { token: rb.data.token })).status === 401);
  const rb2 = await call(worker, env, 'POST', '/api/auth/login', { body: { email: 's@test.ps', password: 'password123' } });
  r = await call(worker, env, 'GET', '/api/admin/users', { token: rb2.data.token });
  t('newly admin user reaches admin route after re-login', r.status === 200);
  r = await call(worker, env, 'POST', '/api/admin/users/role', { token: ra.data.token, body: { email: 'owner@test.ps', role: 'student' } });
  t('self role change refused 400', r.status === 400);
  r = await call(worker, env, 'POST', '/api/admin/users/role', { token: ra.data.token, body: { email: 's@test.ps', role: 'superadmin' } });
  t('unknown role refused 400', r.status === 400);
  r = await call(worker, env, 'DELETE', '/api/admin/users', { token: ra.data.token, body: { email: 'owner@test.ps' } });
  t('self delete refused 400', r.status === 400);
  r = await call(worker, env, 'DELETE', '/api/admin/users', { token: ra.data.token, body: { email: 's@test.ps' } });
  t('admin deletes user', r.status === 200);
  r = await call(worker, env, 'GET', '/api/me', { token: rb.data.token });
  t('deleted user sessions cascade (token dead)', r.status === 401);
}

// ---------- admin: resources management ----------
{
  const env = makeEnv();
  const ra = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'owner@test.ps', password: 'password123', name: 'المالك' } });
  let r;
  r = await call(worker, env, 'POST', '/api/admin/resources', { token: ra.data.token, body: { title: 'x', url: 'https://x.ps' } });
  t('non-admin resource add 403', r.status === 403);
  await env.DB.prepare(`UPDATE users SET role='admin' WHERE email='owner@test.ps'`).bind().run();
  r = await call(worker, env, 'POST', '/api/admin/resources', { token: ra.data.token, body: { title: 'مصدر تجريبي', url: 'http://insecure.ps' } });
  t('non-https url rejected 400', r.status === 400);
  r = await call(worker, env, 'POST', '/api/admin/resources', { token: ra.data.token, body: { title: 'مصدر تجريبي', url: 'https://example.ps/', description: 'وصف', subjects: ['subj-math'] } });
  t('admin adds resource', r.status === 200 && r.data.id);
  const id = r.data.id;
  r = await call(worker, env, 'GET', '/api/resources');
  t('public resources endpoint lists it (subjects parsed)', r.status === 200 && r.data.resources.length === 1 && Array.isArray(r.data.resources[0].subjects));
  r = await call(worker, env, 'PUT', '/api/admin/resources', { token: ra.data.token, body: { id, title: 'عنوان محدث' } });
  t('admin updates resource', r.status === 200);
  r = await call(worker, env, 'GET', '/api/resources');
  t('update visible publicly', r.data.resources[0].title === 'عنوان محدث');
  r = await call(worker, env, 'PUT', '/api/admin/resources', { token: ra.data.token, body: { id: 'nope', title: 'x' } });
  t('update unknown id 404', r.status === 404);
  r = await call(worker, env, 'DELETE', '/api/admin/resources', { token: ra.data.token, body: { id } });
  t('admin deactivates resource', r.status === 200);
  r = await call(worker, env, 'GET', '/api/resources');
  t('deactivated hidden from public list', r.data.resources.length === 0);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
