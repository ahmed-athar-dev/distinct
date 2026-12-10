// يولّد ملفات البيانات الخفيفة من data/curriculum.json و data/quizzes.json (شغّله بعد كل دفعة محتوى).
// الإخراج: data/curriculum.lite.json، data/quizzes.lite.json، data/lessons/<subjectId>.json، data/quizzes/<subjectId>.json
import fs from 'node:fs';
const D = process.env.DATA_DIR || 'data'; // data (فلسطين) أو data/eg (مصر)
const rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const cur = rd(D+'/curriculum.json'), qz = rd(D+'/quizzes.json');
fs.rmSync(D+'/lessons', { recursive: true, force: true }); fs.rmSync(D+'/quizzes', { recursive: true, force: true });
fs.mkdirSync(D+'/lessons'); fs.mkdirSync(D+'/quizzes');
const lite = JSON.parse(JSON.stringify(cur));
const terms = fs.existsSync(D + '/terms.json') ? rd(D + '/terms.json') : {}; // الفصل الدراسي لكل درس (فلسطين)
for (const st of lite.stages) for (const tr of st.tracks) for (const s of tr.subjects) {
  const full = {};
  for (const t of s.topics || []) for (const l of t.lessons || []) {
    full[l.id] = { summary: l.summary, points: l.points, terms: l.terms, examples: l.examples };
    l.nPoints = (l.points || []).length;
    if (l.id in terms) l.term = terms[l.id];
    delete l.summary; delete l.points; delete l.terms; delete l.examples;
  }
  if (Object.keys(full).length) fs.writeFileSync(`${D}/lessons/${s.id}.json`, JSON.stringify({ lessons: full }));
}
fs.writeFileSync(D+'/curriculum.lite.json', JSON.stringify(lite));
const bySub = {};
for (const q of qz.quizzes) (bySub[q.subjectId || '_'] ||= []).push(q);
for (const [sid, qs] of Object.entries(bySub)) fs.writeFileSync(`${D}/quizzes/${sid}.json`, JSON.stringify({ quizzes: qs }));
const liteQ = { ...qz, quizzes: qz.quizzes.map(q => ({ ...q, questions: (q.questions || []).map(x => ({ id: x.id, difficulty: x.difficulty, type: x.type })) })) };
fs.writeFileSync(D+'/quizzes.lite.json', JSON.stringify(liteQ));
// فهرس خفيف جدًا للصفحة الرئيسية: المعرّف والعنوان والمادة وعدد الأسئلة فقط (بلا نصوص الأسئلة)
const idxQ = { total: qz.quizzes.length, quizzes: qz.quizzes.slice(0, 12).map(q => ({ id: q.id, title: q.title, subjectId: q.subjectId, n: (q.questions || []).length })) };
fs.writeFileSync(D+'/quizzes.index.json', JSON.stringify(idxQ));
console.log('lite built', fs.statSync(D+'/curriculum.lite.json').size, fs.statSync(D+'/quizzes.lite.json').size);
