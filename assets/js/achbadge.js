// أوسمة مرسومة بـ SVG مضمّن (بلا صور خارجية): ميدالية، درع، نجمة، كأس بألوان برونزي وفضي وذهبي، وحلقة تقدّم للأوسمة المقفلة.
const TIERS = {
  bronze: { a: '#f6c796', b: '#cd7f32', c: '#8a4b1c', glow: '205,127,50', name: 'برونزي' },
  silver: { a: '#fafbfd', b: '#b8c1ce', c: '#778397', glow: '148,163,184', name: 'فضي' },
  gold: { a: '#fff4b8', b: '#f5b92e', c: '#c98a0a', glow: '245,185,46', name: 'ذهبي' },
};
const star = (cx, cy, R, r) => Array.from({ length: 10 }, (_, i) => { const ang = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r : R; return `${(cx + rad * Math.cos(ang)).toFixed(1)},${(cy + rad * Math.sin(ang)).toFixed(1)}`; }).join(' ');
// مركز الأيقونة داخل كل شكل (نسبة من العرض/الارتفاع)
const CENTER = { medal: [50, 56], shield: [50, 48], star: [50, 54], trophy: [50, 37] };
function shapeSvg(shape, f) {
  const fill = `fill="url(#${f})"`, edge = 'stroke="rgba(0,0,0,.18)" stroke-width="1.5" stroke-linejoin="round"';
  if (shape === 'shield') return `<path d="M50 7 L87 19 V50 C87 75 69 89 50 95 C31 89 13 75 13 50 V19 Z" ${fill} ${edge}/><path d="M50 15 L80 24 V50 C80 70 66 82 50 88 C34 82 20 70 20 50 V24 Z" fill="rgba(255,255,255,.28)"/>`;
  if (shape === 'star') return `<polygon points="${star(50, 53, 46, 22)}" ${fill} ${edge}/><polygon points="${star(50, 53, 34, 17)}" fill="rgba(255,255,255,.28)"/>`;
  if (shape === 'trophy') return `<path d="M28 10 H72 V38 C72 54 62 63 50 63 C38 63 28 54 28 38 Z" ${fill} ${edge}/><path d="M28 18 H15 C15 36 22 44 33 46 M72 18 H85 C85 36 78 44 67 46" fill="none" stroke="url(#${f})" stroke-width="6" stroke-linecap="round"/><rect x="45" y="62" width="10" height="14" ${fill}/><path d="M32 78 H68 L72 92 H28 Z" ${fill} ${edge}/><path d="M34 16 H44 V40 C44 48 40 52 36 50 C33 48 32 42 32 36 Z" fill="rgba(255,255,255,.3)"/>`;
  return `<path d="M30 6 L42 40 H58 L70 6 H58 L50 26 L42 6 Z" fill="${'#d94f5c'}" ${edge}/><circle cx="50" cy="58" r="36" ${fill} ${edge}/><circle cx="50" cy="58" r="28" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2.5"/><circle cx="50" cy="58" r="26" fill="rgba(255,255,255,.18)"/>`;
}
// size بالبكسل. locked: حلقة تقدّم بدل القفل.
export function badgeHtml(b, size = 84) {
  const t = TIERS[b.tier] || TIERS.bronze, f = 'g' + String(b.id).replace(/[^a-z0-9]/gi, ''), shape = b.shape || 'medal';
  const [cx, cy] = CENTER[shape] || CENTER.medal, ic = Math.round(size * 0.34);
  const pct = b.target ? Math.round(100 * b.value / b.target) : 0, C = 2 * Math.PI * 48;
  const grad = b.earned
    ? `<linearGradient id="${f}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.a}"/><stop offset=".55" stop-color="${t.b}"/><stop offset="1" stop-color="${t.c}"/></linearGradient>`
    : `<linearGradient id="${f}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e5e9f0"/><stop offset="1" stop-color="#b9c1cf"/></linearGradient>`;
  const ring = b.earned ? '' : `<circle cx="50" cy="50" r="48" fill="none" stroke="rgba(120,130,150,.25)" stroke-width="3"/><circle cx="50" cy="50" r="48" fill="none" stroke="rgb(${t.glow})" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${(C * pct / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"/>`;
  const body = b.earned ? shapeSvg(shape, f) : `<g transform="translate(9 9) scale(.82)" opacity=".75">${shapeSvg(shape, f)}</g>`;
  const icoPos = b.earned ? [cx, cy] : [9 + cx * .82, 9 + cy * .82];
  return `<div class="bdg ${b.earned ? 'on t-' + b.tier : 'off'}" style="width:${size}px;height:${size}px;--glow:${t.glow}" role="img" aria-label="${b.earned ? 'وسام ' + t.name : 'وسام مقفل'}: ${b.title}">
    <svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true"><defs>${grad}</defs>${ring}${body}</svg>
    <i data-lucide="${b.icon}" style="position:absolute;inset-inline-start:${icoPos[0]}%;top:${icoPos[1]}%;width:${ic}px;height:${ic}px;margin:${-ic / 2}px 0 0 ${-ic / 2}px;color:${b.earned ? '#fff' : '#8a94a6'};stroke-width:2.3;filter:${b.earned ? 'drop-shadow(0 1px 1px rgba(0,0,0,.35))' : 'none'}"></i>
    ${b.earned ? '<span class="bdg-shine"></span>' : ''}</div>`;
}
export const BADGE_CSS = `
.bdg{position:relative;margin:0 auto;display:block;direction:ltr}
.bdg svg{display:block;overflow:visible}
.bdg i{direction:ltr}
.bdg.on svg{filter:drop-shadow(0 4px 10px rgba(var(--glow),.55))}
.bdg.off svg{filter:none}
.bdg-shine{position:absolute;inset:8%;border-radius:50%;overflow:hidden;pointer-events:none}
.bdg-shine::after{content:"";position:absolute;top:-20%;bottom:-20%;width:30%;left:-40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.65),transparent);transform:skewX(-18deg);animation:bdgShine 4.5s ease-in-out infinite}
@keyframes bdgShine{0%,60%{left:-40%}100%{left:130%}}
.bdg-cell{border:1px solid var(--border);border-radius:16px;padding:14px 10px 12px;text-align:center;background:var(--surface,transparent)}
.bdg-cell.off{background:transparent}
.bdg-prog{font-size:12px;font-weight:700;margin-top:2px}
.ach-modal{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(10,12,30,.62);backdrop-filter:blur(3px);padding:20px;animation:achFade .25s ease-out}
.ach-pop{position:relative;width:min(340px,100%);background:var(--bg,#fff);color:var(--text,#111);border-radius:24px;padding:26px 20px 20px;text-align:center;box-shadow:0 20px 60px rgba(0,0,0,.4);overflow:hidden;animation:achPop .55s cubic-bezier(.2,1.3,.4,1)}
.ach-pop .bdg{animation:achBadge .9s cubic-bezier(.2,1.4,.4,1) .1s both}
.ach-pop h2{font-size:22px;margin:14px 0 4px}
.ach-pop p{margin:0 0 16px;line-height:1.9}
.ach-conf{position:absolute;top:30%;left:50%;width:8px;height:12px;border-radius:2px;opacity:0;animation:achConf 1.4s ease-out forwards}
.ach-rays{position:absolute;inset:-40% -40% auto -40%;height:160%;background:conic-gradient(from 0deg,rgba(245,185,46,.0),rgba(245,185,46,.28),rgba(245,185,46,0) 20%,rgba(245,185,46,.28) 30%,rgba(245,185,46,0) 45%,rgba(245,185,46,.28) 55%,rgba(245,185,46,0) 70%,rgba(245,185,46,.28) 80%,rgba(245,185,46,0));animation:achSpin 12s linear infinite;pointer-events:none;top:-25%}
.ach-lvl{width:92px;height:92px;margin:0 auto;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:40px;font-weight:900;color:#fff;background:radial-gradient(circle at 30% 25%,#8b8cff,#4f46e5 60%,#312e81);box-shadow:0 0 0 6px rgba(99,102,241,.25),0 8px 28px rgba(79,70,229,.55);position:relative;animation:achBadge .9s cubic-bezier(.2,1.4,.4,1) .1s both}
@keyframes achFade{from{opacity:0}to{opacity:1}}
@keyframes achPop{0%{transform:scale(.6);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes achBadge{0%{transform:scale(.2) rotate(-25deg);opacity:0}60%{transform:scale(1.18) rotate(6deg);opacity:1}100%{transform:scale(1) rotate(0)}}
@keyframes achConf{0%{opacity:1;transform:translate(0,0) rotate(0)}100%{opacity:0;transform:translate(var(--dx),var(--dy)) rotate(var(--rot))}}
@keyframes achSpin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.bdg-shine,.ach-conf,.ach-rays{display:none!important}.ach-modal,.ach-pop,.ach-pop .bdg,.ach-lvl{animation:none!important}}
`;
const LINES = {
  'first-lesson': 'بداية موفقة. أصعب خطوة هي الأولى وقد خطوتها.',
  'lessons-10': 'عشرة دروس! ثباتك هو سرّ التقدّم.',
  'lessons-50': 'خمسون درسًا. جهد كبير يستحق الفخر.',
  'first-quiz': 'أول اختبار خلفك. كل محاولة تقرّبك أكثر.',
  'quizzes-10': 'عشرة اختبارات. أنت تتدرّب بجدّ.',
  'mastery-5': 'إتقان حقيقي. فهمك للمادة يظهر في نتائجك.',
  'days-3': 'ثلاثة أيام من التعلّم. استمر بخطواتك الهادئة.',
  'days-7': 'أسبوع من الجهد. عادة جميلة تتكوّن.',
  'answers-100': 'مئة سؤال أجبت عنها. هكذا يُبنى الفهم.',
  'challenge-1': 'أنجزت تحدّي الأسبوع. أحسنت!',
};
const COLORS = ['#f5b92e', '#4f46e5', '#14b8a6', '#ef476f', '#fb923c', '#60a5fa'];
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return '';
  return Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2, d = 90 + (i * 37) % 90; return `<span class="ach-conf" style="background:${COLORS[i % 6]};--dx:${Math.round(Math.cos(a) * d)}px;--dy:${Math.round(Math.sin(a) * d - 20)}px;--rot:${(i * 83) % 360}deg;animation-delay:${(i % 5) * 40}ms"></span>`; }).join('');
}
function modal(inner, onClose) {
  const m = document.createElement('div'); m.className = 'ach-modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true');
  m.innerHTML = `<div class="ach-pop"><div class="ach-rays"></div>${confetti()}<div style="position:relative">${inner}<button class="btn" type="button" data-ok>تابع</button></div></div>`;
  document.body.appendChild(m);
  const done = () => { m.remove(); onClose && onClose(); };
  m.querySelector('[data-ok]').addEventListener('click', done); m.addEventListener('click', e => { if (e.target === m) done(); });
  m.querySelector('[data-ok]').focus();
  return m;
}
export function showUnlock(b, onClose) {
  const m = modal(`<div class="muted small">وسام جديد</div>${badgeHtml(b, 132)}<h2>مبروك! «${b.title}»</h2><p class="muted">${LINES[b.id] || 'أحسنت، استمر!'}</p>`, onClose);
  return m;
}
export function showLevelUp(level, onClose) {
  return modal(`<div class="muted small">مستوى جديد</div><div class="ach-lvl">${level.index}</div><h2>ارتقيت إلى «${level.name}»</h2><p class="muted">هذا ثمرة تعلّمك وجهدك. خطوة بعد خطوة، وأنت تتقدّم.</p>`, onClose);
}
