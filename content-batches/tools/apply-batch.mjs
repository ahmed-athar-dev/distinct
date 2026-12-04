// يطبّق دفعة محتوى بشكل إضافي فقط على data/*.json. الاستخدام: node content-batches/tools/apply-batch.mjs content-batches/b01 [--write]
import fs from 'node:fs';
const dir = process.argv[2], write = process.argv.includes('--write');
const rd = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const D = process.env.DATA_DIR || 'data'; // data (فلسطين) أو data/eg (مصر)
const cur = rd(D+'/curriculum.json'), qz = rd(D+'/quizzes.json'), res = rd(D+'/resources.json');
const B = rd(dir + '/lessons.json'), BQ = rd(dir + '/quizzes.json'), BR = rd(dir + '/resources.json');
let subj; for (const st of cur.stages) for (const tr of st.tracks) for (const s of tr.subjects) if (s.id === B.subjectId) subj = s;
if (!subj && B.newTrack) { const nt = B.newTrack; for (const st of cur.stages) if (st.id === nt.stageId && !st.tracks.some(t => t.id === nt.track.id)) { st.tracks.push({ ...nt.track, subjects: [] }); console.log('created track', nt.track.id); } }
if (!subj && B.newSubject) { const ns = B.newSubject; for (const st of cur.stages) if (st.id === ns.stageId) for (const tr of st.tracks) if (tr.id === ns.trackId) { subj = { ...ns.subject, topics: [] }; tr.subjects.push(subj); console.log('created subject', subj.id); } }
if (!subj) throw new Error('subject not found ' + B.subjectId);
subj.topics ||= [];
const lessonIds = new Set(cur.stages.flatMap(s => s.tracks).flatMap(t => t.subjects).flatMap(s => s.topics || []).flatMap(t => t.lessons).map(l => l.id));
let addL = 0, addQ = 0, addR = 0;
for (const t of B.topics) {
  let tp = subj.topics.find(x => x.id === t.id);
  if (!tp) { tp = { id: t.id, name: t.name, lessons: [] }; subj.topics.push(tp); }
  for (const l of t.lessons) { if (lessonIds.has(l.id)) { console.log('skip existing lesson', l.id); continue; } tp.lessons.push(l); lessonIds.add(l.id); addL++; }
}
const qIds = new Set(qz.quizzes.map(z => z.id));
for (const z of BQ.quizzes) { if (qIds.has(z.id)) { console.log('skip existing quiz', z.id); continue; } qz.quizzes.push(z); addQ++; }
const rIds = new Set(res.resources.map(r => r.id));
for (const r of BR.resources) { if (rIds.has(r.id)) continue; res.resources.push(r); addR++; }
console.log({ addL, addQ, addR });
if (write) { fs.writeFileSync(D+'/curriculum.json', JSON.stringify(cur, null, 2) + '\n'); fs.writeFileSync(D+'/quizzes.json', JSON.stringify(qz, null, 2) + '\n'); fs.writeFileSync(D+'/resources.json', JSON.stringify(res, null, 2) + '\n'); }
