// امتحانات سابقة: منطق خالص (تحويل البيانات، التصفية، بناء اختبار تدريبي). المصدر: data/exams.json أو data/<country>/exams.json.
// صيغة data: { subjects: { <subjectId>: [ { id, title, year, term, source_url, source_name?, solution_url?, duration_min?, note?, questions? } ] } }
export const termName = t => t === 1 || t === '1' ? 'الفصل الأول' : t === 2 || t === '2' ? 'الفصل الثاني' : 'امتحان شامل';
const httpsOk = u => typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u);
export function srcLabel(e) {
  if (e.source_name) return String(e.source_name);
  try { return new URL(e.source_url).hostname.replace(/^www\./, ''); } catch { return 'المصدر'; }
}
// يربط كل امتحان بمادته ومرحلتها من المنهاج الحالي؛ يتجاهل ما لا مصدر صالحًا له أو مادته غير موجودة
export function rowsFrom(cur, data) {
  const subj = new Map();
  for (const st of cur?.stages || []) for (const tr of st.tracks || []) for (const s of tr.subjects || []) if (!s.sharedAlias && !subj.has(s.id)) subj.set(s.id, { subject: s, stage: st });
  const out = [], seen = new Set();
  for (const [sid, list] of Object.entries(data?.subjects || {})) {
    const hit = subj.get(sid); if (!hit || !Array.isArray(list)) continue;
    for (const e of list) {
      if (!e || !e.title || !httpsOk(e.source_url) || (e.id && seen.has(sid + '/' + e.id))) continue;
      if (e.id) seen.add(sid + '/' + e.id);
      out.push({ subjectId: sid, subjectName: hit.subject.name, stageId: hit.stage.id, stageName: hit.stage.name, exam: e });
    }
  }
  return out.sort((a, b) => (b.exam.year || 0) - (a.exam.year || 0) || a.subjectName.localeCompare(b.subjectName, 'ar'));
}
export function facets(rows) {
  const uniq = (f, g) => { const m = new Map(); rows.forEach(r => m.set(f(r), g(r))); return [...m.entries()]; };
  return {
    stages: uniq(r => r.stageId, r => r.stageName),
    subjects: uniq(r => r.subjectId, r => r.subjectName).sort((a, b) => a[1].localeCompare(b[1], 'ar')),
    years: [...new Set(rows.map(r => r.exam.year).filter(Boolean))].sort((a, b) => b - a),
  };
}
export function applyFilters(rows, f = {}) {
  return rows.filter(r => (!f.stage || r.stageId === f.stage) && (!f.subject || r.subjectId === f.subject) && (!f.year || String(r.exam.year) === String(f.year))
    && (f.term === undefined || f.term === '' || String(r.exam.term ?? 0) === String(f.term)) && (!f.solved || httpsOk(r.exam.solution_url)) && (!f.practice || (Array.isArray(r.exam.questions) && r.exam.questions.length > 0)));
}
// أسئلة صالحة فقط: اختيار من متعدد (إجابة رقمية ضمن الخيارات) أو صح/خطأ أو كتابي بإجابة نموذجية؛ بمعرّفات مسبوقة بـ exam- فلا تتصادم مع معرّفات الاختبارات
export function practiceQuiz(row) {
  const e = row.exam, qs = [];
  (Array.isArray(e.questions) ? e.questions : []).forEach((q, i) => {
    if (!q || !q.body) return;
    const id = 'exam-' + (e.id || 'x') + '-' + (q.id || i + 1);
    if (q.type === 'mcq' && Array.isArray(q.choices) && q.choices.length >= 2 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.choices.length) qs.push({ difficulty: 2, explain: '', ...q, id });
    else if (q.type === 'tf' && typeof q.answer === 'boolean') qs.push({ difficulty: 2, explain: '', ...q, id });
    else if (q.type === 'written' && q.modelAnswer) qs.push({ difficulty: 2, ...q, id });
  });
  if (!qs.length) return null;
  return { id: '__custom__', title: `${e.title} (تدريب)`, subjectId: row.subjectId, lessonId: null, topicId: null, questions: qs };
}
