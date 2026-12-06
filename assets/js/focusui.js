// جلسة تركيز (بومودورو) داخل صفحة الدرس: 25 دقيقة تركيز و5 راحة، دقائق التركيز تُحفظ محليًا فقط.
import { load, save, addMinutes, totals, remaining, fmtMin } from './focus.js';
const MODES = { focus: { sec: 25 * 60, label: 'تركيز' }, rest: { sec: 5 * 60, label: 'راحة' } };
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
function beep() { try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = 660; g.gain.setValueAtTime(.15, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .6); o.start(); o.stop(c.currentTime + .6); } catch {} }
export function mountFocus(host) {
  if (!host) return;
  let mode = 'focus', endAt = 0, running = false, left = MODES.focus.sec, timer = 0, startedAt = 0;
  host.innerHTML = `<details class="card" style="padding:12px 16px"><summary style="cursor:pointer;font-weight:700"><i data-lucide="timer"></i> جلسة تركيز <span class="muted small" id="fc-sum"></span></summary>
    <div style="text-align:center;padding:14px 0 6px"><div class="muted small" id="fc-mode">تركيز</div><div id="fc-time" style="font-size:44px;font-weight:900;letter-spacing:2px;font-variant-numeric:tabular-nums" aria-live="off">25:00</div>
    <div class="progress" style="margin:8px auto;max-width:260px"><span id="fc-bar" style="width:0%"></span></div>
    <div class="row" style="justify-content:center;gap:8px;margin-top:10px"><button class="btn sm" id="fc-go" type="button"><i data-lucide="play"></i> ابدأ</button><button class="btn sm ghost" id="fc-reset" type="button">إعادة</button></div>
    <p class="muted small" id="fc-stat" style="margin:12px 0 0"></p></div></details>`;
  const $ = id => host.querySelector('#' + id);
  const stat = () => { const t = totals(load()); $('fc-stat').textContent = `اليوم: ${fmtMin(t.today)} · هذا الأسبوع: ${fmtMin(t.week)} من التركيز الفعلي. محفوظ على جهازك فقط.`; $('fc-sum').textContent = t.today ? `· اليوم ${fmtMin(t.today)}` : ''; };
  const paint = () => { $('fc-time').textContent = mmss(left); $('fc-mode').textContent = MODES[mode].label; $('fc-bar').style.width = Math.round(100 * (1 - left / MODES[mode].sec)) + '%'; $('fc-go').innerHTML = `<i data-lucide="${running ? 'pause' : 'play'}"></i> ${running ? 'إيقاف مؤقت' : (left < MODES[mode].sec ? 'تابع' : 'ابدأ')}`; if (window.lucide) window.lucide.createIcons(); };
  const bank = () => { if (mode === 'focus' && startedAt) { const mins = (Date.now() - startedAt) / 60000; if (mins >= 1) save(addMinutes(load(), mins)); startedAt = 0; stat(); } };
  const tick = () => { left = remaining(endAt); if (left <= 0) { clearInterval(timer); running = false; bank(); beep(); mode = mode === 'focus' ? 'rest' : 'focus'; left = MODES[mode].sec; $('fc-stat').textContent = mode === 'rest' ? 'أحسنت! خذ راحة قصيرة.' : 'انتهت الراحة. جاهز لجلسة جديدة؟'; } paint(); };
  $('fc-go').addEventListener('click', () => {
    if (running) { clearInterval(timer); running = false; bank(); paint(); return; }
    running = true; endAt = Date.now() + left * 1000; startedAt = Date.now(); timer = setInterval(tick, 500); paint();
  });
  $('fc-reset').addEventListener('click', () => { clearInterval(timer); running = false; bank(); mode = 'focus'; left = MODES.focus.sec; paint(); stat(); });
  addEventListener('pagehide', bank);
  stat(); paint();
}
