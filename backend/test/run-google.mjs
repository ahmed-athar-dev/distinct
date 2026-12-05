// اختبارات الدخول بحساب غوغل: التحقق من الرمز (التوقيع والجمهور والمصدر والصلاحية)،
// الفشل المغلق عند تطابق البريد مع حساب غير مربوط، والربط اليدوي المؤكد بكلمة السر.
import { generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import worker from '../src/worker.js';
import { makeEnv, call } from './harness.mjs';

let pass = 0, fail = 0;
const t = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); };

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = publicKey.export({ format: 'jwk' });
jwk.kid = 'test-key'; jwk.alg = 'RS256'; jwk.use = 'sig';

const b64u = b => Buffer.from(b).toString('base64url');
function makeToken({ aud = 'test-client-id', iss = 'https://accounts.google.com', exp = Math.floor(Date.now() / 1000) + 600, email = 'g@test.ps', email_verified = true, sub = 'sub-1', name = 'طالب غوغل', badSig = false } = {}) {
  const h = b64u(JSON.stringify({ alg: 'RS256', kid: 'test-key', typ: 'JWT' }));
  const p = b64u(JSON.stringify({ aud, iss, exp, iat: exp - 600, email, email_verified, sub, name }));
  const sig = badSig ? b64u(Buffer.alloc(256, 7)) : cryptoSign('sha256', Buffer.from(h + '.' + p), privateKey).toString('base64url');
  return `${h}.${p}.${sig}`;
}

// اعتراض fetch لمفاتيح غوغل العلنية فقط؛ لا شبكة في الاختبارات
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, ...rest) => {
  if (String(url).includes('googleapis.com/oauth2/v3/certs'))
    return new Response(JSON.stringify({ keys: [jwk] }), { headers: { 'content-type': 'application/json' } });
  return realFetch(url, ...rest);
};

const setup = () => { const env = makeEnv(); env.GOOGLE_CLIENT_ID = 'test-client-id'; return env; };
const gsignin = (env, tok) => call(worker, env, 'POST', '/api/auth/google', { body: { credential: tok } });

// ---------- حساب جديد ببريد غير مسجل ----------
{
  const env = setup();
  const r = await gsignin(env, makeToken({ sub: 'sub-new', email: 'new@test.ps', name: 'جديد' }));
  t('new email creates account + session', r.status === 200 && !!r.data?.token && r.data.user.email === 'new@test.ps' && r.data.user.name === 'جديد', 'status ' + r.status);
  const row = await env.DB.prepare('SELECT google_sub FROM users WHERE email=?').bind('new@test.ps').first();
  t('google_sub stored on create', row?.google_sub === 'sub-new');
  const again = await gsignin(env, makeToken({ sub: 'sub-new', email: 'new@test.ps', name: 'اسم آخر' }));
  t('same sub signs into same account', again.status === 200 && again.data.user.email === 'new@test.ps' && again.data.user.name === 'جديد');
  const cnt = await env.DB.prepare('SELECT COUNT(*) c FROM users WHERE email=?').bind('new@test.ps').first();
  t('no duplicate user on repeat sign-in', cnt.c === 1);
}

// ---------- تطابق البريد مع حساب غير مربوط: فشل مغلق ----------
{
  const env = setup();
  const reg = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'c@test.ps', password: 'password123', name: 'صاحب الحساب', phone: '+972567640452' } });
  const uid = reg.data.user.id;
  await env.DB.prepare(`UPDATE users SET role='admin' WHERE id=?`).bind(uid).run();
  const before = await env.DB.prepare('SELECT COUNT(*) c FROM sessions WHERE user_id=?').bind(uid).first();
  const r = await gsignin(env, makeToken({ sub: 'sub-attacker', email: 'c@test.ps' }));
  t('same-email collision fails closed (409 link_required)', r.status === 409 && r.data?.code === 'link_required' && !r.data?.token, 'status ' + r.status);
  const row = await env.DB.prepare('SELECT google_sub, role, phone, name FROM users WHERE id=?').bind(uid).first();
  t('collision leaves account untouched (sub, role, phone, name)', row?.google_sub === null && row?.role === 'admin' && row?.phone === '+972567640452' && row?.name === 'صاحب الحساب');
  const sess = await env.DB.prepare('SELECT COUNT(*) c FROM sessions WHERE user_id=?').bind(uid).first();
  t('collision issues no new session', sess.c === before.c, `before=${before.c} after=${sess.c}`);
}

