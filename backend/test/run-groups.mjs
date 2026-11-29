// اختبارات مجموعات النقاش: خادم فعلي + SQL حقيقي (نفس منهجية run.mjs)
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
  const owner = await mk('owner@test.ps', 'المالك المشرف');
  const student = await mk('student@test.ps', 'طالب تجريبي');
  const outsider = await mk('other@test.ps', 'طالب آخر');
  await env.DB.prepare(`UPDATE users SET role='admin' WHERE email='owner@test.ps'`).bind().run();
  // إعادة دخول المالك لالتقاط الدور الجديد في الجلسات القادمة (getUser يقرأ users مباشرة)
  return { env, owner, student, outsider };
}

// ---------- إنشاء المجموعات وصلاحياتها ----------
{
  const { env, owner, student } = await setup();
  let r = await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'مجموعة نقاش الفيزياء', subject: 'فيزياء', visibility: 'open' } });
  t('admin creates open group', r.status === 200 && r.data.id);
  const openId = r.data.id;
  r = await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'مجموعة مغلقة', visibility: 'closed' } });
  t('admin creates closed group', r.status === 200 && r.data.id);
  const closedId = r.data.id;
  r = await call(worker, env, 'POST', '/api/groups', { token: student, body: { title: 'مجموعة طالب' } });
  t('student cannot create group (403)', r.status === 403);
  r = await call(worker, env, 'POST', '/api/groups', { body: { title: 'x' } });
  t('unauthenticated create rejected (401)', r.status === 401);
  r = await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'x' } });
  t('short title 400', r.status === 400);
  r = await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'عنوان سليم', visibility: 'secret' } });
  t('invalid visibility 400', r.status === 400);
  r = await call(worker, env, 'GET', '/api/groups', { token: student });
  t('list groups returns both with counts', r.status === 200 && r.data.groups.length === 2);
  r = await call(worker, env, 'GET', '/api/groups');
  t('list groups requires login (401)', r.status === 401);
}

// ---------- الانضمام والعضوية ----------
{
  const { env, owner, student } = await setup();
  const mk = async (v) => (await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'مجموعة ' + v, visibility: v } })).data.id;
  const openId = await mk('open'), closedId = await mk('closed');
  let r = await call(worker, env, 'POST', `/api/groups/${openId}/join`, { token: student });
  t('student joins open group', r.status === 200);
  r = await call(worker, env, 'POST', `/api/groups/${openId}/join`, { token: student });
  t('re-join is idempotent', r.status === 200);
  r = await call(worker, env, 'POST', `/api/groups/${closedId}/join`, { token: student });
  t('student cannot self-join closed group (403)', r.status === 403);
  r = await call(worker, env, 'POST', `/api/groups/${closedId}/join`);
  t('unauthenticated join rejected (401)', r.status === 401);
  r = await call(worker, env, 'POST', `/api/groups/grp-nope/join`, { token: student });
  t('join unknown group 404', r.status === 404);
  // المشرف يضيف الطالب للمغلقة
  r = await call(worker, env, 'POST', `/api/admin/groups/${closedId}/members`, { token: owner, body: { email: 'student@test.ps' } });
  t('admin adds student to closed group', r.status === 200);
  r = await call(worker, env, 'POST', `/api/admin/groups/${closedId}/members`, { token: student, body: { email: 'other@test.ps' } });
  t('student cannot add members (403)', r.status === 403);
  r = await call(worker, env, 'POST', `/api/admin/groups/${closedId}/members`, { token: owner, body: { email: 'ghost@test.ps' } });
  t('adding unknown user 404', r.status === 404);
  r = await call(worker, env, 'GET', '/api/groups', { token: student });
  const closed = r.data.groups.find(g => g.id === closedId);
  t('membership reflected in list', closed.is_member === true && closed.member_count === 1);
  r = await call(worker, env, 'POST', `/api/groups/${closedId}/leave`, { token: student });
  t('leave works', r.status === 200);
}

