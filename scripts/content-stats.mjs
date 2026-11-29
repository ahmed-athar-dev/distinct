// إحصاء صادق لاكتمال المحتوى من data/*.json (قراءة فقط). الاستخدام: node scripts/content-stats.mjs [--json]
import fs from 'node:fs';
const rd = f => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const cur = rd('curriculum.json'), qz = rd('quizzes.json').quizzes, vids = rd('videos.json');
const vlist = [];
for (const st of vids.stages || []) for (const sb of st.subjects || []) for (const u of sb.units || []) for (const v of u.videos || []) vlist.push(v);
const quizByLesson = new Map(), quizBySubj = new Map(), quizByTopic = new Map();
for (const z of qz) { if (z.lessonId) quizByLesson.set(z.lessonId, (quizByLesson.get(z.lessonId) || 0) + z.questions.length); if (z.topicId) quizByTopic.set(z.topicId, 1); if (z.subjectId) quizBySubj.set(z.subjectId, 1); }
const vidLessons = new Set(vlist.flatMap(v => v.lessons || []));
const rows = [];
for (const st of cur.stages) for (const tr of st.tracks || []) for (const s of tr.subjects || []) {
  let lessons = 0, withQuiz = 0, withVideo = 0, summ = 0, qs = 0;
  for (const t of s.topics || []) for (const l of t.lessons || []) {
    lessons++; if (quizByLesson.has(l.id)) { withQuiz++; qs += quizByLesson.get(l.id); }
    if (vidLessons.has(l.id)) withVideo++; if ((l.summary || '').length >= 40) summ++;
  }
  rows.push({ stage: st.name, track: tr.name, subject: s.name, topics: (s.topics || []).length, lessons, summaries: summ, lessonQuizzes: withQuiz, lessonQuizQuestions: qs, subjectLevelQuiz: quizBySubj.has(s.id), lessonsWithVideo: withVideo });
}
const tot = rows.reduce((a, r) => (a.lessons += r.lessons, a.summaries += r.summaries, a.q += r.lessonQuizzes, a.v += r.lessonsWithVideo, a), { lessons: 0, summaries: 0, q: 0, v: 0 });
if (process.argv.includes('--json')) console.log(JSON.stringify({ rows, tot, quizzesTotal: qz.length, videosTotal: vlist.length }, null, 1));
else { console.table(rows); console.log(tot, 'quizzes:', qz.length, 'videos:', vlist.length); }
