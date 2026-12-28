// الواجهة المشتركة: الخلفية، الترويسة، التنقل، الثيم، الأيقونات، Toast
import { APP, LS } from './config.js';
import { store } from './store.js';
import { maybeAskCountry } from './country.js';

const NAV = [
  { href: 'index.html',     icon: 'home',            label: 'الرئيسية' },
  { href: 'dashboard.html', icon: 'layout-dashboard', label: 'لوحتي' },
  { href: 'subjects.html',  icon: 'book-open',        label: 'المواد' },
  { href: 'videos.html',    icon: 'play',             label: 'فيديوهات' },
  { href: 'library.html',   icon: 'library',          label: 'المكتبة' },
  { href: 'exams.html',     icon: 'clock',       label: 'امتحانات سابقة' },
  { href: 'subject-exam.html?type=mid', icon: 'clipboard-check', label: 'الامتحانات: كويز · نصفي · نهائي' },
  { href: 'pack.html', icon: 'layers', label: 'رزم المواد (ملخص + نموذج امتحان)' },
  { href: 'offline-pack.html', icon: 'download', label: 'حقيبة الطوارئ' },
  { href: 'daily.html',     icon: 'flag',            label: 'تحدي اليوم' },
  { href: 'teacher-lab.html', icon: 'graduation-cap', label: 'إنت الأستاذ' },
  { href: 'achievements.html', icon: 'trophy',        label: 'إنجازاتي' },
  { href: 'quiz.html',      icon: 'clipboard-check',  label: 'الاختبارات' },
  { href: 'planner.html',   icon: 'calendar-days',    label: 'المنظم' },
  { href: 'tutor.html',     icon: 'bot',             label: 'المدرس الذكي' },
  { href: 'groups.html',    icon: 'users',            label: 'المجموعات' },
  { href: 'plans.html',     icon: 'sparkles',         label: 'الخطط' },
  { href: 'account.html',   icon: 'user-round',       label: 'حسابي' },
];
const BOTTOM = NAV.filter(n => ['index.html','subjects.html','quiz.html','tutor.html'].includes(n.href));
const MORE = NAV.filter(n => !BOTTOM.includes(n));

export function neuralBg() {
  const nodes = [];
  const pts = [];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) pts.push([rnd() * 100, rnd() * 100]);
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const dx = pts[i][0] - pts[j][0], dy = pts[i][1] - pts[j][1];
      if (dx * dx + dy * dy < 260) nodes.push(`<line x1="${pts[i][0]}" y1="${pts[i][1]}" x2="${pts[j][0]}" y2="${pts[j][1]}" stroke="currentColor" stroke-width="0.08"/>`);
    }
  const circles = pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="0.35" fill="currentColor"/>`).join('');
  const el = document.createElement('div');
  el.className = 'bg-neural';
  el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" style="color:var(--indigo-500)">${nodes.join('')}${circles}</svg>`;
  document.body.prepend(el);
}

// نظام خلفيات قابل للاختيار — يُحفظ بمفتاح مستقل جديد nabiq.bg ولا يغيّر أي بنية تخزين قائمة
const BG_KEY = 'nabiq.bg';
export const BG_OPTIONS = [
  { id: 'neural', label: 'شبكة المعرفة', icon: 'git-fork' },
  { id: 'mesh',   label: 'تدرّج هادئ',   icon: 'sun' },
  { id: 'geo',    label: 'نمط هندسي',    icon: 'shapes' },
  { id: 'plain',  label: 'بسيطة',        icon: 'moon' },
];
export function applyBg(id) {
  document.documentElement.dataset.bg = id;
  localStorage.setItem(BG_KEY, id);
  const old = document.querySelector('.bg-neural');
  if (old) old.remove();
  if (id === 'neural') neuralBg();
}
export function initBg() {
  const saved = localStorage.getItem(BG_KEY) || 'neural';
  if (!BG_OPTIONS.some(o => o.id === saved)) return applyBg('neural');
  applyBg(saved);
}

export function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem(LS.theme, t);
  const btn = document.getElementById('theme-toggle');
  if (btn) { btn.innerHTML = `<i data-lucide="${t === 'dark' ? 'sun' : 'moon'}"></i>`; refreshIcons(); }
}
// حجم الخط: تكبير الصفحة كلها (100/115/130) ويُحفظ على الجهاز
export function applyFontScale(p) {
  p = [100, 115, 130].includes(+p) ? +p : 100;
  document.documentElement.style.setProperty('--fs', String(p / 100)); document.documentElement.classList.toggle('fs-on', p !== 100);
  try { localStorage.setItem('distinct.fs', String(p)); } catch {}
  return p;
}
export function initTheme() {
  try { const f = localStorage.getItem('distinct.fs'); if (f) applyFontScale(f); } catch {}
  const saved = localStorage.getItem(LS.theme);
  const t = saved || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  applyTheme(t);
}

