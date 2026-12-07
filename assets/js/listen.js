// مشغّل «استمع للدرس»: يقرأ عنوان الدرس والخلاصة والنقاط والمصطلحات والأمثلة بصوت المتصفح (Web Speech API)
// مجاني بالكامل: لا خادم ولا ملفات صوت. يظلّل المقطع المقروء، مع إيقاف مؤقت والتالي والسابق والسرعة.
import { voiceSupported, voiceInfo } from './voice.js';

const RATES = [0.85, 1, 1.2];
const plain = t => String(t || '').replace(/[*_`#>]/g, '').replace(/\$[^$]*\$/g, ' ').replace(/\s+/g, ' ').trim();

// يقسّم مقطعًا طويلًا إلى جمل قصيرة لأن بعض المتصفحات تقطع النطق الطويل
export function splitText(t, max = 180) {
  const out = [];
  for (const sent of plain(t).split(/(?<=[.!؟?؛;:\n])\s+/)) {
    let s = sent;
    while (s.length > max) { let k = s.lastIndexOf(' ', max); if (k < 40) k = max; out.push(s.slice(0, k)); s = s.slice(k).trim(); }
    if (s) out.push(s);
  }
  return out;
}

export function mountListen(slot, lesson) {
  if (!slot || !voiceSupported()) return;
  const root = slot.closest('.card')?.parentElement || document;
  const nodes = [...document.querySelectorAll('[data-ln]')];
  const items = nodes.map(n => ({ el: n, parts: splitText(n.textContent) })).filter(x => x.parts.length);
  if (!items.length) return;
  const info = voiceInfo();
  let idx = 0, part = 0, playing = false, paused = false, rate = 1, token = 0;
  slot.innerHTML = `<div class="listen-bar" role="group" aria-label="الاستماع إلى الدرس" style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 12px;border:1px solid var(--border);border-radius:12px;background:var(--surface-2,transparent)">
    <button class="btn sm" type="button" id="ls-main"><b aria-hidden="true" class="ls-ic">▶</b> <span>استمع للدرس</span></button>
    <button class="btn sm ghost" type="button" id="ls-prev" aria-label="المقطع السابق" title="السابق"><span aria-hidden="true">⏭</span></button>
    <button class="btn sm ghost" type="button" id="ls-next" aria-label="المقطع التالي" title="التالي"><span aria-hidden="true">⏮</span></button>
    <button class="btn sm ghost" type="button" id="ls-stop" aria-label="إيقاف" title="إيقاف"><span aria-hidden="true">⏹</span></button>
    <button class="chip" type="button" id="ls-rate" aria-label="سرعة القراءة">السرعة: عادية</button>
    <span class="muted small" id="ls-pos"></span>
  </div>${info.arabic ? '' : '<p class="muted small" style="margin:6px 0 0">جهازك لا يحمل صوتًا عربيًا، فقد يكون النطق غير دقيق.</p>'}`;
  const $ = id => slot.querySelector(id);
  const mainBtn = $('#ls-main');
  const setMain = () => { mainBtn.querySelector('span').textContent = !playing ? (idx > 0 || part > 0 ? 'تابع الاستماع' : 'استمع للدرس') : paused ? 'تابع' : 'إيقاف مؤقت'; mainBtn.querySelector('.ls-ic').textContent = playing && !paused ? '⏸' : '▶'; };
  const mark = () => {
    nodes.forEach(n => { n.style.outline = ''; n.style.background = ''; n.style.borderRadius = ''; });
    const it = items[idx]; if (!it || !playing) { $('#ls-pos').textContent = ''; return; }
    it.el.style.background = 'rgba(245,166,35,.22)'; it.el.style.outline = '2px solid rgba(245,166,35,.55)'; it.el.style.borderRadius = '8px';
    it.el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    $('#ls-pos').textContent = `${idx + 1} / ${items.length}`;
  };
  const clear = () => { nodes.forEach(n => { n.style.outline = ''; n.style.background = ''; }); $('#ls-pos').textContent = ''; };
  const speakNow = () => {
    const my = ++token;
    window.speechSynthesis.cancel();
    const it = items[idx]; if (!it) { stop(); return; }
    const u = new SpeechSynthesisUtterance(it.parts[part]);
    const v = voiceInfo(); const vs = window.speechSynthesis.getVoices();
    const av = v.arabic ? vs.find(x => x.name === v.name) : null;
    if (av) { u.voice = av; u.lang = av.lang; } else u.lang = 'ar-SA';
    u.rate = rate;
    u.onend = () => { if (my !== token || !playing) return; part++; if (part >= it.parts.length) { idx++; part = 0; if (idx >= items.length) { stop(true); return; } mark(); } speakNow(); };
    u.onerror = e => { if (my !== token) return; if (e.error === 'interrupted' || e.error === 'canceled') return; stop(); };
    mark();
    window.speechSynthesis.speak(u);
  };
  function stop(done) { token++; playing = false; paused = false; window.speechSynthesis.cancel(); if (done) { idx = 0; part = 0; } clear(); setMain(); }
  const jump = d => { idx = Math.min(items.length - 1, Math.max(0, idx + d)); part = 0; if (!playing) { playing = true; paused = false; } setMain(); speakNow(); };
  mainBtn.addEventListener('click', () => {
    if (!playing) { playing = true; paused = false; setMain(); speakNow(); }
    else if (!paused) { paused = true; token++; window.speechSynthesis.cancel(); setMain(); } // إيقاف مؤقت يحفظ الموضع ويعيد قراءة الجملة الحالية عند المتابعة
    else { paused = false; setMain(); speakNow(); }
  });
  $('#ls-stop').addEventListener('click', () => { idx = 0; part = 0; stop(); });
  $('#ls-prev').addEventListener('click', () => jump(-1));
  $('#ls-next').addEventListener('click', () => jump(1));
  $('#ls-rate').addEventListener('click', e => {
    const i = (RATES.indexOf(rate) + 1) % RATES.length; rate = RATES[i];
    e.currentTarget.textContent = 'السرعة: ' + ['بطيئة', 'عادية', 'سريعة'][i];
    if (playing && !paused) speakNow();
  });
  window.addEventListener('pagehide', () => window.speechSynthesis.cancel());
  setMain();
}
