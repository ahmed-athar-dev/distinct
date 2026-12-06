// منطق خالص لمساعد المدرس بلا ذكاء اصطناعي (قابل للاختبار)
export const correctText = q => q.type === 'mcq' ? (q.choices || [])[q.answer] : q.type === 'tf' ? (q.answer ? 'صح' : 'خطأ') : q.modelAnswer;
export function pickRandom(arr, n, rnd = Math.random) {
  const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
// آخر الأخطاء الفريدة (سؤال واحد مرة واحدة) من محاولاتك على هذا الجهاز
export function recentWrong(attempts, limit = 6) {
  const seen = new Set(), out = [];
  for (const a of [...(attempts || [])].reverse()) {
    if (a.correct) { seen.add(a.quizId + '|' + a.questionId); continue; }
    const k = a.quizId + '|' + a.questionId; if (seen.has(k)) continue; seen.add(k); out.push(a);
    if (out.length >= limit) break;
  }
  return out;
}
