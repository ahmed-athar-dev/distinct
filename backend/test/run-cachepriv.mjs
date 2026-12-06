// تدقيق خصوصية ذاكرة المدرس المشتركة: طالبان اصطناعيان فقط
import worker from '../src/worker.js';
import { makeEnv, call } from './harness.mjs';
import { readFileSync } from 'node:fs';
let pass = 0, fail = 0;
const t = (n, c) => { c ? pass++ : fail++; console.log(`${c ? 'PASS' : 'FAIL'}  ${n}`); };
const cur = JSON.parse(readFileSync(new URL('../../data/curriculum.json', import.meta.url), 'utf8'));
const env = makeEnv({ aiImpl: () => ({ response: 'شرح قانون نيوتن الثاني: القوة تساوي الكتلة في التسارع، وهذه إجابة مبنية على الدرس بتفصيل كافٍ للتخزين.' }) });
env.LESSONS_LOADER = async () => cur;
const reg = async e => (await call(worker, env, 'POST', '/api/auth/register', { body: { email: e, password: 'password123', name: 'طالب' } })).data.token;
const ask = (tok, q, extra = {}) => call(worker, env, 'POST', '/api/ai/tutor', { token: tok, body: { question: q, ...extra } });
const cacheRows = async () => (await env.DB.prepare('SELECT COUNT(*) c FROM tutor_cache').first()).c;
const A = await reg('s1@test.ps'), B = await reg('s2@test.ps');
const Q = 'ما هو قانون نيوتن الثاني؟ اشرحه باختصار.';

// 1) سياق شخصي: لا كتابة ولا قراءة
let r = await ask(A, Q + ' ', { context: 'ملخص ملف رفعه الطالب: اسمي سين وتقدمي 40٪' });
t('question with context is not written to shared cache', await cacheRows() === 0);
r = await ask(B, Q, { context: 'سياق مختلف خاص' });
t('question with context is not served from cache', !r.data.cached);
// 2) تاريخ محادثة: لا كتابة
const C = await reg('s3@test.ps');
await ask(C, 'سؤال أول عن الحركة والسرعة والتسارع في الفيزياء');
const before = await cacheRows();
const QH = 'ما هو قانون نيوتن الثاني؟ وضح المعادلة مع مثال';
await ask(C, QH);
t('question asked with conversation history is not written', await cacheRows() === before);
// 3) تفاصيل شخصية في السؤال نفسه
const n0 = await cacheRows();
const D = await reg('s4@test.ps');
await ask(D, 'اسمي أحمد وبريدي ahmed@example.com اشرح قانون نيوتن الثاني');
await ask(D, 'رقم هاتفي 0599123456 اشرح قانون نيوتن الثاني');
t('personal details in the question are not cached', await cacheRows() === n0);
// 4) سؤال عام نظيف يُخزَّن ويُخدَّم لطالب آخر دون تاريخ
const Q2 = 'ما هو قانون نيوتن الثاني؟ اشرحه باختصار.';
const E = B, F = A;
await env.DB.prepare('DELETE FROM tutor_history').run();
const calls0 = env.AI.calls;
await ask(E, 'ما هو قانون نيوتن الثاني؟ اشرحه باختصار.');
r = await ask(F, 'ما هو قانون نيوتن الثاني؟ اشرحه باختصار.');
t('generic public question still shared', r.data.cached === true && env.AI.calls === calls0 + 1);
console.log(`cachepriv tests: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
