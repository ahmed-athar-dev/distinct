// مساعد المدرس بلا ذكاء اصطناعي: أسئلة من بيانات الدرس نفسها، وشرح أخطائك الأخيرة من حقل الشرح المخزّن مع كل سؤال.
// لا طلبات للخادم ولا استهلاك لحد الأسئلة اليومي: كل شيء محلي من ملفات المحتوى.
import { isPreviousTawjihiLesson, isPreviousTawjihiQuiz } from './tawjihi-edition.js';
import { isEgLegacyLesson } from './eg-legacy.js';
import { getQuizzes, getSubjectQuizzes, getCurriculum, getLessonBodies, findLesson, findPreviousTawjihiLesson, findEgLegacyLesson } from './data.js';
import { store } from './store.js';
import { md, mdPlain } from './ui.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
import { correctText, pickRandom, recentWrong } from './freecore.js';
export { correctText, pickRandom, recentWrong };
async function quizFull(quizId, meta) {
  const m = meta.find(x => x.id === quizId); if (!m) return null;
  try { return (await getSubjectQuizzes(m.subjectId || '_')).quizzes.find(x => x.id === quizId) || null; } catch { return null; }
}
const qHtml = (q, i) => {
  const body = `<div style="font-weight:700;margin-bottom:6px">${i + 1}. ${md(String(q.body), { isolateMath: true })}</div>`;
  const opts = q.type === 'mcq' ? `<div class="stack" style="gap:6px">${(q.choices || []).map((c, k) => `<button class="btn sm ghost tf-opt" type="button" data-k="${k}" style="justify-content:flex-start;text-align:start">${mdPlain(String(c), { isolateMath: true })}</button>`).join('')}</div>`
    : q.type === 'tf' ? `<div class="row" style="gap:8px"><button class="btn sm ghost tf-opt" type="button" data-k="1">صح</button><button class="btn sm ghost tf-opt" type="button" data-k="0">خطأ</button></div>`
    : `<button class="btn sm ghost tf-show" type="button">اعرض الإجابة النموذجية</button>`;
  return `<div class="card" data-qi="${i}" style="padding:14px">${body}${opts}<div class="tf-fb" style="margin-top:8px"></div></div>`;
};
function wire(box, qs) {
  box.querySelectorAll('[data-qi]').forEach(card => {
    const q = qs[+card.dataset.qi], fb = card.querySelector('.tf-fb');
    const reveal = (ok) => { fb.innerHTML = `${ok == null ? '' : `<span class="chip ${ok ? 'ok' : 'warn'}">${ok ? 'صحيحة' : 'غير صحيحة'}</span> `}<strong>الصحيح:</strong> ${(q.type === 'mcq' ? mdPlain : md)(String(correctText(q) ?? ''), { isolateMath: true })}${q.explain ? `<div class="muted small" style="margin-top:4px">${md(q.explain, { isolateMath: true })}</div>` : ''}`; };
    card.querySelectorAll('.tf-opt').forEach(b => b.addEventListener('click', () => {
      const k = +b.dataset.k, ok = q.type === 'tf' ? (k === 1) === q.answer : k === q.answer;
      card.querySelectorAll('.tf-opt').forEach(x => { x.disabled = true; }); reveal(ok);
    }));
    card.querySelector('.tf-show')?.addEventListener('click', () => reveal(null));
  });
}
export async function mountFreeHelper(host, lessonId) {
  host.innerHTML = `<strong>بدون ذكاء اصطناعي</strong>
    <p class="muted small" style="margin:4px 0 10px">لا يستهلك حدّ أسئلتك اليومي، ويعمل من محتوى المنصة على جهازك.</p>
    <div class="row" style="gap:8px;flex-wrap:wrap">${lessonId ? '<button class="btn sm" id="tf-q" type="button">اختبرني بأسئلة من هذا الدرس</button><button class="btn sm ghost" id="tf-s" type="button">لخّص لي الدرس</button><button class="btn sm ghost" id="tf-t" type="button">مصطلحات الدرس</button><button class="btn sm ghost" id="tf-e" type="button">أمثلة محلولة من الدرس</button>' : ''}<button class="btn sm ghost" id="tf-m" type="button">اشرح لي أخطائي الأخيرة</button></div>
    <div class="stack" id="tf-out" style="margin-top:12px"></div>`;
  host.style.display = '';
  const out = host.querySelector('#tf-out');
  host.querySelector('#tf-q')?.addEventListener('click', async () => {
    out.innerHTML = '<p class="muted small">جارٍ التحميل…</p>';
    const meta = (await getQuizzes().catch(() => ({ quizzes: [] }))).quizzes;
    const m = meta.find(x => x.lessonId === lessonId);
    const full = m && await quizFull(m.id, meta);
    const qs = full ? pickRandom(full.questions || [], 5) : [];
    if (!qs.length) { out.innerHTML = '<p class="muted small">لا أسئلة لهذا الدرس بعد.</p>'; return; }
    out.innerHTML = (isPreviousTawjihiLesson(lessonId) ? `<p class="small" style="margin:0 0 8px"><span class="chip warn">مادة إثرائية من طبعة سابقة</span></p>` : '') + qs.map(qHtml).join(''); wire(out, qs);
  });
  const lessonPart = async (kind) => {
    out.innerHTML = '<p class="muted small">جارٍ التحميل…</p>';
    // نصوص الدرس من ملف مادته فقط (لا من المنهاج الكامل)
    let l = null; try { const hit = findLesson(await getCurriculum(), lessonId) || await findPreviousTawjihiLesson(lessonId) || await findEgLegacyLesson(lessonId); l = hit && (await getLessonBodies(hit.subject.id)).lessons[lessonId]; } catch {}
    const list = a => `<ul style="margin:6px 0 0;padding-inline-start:20px">${a.map(x => `<li>${md(String(x))}</li>`).join('')}</ul>`;
    let html = '';
    if (l && kind === 's') html = `${l.summary ? `<p style="margin:0">${md(String(l.summary))}</p>` : ''}${Array.isArray(l.points) && l.points.length ? `<strong style="display:block;margin-top:8px">أهم النقاط</strong>${list(l.points)}` : ''}`;
    if (l && kind === 't' && Array.isArray(l.terms)) html = list(l.terms.map(t => typeof t === 'string' ? t : `**${t.t || t.term || ''}**: ${t.d || t.def || ''}`));
    if (l && kind === 'e' && Array.isArray(l.examples)) html = list(l.examples.map(e => typeof e === 'string' ? e : JSON.stringify(e)));
    out.innerHTML = html ? `<div class="card" style="padding:14px">${isPreviousTawjihiLesson(lessonId) ? '<div style="margin-bottom:8px"><span class="chip warn">مادة إثرائية من طبعة سابقة</span></div>' : isEgLegacyLesson(lessonId) ? '<div style="margin-bottom:8px"><span class="chip warn">نسخة سابقة — القائمة الرئيسية فيها المحتوى نفسه</span></div>' : ''}${html}<div class="muted small" style="margin-top:8px">من محتوى الدرس نفسه، بدون ذكاء اصطناعي وبدون استهلاك من أسئلتك.</div></div>` : '<p class="muted small">لا يوجد محتوى من هذا النوع لهذا الدرس بعد.</p>';
  };
  host.querySelector('#tf-s')?.addEventListener('click', () => lessonPart('s'));
  host.querySelector('#tf-t')?.addEventListener('click', () => lessonPart('t'));
  host.querySelector('#tf-e')?.addEventListener('click', () => lessonPart('e'));
  host.querySelector('#tf-m').addEventListener('click', async () => {
    const wrong = recentWrong(store.getProgress().attempts, 6);
    if (!wrong.length) { out.innerHTML = '<p class="muted small">لا أخطاء مسجلة على هذا الجهاز بعد. حلّ اختبارًا ثم عد.</p>'; return; }
    out.innerHTML = '<p class="muted small">جارٍ التحميل…</p>';
    const meta = (await getQuizzes().catch(() => ({ quizzes: [] }))).quizzes, cache = {}, html = [];
    for (const a of wrong) {
      cache[a.quizId] ??= await quizFull(a.quizId, meta);
      const q = (cache[a.quizId]?.questions || []).find(x => x.id === a.questionId); if (!q) continue;
      const mine = q.type === 'mcq' && a.chosen != null ? (q.choices || [])[+a.chosen] : null;
      html.push(`<div class="card" style="padding:14px">${isPreviousTawjihiQuiz(a.quizId) ? '<div style="margin-bottom:6px"><span class="chip warn">مادة إثرائية من طبعة سابقة</span></div>' : ''}<div style="font-weight:700;margin-bottom:6px">${md(String(q.body), { isolateMath: true })}</div>${mine ? `<div class="small"><span class="chip warn">إجابتك</span> ${mdPlain(String(mine))}</div>` : ''}<div class="small" style="margin-top:4px"><span class="chip ok">الصحيح</span> ${(q.type === 'mcq' ? mdPlain : md)(String(correctText(q) ?? ''))}</div>${q.explain ? `<div class="muted small" style="margin-top:6px"><strong>لماذا؟</strong> ${md(q.explain, { isolateMath: true })}</div>` : '<div class="muted small" style="margin-top:6px">لا شرح مخزّن لهذا السؤال. اسأل المدرس عنه.</div>'}</div>`);
    }
    out.innerHTML = html.join('') || '<p class="muted small">تعذر العثور على أسئلة أخطائك الآن.</p>';
  });
}
