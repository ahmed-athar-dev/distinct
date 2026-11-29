// اختبارات بوابة الوصول للبيئة التجريبية: إنفاذ خادمي كامل، فشل مغلق، لا كاش
import worker from '../src/worker.js';
import { makeEnv, call } from './harness.mjs';

let pass = 0, fail = 0;
const t = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); };

const SECRET = 'gate-secret-9f2c-demo-only';
function gatedEnv(withSecret = true) {
  const env = makeEnv();
  env.TEST_GATE = '1';
  if (withSecret) env.GATE_SECRET = SECRET;
  return env;
}
const K = { 'x-access-key': SECRET };

// ---------- البوابة تغلق كل المسارات بدون مفتاح أو بمفتاح خاطئ ----------
{
  const env = gatedEnv();
  const pre = await call(worker, env, 'POST', '/api/auth/register', { headers: K, body: { email: 'a@test.ps', password: 'password123', name: 'مستخدم' } });
  t('registration closed under gate even with correct key (403)', pre.status === 403);
  // أنشئ حسابًا مباشرة في قاعدة البيانات لاختبار باقي المسارات (تسجيل مغلق بالتصميم)
  await env.DB.prepare(`INSERT INTO users (id, email, pass_hash, salt, name, role) VALUES ('u1','owner@test.ps','x','x','المالك','admin')`).bind().run();
  const login = await call(worker, env, 'POST', '/api/auth/login', { headers: K, body: { email: 'owner@test.ps', password: 'password123' } });
  const token = login.data.token; // كلمة السر ليست 'x' — الدخول يفشل؛ نصنع جلسة مباشرة
  const th = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sess-token-1'));
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  await env.DB.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, 'u1', datetime('now','+1 day'))`).bind(b64(th)).run();
  const auth = { ...K, authorization: 'Bearer sess-token-1' };

  const routesToCheck = [
    ['GET', '/api/groups'], ['POST', '/api/groups'], ['GET', '/api/me'], ['GET', '/api/sync'],
    ['POST', '/api/ai/tutor'], ['GET', '/api/admin/users'], ['GET', '/api/admin/group-reports'],
    ['POST', '/api/auth/login'], ['POST', '/api/auth/logout'], ['GET', '/api/resources'],
  ];
  for (const [m, p] of routesToCheck) {
    const payload = m === 'GET' ? {} : { body: {} };
    const noKey = await call(worker, env, m, p, payload);
    const wrong = await call(worker, env, m, p, { ...payload, headers: { 'x-access-key': 'wrong' } });
    t(`gate blocks ${m} ${p} without key (403+gate flag)`, noKey.status === 403 && noKey.data.gate === true);
    t(`gate blocks ${m} ${p} with wrong key (403)`, wrong.status === 403 && wrong.data.gate === true);
  }
  // المفتاح الصحيح يفتح المسارات فعليًا
  let r = await call(worker, env, 'GET', '/api/me', { headers: auth });
  t('correct key opens /api/me', r.status === 200 && r.data.user.email === 'owner@test.ps');
  r = await call(worker, env, 'POST', '/api/groups', { headers: auth, body: { title: 'مجموعة خلف البوابة', visibility: 'open' } });
  t('correct key opens group creation', r.status === 200 && r.data.id);
  r = await call(worker, env, 'GET', '/api/groups', { headers: auth });
  t('correct key opens group list', r.status === 200 && r.data.groups.length === 1);
  r = await call(worker, env, 'GET', '/api/health');
  t('health stays open for uptime checks', r.status === 200);
  // لا كاش: كل ردود API تمنع التخزين
  r = await call(worker, env, 'GET', '/api/groups', { headers: auth });
  t('authenticated response carries cache-control: no-store', r.headers.get('cache-control') === 'no-store');
  r = await call(worker, env, 'GET', '/api/groups');
  t('gate rejection also no-store', r.headers.get('cache-control') === 'no-store');
}

// ---------- فشل التهيئة يغلق لا يفتح ----------
{
  const env = gatedEnv(false); // TEST_GATE=1 بلا سر
  for (const [m, p] of [['GET', '/api/groups'], ['POST', '/api/auth/login'], ['GET', '/api/me'], ['GET', '/api/resources']]) {
    const r = await call(worker, env, m, p, m === 'GET' ? {} : { body: {} });
    t(`missing GATE_SECRET fails closed on ${m} ${p} (503)`, r.status === 503);
  }
  const r = await call(worker, env, 'GET', '/api/health');
  t('health still 200 when misconfigured (monitoring only)', r.status === 200);
}

// ---------- بوابة مطفأة = سلوك طبيعي (تراجع) ----------
{
  const env = makeEnv();
  const r = await call(worker, env, 'POST', '/api/auth/register', { body: { email: 'b@test.ps', password: 'password123', name: 'طبيعي' } });
  t('gate off: registration works normally', r.status === 200 && !!r.data.token);
  const r2 = await call(worker, env, 'GET', '/api/groups', { token: r.data.token });
  t('gate off: groups reachable with login', r2.status === 200);
}

// ---------- فشل مغلق: لا ALLOWED_ORIGIN ----------
{
  const env = makeEnv();
  delete env.ALLOWED_ORIGIN;
  const r = await call(worker, env, 'GET', '/api/resources');
  t('missing ALLOWED_ORIGIN fails closed (503)', r.status === 503);
  const h = await call(worker, env, 'GET', '/api/health');
  t('health still answers for monitoring', h.status === 200);
}

// ---------- ربط النشر: wrangler.toml يفرض البوابة افتراضيًا ----------
{
  const { readFileSync } = await import('node:fs');
  const toml = readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  t('wrangler.toml binds TEST_GATE=1 for any deploy from this config', /TEST_GATE\s*=\s*"1"/.test(toml));
  t('wrangler.toml contains no GATE_SECRET value', !/GATE_SECRET\s*=\s*"[^"]+"/.test(toml));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
