// Distinct: فحص النشر الحي. للقراءة فقط، لا يكتب شيئًا في الموقع ولا في الواجهة الخلفية.
// الاستخدام:
//   node scripts/verify-live.mjs                      فحص سلامة المراجع في البيانات الحية
//   node scripts/verify-live.mjs --expect data        مقارنة الملفات الحية بنسخة محلية في المجلد data (بعد النشر)
//   node scripts/verify-live.mjs --base URL --wait 120  انتظر حتى 120 ثانية لوصول النشر ثم افحص
// يعيد رمز خروج غير صفري عند أي فشل.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const BASE = (opt('--base', 'https://ahmed-athar-dev.github.io/distinct/')).replace(/\/?$/, '/');
const EXPECT = opt('--expect', null);
const WAIT = parseInt(opt('--wait', '0'), 10) || 0;
const FILES = ['curriculum', 'quizzes', 'resources'];

const fetchJson = async name => {
  const r = await fetch(`${BASE}data/${name}.json?v=${Date.now()}${Math.random().toString(36).slice(2)}`, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${name}.json: HTTP ${r.status}`);
  return r.json();
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const lessonsOf = c => {
  const out = [];
  const walk = o => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      if (typeof o.id === 'string' && o.id.startsWith('les-')) out.push(o);
      Object.values(o).forEach(walk);
    }
  };
  walk(c);
  return out;
};

async function once() {
  const problems = [];
  const warnings = [];
  const live = {};
  for (const n of FILES) live[n] = await fetchJson(n);
  if (EXPECT) {
    for (const n of FILES) {
      const local = JSON.parse(fs.readFileSync(path.join(EXPECT, `${n}.json`), 'utf8'));
      if (!same(local, live[n])) problems.push(`${n}.json الحي لا يطابق النسخة المحلية`);
    }
  }
  const lessons = lessonsOf(live.curriculum);
  const quizzes = live.quizzes.quizzes || [];
  const resIds = new Set((live.resources.resources || []).map(r => r.id));
  const lessonIds = new Set(lessons.map(l => l.id));
  const quizLessons = new Set(quizzes.map(q => q.lessonId));
  const dup = (arr, what) => { const s = new Set(); for (const x of arr) { if (s.has(x)) problems.push(`معرّف مكرر في ${what}: ${x}`); s.add(x); } };
  dup(lessons.map(l => l.id), 'الدروس'); dup(quizzes.map(q => q.id), 'الاختبارات'); dup((live.resources.resources || []).map(r => r.id), 'المصادر');
  for (const q of quizzes) dup(q.questions.map(x => x.id), `أسئلة الاختبار ${q.id}`);
  { const seen = new Map(); for (const q of quizzes) for (const x of q.questions) { if (seen.has(x.id) && seen.get(x.id) !== q.id) warnings.push(`معرّف سؤال مشترك بين اختبارين: ${x.id} (${seen.get(x.id)} و ${q.id})`); else seen.set(x.id, q.id); } }
  for (const l of lessons) {
    if (!quizLessons.has(l.id)) problems.push(`درس بلا اختبار: ${l.id}`);
    for (const r of l.refs || []) if (!resIds.has(r)) problems.push(`مرجع غير موجود في الدرس ${l.id}: ${r}`);
    for (const r of l.requires || []) if (!lessonIds.has(r)) problems.push(`شرط مسبق غير موجود في الدرس ${l.id}: ${r}`);
  }
  for (const q of quizzes) {
    if (q.lessonId && !lessonIds.has(q.lessonId)) problems.push(`اختبار يشير إلى درس غير موجود: ${q.id} -> ${q.lessonId}`);
    for (const x of q.questions) {
      if (!x.explain) problems.push(`سؤال بلا شرح: ${x.id}`);
      if (x.type === 'mcq' && !(Number.isInteger(x.answer) && x.answer >= 0 && x.answer < (x.choices || []).length)) problems.push(`فهرس إجابة خارج النطاق: ${x.id}`);
    }
  }
  const sw = await (await fetch(`${BASE}sw.js?v=${Date.now()}${Math.random().toString(36).slice(2)}`, { cache: 'no-store' })).text();
  const cache = (sw.match(/distinct-v\d+/) || ['?'])[0];
  return { problems, warnings, summary: { lessons: lessons.length, quizzes: quizzes.length, questions: quizzes.reduce((s, q) => s + q.questions.length, 0), resources: resIds.size, serviceWorkerCache: cache } };
}

const deadline = Date.now() + WAIT * 1000;
let res;
for (;;) {
  try { res = await once(); } catch (e) { res = { problems: [String(e.message || e)], summary: {} }; }
  if (!res.problems.length || Date.now() >= deadline) break;
  await new Promise(r => setTimeout(r, 12000));
}
console.log(JSON.stringify(res.summary));
(res.warnings || []).forEach(w => console.warn('تنبيه: ' + w));
if (res.problems.length) { console.error('فشل الفحص:'); res.problems.forEach(p => console.error(' - ' + p)); process.exit(1); }
console.log('نجح الفحص: كل المراجع تُحل في الموقع الحي' + (EXPECT ? ' والملفات الحية تطابق النسخة المحلية.' : '.'));