// ---------- الربط اليدوي ثم الدخول بغوغل مع حفظ الدور والبيانات ----------
{
  const env = setup();
  const reg = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'l@test.ps', password: 'password123', name: 'المالكة', phone: '+972500000001' } });
  const uid = reg.data.user.id, token = reg.data.token;
  await env.DB.prepare(`UPDATE users SET role='editor', tier='free' WHERE id=?`).bind(uid).run();

  let r = await call(worker, env, 'POST', '/api/auth/google/link', { body: { credential: makeToken({ sub: 'sub-link' }) } });
  t('link without session rejected (401)', r.status === 401, 'status ' + r.status);

  r = await call(worker, env, 'GET', '/api/me', { token });
  t('/api/me google_linked false before link', r.status === 200 && r.data.google_linked === false);
  r = await call(worker, env, 'POST', '/api/auth/google/link', { token, body: { credential: makeToken({ sub: 'sub-link' }), password: 'wrong-pass' } });
  t('link with wrong password rejected (403)', r.status === 403, 'status ' + r.status);
  let row = await env.DB.prepare('SELECT google_sub FROM users WHERE id=?').bind(uid).first();
  t('wrong password links nothing', row?.google_sub === null);

  r = await call(worker, env, 'POST', '/api/auth/google/link', { token, body: { credential: makeToken({ sub: 'sub-link' }), password: 'password123' } });
  t('link with session + password succeeds', r.status === 200 && r.data?.ok === true, 'status ' + r.status);
  r = await call(worker, env, 'GET', '/api/me', { token });
  t('/api/me google_linked true after link, sub not exposed', r.data.google_linked === true && !JSON.stringify(r.data).includes('sub-link'));
  row = await env.DB.prepare('SELECT google_sub, role, phone, name FROM users WHERE id=?').bind(uid).first();
  t('link sets sub, preserves role/phone/name', row?.google_sub === 'sub-link' && row?.role === 'editor' && row?.phone === '+972500000001' && row?.name === 'المالكة');

  r = await gsignin(env, makeToken({ sub: 'sub-link', email: 'l@test.ps' }));
  t('linked sub signs in, role preserved', r.status === 200 && r.data.user.id === uid && r.data.user.role === 'editor' && r.data.user.phone === '+972500000001', 'status ' + r.status);

  r = await call(worker, env, 'POST', '/api/auth/google/link', { token, body: { credential: makeToken({ sub: 'sub-link' }), password: 'password123' } });
  t('re-link same sub is idempotent', r.status === 200 && r.data?.already === true);

  r = await call(worker, env, 'POST', '/api/auth/google/link', { token, body: { credential: makeToken({ sub: 'sub-other' }), password: 'password123' } });
  t('switching to another google account rejected (409)', r.status === 409, 'status ' + r.status);
}

// ---------- ربط معرف مربوط بحساب آخر ----------
{
  const env = setup();
  await gsignin(env, makeToken({ sub: 'sub-taken', email: 'first@test.ps', name: 'الأول' }));
  const reg = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'second@test.ps', password: 'password123', name: 'الثاني' } });
  const r = await call(worker, env, 'POST', '/api/auth/google/link', { token: reg.data.token, body: { credential: makeToken({ sub: 'sub-taken' }), password: 'password123' } });
  t('linking a sub already linked elsewhere rejected (409)', r.status === 409, 'status ' + r.status);
}

// ---------- التحقق من الرمز: الجمهور والمصدر والصلاحية والتوقيع ----------
{
  const env = setup();
  let r = await gsignin(env, makeToken({ aud: 'someone-elses-client' }));
  t('wrong audience rejected (401)', r.status === 401, 'status ' + r.status);
  r = await gsignin(env, makeToken({ iss: 'https://evil.example.com' }));
  t('wrong issuer rejected (401)', r.status === 401, 'status ' + r.status);
  r = await gsignin(env, makeToken({ exp: Math.floor(Date.now() / 1000) - 60 }));
  t('expired token rejected (401)', r.status === 401, 'status ' + r.status);
  r = await gsignin(env, makeToken({ badSig: true }));
  t('forged signature rejected (401)', r.status === 401, 'status ' + r.status);
  r = await gsignin(env, 'not-a-token');
  t('garbage token rejected (401)', r.status === 401, 'status ' + r.status);
  r = await gsignin(env, makeToken({ email_verified: false, email: 'unv@test.ps', sub: 'sub-unv' }));
  t('unverified google email rejected (403)', r.status === 403, 'status ' + r.status);
  const cnt = await env.DB.prepare('SELECT COUNT(*) c FROM users').bind().first();
  t('rejected tokens create nothing', cnt.c === 0, 'users=' + cnt.c);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
