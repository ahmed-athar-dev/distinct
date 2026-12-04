// يطبّق رقعة شروح الأسئلة: يغيّر حقل explain فقط في data/quizzes.json ولا يمس المعرفات ولا الأسئلة ولا الخيارات ولا الإجابات.
// الاستخدام: node content-batches/tools/apply-explain-patch.mjs content-batches/pNN/explain-patch.json [--write]
import fs from 'node:fs';
const f = process.argv[2], write = process.argv.includes('--write');
const P = JSON.parse(fs.readFileSync(f, 'utf8')).patches, qz = JSON.parse(fs.readFileSync('data/quizzes.json', 'utf8'));
const idx = new Map(); for (const z of qz.quizzes) for (const q of z.questions) idx.set(z.id + '/' + q.id, q);
let ok = 0, miss = 0, changed = 0;
for (const p of P) { const q = idx.get(p.quizId + '/' + p.questionId); if (!q) { miss++; continue; } if (q.explain !== p.old) { changed++; continue; } q.explain = p.explain; ok++; }
console.log({ applied: ok, quizNotFound: miss, skippedBecauseExplainChanged: changed });
if (write) fs.writeFileSync('data/quizzes.json', JSON.stringify(qz, null, 2) + '\n');
