// Narrow signature of the historical summary-copy caps. This is not a general answer quality check.
import { createHash } from 'node:crypto';
const MODEL_CAP = 400, EXPLAIN_CAP = 200; // JavaScript UTF-16 units, as in the original slices.
const LABEL = 'الإجابة النموذجية: ';
const terminalOnly = /^[\s.؟!?،,؛;:]+$/u;
export function cutFields(q, summary) {
  if (!['written', 'essay'].includes(q.type) || typeof summary !== 'string') return [];
  const hits = [];
  const model = q.modelAnswer;
  if (typeof model === 'string' && model.length === MODEL_CAP && summary.startsWith(model)) {
    const omitted = summary.slice(MODEL_CAP);
    if (omitted && !terminalOnly.test(omitted)) hits.push('modelAnswer');
  }
  const explanation = q.explain;
  if (typeof explanation === 'string' && explanation.startsWith(LABEL)) {
    const preview = explanation.slice(LABEL.length);
    if (preview.length === EXPLAIN_CAP && summary.startsWith(preview) && /\p{L}\p{M}*$/u.test(preview)
      && /^[\p{L}\p{M}]/u.test(summary.slice(EXPLAIN_CAP))) hits.push('explain');
  }
  return hits;
}
export function findWrittenCuts(edition, quizzes, lessons) {
  const hits = new Map();
  let unbound = 0, covered = 0;
  for (const quiz of quizzes) for (const q of quiz.questions) {
    if (!['written', 'essay'].includes(q.type)) continue;
    if (!quiz.lessonId) { unbound++; continue; }
    const summary = lessons.get(quiz.lessonId)?.summary;
    if (typeof summary !== 'string' || !summary.trim()) throw Error(`No canonical summary for bound written quiz ${quiz.id} (${quiz.lessonId})`);
    covered++;
    for (const field of cutFields(q, summary)) {
      const key = `${edition}/${quiz.id}/${q.id}/${field}`;
      if (hits.has(key)) throw Error(`Duplicate cut key: ${key}`);
      hits.set(key, createHash('sha256').update(JSON.stringify([quiz.lessonId, q[field]])).digest('hex'));
    }
  }
  return { hits, covered, unbound };
}
export const newWrittenCuts = (hits, baseline) => [...hits].filter(([key, digest]) => !Object.hasOwn(baseline, key) || baseline[key] !== digest).map(([key]) => key);

export function readWrittenCutBaseline(read) {
  let baseline;
  try { baseline = JSON.parse(read()); }
  catch (cause) { throw Error('Cannot read written-cut baseline', { cause }); }
  const isRecord = value => !!value && Object.getPrototypeOf(value) === Object.prototype;
  if (!isRecord(baseline) || baseline.schema !== 1 || !isRecord(baseline.entries)) throw Error('Invalid written-cut baseline schema');
  for (const [key, value] of Object.entries(baseline.entries)) {
    if (!/^(?:ps|jo|eg)\/[\w-]+\/[\w-]+\/(?:modelAnswer|explain)$/.test(key) || typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) {
      throw Error(`Invalid written-cut baseline entry: ${key}`);
    }
  }
  return baseline.entries;
}

export const retiredWrittenCuts = (edition, hits, baseline) => Object.keys(baseline).filter(key => key.startsWith(`${edition}/`) && !hits.has(key));

export function createWrittenShardCheck(quizzes, liteQuizzes, lessons, lessonSubjects, liteLessonSubjects, readLessonShard, check) {
  const written = q => q.type === 'written' || q.type === 'essay';
  const ownSubject = z => z.subjectId || '_';
  const liteRoutes = new Map();
  for (const quiz of liteQuizzes) {
    if (liteRoutes.has(quiz.id)) throw Error(`Duplicate lite quiz route: ${quiz.id}`);
    liteRoutes.set(quiz.id, quiz);
  }
  const expected = new Map();
  const matched = new Set();
  const boundLessons = new Set();
  for (const quiz of quizzes) {
    const rows = quiz.questions.filter(written);
    if (!rows.length) continue;
    const route = liteRoutes.get(quiz.id);
    check(`written quiz lite routing ${quiz.id}`, !!route && ownSubject(route) === ownSubject(quiz) && route.lessonId === quiz.lessonId);
    expected.set(quiz.id, {quiz, rows: new Map(rows.map(q => [q.id,q]))});
    if (quiz.lessonId) boundLessons.add(quiz.lessonId);
  }
  const loadedLessons = new Map();
  for (const id of boundLessons) {
    const subject = lessonSubjects.get(id);
    check(`written lesson lite routing ${id}`, !!subject && liteLessonSubjects.get(id) === subject);
    if (!subject) continue;
    if (!loadedLessons.has(subject)) loadedLessons.set(subject, readLessonShard(subject));
    const canonical = lessons.get(id)?.summary;
    const learner = loadedLessons.get(subject).lessons?.[id]?.summary;
    check(`written lesson shard summary ${subject}/${id}`, typeof canonical === 'string' && learner === canonical);
  }
  return {
    observe(subject, shardQuizzes) {
      if (!Array.isArray(shardQuizzes)) throw Error(`Invalid learner quiz shard: ${subject}`);
      for (const quiz of shardQuizzes) {
        if (!Array.isArray(quiz.questions)) throw Error(`Invalid quiz records in learner shard: ${subject}/${quiz.id}`);
        const rows = quiz.questions.filter(written);
        const target = expected.get(quiz.id);
        if (!rows.length && !target) continue;
        const actualRoute = !!target && ownSubject(target.quiz) === subject && ownSubject(quiz) === subject && quiz.lessonId === target.quiz.lessonId;
        check(`written quiz shard route ${subject}/${quiz.id}`, actualRoute && !matched.has(quiz.id));
        if (!actualRoute) continue;
        matched.add(quiz.id);
        const seen = new Set();
        for (const row of rows) {
          const original = target.rows.get(row.id);
          const key = `${subject}/${quiz.id}/${row.id}`;
          check(`written question shard identity ${key}`, !!original && !seen.has(row.id));
          seen.add(row.id);
          if (!original) continue;
          for (const field of ['type','body','modelAnswer','explain']) check(`written question shard parity ${key}/${field}`, original[field] === row[field]);
        }
        for (const id of target.rows.keys()) check(`written question shard present ${subject}/${quiz.id}/${id}`, seen.has(id));
      }
    },
    finish() {
      for (const id of expected.keys()) check(`written quiz learner shard present ${id}`, matched.has(id));
    },
  };
}
