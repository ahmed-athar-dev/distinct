// المدرس: الدروس أولًا، Groq عند عدم وجود درس مطابق، ورجوع صامت إلى Cloudflare عند أي فشل
import worker from '../src/worker.js';
import { makeEnv, call } from './harness.mjs';
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const t = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const cur = JSON.parse(readFileSync(new URL('../../data/curriculum.json', import.meta.url), 'utf8'));
const realFetch = globalThis.fetch;
const realNow = Date.now; let skew = 0; Date.now = () => realNow() + skew; const jump = () => { skew += 120000; };
let groqCalls = 0, groqMode = 'ok', lastAuth = '';
globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://api.groq.com/')) {
    groqCalls++; lastAuth = init.headers.Authorization;
    if (groqMode === 'timeout') return new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('aborted'))));
    if (groqMode === '429') return new Response('{"error":"rate"}', { status: 429 });
    if (groqMode === '500') return new Response('x', { status: 500 });
    if (groqMode === 'empty') return new Response(JSON.stringify({ choices: [{ message: { content: '' } }] }), { status: 200 });
    if (groqMode === 'throw') throw new Error('network');
    return new Response(JSON.stringify({ choices: [{ message: { content: 'جواب Groq' } }] }), { status: 200 });
  }
  return realFetch(url, init);
};
function mk(withKey = true) { jump(); const e = makeEnv({ aiImpl: () => ({ response: 'جواب Cloudflare' }) }); e.LESSONS_LOADER = async () => cur; if (withKey) e.GROQ_API_KEY = 'gsk_test'; return e; }
async function user(env, email) { const r = await call(worker, env, 'POST', '/api/auth/register', { body: { email, password: 'password123', name: 'طالب' } }); return r.data.token; }
const ask = (env, tok, q, extra = {}) => call(worker, env, 'POST', '/api/ai/tutor', { token: tok, body: { question: q, ...extra } });

let env = mk(); let tok = await user(env, 'a@test.ps');
let r = await ask(env, tok, 'ما هو قانون نيوتن الثاني؟ اشرحه باختصار.');
t('curriculum question: Cloudflare answers, Groq not called', r.status === 200 && r.data.answer === 'جواب Cloudflare' && groqCalls === 0 && r.data.grounded === true);
r = await ask(env, tok, 'ما هي عاصمة اليابان؟');
t('off-curriculum: Groq answers', r.status === 200 && r.data.answer === 'جواب Groq' && groqCalls === 1 && env.AI.calls === 1 && lastAuth === 'Bearer gsk_test');
for (const mode of ['429', '500', 'empty', 'throw']) {
  groqMode = mode; env = mk(); tok = await user(env, mode + '@test.ps'); const before = groqCalls;
  r = await ask(env, tok, 'ما هي عاصمة اليابان؟ ' + mode);
  t(`groq ${mode}: silent fallback to Cloudflare, 200`, r.status === 200 && r.data.answer === 'جواب Cloudflare' && env.AI.calls === 1 && groqCalls === before + 1);
}
// بعد 429 يتوقف Groq دقيقة فلا نضيّع وقتًا
groqMode = '429'; env = mk(); tok = await user(env, 'p@test.ps');
await ask(env, tok, 'سؤال عام أول'); const c1 = groqCalls; r = await ask(env, tok, 'سؤال عام ثان');
t('after 429 Groq paused (no extra call), still answers', groqCalls === c1 && r.status === 200 && r.data.answer === 'جواب Cloudflare');
// بدون مفتاح لا نداء لـ Groq
groqMode = 'ok'; env = mk(false); tok = await user(env, 'n@test.ps'); const c2 = groqCalls;
r = await ask(env, tok, 'ما هي عاصمة اليابان؟ بدون مفتاح');
t('no key: Cloudflare only', r.status === 200 && r.data.answer === 'جواب Cloudflare' && groqCalls === c2);
// حد الطالب اليومي كما هو
env = mk(); tok = await user(env, 'l@test.ps'); let last;
for (let i = 0; i < 17; i++) last = await ask(env, tok, 'سؤال عام رقم ' + i);
t('per-student daily limit unchanged (429 after limit)', last.status === 429 && last.data.tier_limit === true);
// اختبار الفشل القسري للمشرف فقط
groqMode = 'ok'; env = mk(); tok = await user(env, 'ad@test.ps'); const c3 = groqCalls;
r = await ask(env, tok, 'ما هي عاصمة فرنسا؟ ', { _t_groq: 'fail' });
t('forced-fail flag ignored for students (Groq still answers)', r.data.answer === 'جواب Groq' && groqCalls === c3 + 1);
await env.DB.prepare("UPDATE users SET role='admin' WHERE email='ad@test.ps'").run(); const c4 = groqCalls;
r = await ask(env, tok, 'ما هي عاصمة ألمانيا؟', { _t_groq: 'fail' });
t('admin forced-fail: fallback works, no Groq call', r.status === 200 && r.data.answer === 'جواب Cloudflare' && groqCalls === c4);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
