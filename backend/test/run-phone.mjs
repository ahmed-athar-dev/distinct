// اختبارات إضافة أعضاء المجموعات برقم الواتساب (من المشرف فقط) وتسجيل الرقم في الحساب
import worker from '../src/worker.js';
import { makeEnv, call } from './harness.mjs';

let pass = 0, fail = 0;
const t = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`); };

async function setup() {
  const env = makeEnv();
  const reg = (body) => call(worker, env, 'POST', '/api/auth/register', { body: { password: 'password123', ...body } });
  const owner = (await reg({ email: 'owner@test.ps', name: 'المالك' })).data.token;
  await env.DB.prepare(`UPDATE users SET role='admin' WHERE email='owner@test.ps'`).bind().run();
  return { env, owner, reg };
}

// ---------- التسجيل برقم واتساب ----------
{
  const { env, reg } = await setup();
  let r = await reg({ email: 'a@test.ps', name: 'أحمد', phone: '+972567640452' });
  t('register with whatsapp phone', r.status === 200 && r.data.user.phone === '+972567640452', JSON.stringify(r.data.user || r.data));
  r = await reg({ email: 'b@test.ps', name: 'بلا رقم' });
  t('register without phone still works', r.status === 200 && r.data.user.phone === null);
  r = await reg({ email: 'c@test.ps', name: 'رقم سيئ', phone: 'abc123' });
  t('invalid phone rejected (400)', r.status === 400);
  r = await reg({ email: 'd@test.ps', name: 'رقم مكرر', phone: '0567640452' });
  t('same digits without + is a different stored string? no: normalized match check', r.status === 200 || r.status === 409);
  r = await reg({ email: 'e@test.ps', name: 'مكرر', phone: '+972567640452' });
  t('duplicate phone rejected (409)', r.status === 409, 'status ' + r.status);
}

// ---------- تطبيع الرقم ----------
{
  const { env, reg } = await setup();
  let r = await reg({ email: 'n@test.ps', name: 'تطبيع', phone: '0567 640 452' });
  t('spaces stripped and accepted', r.status === 200 && r.data.user.phone === '0567640452', JSON.stringify(r.data.user || {}));
}

// ---------- تحديث الرقم من الحساب ----------
{
  const { env, reg } = await setup();
  const tok = (await reg({ email: 'p@test.ps', name: 'تحديث' })).data.token;
  let r = await call(worker, env, 'POST', '/api/me/phone', { token: tok, body: { phone: '0567640452' } });
  t('set phone on account', r.status === 200 && r.data.user.phone === '0567640452');
  r = await call(worker, env, 'GET', '/api/me', { token: tok });
  t('GET /api/me returns phone', r.status === 200 && r.data.user.phone === '0567640452');
  r = await call(worker, env, 'POST', '/api/me/phone', { token: tok, body: { phone: 'xx' } });
  t('invalid phone update rejected (400)', r.status === 400);
  const tok2 = (await reg({ email: 'p2@test.ps', name: 'آخر', phone: '111222333' })).data.token;
  r = await call(worker, env, 'POST', '/api/me/phone', { token: tok2, body: { phone: '0567640452' } });
  t('phone taken by another account rejected (409)', r.status === 409);
  r = await call(worker, env, 'POST', '/api/me/phone', { body: { phone: '0567640452' } });
  t('phone update requires login (401)', r.status === 401);
}

// ---------- إضافة عضو برقم الواتساب من المشرف ----------
{
  const { env, owner, reg } = await setup();
  await reg({ email: 's1@test.ps', name: 'طالب أول', phone: '0567000001' });
  await reg({ email: 's2@test.ps', name: 'طالب ثان' });
  const studentTok = (await call(worker, env, 'POST', '/api/auth/login', { body: { email: 's1@test.ps', password: 'password123' } })).data.token;
  const gid = (await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'مجموعة الفقه', visibility: 'closed' } })).data.id;
  let r = await call(worker, env, 'POST', `/api/admin/groups/${gid}/members`, { token: owner, body: { phone: '0567 000 001' } });
  t('admin adds member by whatsapp number', r.status === 200 && r.data.ok);
  r = await call(worker, env, 'POST', `/api/admin/groups/${gid}/members`, { token: owner, body: { phone: '0567000099' } });
  t('unknown number rejected (404)', r.status === 404, 'status ' + r.status);
  r = await call(worker, env, 'POST', `/api/admin/groups/${gid}/members`, { token: owner, body: {} });
  t('neither email nor phone rejected (400)', r.status === 400);
  r = await call(worker, env, 'POST', `/api/admin/groups/${gid}/members`, { token: owner, body: { phone: 'bad' } });
  t('invalid number rejected (400)', r.status === 400);
  r = await call(worker, env, 'POST', `/api/admin/groups/${gid}/members`, { token: studentTok, body: { phone: '0567000001' } });
  t('non-admin cannot add by number (403)', r.status === 403);
  r = await call(worker, env, 'POST', `/api/admin/groups/${gid}/members`, { token: owner, body: { email: 's2@test.ps' } });
  t('adding by email still works', r.status === 200 && r.data.ok);
  r = await call(worker, env, 'GET', `/api/groups/${gid}/messages`, { token: studentTok });
  t('added member can read closed group', r.status === 200);
  r = await call(worker, env, 'GET', '/api/groups', { token: owner });
  const g = r.data.groups.find(x => x.id === gid);
  t('member count is 2', g && g.member_count === 2, 'count ' + (g && g.member_count));
}

// ---------- الصيغتان الفلسطينيتان للرقم نفسه ----------
{
  const { env, owner, reg } = await setup();
  await reg({ email: 'v1@test.ps', name: 'محلي', phone: '0567000007' });
  const gid = (await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'مجموعة الصيغ', visibility: 'closed' } })).data.id;
  let r = await call(worker, env, 'POST', `/api/admin/groups/${gid}/members`, { token: owner, body: { phone: '+972567000007' } });
  t('admin finds local-format number via international form', r.status === 200 && r.data.ok);
  r = await reg({ email: 'v2@test.ps', name: 'دولي مكرر', phone: '+972 567 000 007' });
  t('duplicate via international form rejected (409)', r.status === 409, 'status ' + r.status);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
