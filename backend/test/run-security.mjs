// security-v1: حماية المالك، قفل الدخول لكل (IP,بريد)، حد التسجيل، كلمة السر، الجلسات، الحذف الذاتي
import worker from '../src/worker.js';
import { makeEnv, call } from './harness.mjs';
let pass = 0, fail = 0;
const t = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const reg = (env, email, extra = {}) => call(worker, env, 'POST', '/api/auth/register', { body: { email, password: 'password123', name: 'اسم' }, headers: extra });
const login = (env, email, pw = 'password123', ip) => call(worker, env, 'POST', '/api/auth/login', { body: { email, password: pw }, headers: ip ? { 'cf-connecting-ip': ip } : {} });
const rows = (env, q) => env.DB._db.prepare(q).all();
{ // A: owner protection
  const env = makeEnv(); env.OWNER_EMAIL = 'Owner@Test.ps';
  const o = await reg(env, 'owner@test.ps'), a2 = await reg(env, 'admin2@test.ps'), s = await reg(env, 's@test.ps');
  await env.DB.prepare("UPDATE users SET role='admin' WHERE email IN ('owner@test.ps','admin2@test.ps')").run();
  let r = await call(worker, env, 'POST', '/api/admin/users/role', { token: a2.data.token, body: { email: 's@test.ps', role: 'admin' } });
  t('non-owner admin cannot grant admin (403)', r.status === 403);
  r = await call(worker, env, 'POST', '/api/admin/users/role', { token: a2.data.token, body: { email: 'owner@test.ps', role: 'student' } });
  t('non-owner admin cannot demote owner (403)', r.status === 403);
  r = await call(worker, env, 'DELETE', '/api/admin/users', { token: a2.data.token, body: { email: 'owner@test.ps' } });
  t('non-owner admin cannot delete owner (403)', r.status === 403);
  r = await call(worker, env, 'DELETE', '/api/admin/users', { token: a2.data.token, body: { email: 'admin2@test.ps' } });
  t('self delete still refused', r.status === 400);
  const a3 = await reg(env, 'admin3@test.ps'); await env.DB.prepare("UPDATE users SET role='admin' WHERE email='admin3@test.ps'").run();
  r = await call(worker, env, 'DELETE', '/api/admin/users', { token: a2.data.token, body: { email: 'admin3@test.ps' } });
  t('non-owner admin cannot delete another admin (403)', r.status === 403);
  r = await call(worker, env, 'POST', '/api/admin/users/tier', { token: a2.data.token, body: { email: 's@test.ps', tier: 'pro' } });
  t('non-owner admin may still set a student tier', r.status === 200);
  r = await call(worker, env, 'POST', '/api/admin/users/role', { token: o.data.token, body: { email: 'admin3@test.ps', role: 'student' } });
  t('owner can demote another admin', r.status === 200);
  r = await call(worker, env, 'DELETE', '/api/admin/users', { token: o.data.token, body: { email: 's@test.ps' } });
  t('owner can delete a student', r.status === 200);
  const au = rows(env, 'select action,actor_email,target_email from admin_audit');
  t('audit log recorded tier, role, delete', au.length === 3 && au.some(x => x.action === 'role') && au.every(x => x.actor_email));
  t('audit log never stores password material', !JSON.stringify(au).includes('pass'));
  const e2 = makeEnv(); // OWNER_EMAIL unset: fail closed
  const x = await reg(e2, 'x@test.ps'), y = await reg(e2, 'y@test.ps'); await e2.DB.prepare("UPDATE users SET role='admin' WHERE email='x@test.ps'").run();
  r = await call(worker, e2, 'POST', '/api/admin/users/role', { token: x.data.token, body: { email: 'y@test.ps', role: 'admin' } });
  t('owner unset: granting admin refused 503 (fail closed)', r.status === 503);
}
{ // B: login throttle per (ip,email) and per ip
  const env = makeEnv(); await reg(env, 'v@test.ps'); await reg(env, 'w@test.ps');
  for (let i = 0; i < 5; i++) await login(env, 'v@test.ps', 'wrongpass1', '1.1.1.1');
  let r = await login(env, 'v@test.ps', 'password123', '1.1.1.1');
  t('attacker IP locked for that email after 5 fails (429)', r.status === 429);
  r = await login(env, 'v@test.ps', 'password123', '2.2.2.2');
  t('real owner from another IP is NOT locked out', r.status === 200);
  for (let i = 0; i < 20; i++) await login(env, `nobody${i}@test.ps`, 'wrongpass1', '3.3.3.3');
  r = await login(env, 'w@test.ps', 'password123', '3.3.3.3');
  t('one IP spraying many emails gets IP-locked after 20 fails (429)', r.status === 429);
  t('unknown-email failures keep bounded rows (pair+ip keys only)', rows(env, 'select count(*) c from login_throttle')[0].c <= 30);
  t('IP is not stored in clear or as bare sha256 (hmac key)', !JSON.stringify(rows(env, 'select k from login_throttle')).includes('1.1.1.1'));
}
{ // B: registration cap cannot be burned by failed attempts
  const env = makeEnv();
  for (let i = 0; i < 4; i++) await reg(env, 'dup@test.ps', { 'cf-connecting-ip': '9.9.9.9' });
  t('failed duplicate attempts do not count toward the daily 50', (rows(env, 'select count from reg_daily')[0]?.count || 0) === 1);
}
{ // C: password change, logout-all, self delete
  const env = makeEnv(); const a = await reg(env, 'p@test.ps'); const b = await login(env, 'p@test.ps');
  let r = await call(worker, env, 'POST', '/api/auth/password', { token: a.data.token, body: { current: 'wrong-pass', next: 'newpassword1' } });
  t('password change needs the current password (403)', r.status === 403);
  r = await call(worker, env, 'POST', '/api/auth/password', { token: a.data.token, body: { current: 'password123', next: 'short' } });
  t('weak new password refused (400)', r.status === 400);
  r = await call(worker, env, 'POST', '/api/auth/password', { token: a.data.token, body: { current: 'password123', next: 'newpassword1' } });
  t('password change works and returns a fresh session', r.status === 200 && !!r.data.token);
  const fresh = r.data.token;
  t('old sessions revoked after password change', (await call(worker, env, 'GET', '/api/me', { token: a.data.token })).status === 401 && (await call(worker, env, 'GET', '/api/me', { token: b.data.token })).status === 401);
  t('old password no longer logs in, new one does', (await login(env, 'p@test.ps')).status === 401 && (await login(env, 'p@test.ps', 'newpassword1')).status === 200);
  const c = await login(env, 'p@test.ps', 'newpassword1'), d = await login(env, 'p@test.ps', 'newpassword1');
  r = await call(worker, env, 'POST', '/api/auth/logout-all', { token: c.data.token });
  t('logout-all kills every session', r.status === 200 && (await call(worker, env, 'GET', '/api/me', { token: d.data.token })).status === 401);
  const e = await login(env, 'p@test.ps', 'newpassword1');
  r = await call(worker, env, 'DELETE', '/api/me', { token: e.data.token, body: { password: 'wrong-pass' } });
  t('self delete refuses a wrong password (403)', r.status === 403);
  r = await call(worker, env, 'DELETE', '/api/me', { token: e.data.token, body: { password: 'newpassword1' } });
  t('self delete with password works', r.status === 200 && !rows(env, "select 1 from users where email='p@test.ps'").length);
  const ad = await reg(env, 'adm@test.ps'); await env.DB.prepare("UPDATE users SET role='admin' WHERE email='adm@test.ps'").run();
  r = await call(worker, env, 'DELETE', '/api/me', { token: ad.data.token, body: { password: 'password123' } });
  t('admin account cannot self-delete via /api/me (403)', r.status === 403);
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