// عدّ عربي صحيح: واحد، اثنان، 3-10 جمع، 11 فأكثر مفرد منصوب
export function arCount(n, one, two, few, many) {
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return n + ' ' + few;
  return n + ' ' + many;
}
export function refreshIcons() { if (window.lucide) lucide.createIcons(); }

export function mountChrome(active) {
  const page = location.pathname.split('/').pop() || 'index.html';
  const act = active || page;
  const header = document.createElement('header');
  header.className = 'topbar';
  header.innerHTML = `
    <div class="container topbar-in">
      <a class="brand" href="index.html">
        <img src="assets/img/logo.svg" alt="شعار Distinct">
        <span class="brand-en">Distinct</span>
      </a>
      <nav class="nav-links" aria-label="التنقل الرئيسي">
        ${NAV.map(n => `<a href="${n.href}" class="${act === n.href ? 'active' : ''}">${n.label}</a>`).join('')}
      </nav>
      <button class="icon-btn" id="search-open-top" type="button" aria-label="بحث في المنصة" title="بحث في المنصة"><i data-lucide="search"></i></button>
      <button class="icon-btn" id="fb-open-top" type="button" aria-label="إرسال ملاحظة للمشرف" title="إرسال ملاحظة للمشرف"><i data-lucide="send"></i><span class="about-lbl">المشرف</span></button>
      <a class="icon-btn" id="acc-open-top" href="account.html" aria-label="حسابي" title="حسابي"><i data-lucide="user-round"></i><span class="about-lbl">حسابي</span></a>
      <button class="icon-btn" id="theme-toggle" aria-label="تبديل الوضع الليلي/النهاري"><i data-lucide="moon"></i></button>
    </div>`;
  document.body.prepend(header);
  if (!document.getElementById('skip-main')) { const sk = document.createElement('a'); sk.id = 'skip-main'; sk.className = 'skip-link'; sk.href = '#main'; sk.textContent = 'تخطَّ إلى المحتوى'; sk.addEventListener('click', () => { const m = document.querySelector('main'); if (m) { m.id = m.id || 'main'; m.setAttribute('tabindex', '-1'); m.focus(); } }); document.body.prepend(sk); }
  if (!window.__reportBound) { window.__reportBound = 1; document.addEventListener('click', e => { const b = e.target.closest('[data-report]'); if (!b) return; e.preventDefault(); import('./feedback.js').then(m => m.openFeedback('content', { question: b.dataset.report, answer: b.dataset.ref || '' })); }); }
  import('./gsearch.js').then(m => m.mountGlobalSearch(header.querySelector('#search-open-top')));
  if (!window.__rateBound) { window.__rateBound = 1; document.addEventListener('click', e => { if (!e.target.closest('#rate-open')) return; e.preventDefault(); import('./rating.js').then(m => m.openRating()); }); }
  header.querySelector('#fb-open-top')?.addEventListener('click', () => { import('./feedback.js').then(m => m.openFeedback('general')); });
  // في الشاشات الصغيرة يبقى زر الثيم بجانب الشعار
  const nav = header.querySelector('.nav-links');
  const firstBtn = header.querySelector('#search-open-top') || header.querySelector('#fb-open-top') || header.querySelector('a[href="account.html"]');
  if (matchMedia('(min-width:900px)').matches) firstBtn.style.marginInlineStart = 'auto';
  else nav.style.marginInlineStart = '0';

  // منتقي الخلفية
  const panel = document.createElement('div');
  panel.className = 'bg-picker';
  panel.hidden = true;
  panel.innerHTML = BG_OPTIONS.map(o => `<button class="bg-opt" data-bg-id="${o.id}"><i data-lucide="${o.icon}"></i> ${o.label}</button>`).join('');
  document.body.appendChild(panel);
  document.getElementById('bg-toggle')?.addEventListener('click', (e) => {
    e.stopPropagation();
    panel.hidden = !panel.hidden;
    refreshIcons();
  });
  document.addEventListener('click', (e) => { if (!panel.hidden && !panel.contains(e.target)) panel.hidden = true; });
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('.bg-opt');
    if (!b) return;
    applyBg(b.dataset.bgId);
    panel.hidden = true;
    toast('غيّرت الخلفية إلى: ' + b.textContent.trim());
  });

  const bottom = document.createElement('nav');
  bottom.className = 'bottomnav';
  bottom.setAttribute('aria-label', 'تنقل سفلي');
  bottom.innerHTML = BOTTOM.map(n =>
    `<a href="${n.href}" class="${act === n.href ? 'active' : ''}"><i data-lucide="${n.icon}"></i><span>${n.label}</span></a>`).join('');
  bottom.insertAdjacentHTML('beforeend', `<button type="button" id="more-open" class="${MORE.some(n => n.href === act) ? 'active' : ''}" aria-haspopup="dialog" aria-controls="more-sheet"><i data-lucide="menu"></i><span>المزيد</span></button>`);
  document.body.appendChild(bottom);
  const sheet = document.createElement('div');
  sheet.className = 'more-sheet'; sheet.id = 'more-sheet'; sheet.hidden = true;
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'كل الأقسام');
  sheet.innerHTML = `<div class="more-grid">${MORE.map(n => `<a href="${n.href}" class="${act === n.href ? 'active' : ''}"><i data-lucide="${n.icon}"></i><span>${n.label}</span></a>`).join('')}<a href="#" id="rate-open" onclick="document.getElementById('more-sheet').hidden=true"><i data-lucide="star"></i><span>قيّم المنصة</span></a></div>`;
  document.body.appendChild(sheet);
  const moreBtn = bottom.querySelector('#more-open');
  moreBtn.addEventListener('click', e => { e.stopPropagation(); sheet.hidden = !sheet.hidden; });
  document.addEventListener('click', e => { if (!sheet.hidden && !sheet.contains(e.target)) sheet.hidden = true; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') sheet.hidden = true; });

  document.getElementById('theme-toggle').addEventListener('click', () => {
    applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  });
  applyTheme(localStorage.getItem(LS.theme) || document.documentElement.dataset.theme || 'dark');
}

export function footer() {
  const f = document.createElement('footer');
  f.className = 'footer2';
  f.innerHTML = `<div class="container">
    <p class="muted small" style="text-align:center;margin:0 0 14px;opacity:.85">صلِّ على النبي صلى الله عليه وسلم</p>
    <div class="cols">
      <div>
        <h4><span class="brand-en">Distinct</span></h4>
        <p class="muted small">${APP.slogan}</p>
      </div>
      <div>
        <h4>المنصة</h4>
        <ul>
          <li><a href="subjects.html">المواد</a></li>
          <li><a href="library.html">المكتبة</a></li>
          <li><a href="quiz.html">الاختبارات</a></li>
          <li><a href="planner.html">منظم الدراسة</a></li>
          <li><a href="groups.html">مجموعات النقاش</a></li>
          <li><a href="changelog.html">سجل الإصدارات</a></li>
        </ul>
      </div>
      <div>
        <h4>حسابك</h4>
        <ul>
          <li><a href="dashboard.html">لوحة التحكم</a></li>
          <li><a href="account.html">حسابي</a></li>
          <li><a href="map.html">خريطة المعرفة</a></li>
          <li><a href="settings.html">الإعدادات</a></li>
        </ul>
      </div>
      <div>
        <h4>عن المنصة</h4>
        <ul>
          <li><a href="teachers.html">للمعلمين</a></li>
          <li><a href="about.html">عن المنصة</a></li>
          <li><a href="#" id="rate-open">قيّم المنصة</a></li>
          <li><a href="tutor.html">المدرس الذكي</a></li>
          <li><a href="onboarding.html">ابدأ رحلتك</a></li>
        </ul>
      </div>
    </div>
    <div class="base">
      <span>Distinct — ${APP.slogan}</span>
      <button class="btn ghost sm" id="about-open">عن التطبيق</button>
      <span class="credit-badge"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg> إعداد وتطوير ${APP.owner} · الإصدار ${APP.version}</span>
    </div>
  </div>`;
  document.body.appendChild(f);
}

// إظهار العناصر عند التمرير (يُحترم تقليل الحركة)
export function initReveal() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('main .section:not(.reveal)').forEach(el => el.classList.add('reveal'));
  const io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

const escHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// عارض الصيغ الصريحة: علامة مزدوجة `` .. `` تعني مقطع رياضيات كامل. المحتوى يُهرَّب دائمًا
// (لا HTML من البيانات أبدًا) ويُعرض بتجاوز اتجاهي LTR حتى تسلسل الأرقام العربية-الهندية
// (٠-٩) لا ينعكس داخل النص العربي. العلامة المفردة ` تبقى كما هي بلا تجاوز.
export function md(text, { isolateEquations = false, isolateMath = false } = {}) {
  const segs = String(text).split('``');
  if (segs.length % 2 === 0) return mdInline(String(text), isolateEquations, isolateMath); // علامات غير متزنة: عامِلها كنص عادي عبر المسار الآمن نفسه
  return segs.map((seg, i) => i % 2 === 1
    ? (seg ? '<bdo dir="ltr" style="direction:ltr;unicode-bidi:bidi-override;font-family:monospace;background:var(--surface-2);padding:1px 7px;border-radius:6px;display:inline-block;white-space:normal;overflow-wrap:break-word;word-break:break-word;text-align:left;max-width:100%;vertical-align:bottom;line-height:1.9">' + escHtml(seg) + '</bdo>' : '')
    : mdInline(seg, isolateEquations, isolateMath)).join('');
}

function mdInline(text, isolateEquations, isolateMath) {
  // تقطيع صريح بالأزواج: الأجزاء الفردية بعد الفصل بـ ` هي مقاطع معادلات/شيفرة، وتُعزل ككتل LTR.
  // تُدمج المقاطع المتجاورة فقط إن فصلها نص قصير بلا أحرف عربية ولا حروف لاتينية (مثل " = " أو " + ").
  const parts = String(text).split('\u0060');
  if (parts.length % 2 === 0) return String(text); // أقواس غير متزنة: لا تغيير
  const toks = [];
  for (let k = 0; k < parts.length; k++) {
    const code = k % 2 === 1;
    if (code && toks.length >= 2 && toks[toks.length - 2].code && /^[^\u0600-\u06FFA-Za-z0-9]{1,4}$/.test(toks[toks.length - 1].s) && /\S/.test(toks[toks.length - 1].s)) {
      const sep = toks.pop(); const prev = toks.pop();
      toks.push({ code: true, s: prev.s + sep.s + parts[k] });
    } else toks.push({ code, s: parts[k] });
  }
  return toks.map(t => t.code
    ? (t.s ? '<code dir="ltr" class="tag-dir" style="font-family:monospace;background:var(--surface-2);padding:1px 7px 1px ' + (/^\u222b/.test(t.s) ? '12px' : '7px') + ';border-radius:6px;display:inline-block;white-space:normal;overflow-wrap:break-word;word-break:break-word;text-align:left;max-width:100%;vertical-align:bottom;line-height:1.9">' + t.s + '</code>' : '')
    : (isolateEquations ? isoEquations(t.s) : isolateMath ? isoMath(t.s) : isoEn(t.s))).join('');
}

// Opt-in for quiz choice labels: isolate a complete, plain-text equation in Arabic prose,
// before the Latin-word pass can split its variables into separate isolates.
const mathDigits = '[0-9٠-٩۰-۹]+';
const mathNumber = `${mathDigits}(?:[.٫]${mathDigits})?`;
const mathTerm = `[-−+]?(?:${mathNumber}[A-Za-z]?|[A-Za-z])`;
const mathSide = `${mathTerm}(?:[ \t]*[+−*/×÷^-][ \t]*${mathTerm})*`;
const equation = new RegExp(`(?<![A-Za-z0-9٠-٩۰-۹_.٫])${mathSide}(?:[ \t]*(?:=|≡|≈|≠|≤|≥)[ \t]*${mathSide})+(?![A-Za-z0-9٠-٩۰-۹_]|[.٫][0-9٠-٩۰-۹])`, 'g');

function isoEquations(s) {
  if (!/(?=\p{Letter})\p{Script=Arabic}/u.test(s) || s.includes('<') || /&[a-z#0-9]+;/i.test(s)) return isoEn(s);
  let out = '', prev = 0;
  for (const m of s.matchAll(equation)) {
    if (!/[0-9٠-٩۰-۹]/.test(m[0])) continue;
    out += isoEn(s.slice(prev, m.index)) + '<bdo dir="ltr" style="unicode-bidi:isolate-override">' + escHtml(m[0]) + '</bdo>';
    prev = m.index + m[0].length;
  }
  return out + isoEn(s.slice(prev));
}

// Opt-in for written model answers on quiz surfaces: عزل كل جزر الرياضيات/اللاتينية داخل الفقرة
// العربية كوحدة LTR واحدة، فلا تنفصل الأعمدة والإشارات والدرجات وأسماء الاقترانات عن متغيّراتها.
// (isoEquations يشترط علاقة «=» وصيغة طرف بسيطة؛ هذه الدالة تعزل أي مقطع رياضي كامل.)
const mathRun = /[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9\u0370-\u03FF\u2070-\u209F\u00B2\u00B3\u00B9\u00B0\u00BD\u00BC\u00BE\u2150-\u215F\u2212+\-×÷\u00B7\u22C5\u2219*/^=<>≤≥≠≈±≡|()[\]{}√∫∑∞∠\u2032-\u2034\u1D00-\u1DBF\u2010-\u2015\u2190-\u2199\u060C\u061B\u21CC\u21D0-\u21D4,.\s]+/g;
const mathEdge = /^[\s.,\u060C\u061B\u00B7\u22C5\u2219]+|[\s.,\u060C\u061B\u00B7\u22C5\u2219]+$/g;
// جزيرة رياضية واحدة: قصيرة تبقى غير قابلة للكسر، وطويلة تلتف بلا فيض أفقي
// فاصلة عربية داخل قوس لا تقطع الجزيرة؛ وخارجه تبقى فاصلًا بين جزيرتين
const arListSplit = body => {
  const parts = []; let depth = 0, cur = '';
  for (const ch of body) {
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth = depth > 0 ? depth - 1 : 0;
    if ((ch === '\u060C' || ch === '\u061B') && depth === 0) { parts.push(cur, ch); cur = ''; continue; }
    cur += ch;
  }
  parts.push(cur);
  return parts;
};
const islandPart = part => {
  const lead = (part.match(/^[\s.,\u060C\u061B]+/) || [''])[0];
  const trail = (part.match(/[\s.,\u060C\u061B]+$/) || [''])[0];
  const core = part.slice(lead.length, part.length - trail.length);
  // لا جزيرة بلا حرف أو رقم: قوس أو فاصلة وحدها تبقى نصًا عاديًا كما كانت
  return core && /[A-Za-z0-9٠-٩۰-۹Ͱ-Ͽ]/.test(core) ? lead + islandHtml(core) + trail : part;
};
const islandHtml = body => '<bdo dir="ltr" style="' + (body.length <= 30 ? 'unicode-bidi:isolate-override;white-space:nowrap' : 'unicode-bidi:isolate-override;overflow-wrap:anywhere') + '">' + escHtml(body) + '</bdo>';
function isoMath(s) {
  if (!s || /<\/?[A-Za-z][^>]*>/.test(s) || /&[a-z#0-9]+;/i.test(s)) return s; // وسوم HTML: لا تغيير
  if (!/(?=\p{Letter})\p{Script=Arabic}/u.test(s)) return isoEn(s); // نص غير عربي: يكفيه عزل اللاتيني
  let out = '', prev = 0;
  for (const m of s.matchAll(mathRun)) {
    const raw = m[0], body = raw.replace(mathEdge, '');
    if (!body || !/[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9\u0370-\u03FF]/.test(body)) continue;
    const start = m.index + raw.indexOf(body);
    out += isoEn(s.slice(prev, start));
    for (const part of arListSplit(body)) out += (part === '\u060C' || part === '\u061B') ? part : islandPart(part);
    prev = start + body.length;
  }
  return out + isoEn(s.slice(prev));
}

// نفس العزل لمسار الخيارات النصي: كل شيء يُهرَّب
function isoMathPlain(s) {
  if (!s || /<\/?[A-Za-z][^>]*>/.test(s) || /&[a-z#0-9]+;/i.test(s)) return escHtml(s);
  if (!/(?=\p{Letter})\p{Script=Arabic}/u.test(s)) return isoEnPlain(s);
  let out = '', prev = 0;
  for (const m of s.matchAll(mathRun)) {
    const raw = m[0], body = raw.replace(mathEdge, '');
    if (!body || !/[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9\u0370-\u03FF]/.test(body)) continue;
    const start = m.index + raw.indexOf(body);
    out += isoEnPlain(s.slice(prev, start));
    for (const part of arListSplit(body)) out += (part === '\u060C' || part === '\u061B') ? escHtml(part) : islandPart(part);
    prev = start + body.length;
  }
  return out + isoEnPlain(s.slice(prev));
}

// عزل المقاطع اللاتينية خارج علامات ` كي لا يُعاد ترتيبها بجوار النص العربي (إصلاح الاتجاه ثنائي الجهة)
function isoEn(s) {
  if (!s || s.indexOf('<') !== -1 || /&[a-z#0-9]+;/i.test(s)) return s; // نص فيه وسوم HTML: لا تغيير
  // مقطع لاتيني متصل: كلمات يفصلها فراغ أو علامات بسيطة تبقى داخل المقطع نفسه
  return s.replace(/[A-Za-z][A-Za-z0-9_]*(?:[ .\-\/&:+#'()]{1,3}[A-Za-z0-9][A-Za-z0-9_]*)*\)?/g, m => {
    const open = (m.match(/\(/g) || []).length, close = (m.match(/\)/g) || []).length;
    let t = m, tail = '';
    if (m.endsWith(')') && close > open) { t = m.slice(0, -1); tail = ')'; } // لا يُحذف حرف إلا إذا كان القوس فعلًا آخر المقطع
    return '<bdi dir="ltr" class="en-iso">' + t + '</bdi>' + tail;
  });
}

// ——— عارض الخيارات النصي الصِرف (تصليح دفاعي) ———
// نفس مقاطع md وتنسيقها (شيفرة `، معادلات ``، عزل اتجاه للاتيني) لكن كل جزء نصي يُهرَّب دائمًا،
// فلا يتحوّل نص خيار إلى وسوم؛ والوسوم التعليمية في أسئلة تعليم HTML (مثل <script>) تظهر حرفيًا.
// نصوص الأسئلة والشروح ومحتوى الدروس المنسّق وروابطها المقصودة تبقى على md كما هي.
export function mdPlain(text, { isolateEquations = false, isolateMath = false } = {}) {
  const segs = String(text).split('``');
  if (segs.length % 2 === 0) return mdPlainInline(String(text), isolateEquations, isolateMath); // علامات غير متزنة: نص عادي مُهرَّب
  return segs.map((seg, i) => i % 2 === 1
    ? (seg ? '<bdo dir="ltr" style="direction:ltr;unicode-bidi:bidi-override;font-family:monospace;background:var(--surface-2);padding:1px 7px;border-radius:6px;display:inline-block;white-space:normal;overflow-wrap:break-word;word-break:break-word;text-align:left;max-width:100%;vertical-align:bottom;line-height:1.9">' + escHtml(seg) + '</bdo>' : '')
    : mdPlainInline(seg, isolateEquations, isolateMath)).join('');
}

function mdPlainInline(text, isolateEquations, isolateMath) {
  const parts = String(text).split('\u0060');
  if (parts.length % 2 === 0) return escHtml(text); // أقواس غير متزنة: نص عادي مُهرَّب
  const toks = [];
  for (let k = 0; k < parts.length; k++) {
    const code = k % 2 === 1;
    if (code && toks.length >= 2 && toks[toks.length - 2].code && /^[^\u0600-\u06FFA-Za-z0-9]{1,4}$/.test(toks[toks.length - 1].s) && /\S/.test(toks[toks.length - 1].s)) {
      const sep = toks.pop(); const prev = toks.pop();
      toks.push({ code, s: prev.s + sep.s + parts[k] });
    } else toks.push({ code, s: parts[k] });
  }
  return toks.map(t => t.code
    ? (t.s ? '<code dir="ltr" class="tag-dir" style="font-family:monospace;background:var(--surface-2);padding:1px 7px 1px ' + (/^\u222b/.test(t.s) ? '12px' : '7px') + ';border-radius:6px;display:inline-block;white-space:normal;overflow-wrap:break-word;word-break:break-word;text-align:left;max-width:100%;vertical-align:bottom;line-height:1.9">' + escHtml(t.s) + '</code>' : '')
    : (isolateMath ? isoMathPlain(t.s) : isolateEquations ? isoEquationsPlain(t.s) : isoEnPlain(t.s))).join('');
}

const enRunPlain = /[A-Za-z][A-Za-z0-9_]*(?:[ .\-\/&:+#'()]{1,3}[A-Za-z0-9][A-Za-z0-9_]*)*\)?/g;
function isoEnPlain(s) {
  if (!s || s.includes('<') || /&[a-z#0-9]+;/i.test(s)) return escHtml(s);
  let out = '', prev = 0;
  for (const m of s.matchAll(enRunPlain)) {
    out += escHtml(s.slice(prev, m.index));
    let t = m[0], tail = '';
    // قوس زائد يُخرج من العزل فقط إن كان فعلًا آخر المقطع؛ لا يُحذف أي حرف من النص أبدًا
    if (t.endsWith(')') && (t.match(/\)/g) || []).length > (t.match(/\(/g) || []).length) { t = t.slice(0, -1); tail = ')'; }
    out += '<bdi dir="ltr" class="en-iso">' + escHtml(t) + '</bdi>' + tail;
    prev = m.index + m[0].length;
  }
  return out + escHtml(s.slice(prev));
}

function isoEquationsPlain(s) {
  if (!/(?=\p{Letter})\p{Script=Arabic}/u.test(s) || s.includes('<') || /&[a-z#0-9]+;/i.test(s)) return isoEnPlain(s);
  let out = '', prev = 0;
  for (const m of s.matchAll(equation)) {
    if (!/[0-9٠-٩۰-۹]/.test(m[0])) continue;
    out += isoEnPlain(s.slice(prev, m.index)) + '<bdo dir="ltr" style="unicode-bidi:isolate-override">' + escHtml(m[0]) + '</bdo>';
    prev = m.index + m[0].length;
  }
  return out + isoEnPlain(s.slice(prev));
}

export function toast(msg) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove('show'), 2600);
}

export function emptyState(icon, title, hint) {
  return `<div class="empty"><i data-lucide="${icon}"></i><h3>${title}</h3><p>${hint || ''}</p></div>`;
}

// هوية كل مادة: أيقونة ولون ثابتان في كل الفروع (لا تغيّر معرّفات المواد)
const SUBJECT_STYLE = {
  'subj-math': ['calculator', '#2563EB'], 'subj-math-lit': ['calculator', '#2563EB'],
  'subj-physics': ['atom', '#EA580C'], 'subj-chem': ['flask-conical', '#7C3AED'], 'subj-bio': ['dna', '#16A34A'],
  'subj-arabic-twj': ['book-text', '#B45309'], 'subj-adab': ['feather', '#4338CA'],
  'subj-english-twj': ['languages', '#DB2777'], 'subj-english-lit': ['languages', '#DB2777'],
  'subj-tech-twj': ['laptop', '#0891B2'], 'subj-tech-lit': ['laptop', '#0891B2'],
  'subj-islamic-twj': ['moon-star', '#047857'], 'subj-islamic-lit': ['moon-star', '#047857'],
  'subj-history': ['landmark', '#92400E'], 'subj-geo': ['globe', '#0D9488'], 'subj-sci-culture': ['microscope', '#CA8A04'],
};
export function subjectCard(sub, extra = '') {
  const lessons = (sub.topics || []).reduce((n, t) => n + (t.lessons || []).length, 0);
  const st = SUBJECT_STYLE[sub.id];
  const icon = st ? st[0] : (sub.icon || 'book-open');
  const bg = st ? st[1] : (sub.color || '#4F46E5');
  const tag = sub.trackName ? `<span class="chip sm" style="border-color:${bg};color:${bg}">${sub.trackName.replace('الفرع ', '')}</span>` : '';
  const state = lessons > 0 ? `<span class="chip sm ok">متاحة</span>` : `<span class="chip sm">قريبًا</span>`;
  return `<a class="card hover subject-card${lessons > 0 ? '' : ' soon'}" href="subject.html?subject=${sub.id}">
    <div class="row" style="margin-bottom:10px">
      <span class="subject-icon flat" style="background:${bg}"><i data-lucide="${icon}"></i></span>
      <div><h3 style="font-size:18px">${sub.name}</h3><span class="muted small">${lessons > 0 ? arCount(lessons, 'درس واحد', 'درسان', 'دروس', 'درسًا') : 'قيد الإعداد'}</span></div>
    </div><div class="subject-tags">${tag}${state}</div>${extra}</a>`;
}

// نافذة «عن التطبيق»: تعريف موجز بالمنصة والمطوّر — تُغلق بالزر أو الخلفية أو Escape
function initAboutModal() {
  const bd = document.createElement('div');
  bd.className = 'about-backdrop';
  bd.innerHTML = `<div class="about-modal" role="dialog" aria-modal="true" aria-labelledby="about-title">
    <h2 id="about-title">Distinct <span class="muted" style="font-size:13px;font-weight:400">(الإصدار ${APP.version})</span></h2>
    <p class="muted" style="font-size:14px;line-height:1.9;margin:0 0 14px">${APP.slogan} منصة تعليمية عربية للتوجيهي: دروس واختبارات وتنظيم دراسة، تعمل من المتصفح وتحفظ تقدمك على جهازك.</p>
    <p style="font-size:14.5px;font-weight:700;margin:0 0 4px">إعداد وتطوير ${APP.owner}</p>
    <p class="muted" style="font-size:14px;margin:0 0 14px">ادعوا لأحمد بتمام الشفاء</p>
    <hr style="border:none;border-top:1px solid var(--border);margin:0 0 14px">
    <p class="muted small" style="margin:0 0 16px">جميع الحقوق محفوظة © 2026</p>
    <button class="btn" id="about-close">إغلاق</button>
  </div>`;
  document.body.appendChild(bd);
  const closeBtn = bd.querySelector('#about-close');
  let lastFocus = null;
  const open = () => {
    lastFocus = document.activeElement;
    bd.classList.add('open');
    // الخلفية خاملـة أثناء فتح النافذة: لا تبويب ولا تفاعل خارجها
    [...document.body.children].forEach(el => { if (el !== bd) el.inert = true; });
    closeBtn.focus();
  };
  const close = () => {
    bd.classList.remove('open');
    [...document.body.children].forEach(el => { if (el !== bd) el.inert = false; });
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  };
  document.getElementById('about-open')?.addEventListener('click', open);
  document.getElementById('about-open-top')?.addEventListener('click', open);
  closeBtn.addEventListener('click', close);
  bd.addEventListener('click', e => { if (e.target === bd) close(); });
  document.addEventListener('keydown', e => {
    if (!bd.classList.contains('open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') { e.preventDefault(); closeBtn.focus(); } // عنصر واحد: الحبس = إبقاء التركيز عليه
  });
}

export function boot(active) {
  initTheme();
  initBg();
  mountChrome(active);
  footer();
  initAboutModal();
  initReveal();
  refreshIcons();
  // إن لم يوجد ملف تعليمي ولسنا في صفحة الإعداد أو الرئيسية، وجّه لإنشائه
  const page = location.pathname.split('/').pop();
  // رزم الطوارئ المحفوظة: حدّث هيكلها بأمان عند الاتصال (يشمل فتح رابط قديم مباشرة دون صفحة الحقيبة)
  import('./offpack.js').then(m => m.maybeRefreshPackShells()).catch(() => {});
  if (!store.getProfile() && !['onboarding.html', 'index.html', 'settings.html', 'plans.html', 'about.html', 'stats.html', 'teacher-lab.html'].includes(page)) {
    location.href = 'onboarding.html?next=' + encodeURIComponent(page);
  }
  guardBlank();
  if (['', 'index.html', 'onboarding.html'].includes(page)) maybeAskCountry();
  // الخط (83KB) يُحمَّل بعد ظهور المحتوى، كي لا ينافس البيانات على اتصال بطيء
  const loadFonts = () => { if (document.querySelector('link[data-cairo]')) return; const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'assets/fonts/cairo.css'; l.dataset.cairo = '1'; document.head.appendChild(l); };
  window.__loadFonts = loadFonts;
  setTimeout(loadFonts, 12000);
  window.addEventListener('load', () => setTimeout(() => { if (!window.__dlPending) loadFonts(); }, 400));
}

// حارس الصفحة الفارغة: خطأ برمجي أو تأخر التحميل يُظهران رسالة وزر «إعادة تحميل» بدل صفحة فارغة
async function hardReload() {
  try {
    const base = new URL('./', location.href).href; // نطاق Distinct فقط
    if ('serviceWorker' in navigator) (await navigator.serviceWorker.getRegistrations()).filter(r => r.scope.startsWith(base)).forEach(r => r.unregister());
    if (window.caches) await Promise.all((await caches.keys()).filter(k => k.startsWith('distinct-')).map(k => caches.delete(k)));
  } catch {}
  location.reload();
}
function guardBlank() {
  let shown = false;
  const show = msg => {
    if (shown || document.getElementById('blank-guard')) return; shown = true;
    const d = document.createElement('div'); d.id = 'blank-guard';
    d.style.cssText = 'position:fixed;inset-inline:12px;top:76px;z-index:9999;background:#1e1b4b;color:#fff;border:1px solid #6366f1;border-radius:14px;padding:14px;box-shadow:0 8px 30px #0008;text-align:center';
    d.innerHTML = `<div style="margin-bottom:10px">${msg}</div><button type="button" style="background:#4f46e5;color:#fff;border:0;border-radius:10px;padding:8px 16px;font:inherit;cursor:pointer">إعادة تحميل</button>`;
    d.querySelector('button').addEventListener('click', hardReload);
    document.body.appendChild(d);
  };
  window.addEventListener('error', e => { if (e.message && !/ResizeObserver/.test(e.message)) show('حدث خطأ أثناء تحميل الصفحة.'); });
  window.addEventListener('unhandledrejection', () => show('تعذّر تحميل البيانات. تحقق من الاتصال ثم أعد التحميل.'));
  setTimeout(() => {
    const m = document.querySelector('main');
    if (m && (m.innerText || '').trim().length < 40) show('الصفحة تأخرت في التحميل.');
  }, 10000);
}

// بيانات التثبيت على الهاتف: لون المتصفح وأيقونة الشاشة الرئيسية (iOS يحتاج PNG)
(function installMeta() {
  const add = (tag, attrs) => { const sel = tag + Object.keys(attrs).filter(k => k !== 'content' && k !== 'href').map(k => `[${k}="${attrs[k]}"]`).join(''); if (document.head.querySelector(sel)) return; const el = document.createElement(tag); Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); document.head.appendChild(el); };
  add('meta', { name: 'theme-color', content: '#4F46E5' });
  add('meta', { name: 'mobile-web-app-capable', content: 'yes' });
  add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
  add('meta', { name: 'apple-mobile-web-app-title', content: 'Distinct' });
  add('link', { rel: 'apple-touch-icon', href: 'assets/img/apple-touch-icon.png' });
})();

import './pwa.js';
// تسجيل Service Worker للعمل دون اتصال
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
