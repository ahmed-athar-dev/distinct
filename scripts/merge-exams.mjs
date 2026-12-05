// دمج حزمة امتحانات سابقة في data/exams.json (فلسطين) أو data/<country>/exams.json.
// الاستعمال: node scripts/merge-exams.mjs <bundle.json> [ps|eg|jo]   (--dry للتجربة دون كتابة)
// صيغة الحزمة: { "exams": { "<subjectId>": [ { id, title, year, term, source_url, source_name?, solution_url?, duration_min?, note?, questions? } ] } }
// القواعد: لا حذف ولا استبدال لامتحان موجود (المعرّف نفسه يُتخطى ويُبلَّغ)؛ المادة يجب أن تكون موجودة في منهاج الدولة؛ الروابط https فقط؛ لا حل إلا إن كان رسميًا.
import fs from 'node:fs';
import { practiceQuiz } from '../assets/js/exams.js';
const args = process.argv.slice(2).filter(a => !a.startsWith('--')), dry = process.argv.includes('--dry');
const [bundlePath, country = 'ps'] = args;
if (!bundlePath || !['ps', 'eg', 'jo'].includes(country)) { console.error('usage: node scripts/merge-exams.mjs <bundle.json> [ps|eg|jo] [--dry]'); process.exit(2); }
const dir = country === 'ps' ? 'data' : 'data/' + country;
const curFile = `${dir}/curriculum.json`, outFile = `${dir}/exams.json`;
const cur = JSON.parse(fs.readFileSync(curFile, 'utf8'));
const subjects = new Set(cur.stages.flatMap(s => s.tracks || []).flatMap(t => t.subjects || []).map(s => s.id));
const bundle = JSON.parse(fs.readFileSync(bundlePath, 'utf8')).exams || {};
const base = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : { note: 'امتحانات سابقة لكل مادة. المفتاح هو معرّف المادة. لا تُحتسب ضمن أعداد المحتوى.', subjects: {} };
base.subjects ||= {};
const https = u => typeof u === 'string' && /^https:\/\/[^\s]+$/.test(u);
const yearMax = new Date().getFullYear() + 1;
let added = 0; const problems = [], skipped = [];
for (const [sid, list] of Object.entries(bundle)) {
  if (!subjects.has(sid)) { problems.push(`مادة غير موجودة في منهاج ${country}: ${sid}`); continue; }
  const have = new Set((base.subjects[sid] || []).map(e => e.id));
  for (const e of list) {
    const tag = `${sid}/${e?.id}`;
    if (!e || !/^[A-Za-z0-9_-]{3,80}$/.test(e.id || '')) { problems.push(`معرّف غير صالح: ${tag}`); continue; }
    if (!e.title || String(e.title).length > 200) { problems.push(`عنوان ناقص: ${tag}`); continue; }
    if (!Number.isInteger(e.year) || e.year < 1990 || e.year > yearMax) { problems.push(`سنة غير صالحة: ${tag}`); continue; }
    if (![0, 1, 2].includes(e.term)) { problems.push(`term يجب أن يكون 0 أو 1 أو 2: ${tag}`); continue; }
    if (!https(e.source_url)) { problems.push(`source_url يجب أن يكون https: ${tag}`); continue; }
    if (e.solution_url !== undefined && !https(e.solution_url)) { problems.push(`solution_url غير صالح: ${tag}`); continue; }
    if (e.questions !== undefined) {
      const ok = practiceQuiz({ exam: e, subjectId: sid });
      if (!ok || ok.questions.length !== e.questions.length) { problems.push(`أسئلة غير صالحة في ${tag} (صالح ${ok ? ok.questions.length : 0} من ${e.questions.length})`); continue; }
    }
    if (have.has(e.id)) { skipped.push(tag); continue; }
    (base.subjects[sid] ||= []).push(e); have.add(e.id); added++;
  }
}
console.log(`${country}: أُضيف ${added}، متخطى (موجود) ${skipped.length}، مرفوض ${problems.length}`);
problems.forEach(p => console.log('  رفض:', p)); skipped.forEach(s => console.log('  موجود:', s));
if (!dry && added) fs.writeFileSync(outFile, JSON.stringify(base, null, 1) + '\n');
process.exit(problems.length ? 1 : 0);
