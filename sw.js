// Distinct — Service Worker: تخزين مسبق للصفحات الأساسية وعمل دون اتصال
const CACHE = 'distinct-v2895';
// قشرة خفيفة فقط تُخزَّن مسبقًا، كل ملف على حدة؛ أي انقطاع لا يُفشل التثبيت. البيانات والصفحات الأخرى تُخزَّن عند أول استخدام.
const PRECACHE = [
  './', 'index.html', 'achievements.html', 'daily.html', 'subject-exam.html', 'pack.html', 'offline-pack.html', 'changelog.html', 'exams.html', 'assets/css/app.css', 'assets/vendor/lucide.min.js',
  'assets/js/config.js', 'assets/js/data.js', 'assets/js/store.js', 'assets/js/progress.js', 'assets/js/journey.js', 'assets/js/nextlesson.js', 'assets/js/exams.js', 'assets/js/quizvariant.js',
  'teacher-lab.html',
  'assets/js/teacher-lab.js',
  'assets/js/teacher-challenges.json', 'assets/js/ui.js', 'assets/js/achcore.js', 'assets/js/achbadge.js', 'assets/js/freecore.js', 'assets/js/tutor-free.js', 'assets/js/pwa.js', 'assets/js/weakness.js', 'assets/js/studyplan.js', 'assets/js/focus.js', 'assets/js/focusui.js', 'assets/js/oldcurr.js', 'assets/js/tawjihi-edition.js', 'assets/js/eg-legacy.js', 'assets/js/country.js', 'assets/js/gsearch.js', 'assets/js/api.js', 'assets/js/feedback.js', 'assets/js/lessonquiz.js', 'assets/js/lessonmath.js', 'assets/js/dailycore.js', 'assets/js/offpack.js', 'assets/js/subjexamcore.js', 'assets/js/listen.js', 'assets/js/rating.js', 'assets/js/search.js',
  'assets/img/logo.svg',
];

self.addEventListener('install', e => {
  self.skipWaiting();
  // لاحقة فريدة لكل ملف: عامل قديم ما زال نشطًا أثناء التثبيت قد يقدّم نسخته المخزنة بدل الملف الجديد، فنطلب الشبكة مباشرةً
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(PRECACHE.map(async u => {
    const res = await fetch(u + (u.includes('?') ? '&' : '?') + 'shell-check=' + Date.now(), { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' ' + u);
    await res.clone().arrayBuffer();
    await c.put(new Request(u), res);
  }))));
});
self.addEventListener('activate', e => {
  let hadOld = false;
  e.waitUntil(caches.keys().then(keys => { hadOld = keys.some(k => k.startsWith('distinct-') && k !== CACHE); return Promise.all(keys.filter(k => k.startsWith('distinct-') && k !== CACHE).map(k => caches.delete(k))); }).then(() => self.clients.claim()).then(() => self.clients.matchAll({ type: 'window' })).then(cs => hadOld && cs.forEach(c => { try { if (!/reset\.html/.test(c.url)) c.navigate(c.url); } catch {} })));
});
// شبكة أولًا للبيانات، كاش أولًا للأصول الثابتة
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  // تذهب طلبات تحديث هيكل الحقيبة مباشرةً إلى الشبكة بلا رجوع إلى الكاش.
  if (url.origin === location.origin && (url.searchParams.has('pack-refresh') || url.searchParams.has('shell-check'))) return;
  if (url.pathname.startsWith('/api/')) return; // بيانات الخادم دائمًا طازجة — لا كاش أبدًا
  if (url.pathname.includes('/data/')) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
      const clone = r.clone(); caches.open(CACHE).then(c => c.put(e.request, clone)); return r;
    }).catch(() => caches.match(e.request)));
  } else if (url.origin === location.origin) {
    // stale-while-revalidate: قدّم الكاش فورًا وحدّثه في الخلفية ليصل أي نشر جديد للزائر المتكرر
    // كاش النسخة الحالية أولًا حتى لا يحجب هيكل حقيبة طوارئ قديم الأصول الجديدة بعد الترقية
    e.respondWith(caches.open(CACHE).then(c => c.match(e.request)).then(hit => {
      const fresh = fetch(e.request, { cache: 'no-cache' }).then(r => {
        if (r.ok) { const clone = r.clone(); caches.open(CACHE).then(c => c.put(e.request, clone)); }
        return r;
      }).catch(() => hit || caches.match(e.request, { ignoreSearch: true })); // دون اتصال: صفحة مثل lesson.html?lesson=… تُخدم من حقيبة الطوارئ أو الكاش بدون مفتاح البحث
      return hit || fresh;
    }));
  }
});
