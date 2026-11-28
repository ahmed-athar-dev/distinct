// اختبار تكامل حقيقي: كود الواجهة الفعلي (api.js + store.js) ضد الخادم الفعلي عبر HTTP
// يرفع worker.js على خادم HTTP محلي، ويستدعي دوال الواجهة كما تستدعيها الصفحات.
import { createServer } from 'node:http';
import { makeEnv } from './harness.mjs';
import worker from '../src/worker.js';

// --- بيئة متصفح دنيا: localStorage ---
const mem = new Map();
globalThis.localStorage = {
  getItem: k => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: k => mem.delete(k),
};

// --- خادم HTTP حقيقي يشغّل الخادم الفعلي ---
const env = makeEnv();
const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks).toString() : undefined;
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) headers[k] = v;
  const resp = await worker.fetch(new Request(`http://127.0.0.1${req.url}`, { method: req.method, headers, body }), env);
  res.writeHead(resp.status, Object.fromEntries(resp.headers));
  res.end(Buffer.from(await resp.arrayBuffer()));
});
await new Promise(r => server.listen(8787, r));

// --- استيراد كود الواجهة الفعلي وتوجيهه للخادم ---
const { LS } = await import('../../distinct/assets/js/config.js');
LS.apiBase = 'http://127.0.0.1:8787';
const { api, pullAndMerge } = await import('../../distinct/assets/js/api.js');
const { store } = await import('../../distinct/assets/js/store.js');

let pass = 0, fail = 0;
const t = (name, cond) => { cond ? pass++ : fail++; console.log((cond ? 'PASS ' : 'FAIL ') + name); };

// 1) تسجيل عبر api.js تمامًا كما تفعل account.html
let r = await api.register('e2e@test.ps', 'password123', 'طالب اختبار');
t('api.register returns token', r.status === 200 && !!r.data.token);
api.setAuth(r.data.token, r.data.user);
t('api.loggedIn()', api.loggedIn());

// 2) المزامنة عبر store hooks الفعلية
store.saveProfile({ stage: 'sec-sci', subjects: ['subj-math'] });
store.addResult({ quizId: 'quiz-math-1', score: 4, total: 5 });
store.savePlanner({ sessions: [{ day: 'الأحد', topic: 'مشتقات' }], exams: [], goals: [] });
await new Promise(r2 => setTimeout(r2, 400)); // الدمج الصامت غير متزامن
const sync = await api.pull();
t('server received profile', sync.data.profile?.stage === 'sec-sci');
t('server received result', sync.data.results.length === 1 && sync.data.results[0].quiz_id === 'quiz-math-1');
t('server received plan', sync.data.plan?.sessions?.length === 1);

// 3) pullAndMerge على «جهاز جديد» (localStorage فارغ)
mem.clear();
api.setAuth(r.data.token, r.data.user);
const m = await pullAndMerge(store);
t('pullAndMerge ok', m.ok === true);
t('merged profile locally', store.getProfile()?.stage === 'sec-sci');
t('merged result locally', store.getResults().some(x => x.quizId === 'quiz-math-1'));
t('merged plan locally', store.getPlanner()?.sessions?.length === 1);

// 4) المدرس الذكي عبر api.js كما تفعل tutor.html
const tut = await api.tutor('ما مشتقة x^2؟', 'اشرح بأبسط أسلوب ممكن.');
t('api.tutor answer', tut.status === 200 && typeof tut.data.answer === 'string');

// 5) جلسة منتهية تنظف نفسها
api.setAuth('dead-token', { email: 'e2e@test.ps' });
const dead = await api.me();
t('dead token clears auth', dead.status === 401 && !api.loggedIn());

// 6) مسار الإدارة: منح دور ثم الوصول للوحة
await api.login('e2e@test.ps', 'password123').then(rr => api.setAuth(rr.data.token, rr.data.user));
await env.DB.prepare(`UPDATE users SET role='admin' WHERE email='e2e@test.ps'`).bind().run();
const users = await api.admin.users();
t('admin.users via api.js', users.status === 200 && users.data.users.length === 1);
const add = await api.admin.addResource({ title: 'مصدر E2E', url: 'https://example.ps/', org: 'اختبار', type: 'موقع', description: 'وصف' });
t('admin.addResource via api.js', add.status === 200);
const pub = await api.serverResources();
t('public sees admin resource', pub.data.resources.length === 1 && pub.data.resources[0].title === 'مصدر E2E');

server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
