import { boot, refreshIcons } from './ui.js';
import { getCountry } from './data.js';

boot('teacher-lab.html');
const app = document.querySelector('#app');
const countryNames = { ps:'فلسطين', jo:'الأردن', eg:'مصر' };
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain = (value, geometry) => {
  if (!geometry) return esc(value);
  return value.split(/([0-9]+°|\b[A-Z]{1,3}\b)/g).map((part,i) => i % 2
    ? `<bdi dir="ltr" class="teach-label">${esc(part)}</bdi>` : esc(part)).join('');
};
const line = (value, geometry) => {
  const bits = String(value).split('``');
  if (bits.length % 2 === 0) return plain(value, geometry);
  return bits.map((b,i) => i % 2 ? `<bdo dir="ltr" class="teach-math">${esc(b)}</bdo>` : plain(b, geometry)).join('');
};
const slug = s => typeof s === 'string' && /^[a-z0-9-]+$/.test(s);
const hasText = s => typeof s === 'string' && s.trim().length > 0;
const valid = c => c && slug(c.id) && slug(c.lessonId) && slug(c.subjectId) && Object.hasOwn(countryNames,c.country) &&
  [c.subject,c.title,c.prompt,c.why,c.correction].every(hasText) && Array.isArray(c.steps) && c.steps.length > 1 && c.steps.every(hasText) &&
  Number.isInteger(c.firstError) && c.firstError >= 0 && c.firstError < c.steps.length;

let rows, country = 'all';
const clear = () => { app.innerHTML = ''; };
function showList(focus = false) {
  clear();
  const pool = country === 'all' ? rows : rows.filter(r => r.country === country);
  app.innerHTML = `<header class="teach-head">
    <span class="chip info">تجربة مجانية · بدون حساب</span>
    <h1 id="teach-title" tabindex="-1">إنت الأستاذ</h1>
    <p class="sub">قدّامك حلّ طالب افتراضي. حدّد أول خطوة غلط، واشرح ليش بطريقتك، وبعدها قارن شرحك بالتصحيح.</p>
    </header>
    <div class="teach-actions teach-filters" role="group" aria-label="تصفية التحديات حسب المنهاج">
    ${[['all','الكل'],...Object.entries(countryNames)].map(([key,name])=>`<button class="btn ${country===key?'':'ghost'} sm" type="button" data-country="${key}" aria-pressed="${country===key}">${name}</button>`).join('')}
    </div>
    <div class="teach-list">${pool.map(c=>`<button class="card hover teach-card" type="button" data-start="${c.id}"><span class="chip info">${esc(c.subject)} · ${countryNames[c.country]}</span><h2>${esc(c.title)}</h2><span class="muted small">ابدأ التحدي</span></button>`).join('') || '<p class="card">لا توجد تحديات لهذا المنهاج في التجربة الحالية.</p>'}</div>`;
  app.querySelectorAll('[data-country]').forEach(btn=>btn.addEventListener('click',()=>{country=btn.dataset.country;showList();app.querySelector(`[data-country="${country}"]`).focus();}));
  app.querySelectorAll('[data-start]').forEach(btn=>btn.addEventListener('click',()=>showChallenge(rows.find(c=>c.id===btn.dataset.start))));
  if(focus){window.scrollTo(0,0);app.querySelector('#teach-title').focus({preventScroll:true});}
  refreshIcons();
}
function showChallenge(c) {
  let selected = null;
  const render = value => line(value, c.id === 'teacher-jo-geometry');
  const sameCountry = c.country === getCountry();
  const lessonLink = sameCountry ? `<a href="lesson.html?lesson=${encodeURIComponent(c.lessonId)}">راجع الدرس المرتبط</a>` : `<small>الدرس المرتبط في منهاج ${countryNames[c.country]}. لفتحه، اختَر هذا المنهاج من الإعدادات.</small>`;
  app.innerHTML = `<header class="teach-head"><span class="chip info">${esc(c.subject)} · ${countryNames[c.country]}</span><h1 id="teach-title" tabindex="-1">${esc(c.title)}</h1><p>${render(c.prompt)}</p></header>
    <section class="card teach-card" aria-labelledby="teach-steps-title">
    <h2 id="teach-steps-title">حلّ الطالب الافتراضي</h2><p id="teach-pick">وين أول خطوة غلط؟ اختَر خطوة واحدة.</p>
    <ol class="teach-steps">${c.steps.map((step,i)=>`<li><button type="button" data-step="${i}" aria-pressed="false"><span class="teach-step-no">${i+1}.</span><span>${render(step)}</span></button></li>`).join('')}</ol>
    <div class="field teach-area"><label for="teach-explanation">ليش اخترت هاي الخطوة؟ (اختياري)</label><textarea id="teach-explanation" maxlength="500" rows="3" aria-describedby="teach-privacy"></textarea><p class="muted small" id="teach-privacy">شرحك ما بنرسله ولا بنعطيه علامة. بيظل في هاي الشاشة لحد ما ترجع للقائمة أو تسكّرها.</p></div>
    <div class="teach-actions"><button class="btn" type="button" id="teach-reveal" disabled>قارن مع التصحيح</button><button class="btn ghost" type="button" id="teach-back">رجوع للتحديات</button></div>
    <section id="teach-feedback" class="explain teach-feedback" aria-labelledby="teach-result" hidden></section>
    </section>`;
  const all = Array.from(app.querySelectorAll('[data-step]'));
  const reveal = app.querySelector('#teach-reveal');
  all.forEach((btn,i)=>btn.addEventListener('click',()=>{
    selected = i;
    all.forEach((b,j)=>b.setAttribute('aria-pressed', String(i===j)));
    reveal.disabled=false;
  }));
  app.querySelector('#teach-back').addEventListener('click',()=>showList(true));
  reveal.addEventListener('click',()=>{
    if(selected===null || reveal.disabled) return;
    const ok=selected===c.firstError;
    all.forEach(b=>{b.disabled=true;});
    app.querySelector('#teach-explanation').readOnly=true;
    reveal.disabled=true;
    const box=app.querySelector('#teach-feedback');
    box.innerHTML=`<h3 id="teach-result" tabindex="-1">${ok?'مسكت أول غلطة!':`أول غلطة في الخطوة ${c.firstError+1}`}</h3>
      <p class="teach-correct"><strong>الخطوة ${c.firstError+1}:</strong> ${render(c.steps[c.firstError])}</p>
      <p><strong>ليش غلط؟</strong> ${render(c.why)}</p><p><strong>التصحيح:</strong> ${render(c.correction)}</p>
      <p class="teach-source">${lessonLink}</p><div class="teach-actions"><button class="btn ghost" type="button" id="teach-return">جرّب تحدياً ثانياً</button></div>`;
    box.hidden=false;
    app.querySelector('#teach-return').addEventListener('click',()=>showList(true));
    app.querySelector('#teach-result').focus();
  });
  window.scrollTo(0,0);app.querySelector('#teach-title').focus({preventScroll:true});
}
try {
  const res=await fetch(new URL('./teacher-challenges.json',import.meta.url));
  if(!res.ok) throw new Error('Challenges unavailable');
  rows=await res.json();
  if(!Array.isArray(rows) || !rows.length || !rows.every(valid) || new Set(rows.map(r=>r.id)).size!==rows.length) throw new Error('Invalid challenge data');
  showList();
} catch {
  app.innerHTML='<h1>إنت الأستاذ</h1><p class="card" role="status">ما قدرنا نحمّل التحديات الآن. جرّب تحديث الصفحة.</p>';
}
