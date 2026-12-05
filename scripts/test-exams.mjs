// node scripts/test-exams.mjs
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const X = await import('../assets/js/exams.js');
let p = 0, f = 0; const t = (m, c) => c ? p++ : (f++, console.log('FAIL ' + m));
const cur = { stages: [{ id: 'st1', name: 'التوجيهي', tracks: [{ subjects: [{ id: 's-math', name: 'الرياضيات' }, { id: 's-bio', name: 'الأحياء' }, { id: 'alias', name: 'x', sharedAlias: true }] }] }] };
const data = { subjects: { 's-math': [
  { id: 'a1', title: 'رياضيات 2024', year: 2024, term: 0, source_url: 'https://moe.example/a.pdf', solution_url: 'https://moe.example/a-sol.pdf' },
  { id: 'a2', title: 'رياضيات 2022', year: 2022, term: 1, source_url: 'https://moe.example/b.pdf', questions: [{ id: 'q1', type: 'mcq', body: 'س', choices: ['أ', 'ب'], answer: 1 }, { type: 'mcq', body: 'سيئ', choices: ['أ'], answer: 0 }, { type: 'written', body: 'اشرح', modelAnswer: 'ن' }] },
  { id: 'bad1', title: 'بلا مصدر', year: 2023, term: 0, source_url: 'javascript:alert(1)' },
  { id: 'a1', title: 'مكرر', year: 2020, term: 0, source_url: 'https://x.example/' }],
  's-none': [{ id: 'z', title: 'مادة غير موجودة', year: 2024, term: 0, source_url: 'https://x.example/' }], 'alias': [{ id: 'q', title: 'alias', year: 2024, term: 0, source_url: 'https://x.example/' }] } };
const rows = X.rowsFrom(cur, data);
t('valid rows only', rows.length === 2 && rows.map(r => r.exam.id).join() === 'a1,a2');
t('sorted newest first', rows[0].exam.year === 2024);
t('stage/subject resolved', rows[0].subjectName === 'الرياضيات' && rows[0].stageName === 'التوجيهي');
t('filters', X.applyFilters(rows, { year: '2022' }).length === 1 && X.applyFilters(rows, { solved: true }).length === 1 && X.applyFilters(rows, { practice: true })[0].exam.id === 'a2' && X.applyFilters(rows, { term: '1' }).length === 1 && X.applyFilters(rows, { term: '0' }).length === 1 && X.applyFilters(rows, { subject: 's-bio' }).length === 0);
t('facets', X.facets(rows).years.join() === '2024,2022' && X.facets(rows).subjects.length === 1);
const pq = X.practiceQuiz(rows[1]);
t('practice keeps only valid questions', pq && pq.questions.length === 2 && pq.questions[0].id === 'exam-a2-q1' && pq.questions[0].answer === 1);
t('practice null when none', X.practiceQuiz({ exam: { id: 'n', title: 'n' }, subjectId: 's' }) === null);
t('source label', X.srcLabel({ source_url: 'https://www.moe.gov.ps/x' }) === 'moe.gov.ps' && X.srcLabel({ source_name: 'وزارة التربية', source_url: 'https://a.b' }) === 'وزارة التربية');
t('term names', X.termName(1) === 'الفصل الأول' && X.termName('2') === 'الفصل الثاني' && X.termName(0) === 'امتحان شامل');
// بيانات حقيقية: كل امتحان محمّل له مادة ومصدر https
const real = JSON.parse(fs.readFileSync('data/exams.json', 'utf8')), curPs = JSON.parse(fs.readFileSync('data/curriculum.json', 'utf8'));
const rr = X.rowsFrom(curPs, real);
t('real exams all resolve', rr.length === Object.values(real.subjects).flat().length, rr.length + ' of ' + Object.values(real.subjects).flat().length);
// دمج: dry-run على حزمة صالحة وأخرى معيبة، دون كتابة
const tmp = '/tmp/_exam_bundle.json';
fs.writeFileSync(tmp, JSON.stringify({ exams: { 'subj-math': [{ id: 'ex-test-1', title: 'اختبار', year: 2024, term: 0, source_url: 'https://example.org/a.pdf' }, { id: 'ex-track-sci-2025', title: 'موجود', year: 2025, term: 0, source_url: 'https://example.org/b.pdf' }] } }));
let out = execFileSync('node', ['scripts/merge-exams.mjs', tmp, 'ps', '--dry']).toString();
t('merge adds new, skips existing id', /أُضيف 1،/.test(out) && /متخطى \(موجود\) 1/.test(out), out);
fs.writeFileSync(tmp, JSON.stringify({ exams: { 'subj-math': [{ id: 'x1', title: 't', year: 2024, term: 0, source_url: 'http://insecure.example' }], 'nope': [] } }));
let code = 0; try { execFileSync('node', ['scripts/merge-exams.mjs', tmp, 'ps', '--dry'], { stdio: 'pipe' }); } catch (e) { code = e.status; }
t('merge rejects http + exits 1', code === 1);
console.log(`exams tests: ${p} passed, ${f} failed`); process.exit(f ? 1 : 0);
