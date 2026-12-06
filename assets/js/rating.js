// تقييم المنصة: نجوم 1-5 وتعليق اختياري. مجهول: لا يُرسل أي بيان شخصي.
import { toast } from './ui.js';
import { api } from './api.js';

const LABELS = ['', 'سيئة', 'مقبولة', 'جيدة', 'جيدة جدًا', 'ممتازة'];
let bd = null, stars = 0;

function paint() {
  bd.querySelectorAll('[data-star]').forEach(b => {
    const on = +b.dataset.star <= stars;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.style.color = on ? '#f5a623' : 'var(--muted,#94a3b8)';
    b.textContent = on ? '★' : '☆';
  });
  bd.querySelector('#rt-lbl').textContent = stars ? LABELS[stars] : 'اضغط على نجمة';
}
function close() {
  bd.classList.remove('open');
  [...document.body.children].forEach(el => { if (el !== bd) el.inert = false; });
}
function build() {
  bd = document.createElement('div');
  bd.className = 'about-backdrop';
  bd.innerHTML = `<div class="about-modal" role="dialog" aria-modal="true" aria-labelledby="rt-title">
    <h2 id="rt-title">قيّم منصة Distinct</h2>
    <p class="muted small" style="margin:0 0 10px">تقييمك مجهول ولا نطلب منك أي بيانات. يساعدنا على تحسين المنصة.</p>
    <div id="rt-stars" dir="ltr" style="display:flex;justify-content:center;gap:6px;font-size:38px;line-height:1">
      ${[1, 2, 3, 4, 5].map(n => `<button type="button" data-star="${n}" aria-label="${n} من 5" style="background:none;border:0;cursor:pointer;font-size:38px;padding:2px;color:inherit">☆</button>`).join('')}
    </div>
    <p class="small" id="rt-lbl" style="margin:6px 0 10px" aria-live="polite"></p>
    <textarea id="rt-text" rows="3" maxlength="500" placeholder="تعليق اختياري (لا تكتب اسمك أو رقمك)" aria-label="تعليق اختياري" style="width:100%;padding:10px 14px;border:1px solid var(--border,#cbd5e1);border-radius:12px;background:var(--card,#fff);color:inherit;font:inherit;resize:vertical;text-align:start"></textarea>
    <div class="row" style="gap:8px;margin-top:12px;justify-content:center">
      <button class="btn sm" id="rt-send" type="button">إرسال التقييم</button>
      <button class="btn sm ghost" id="rt-cancel" type="button">إلغاء</button>
    </div>
    <p class="muted small" id="rt-stat" role="status" style="margin:8px 0 0"></p>
  </div>`;
  document.body.appendChild(bd);
  bd.querySelectorAll('[data-star]').forEach(b => b.addEventListener('click', () => { stars = +b.dataset.star; paint(); }));
  bd.querySelector('#rt-cancel').addEventListener('click', close);
  bd.addEventListener('click', e => { if (e.target === bd) close(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && bd.classList.contains('open')) close(); });
  bd.querySelector('#rt-send').addEventListener('click', async () => {
    const stat = bd.querySelector('#rt-stat');
    if (!stars) { stat.textContent = 'اختر عدد النجوم أولًا.'; return; }
    const btn = bd.querySelector('#rt-send');
    btn.disabled = true; stat.textContent = 'يُرسل…';
    const r = await api.rating.send(stars, bd.querySelector('#rt-text').value.trim());
    btn.disabled = false;
    if (r.status === 200) {
      try { localStorage.setItem('distinct.rated', '1'); } catch {}
      bd.querySelector('#rt-text').value = ''; stat.textContent = ''; close();
      toast('شكرًا لتقييمك');
    } else stat.textContent = r.data?.error || 'تعذر الإرسال الآن، حاول لاحقًا.';
  });
}
export function openRating() {
  if (!bd) build();
  stars = 0; paint();
  bd.querySelector('#rt-stat').textContent = '';
  [...document.body.children].forEach(el => { if (el !== bd) el.inert = true; });
  bd.classList.add('open');
  bd.querySelector('[data-star="5"]').focus();
}
