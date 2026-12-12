// حقيبة الطوارئ: تنزيل مادة (دروس وأسئلة) إلى جهاز الطالب للدراسة دون اتصال. من جهة العميل فقط، لا خادم ولا بيانات شخصية.
// تُحفظ في كاش مستقل باسم offpack-v1 (لا يمسّه تنظيف كاش النسخ في sw.js، ولا يتأثر برفع رقم النسخة)، وتُسجَّل البيانات الوصفية في localStorage.
export const PACK_CACHE = 'offpack-v1';
export const META_KEY = 'nabiq.offpack';
export const SHELL_PAGES = ['lesson.html', 'subject.html', 'subjects.html', 'quiz.html', 'qbank.html', 'review.html', 'daily.html', 'subject-exam.html', 'index.html', 'dashboard.html'];
export const SHELL_EXTRA = ['assets/js/voice.js', 'assets/js/listen.js', 'assets/js/lessonquiz.js', 'assets/js/tawjihi-edition.js', 'assets/js/country.js', 'assets/js/eg-legacy.js'];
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
// Reject the prior worker's ignoreSearch fallback, whose Response.url lacks this request's nonce.
async function freshShellResponse(file, key) {
  const url = new URL(file, document.baseURI);
  url.searchParams.set(key, crypto.randomUUID());
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok || response.url !== url.href) throw new Error('Shell network response unavailable');
  return response;
}
const shellVersion = worker => worker.match(/const CACHE = '([^']+)'/)?.[1];
async function shellList(worker) {
  const list = new Set([...SHELL_PAGES, ...SHELL_EXTRA]);
  if (worker === undefined) {
    try { worker = await (await freshShellResponse('sw.js', 'shell-check')).text(); } catch {}
  }
  const m = worker?.match(/PRECACHE\s*=\s*\[([\s\S]*?)\]/);
  if (m) for (const x of m[1].matchAll(/'([^']+)'/g)) if (!x[1].startsWith('data/') && x[1] !== './') list.add(x[1]);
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
// لا تبدّل الهيكل إذا فشل طلب أو انقطع أثناء تنزيل محتوى أحد الملفات.
let shellRefreshInFlight;
export function refreshPackShells() {
  if (!shellRefreshInFlight) shellRefreshInFlight = migrateShells().finally(() => { shellRefreshInFlight = null; });
  return shellRefreshInFlight;
}
async function migrateShells() {
  const skipped = { refreshed: 0, failed: 0, skipped: true };
  if (!supported() || navigator.onLine === false) return skipped;
  const hasPack = meta => Object.keys(meta.packs || {}).length > 0;
  const meta = readMeta();
  if (!hasPack(meta)) return skipped;
  const staged = [];
  try {
    const worker = await (await freshShellResponse('sw.js', 'shell-check')).text();
    const version = shellVersion(worker);
    if (!version || !/PRECACHE\s*=\s*\[/.test(worker)) throw new Error('Shell release unavailable');
    if (meta.shellRefreshedFor === version) return skipped;
    for (const file of await shellList(worker)) {
      const response = await freshShellResponse(file, 'pack-refresh');
      // Read the whole body before any cache writes. HTTP headers alone don't prove the file arrived.
      await response.clone().arrayBuffer();
      staged.push([file, response]);
    }
    if (worker !== await (await freshShellResponse('sw.js', 'shell-check')).text()) throw new Error('Shell release changed');
    if (!hasPack(readMeta())) return skipped;
    const cache = await caches.open(PACK_CACHE);
    for (const [file, response] of staged) await cache.put(new Request(file), response);
    const current = readMeta();
    if (hasPack(current)) { current.shellRefreshedFor = version; saveMeta(current); }
    return { refreshed: staged.length, failed: 0, skipped: false, aborted: false };
  } catch { return { refreshed: 0, failed: 1, skipped: false, aborted: true }; }
}
export function maybeRefreshPackShells() { return refreshPackShells(); }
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