// ---------- الرسائل: نشر وقراءة وقيود ----------
{
  const { env, owner, student, outsider } = await setup();
  const openId = (await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'نقاش مفتوح', visibility: 'open' } })).data.id;
  const closedId = (await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'نقاش مغلق', visibility: 'closed' } })).data.id;
  await call(worker, env, 'POST', `/api/groups/${openId}/join`, { token: student });
  await call(worker, env, 'POST', `/api/admin/groups/${closedId}/members`, { token: owner, body: { email: 'student@test.ps' } });

  let r = await call(worker, env, 'POST', `/api/groups/${openId}/messages`, { token: student, body: { body: 'سؤال تجريبي: كيف أحل مسألة القوى؟' } });
  t('member posts message', r.status === 200 && r.data.id);
  const msgId = r.data.id;
  r = await call(worker, env, 'POST', `/api/groups/${openId}/messages`, { token: outsider, body: { body: 'تطفل' } });
  t('non-member cannot post (403)', r.status === 403);
  r = await call(worker, env, 'POST', `/api/groups/${openId}/messages`, { body: { body: 'x' } });
  t('unauthenticated post rejected (401)', r.status === 401);
  r = await call(worker, env, 'POST', `/api/groups/${openId}/messages`, { token: student, body: { body: '' } });
  t('empty message 400', r.status === 400);
  r = await call(worker, env, 'POST', `/api/groups/${openId}/messages`, { token: student, body: { body: 'أ'.repeat(1001) } });
  t('message >1000 chars 400', r.status === 400);
  r = await call(worker, env, 'POST', `/api/groups/${openId}/messages`, { token: student, body: { body: 42 } });
  t('non-string body 400 not 500', r.status === 400);
  r = await call(worker, env, 'POST', `/api/groups/${openId}/messages`, { token: student, body: { body: "'; DROP TABLE group_messages; --" } });
  t('SQL injection stored as plain data', r.status === 200);
  t('messages table intact after injection', !!(await env.DB.prepare('SELECT COUNT(*) c FROM group_messages').bind().first()).c);

  r = await call(worker, env, 'GET', `/api/groups/${openId}/messages`, { token: outsider });
  t('open group readable by any logged-in user', r.status === 200 && r.data.messages.length === 2);
  r = await call(worker, env, 'GET', `/api/groups/${closedId}/messages`, { token: outsider });
  t('closed group read denied for non-member (403)', r.status === 403);
  r = await call(worker, env, 'GET', `/api/groups/${closedId}/messages`, { token: student });
  t('closed group readable by member', r.status === 200);
  r = await call(worker, env, 'GET', `/api/groups/${closedId}/messages`);
  t('closed group read requires login (401)', r.status === 401);
  r = await call(worker, env, 'GET', `/api/groups/${openId}/messages`, { token: student });
  t('mine flag correct', r.data.messages[0].mine === true && r.data.messages[0].author === 'طالب تجريبي');
}

