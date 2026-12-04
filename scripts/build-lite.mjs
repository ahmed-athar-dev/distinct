// يولّد ملفات البيانات الخفيفة من data/curriculum.json و data/quizzes.json (شغّله بعد كل دفعة محتوى).
// الإخراج: data/curriculum.lite.json، data/quizzes.lite.json، data/lessons/<subjectId>.json، data/quizzes/<subjectId>.json
import fs from 'node:fs';
const rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const cur = rd('data/curriculum.json'), qz = rd('data/quizzes.json');
fs.rmSync('data/lessons', { recursive: true, force: true }); fs.rmSync('data/quizzes', { recursive: true, force: true });
fs.mkdirSync('data/lessons'); fs.mkdirSync('data/quizzes');
const lite = JSON.parse(JSON.stringify(cur));
for (const st of lite.stages) for (const tr of st.tracks) for (const s of tr.subjects) {
  const full = {};
  for (const t of s.topics || []) for (const l of t.lessons || []) {
    full[l.id] = { summary: l.summary, points: l.points, terms: l.terms, examples: l.examples };
    l.nPoints = (l.points || []).length;
    delete l.summary; delete l.points; delete l.terms; delete l.examples;
  }
  if (Object.keys(full).length) fs.writeFileSync(`data/lessons/${s.id}.json`, JSON.stringify({ lessons: full }));
}
fs.writeFileSync('data/curriculum.lite.json', JSON.stringify(lite));
const bySub = {};
for (const q of qz.quizzes) (bySub[q.subjectId || '_'] ||= []).push(q);
for (const [sid, qs] of Object.entries(bySub)) fs.writeFileSync(`data/quizzes/${sid}.json`, JSON.stringify({ quizzes: qs }));
const liteQ = { ...qz, quizzes: qz.quizzes.map(q => ({ ...q, questions: (q.questions || []).map(x => ({ id: x.id, difficulty: x.difficulty, type: x.type })) })) };
fs.writeFileSync('data/quizzes.lite.json', JSON.stringify(liteQ));
console.log('lite built', fs.statSync('data/curriculum.lite.json').size, fs.statSync('data/quizzes.lite.json').size);
