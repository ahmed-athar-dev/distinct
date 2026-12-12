// البحث الذكي الموحد: مواد، دروس، فيديوهات، اختبارات، مصادر — نتائج حقيقية فقط
// تطبيع عربي + مطابقة رموز متساهلة مع الأخطاء الإملائية الشائعة
import { isCurrentEditionQuiz, previousTawjihiLabel } from './tawjihi-edition.js';
import { isEgLegacyQuiz } from './eg-legacy.js';
import { getCurriculum, getResources, getQuizzes, getVideos, getExams, allVideos, videoUrl } from './data.js';
import { rowsFrom, termName } from './exams.js';
import { emptyState } from './ui.js';

// تطبيع: إزالة التشكيل والتطويل، توحيد الألف والهمزات والتاء المربوطة والياء
export function norm(s) {
  return (s || '')
    .replace(/[\u2060\u2066\u2069]/g, '')
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ئ/g, 'ي')
    .replace(/ؤ/g, 'و')
    .toLowerCase();
}

function lev(a, b, max = 1) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const c = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur[j] = c; if (c < rowMin) rowMin = c;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev[j] = cur[j];
  }
  return prev[b.length];
}

// كل رمز من الاستعلام يجب أن يطابق نصًا: ضمني (يغطي أل التعريف)، أو خطأ واحد للرموز الطويلة
function tokenMatch(fieldTokens, queryTokens) {
  const strip = t => (t.length > 3 && t.startsWith('ال')) ? t.slice(2) : t;
  return queryTokens.every(qt => {
    const qs = strip(qt);
    return fieldTokens.some(ft => {
      if (ft.includes(qt) || (qs.length >= 2 && ft.includes(qs))) return true;
      const fs = strip(ft);
      if (fs.includes(qt) || (qs.length >= 2 && fs.includes(qs))) return true;
      return qs.length >= 4 && fs.length >= 4 && lev(qs, fs, 1) <= 1;
    });
  });
}

async function corpus() {
  const [cur, res, qz, vid, exd] = await Promise.all([getCurriculum(), getResources(), getQuizzes(), getVideos(), getExams().catch(() => null)]);
  const items = [];
  for (const stage of cur.stages)
    for (const track of stage.tracks)
      for (const sub of track.subjects) {
        if (sub.sharedAlias) continue;
        items.push({ type: 'subject', title: sub.name, sub: stage.name, href: `subject.html?subject=${sub.id}`, hay: norm(`${sub.name} ${stage.name}`) });
        if (!sub.sharedAlias) for (const tp of sub.topics || [])
          for (const les of tp.lessons || [])
            items.push({ type: 'lesson', title: les.title, sub: `${sub.name} · ${tp.name}`, href: `lesson.html?lesson=${les.id}`, hay: norm(`${les.title} ${les.summary || ''} ${tp.name} ${sub.name}`) });
      }
  for (const q of qz.quizzes || []) {
    if (isEgLegacyQuiz(q)) continue;
    items.push({ type: 'quiz', title: q.title, sub: isCurrentEditionQuiz(q) ? 'اختبار' : previousTawjihiLabel, href: `quiz.html?quiz=${q.id}`, hay: norm(q.title) });
  }
  for (const x of allVideos(vid))
    items.push({ type: 'video', title: x.video.title, sub: `${x.video.channel} · ${x.video.kind}`, href: videoUrl(x.video), hay: norm(`${x.video.title} ${x.video.channel}`) });
  for (const r of rowsFrom(cur, exd))
    items.push({ type: 'exam', title: r.exam.title, sub: `${r.subjectName} · ${r.stageName} · ${r.exam.year || ''} · ${termName(r.exam.term)}`, href: `exams.html?subject=${r.subjectId}`, hay: norm(`${r.exam.title} ${r.subjectName} ${r.stageName} ${r.exam.year || ''} امتحان امتحانات سابقه ${termName(r.exam.term)}`) });
  for (const r of (res.resources || []))
    items.push({ type: 'resource', title: r.title, sub: r.org, href: r.url, external: true, hay: norm(`${r.title} ${r.description} ${r.org}`) });
  return items;
}

export async function runSearch(q) {
  const qt = norm(q).split(/\s+/).filter(Boolean);
  const out = { lessons: [], subjects: [], quizzes: [], videos: [], resources: [], exams: [] };
  if (!qt.length) return out;
  for (const it of await corpus()) {
    if (!tokenMatch(it.hay.split(/\s+/), qt)) continue;
    if (it.type === 'lesson') out.lessons.push(it);
    else if (it.type === 'subject') out.subjects.push(it);
    else if (it.type === 'quiz') out.quizzes.push(it);
    else if (it.type === 'video') out.videos.push(it);
    else if (it.type === 'exam') out.exams.push(it);
    else out.resources.push(it);
  }
  return out;
}

// اقتراحات أثناء الكتابة — أفضل النتائج من كل الأنواع
export async function suggest(q, limit = 7) {
  const r = await runSearch(q);
  const seq = [
    ...r.subjects.slice(0, 2), ...r.lessons.slice(0, 3), ...r.videos.slice(0, 3), ...r.quizzes.slice(0, 2), ...r.exams.slice(0, 2),
  ];
  return seq.slice(0, limit);
}

const TYPE_META = {
  subject: ['مادة', 'info'], lesson: ['درس', ''], quiz: ['اختبار', 'warn'], video: ['فيديو', 'teal'], resource: ['مصدر', 'ok'], exam: ['امتحان', 'warn'],
};

const row = (it) => {
  const [label, cls] = TYPE_META[it.type];
  return `<a class="card hover row" href="${it.href}" ${it.external ? 'target="_blank" rel="noopener"' : ''}><span class="chip ${cls}">${label}</span><strong>${it.title}</strong><span class="muted small">${it.sub}</span></a>`;
};

export const SEARCH_FILTERS = [
  ['all', 'الكل'], ['lessons', 'دروس'], ['videos', 'فيديوهات'], ['quizzes', 'اختبارات'], ['exams', 'امتحانات'], ['subjects', 'مواد'], ['resources', 'مصادر'],
];

export async function renderResults(q, filter = 'all') {
  const r = await runSearch(q);
  const groups = [['lessons', r.lessons], ['videos', r.videos], ['quizzes', r.quizzes], ['exams', r.exams], ['subjects', r.subjects], ['resources', r.resources]];
  const shown = groups.filter(([k, arr]) => (filter === 'all' || filter === k) && arr.length);
  const total = groups.reduce((n, [, a]) => n + a.length, 0);
  if (!total) return emptyState('search-x', `لا نتائج عن «${q}»`, 'جرّب كلمة أخرى، أو تحقق من الإملاء — البحث يتساهل مع الأخطاء الشائعة.');
  if (!shown.length) return emptyState('search-x', `لا نتائج في هذا التصنيف عن «${q}»`, 'جرّب تصنيفًا آخر من المرشحات.');
  return `<div class="stack" style="margin-bottom:16px">` + shown.map(([, arr]) => arr.map(row).join('')).join('') + '</div>';
}
