// Integration regression using the immutable v2877 dataset (pass its repository path if not current).
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, symlinkSync, readFileSync, writeFileSync, unlinkSync, rmSync, readdirSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(process.argv[2] || join(here,'..'), 'data/jo');
const scratch = mkdtempSync(join(tmpdir(),'written-cut-validator-'));
const data = join(scratch,'jo'), scripts = join(scratch,'scripts');
const load = path => JSON.parse(readFileSync(path,'utf8'));
const write = (path,value) => writeFileSync(path, JSON.stringify(value));
const replaceLink = (path,value) => { unlinkSync(path); write(path,value); };
const fixture = 'bf6dd542deq10';
try {
  mkdirSync(data); mkdirSync(scripts);
  for (const file of readdirSync(root)) {
    if (file === 'quizzes' || file === 'lessons') {
      mkdirSync(join(data,file));
      for (const leaf of readdirSync(join(root,file))) symlinkSync(join(root,file,leaf),join(data,file,leaf));
    } else symlinkSync(join(root,file),join(data,file));
  }
  for (const file of ['validate-content.mjs','written-cut-guard.mjs','written-cut-baseline.json','choice-markup-baseline.json']) copyFileSync(join(here,file),join(scripts,file));
  const baselinePath = join(scripts,'written-cut-baseline.json');
  const originalBaseline = load(baselinePath);
  const canonicalPath = join(data,'quizzes.json');
  const bank = load(canonicalPath);
  const quiz = bank.quizzes.find(z=>z.questions.some(q=>q.id===fixture));
  assert.ok(quiz, 'Missing immutable v2877 Jordan regression fixture');
  const question = quiz.questions.find(q=>q.id===fixture);
  const canonicalLessons = load(join(data,'curriculum.json'));
  const subject = canonicalLessons.stages.flatMap(s=>s.tracks).flatMap(t=>t.subjects).find(s=>s.topics.some(t=>t.lessons.some(l=>l.id===quiz.lessonId)));
  const summary = subject.topics.flatMap(t=>t.lessons).find(l=>l.id===quiz.lessonId).summary;
  const shardPath = join(data,'quizzes',`${quiz.subjectId}.json`), shard=load(shardPath);
  const mirrored = shard.quizzes.find(z=>z.id===quiz.id).questions.find(q=>q.id===fixture);
  const short = question.modelAnswer;
  assert.ok(short.length===400 && summary.length>400 && summary.startsWith(short));
  assert.equal(mirrored.modelAnswer,short);
  const key=`jo/${quiz.id}/${fixture}/modelAnswer`;
  const pruned=structuredClone(originalBaseline);
  assert.ok(delete pruned.entries[key] && Object.hasOwn(originalBaseline.entries,key));
  const run = (ok, messages=[]) => {
    const r=spawnSync(process.execPath,[join(scripts,'validate-content.mjs')],{env:{...process.env,DATA_DIR:data},encoding:'utf8',maxBuffer:8*1024*1024});
    assert.equal(r.status,ok?0:1,r.error || r.stderr || r.stdout.slice(-2000));
    for(const text of messages) assert.ok((r.stdout+r.stderr).includes(text),text+" :: "+r.stdout.slice(-650));
  };
  run(true);
  question.modelAnswer=summary;
  replaceLink(canonicalPath,bank);
  write(baselinePath,pruned);
  run(false,[`written question shard parity ${quiz.subjectId}/${quiz.id}/${fixture}/modelAnswer`, '0 new or changed; 0 retired']);
  mirrored.modelAnswer=summary;
  replaceLink(shardPath,shard);
  write(baselinePath,originalBaseline);
  run(false,[`RETIRED written-cut ${key}`]);
  write(baselinePath,pruned);
  run(true);
  const lessonShardPath=join(data,'lessons',`${subject.id}.json`), lessonShard=load(lessonShardPath);
  lessonShard.lessons[quiz.lessonId].summary=short;
  replaceLink(lessonShardPath,lessonShard);
  run(false,[`written lesson shard summary ${subject.id}/${quiz.lessonId}`]);
  lessonShard.lessons[quiz.lessonId].summary=summary;
  write(lessonShardPath,lessonShard);
  question.modelAnswer=mirrored.modelAnswer=short;
  write(canonicalPath,bank); write(shardPath,shard);
  run(false,[`NEW written-cut ${key}`]);
  writeFileSync(baselinePath,'{');
  run(false,['Cannot read written-cut baseline']);
  write(baselinePath,{schema:1,entries:{[key]:'not-a-fingerprint'}});
  run(false,['Invalid written-cut baseline entry']);
  unlinkSync(baselinePath);
  run(false,['Cannot read written-cut baseline']);
  console.log(`Written validator integration PASS: ${fixture}, canonical-only, mirrored restoration, paired summary, retirement/reintroduction, malformed and missing baseline.`);
} finally { rmSync(scratch,{recursive:true,force:true}); }
