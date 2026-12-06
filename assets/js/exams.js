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
export function facets(rows, cur) {
  // المراحل والمواد من المنهاج كله (لا من الامتحانات المتوفرة فقط) كي يغطي البحث كل المراحل
  const stages = [], subjects = [], subjectStage = {};
  if (cur && cur.stages) for (const st of cur.stages) {
    stages.push([st.id, st.name]);
    for (const tr of st.tracks || []) for (const sb of tr.subjects || []) if (!sb.sharedAlias && !(sb.id in subjectStage)) { subjectStage[sb.id] = st.id; subjects.push([sb.id, sb.name]); }
  } else rows.forEach(r => { if (!(r.subjectId in subjectStage)) { subjectStage[r.subjectId] = r.stageId; subjects.push([r.subjectId, r.subjectName]); } if (!stages.some(x => x[0] === r.stageId)) stages.push([r.stageId, r.stageName]); });
  return { stages, subjects: subjects.sort((a, b) => a[1].localeCompare(b[1], 'ar')), subjectStage, years: [...new Set(rows.map(r => r.exam.year).filter(Boolean))].sort((a, b) => b - a) };
}
const nz = t => String(t || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').toLowerCase();
export function applyFilters(rows, f = {}) {
  return rows.filter(r => (!f.text || String(f.text).trim().split(/\s+/).every(w => nz(`${r.exam.title} ${r.subjectName} ${r.stageName} ${r.exam.year || ''}`).includes(nz(w)))) && (!f.stage || r.stageId === f.stage) && (!f.subject || r.subjectId === f.subject) && (!f.year || String(r.exam.year) === String(f.year))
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
  return { id: '__custom__', exam: { id: e.id || '', title: e.title, year: e.year || null, duration_min: e.duration_min || null, source: srcLabel(e) }, title: `${e.title} (تدريب)`, subjectId: row.subjectId, lessonId: null, topicId: null, questions: qs };
}
