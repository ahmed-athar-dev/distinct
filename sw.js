// Distinct — Service Worker: تخزين مسبق للصفحات الأساسية وعمل دون اتصال
const CACHE = 'distinct-v347';
const PRECACHE = [
  './', 'index.html', 'onboarding.html', 'dashboard.html', 'subjects.html',
  'subject.html', 'lesson.html', 'quiz.html', 'results.html', 'map.html',
  'planner.html', 'library.html', 'teachers.html', 'tutor.html', 'settings.html',
  'account.html', 'admin.html', 'plans.html', 'custom-quiz.html', 'videos.html', 'video.html', 'about.html', 'groups.html', 'privacy.html', 'stats.html',
  'assets/css/app.css', 'assets/img/logo.svg', 'assets/img/icon-192.png', 'assets/img/icon-512.png', 'assets/img/apple-touch-icon.png',
  'assets/fonts/cairo.css', 'assets/vendor/lucide.min.js',
  'assets/js/config.js', 'assets/js/data.js', 'assets/js/store.js', 'assets/js/ui.js', 'assets/js/search.js', 'assets/js/api.js', 'assets/js/feedback.js', 'assets/js/voice.js',
  'data/curriculum.lite.json', 'data/resources.json', 'data/quizzes.lite.json', 'data/teachers.json', 'data/videos.json',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  let hadOld = false;
  e.waitUntil(caches.keys().then(keys => { hadOld = keys.some(k => k !== CACHE); return Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))); }).then(() => self.clients.claim()).then(() => self.clients.matchAll({ type: 'window' })).then(cs => hadOld && cs.forEach(c => { try { if (!/reset\.html/.test(c.url)) c.navigate(c.url); } catch {} })));
});
// شبكة أولًا للبيانات، كاش أولًا للأصول الثابتة
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.pathname.startsWith('/api/')) return; // بيانات الخادم دائمًا طازجة — لا كاش أبدًا
  if (url.pathname.includes('/data/')) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
      const clone = r.clone(); caches.open(CACHE).then(c => c.put(e.request, clone)); return r;
    }).catch(() => caches.match(e.request)));
  } else if (url.origin === location.origin) {
    // stale-while-revalidate: قدّم الكاش فورًا وحدّثه في الخلفية ليصل أي نشر جديد للزائر المتكرر
    e.respondWith(caches.match(e.request).then(hit => {
      const fresh = fetch(e.request, { cache: 'no-cache' }).then(r => {
        if (r.ok) { const clone = r.clone(); caches.open(CACHE).then(c => c.put(e.request, clone)); }
        return r;
      }).catch(() => hit);
      return hit || fresh;
    }));
  }
});
