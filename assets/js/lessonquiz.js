// خانة اختبار الدرس: أسئلة الدرس نفسه أسفل الشرح مباشرة، بتصحيح فوري. تُحمَّل أسئلة المادة عند الاقتراب من الخانة فقط.
import { getSubjectQuizzes } from './data.js';
import { store } from './store.js';
import { md, mdPlain, refreshIcons } from './ui.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const isRight = (q, picked) => q.type === 'tf' ? String(q.answer) === String(picked) : Number(picked) === Number(q.answer);

function css() {
  if (document.getElementById('lq-css')) return;
  const st = document.createElement('style'); st.id = 'lq-css';
  st.textContent = '.lq .ch{display:block;width:100%;text-align:start;padding:11px 14px;border:1px solid var(--border);border-radius:12px;background:var(--surface);color:var(--text);font-family:inherit;cursor:pointer;margin-top:8px;font-size:15px}.lq .ch.ok{border-color:var(--success);background:rgba(34,197,94,.14)}.lq .ch.bad{border-color:var(--danger,#ef4444);background:rgba(239,68,68,.12)}.lq .qb{padding:14px 0;border-top:1px solid var(--border)}.lq .qb:first-of-type{border-top:0}';
  document.head.appendChild(st);
}

export function mountLessonQuiz(el, { subjectId, lessonId, quizId }) {
  if (!el) return;
  css();
  const start = async () => {
    el.innerHTML = '<div class="card muted" style="text-align:center">جارٍ تحميل أسئلة الدرس…</div>';
    let quiz = null;
    try { quiz = ((await getSubjectQuizzes(subjectId)).quizzes || []).find(q => q.id === quizId || q.lessonId === lessonId); } catch {}
    const qs = (quiz?.questions || []).filter(q => q.type === 'mcq' || q.type === 'tf');
    if (!qs.length) { el.innerHTML = ''; return; }
    let done = 0, right = 0;
    el.innerHTML = `<div class="card lq" style="margin-bottom:24px"><div class="between" style="margin-bottom:6px"><h3><i data-lucide="clipboard-check"></i> اختبر نفسك الآن</h3><span class="chip small" id="lq-prog">0 من ${qs.length}</span></div>
      <p class="muted small" style="margin:0 0 4px">أجب عن أسئلة هذا الدرس وسيظهر التصحيح فورًا. نتيجتك تبقى على جهازك.</p>
      ${qs.map((q, i) => `<div class="qb" data-i="${i}"><div style="font-weight:700">${i + 1}. ${md(String(q.body), { isolateMath: true })}</div>${q.type === 'tf' ? '<button class="ch" data-k="true">صح</button><button class="ch" data-k="false">خطأ</button>' : (q.choices || []).map((c, k) => `<button class="ch" data-k="${k}"><span dir="auto"><span style="unicode-bidi:isolate">${mdPlain(String(c), { isolateMath: true })}</span></span></button>`).join('')}<div class="fb" style="margin-top:8px"></div></div>`).join('')}
      <div id="lq-end" style="margin-top:10px"></div></div>`;
    const box = el.querySelector('.lq');
    box.onclick = e => {
      const ch = e.target.closest('.ch'); if (!ch) return;
      const qb = ch.closest('.qb'); if (qb.dataset.done) return; qb.dataset.done = '1';
      const q = qs[+qb.dataset.i], ok = isRight(q, ch.dataset.k);
      qb.querySelectorAll('.ch').forEach(b => { const r = isRight(q, b.dataset.k); if (r) b.classList.add('ok'); else if (b === ch) b.classList.add('bad'); });
      qb.querySelector('.fb').innerHTML = `<strong style="color:var(${ok ? '--success' : '--warning'})">${ok ? 'إجابة صحيحة' : 'إجابة غير صحيحة'}</strong>${q.explain ? `<div class="muted small" style="margin-top:4px">${md(String(q.explain), { isolateMath: true })}</div>` : ''}`;
      try { store.recordAttempt(quiz.id, q.id, ok, ch.dataset.k); } catch {}
      done++; if (ok) right++;
      box.querySelector('#lq-prog').textContent = `${done} من ${qs.length}`;
      if (done === qs.length) {
        box.querySelector('#lq-end').innerHTML = `<div class="notice"><div><strong>نتيجتك ${right} من ${qs.length}</strong><div class="muted small" style="margin-top:4px">${right === qs.length ? 'ممتاز، أتقنت الدرس.' : 'الأسئلة التي أخطأت فيها تظهر في سجل الأخطاء لمراجعتها.'}</div></div></div><div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><button class="btn sm ghost" id="lq-again" type="button">أعد المحاولة</button><a class="btn sm ghost" href="quiz.html?quiz=${esc(quiz.id)}">الاختبار الكامل</a></div>`;
        box.querySelector('#lq-again').onclick = start;
      }
      refreshIcons();
    };
    refreshIcons();
  };
  if ('IntersectionObserver' in window) {
    el.innerHTML = '<div class="card muted" style="text-align:center;margin-bottom:24px">اختبار الدرس</div>';
    const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); start(); } }, { rootMargin: '400px' });
    io.observe(el);
  } else start();
}
