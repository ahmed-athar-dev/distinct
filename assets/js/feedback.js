// صندوق «أبلغ عن خطأ»: بديل داخلي عن مراسلة المشرف خارج المنصة.
// يخزَّن البلاغ في خادم المنصة (جدول feedback) ويطلع عليه المالك من لوحة الإدارة.
import { toast, refreshIcons } from './ui.js';
import { api } from './api.js';

const KIND_LABELS = {
  tutor: 'خطأ في إجابة المدرس الذكي',
  content: 'خطأ في محتوى درس أو اختبار',
  account: 'مساعدة في الحساب',
  general: 'ملاحظة عامة',
};
const KIND_HINTS = {
  tutor: 'يعرض الصندوق آخر سؤال وجواب من محادثتك مع المدرس لتقرر إرفاقهما؛ لا يُرسلان إلا إذا اخترت ذلك بنفسك.',
  content: 'اذكر اسم الدرس أو الاختبار إن أمكن.',
  account: 'اذكر بريد حسابك في النص لنتمكن من مساعدتك. لا تكتب كلمة السر أبدًا.',
  general: '',
};

let bd = null;
let current = { kind: 'general', context: null };

function closeModal() {
  bd.classList.remove('open');
  [...document.body.children].forEach(el => { if (el !== bd) el.inert = false; });
}

function buildModal() {
  bd = document.createElement('div');
  bd.className = 'about-backdrop';
  bd.innerHTML = `<div class="about-modal" role="dialog" aria-modal="true" aria-labelledby="fb-title">
    <h2 id="fb-title" style="font-size:20px;margin:0 0 6px">أبلغ عن خطأ</h2>
    <p class="muted small" id="fb-kind" style="margin:0 0 10px"></p>
    <div id="fb-ctx" class="muted small" dir="auto" style="display:none;margin:0 0 10px;padding:10px;border:1px solid var(--border);border-radius:10px;max-height:120px;overflow:auto;white-space:pre-wrap"></div>
    <label id="fb-ctx-wrap" class="small" style="display:none;align-items:flex-start;gap:8px;margin:0 0 10px;cursor:pointer">
      <input type="checkbox" id="fb-ctx-ok" style="margin-top:3px">
      <span>أرفق هذا السؤال والجواب مع البلاغ. يطلع عليهما صاحب المنصة وحده ليصحح الخطأ، ويُحفظان مع البلاغ.</span>
    </label>
    <textarea id="fb-text" rows="5" maxlength="2000" placeholder="اكتب وصف المشكلة أو الملاحظة…" aria-label="نص البلاغ" style="width:100%;padding:10px 14px;border:1px solid var(--border,#cbd5e1);border-radius:12px;background:var(--card,#fff);color:inherit;font:inherit;resize:vertical"></textarea>
    <p class="muted small" id="fb-hint" style="margin:8px 0 0"></p>
    <div class="row" style="gap:8px;margin-top:12px">
      <button class="btn sm" id="fb-send" type="button">إرسال</button>
      <button class="btn sm ghost" id="fb-cancel" type="button">إلغاء</button>
    </div>
    <p class="muted small" id="fb-stat" role="status" style="margin:8px 0 0"></p>
  </div>`;
  document.body.appendChild(bd);
  bd.querySelector('#fb-cancel').addEventListener('click', closeModal);
  bd.addEventListener('click', e => { if (e.target === bd) closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && bd.classList.contains('open')) closeModal(); });
  bd.querySelector('#fb-send').addEventListener('click', async () => {
    const text = bd.querySelector('#fb-text').value.trim();
    const stat = bd.querySelector('#fb-stat');
    if (text.length < 3) { stat.textContent = 'اكتب وصفًا من ثلاثة أحرف على الأقل.'; return; }
    const btn = bd.querySelector('#fb-send');
    btn.disabled = true;
    stat.textContent = 'يُرسل…';
    const ctxOk = bd.querySelector('#fb-ctx-ok');
    const contextToSend = (current.pendingContext && ctxOk && ctxOk.checked) ? current.pendingContext : null;
    const r = await api.feedback.send(current.kind, text, contextToSend);
    btn.disabled = false;
    if (r.status === 200) {
      bd.querySelector('#fb-text').value = '';
      stat.textContent = '';
      closeModal();
      toast('وصل البلاغ، شكرًا لك');
    } else if (r.status === 429) {
      stat.textContent = r.data?.error || 'بلاغات كثيرة في وقت قصير، حاول لاحقًا.';
    } else {
      stat.textContent = r.data?.error || 'تعذر الإرسال الآن، حاول لاحقًا.';
    }
  });
}

// يفتح نافذة البلاغ. kind من KIND_LABELS، وcontext كائن اختياري (مثل السؤال والجواب) يُعرض ويُرسل مع البلاغ
export function openFeedback(kind = 'general', context = null) {
  if (!KIND_LABELS[kind]) kind = 'general';
  if (!bd) buildModal();
  current = { kind, pendingContext: null };
  bd.querySelector('#fb-kind').textContent = 'نوع البلاغ: ' + KIND_LABELS[kind];
  bd.querySelector('#fb-hint').textContent = KIND_HINTS[kind] || '';
  const ctxBox = bd.querySelector('#fb-ctx');
  const ctxWrap = bd.querySelector('#fb-ctx-wrap');
  const ctxOk = bd.querySelector('#fb-ctx-ok');
  if (context && typeof context === 'object' && (context.question || context.answer)) {
    const q = String(context.question || '').slice(0, 500);
    const a = String(context.answer || '').slice(0, 1500);
    ctxBox.textContent = (q ? 'السؤال: ' + q : '') + (q && a ? '\n' : '') + (a ? 'الجواب: ' + a : '');
    ctxBox.style.display = '';
    ctxWrap.style.display = 'flex';
    ctxOk.checked = false;
    current.pendingContext = { question: q, answer: a };
  } else {
    ctxBox.style.display = 'none';
    ctxBox.textContent = '';
    ctxWrap.style.display = 'none';
    ctxOk.checked = false;
  }
  bd.querySelector('#fb-text').value = '';
  bd.querySelector('#fb-stat').textContent = '';
  [...document.body.children].forEach(el => { if (el !== bd) el.inert = true; });
  bd.classList.add('open');
  bd.querySelector('#fb-text').focus();
  refreshIcons();
}