// ---------- الإبلاغ والإشراف: الدورة الكاملة ----------
{
  const { env, owner, student, outsider } = await setup();
  const gid = (await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'مجموعة الإشراف', visibility: 'open' } })).data.id;
  await call(worker, env, 'POST', `/api/groups/${gid}/join`, { token: student });
  await call(worker, env, 'POST', `/api/groups/${gid}/join`, { token: outsider });
  const bad = (await call(worker, env, 'POST', `/api/groups/${gid}/messages`, { token: outsider, body: { body: 'محتوى مخالف تجريبي' } })).data.id;
  await call(worker, env, 'POST', `/api/groups/${gid}/messages`, { token: student, body: { body: 'رسالة سليمة' } });

  let r = await call(worker, env, 'POST', '/api/groups/messages/report', { token: student, body: { message_id: bad, reason: 'إزعاج تجريبي' } });
  t('member reports message', r.status === 200 && r.data.id);
  const repId = r.data.id;
  r = await call(worker, env, 'POST', '/api/groups/messages/report', { token: student, body: { message_id: bad, reason: 'تكرار' } });
  t('duplicate pending report 409', r.status === 409);
  r = await call(worker, env, 'POST', '/api/groups/messages/report', { token: student, body: { message_id: 'msg-nope', reason: 'x' } });
  t('report unknown message 404', r.status === 404);

  // مجموعة أخرى لا يكون الطالب عضوًا فيها
  const gid2 = (await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'أخرى مغلقة', visibility: 'closed' } })).data.id;
  await call(worker, env, 'POST', `/api/admin/groups/${gid2}/members`, { token: owner, body: { email: 'other@test.ps' } });
  const otherMsg = (await call(worker, env, 'POST', `/api/groups/${gid2}/messages`, { token: outsider, body: { body: 'رسالة في مجموعة أخرى' } })).data.id;
  r = await call(worker, env, 'POST', '/api/groups/messages/report', { token: student, body: { message_id: otherMsg, reason: 'x' } });
  t('non-member cannot report in that group (403)', r.status === 403);

  r = await call(worker, env, 'GET', '/api/admin/group-reports', { token: student });
  t('student cannot read report list (403)', r.status === 403);
  r = await call(worker, env, 'GET', '/api/admin/group-reports', { token: owner });
  t('owner sees pending report with context', r.status === 200 && r.data.reports.length === 1 && r.data.reports[0].message_body === 'محتوى مخالف تجريبي' && r.data.reports[0].reporter_name === 'طالب تجريبي' && r.data.reports[0].group_title === 'مجموعة الإشراف');

  r = await call(worker, env, 'POST', `/api/admin/group-reports/${repId}/resolve`, { token: student, body: { action: 'delete' } });
  t('student cannot resolve report (403)', r.status === 403);
  r = await call(worker, env, 'POST', `/api/admin/group-reports/${repId}/resolve`, { token: owner, body: { action: 'delete' } });
  t('owner resolves with delete', r.status === 200);
  r = await call(worker, env, 'POST', `/api/admin/group-reports/${repId}/resolve`, { token: owner, body: { action: 'delete' } });
  t('re-resolving settled report 409', r.status === 409);

  // الطالب يعيد التحميل: الرسالة المحذوفة اختفت والسليمة بقيت
  r = await call(worker, env, 'GET', `/api/groups/${gid}/messages`, { token: student });
  t('student reload reflects moderation: deleted gone, clean kept', r.status === 200 && r.data.messages.length === 1 && r.data.messages[0].body === 'رسالة سليمة');
  r = await call(worker, env, 'POST', '/api/groups/messages/report', { token: student, body: { message_id: bad, reason: 'مرة أخرى' } });
  t('reporting deleted message 404', r.status === 404);

  // مسار الرفض
  const ok1 = (await call(worker, env, 'POST', `/api/groups/${gid}/messages`, { token: outsider, body: { body: 'بلاغ كاذب تجريبي' } })).data.id;
  const rep2 = (await call(worker, env, 'POST', '/api/groups/messages/report', { token: student, body: { message_id: ok1 } })).data.id;
  r = await call(worker, env, 'POST', `/api/admin/group-reports/${rep2}/resolve`, { token: owner, body: { action: 'dismiss' } });
  t('owner dismisses report', r.status === 200);
  r = await call(worker, env, 'GET', `/api/groups/${gid}/messages`, { token: student });
  t('dismissed message stays visible', r.data.messages.some(m => m.id === ok1));
  r = await call(worker, env, 'POST', `/api/admin/group-reports/${rep2}/resolve`, { token: owner, body: { action: 'explode' } });
  t('invalid action rejected', r.status !== 200);
}

// ---------- حذف المستخدم يتساقط على بياناته ----------
{
  const { env, owner, student } = await setup();
  const gid = (await call(worker, env, 'POST', '/api/groups', { token: owner, body: { title: 'حذف', visibility: 'open' } })).data.id;
  await call(worker, env, 'POST', `/api/groups/${gid}/join`, { token: student });
  await call(worker, env, 'POST', `/api/groups/${gid}/messages`, { token: student, body: { body: 'رسالة قبل الحذف' } });
  await env.DB.prepare(`DELETE FROM users WHERE email='student@test.ps'`).bind().run();
  const r = await call(worker, env, 'GET', `/api/groups/${gid}/messages`, { token: owner });
  t('deleted user message survives as «مستخدم محذوف»', r.status === 200 && r.data.messages[0].author === 'مستخدم محذوف');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
