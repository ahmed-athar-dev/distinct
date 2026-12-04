// سياق المدرس الذكي (المرحلة F): منطق خالص. لا يرسل اسم الطالب ولا بياناته الشخصية، فقط المرحلة والدرس ونتيجته.
export const STEP_MODE = 'اشرح خطوة بخطوة: قسّم الشرح إلى خطوات مرقمة قصيرة، وبعد كل خطوة اسأل سؤال تحقق صغيرًا ولا تنتقل قبل أن يجيب الطالب.';

// يعيد وصف مستوى الطالب في درس من نتائجه الفعلية، أو '' إن لم توجد نتائج
export function levelHint(results, lessonId) {
  const rs = (results || []).filter(r => r.lessonId === lessonId && r.total).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  if (!rs.length) return 'لا توجد نتائج اختبار للطالب في هذا الدرس بعد، فابدأ بالأساسيات.';
  const last = rs[rs.length - 1], pct = Math.round(100 * last.score / last.total);
  const base = `آخر نتيجة للطالب في هذا الدرس ${pct}% (${rs.length} ${rs.length === 1 ? 'محاولة' : 'محاولات'}).`;
  return base + (pct < 60 ? ' مستواه ضعيف: بسّط وابدأ من الأساسيات بأمثلة قصيرة.' : pct < 80 ? ' مستواه متوسط: وضّح النقاط التي يخطئ فيها ثم أعطه تدريبًا.' : ' مستواه جيد: تعمّق قليلًا وأعطه تحديًا.');
}

// يبني نص السياق المرسل مع التعليمات (حد الخادم 1000 حرف)
export function buildContext({ instruction, lessonTitle, subjectName, stageName, results, lessonId }) {
  const parts = [instruction];
  if (stageName) parts.push('مرحلة الطالب: ' + stageName + '.');
  if (lessonTitle) parts.push('يسأل الطالب عن الدرس «' + lessonTitle + '»' + (subjectName ? ' في مادة ' + subjectName : '') + '. التزم بمحتوى هذا الدرس، وميّز بوضوح بين ما ورد فيه وما هو شرح توضيحي من عندك.');
  if (lessonId) parts.push(levelHint(results, lessonId));
  return parts.filter(Boolean).join(' ').slice(0, 1000);
}

export const QUICK = [
  { label: 'اشرح لي الدرس', q: 'اشرح لي هذا الدرس بالتدريج.' },
  { label: 'أعطني تمرينًا', q: 'أعطني تمرينًا تطبيقيًا على هذا الدرس ثم صحّح إجابتي.' },
  { label: 'لخّص الدرس', q: 'لخّص هذا الدرس في نقاط للمراجعة.' },
  { label: 'ما أهم أخطائي؟', q: 'ما الأخطاء الشائعة في هذا الدرس وكيف أتجنبها؟' },
];
