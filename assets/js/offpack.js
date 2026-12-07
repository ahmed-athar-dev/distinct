// حقيبة الطوارئ: تنزيل مادة (دروس وأسئلة) إلى جهاز الطالب للدراسة دون اتصال. من جهة العميل فقط، لا خادم ولا بيانات شخصية.
// تُحفظ في كاش مستقل باسم offpack-v1 (لا يمسّه تنظيف كاش النسخ في sw.js، ولا يتأثر برفع رقم النسخة)، وتُسجَّل البيانات الوصفية في localStorage.
export const PACK_CACHE = 'offpack-v1';
export const META_KEY = 'nabiq.offpack';
export const SHELL_PAGES = ['lesson.html', 'subject.html', 'subjects.html', 'quiz.html', 'qbank.html', 'review.html', 'daily.html', 'subject-exam.html', 'index.html', 'dashboard.html'];
export const SHELL_EXTRA = ['assets/js/voice.js', 'assets/js/listen.js', 'assets/js/lessonquiz.js'];
const prefix = c => (c && c !== 'ps') ? `data/${c}/` : 'data/';
// ملفات بيانات المادة نفسها (الأحجام الكبيرة) وملفات مشتركة صغيرة تحتاجها صفحات الدرس والمادة
export function subjectFiles(country, sid) { const p = prefix(country); return [`${p}lessons/${sid}.json`, `${p}quizzes/${sid}.json`]; }
export function sharedFiles(country) { const p = prefix(country); return [`${p}curriculum.lite.json`, `${p}quizzes.lite.json`, `${p}resources.json`, `${p}videos.json`, `${p}exams.json`, `${p}terms.json`]; }
export const fmtBytes = b => b >= 1048576 ? (b / 1048576).toFixed(1) + ' ميغابايت' : Math.max(1, Math.round(b / 1024)) + ' كيلوبايت';
export const readMeta = () => { try { return JSON.parse(localStorage.getItem(META_KEY)) || { packs: {}, shared: {} }; } catch { return { packs: {}, shared: {} }; } };
const saveMeta = m => { try { localStorage.setItem(META_KEY, JSON.stringify(m)); } catch {} };
export const supported = () => typeof caches !== 'undefined' && 'serviceWorker' in navigator;

export async function estimateSize(country, sid) {
  let total = 0;
  for (const f of subjectFiles(country, sid)) {
    try { const r = await fetch(f, { method: 'HEAD' }); const n = +r.headers.get('content-length'); if (r.ok && n) total += n; } catch {}
  }
  return total;
}
async function putFile(cache, url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + url);
  const blob = await res.clone().blob();
  await cache.put(new Request(url), res);
  return blob.size;
}
async function shellList() {
  const list = new Set([...SHELL_PAGES, ...SHELL_EXTRA]);
  try {
    const t = await (await fetch('sw.js', { cache: 'no-cache' })).text();
    const m = t.match(/PRECACHE\s*=\s*\[([\s\S]*?)\]/);
    if (m) for (const x of m[1].matchAll(/'([^']+)'/g)) if (!x[1].startsWith('data/') && x[1] !== './') list.add(x[1]);
  } catch {}
  return [...list];
}
// يحمّل المادة. onProgress(done, total). يرمي عند فشل ملفات المادة نفسها؛ فشل ملف من الهيكل لا يُفشل التنزيل.
export async function downloadPack({ country, sid, name }, onProgress = () => {}) {
  if (!supported()) throw new Error('unsupported');
  const cache = await caches.open(PACK_CACHE);
  const meta = readMeta();
  const files = subjectFiles(country, sid);
  const shared = sharedFiles(country).filter(f => !meta.shared[f]);
  const shell = await shellList();
  const total = files.length + shared.length + shell.length;
  let done = 0, bytes = 0;
  for (const f of files) { bytes += await putFile(cache, f); onProgress(++done, total); }
  for (const f of shared) { try { meta.shared[f] = await putFile(cache, f); } catch {} onProgress(++done, total); }
  for (const f of shell) { try { await putFile(cache, f); } catch {} onProgress(++done, total); }
  meta.packs[country + ':' + sid] = { sid, country, name, bytes, files, at: new Date().toISOString().slice(0, 10) };
  saveMeta(meta);
  return bytes;
}
export async function deletePack(country, sid) {
  const meta = readMeta(), key = country + ':' + sid, p = meta.packs[key];
  const cache = await caches.open(PACK_CACHE);
  if (p) for (const f of p.files) await cache.delete(new Request(f));
  delete meta.packs[key];
  if (!Object.keys(meta.packs).length) {
    // آخر حقيبة: احذف كل شيء (الملفات المشتركة والهيكل) لإرجاع المساحة
    await caches.delete(PACK_CACHE); meta.shared = {};
  }
  saveMeta(meta);
}
export async function storageInfo() {
  try { const e = await navigator.storage.estimate(); return { used: e.usage || 0, quota: e.quota || 0 }; } catch { return null; }
}
