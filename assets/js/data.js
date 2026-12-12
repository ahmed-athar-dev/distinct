import { isPreviousTawjihiLesson } from './tawjihi-edition.js';
import { isEgLegacyLesson } from './eg-legacy.js';

// مادة تعيد استخدام وحدات مادة أخرى بالإشارة (reuseTopicsOf) بلا نسخ: تشير إلى كائنات الوحدات نفسها.
function shareReusedTopics(cur) {
  const subs = cur.stages.flatMap(st => st.tracks).flatMap(t => t.subjects);
  // sharedSubjects: مسار يعرض مواد يملكها مسار آخر بالمعرّف دون تكرار. تُضاف نسخة إشارة (sharedAlias) بنفس المعرّف وتشترك في الوحدات نفسها؛ لا تُعدّ في الإحصاء والبحث.
  for (const st of cur.stages) for (const tr of st.tracks) if (Array.isArray(tr.sharedSubjects) && !tr.__shared) {
    tr.__shared = true;
    for (const id of tr.sharedSubjects) {
      const src = subs.find(x => x.id === id && !x.sharedAlias);
      if (src && !tr.subjects.some(x => x.id === id)) tr.subjects.push({ ...src, sharedAlias: true, reuseTopicsOf: id });
    }
  }
  for (const s of cur.stages.flatMap(st => st.tracks).flatMap(t => t.subjects)) if (s.reuseTopicsOf) { const src = subs.find(x => x.id === s.reuseTopicsOf); if (src) { if (!s.__ownTopics) s.__ownTopics = s.topics; s.topics = src.topics; } }
}
// تحميل محتوى المنصة (بيانات JSON) مع تخزين مؤقت بالذاكرة
const cache = {};
// الدولة: ps (الافتراضي، فلسطين) أو eg (مصر). لكل دولة ملفات بيانات منفصلة؛ فلسطين في data/ كما هي، ومصر في data/eg/.
export const COUNTRY_KEY = 'nabiq.country';
export function getCountry() {
  try { const v = localStorage.getItem(COUNTRY_KEY); return v === 'eg' || v === 'jo' ? v : 'ps'; } catch { return 'ps'; }
}
export function setCountry(c) {
  try { localStorage.setItem(COUNTRY_KEY, c === 'eg' || c === 'jo' ? c : 'ps'); } catch {}
}
const dataPath = name => (getCountry() !== 'ps' && name !== 'teachers') ? `data/${getCountry()}/${name}.json` : `data/${name}.json`;
// شريط تحميل ظاهر مع رسالة عند بطء الاتصال، وإعادة محاولة لكل طلب (اتصال ضعيف)
let pending = 0, slowTimer = null;
function bar(on) {
  if (typeof document === 'undefined') return;
  let el = document.getElementById('dl-bar');
  if (on) {
    if (!el) {
      el = document.createElement('div'); el.id = 'dl-bar';
      el.style.cssText = 'position:fixed;top:0;inset-inline:0;z-index:9998;height:3px;background:linear-gradient(90deg,#6366f1,#22d3ee);animation:dlbar 1.4s ease-in-out infinite';
      el.innerHTML = '<style>@keyframes dlbar{0%{opacity:.35}50%{opacity:1}100%{opacity:.35}}</style><div id="dl-msg" style="display:none;position:fixed;top:8px;inset-inline:12px;margin-top:64px;background:#1e1b4b;color:#fff;border-radius:12px;padding:8px 12px;text-align:center;font-size:14px">جارٍ تحميل المحتوى… الاتصال بطيء، انتظر قليلًا</div>';
      document.body.appendChild(el);
    }
    clearTimeout(slowTimer);
    slowTimer = setTimeout(() => { const m = document.getElementById('dl-msg'); if (m) m.style.display = 'block'; }, 3500);
  } else if (el) { clearTimeout(slowTimer); el.remove(); }
}
async function fetchRetry(url, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
      last = new Error(`HTTP ${res.status}`);
      if (res.status === 404) break;
    } catch (e) { last = e; }
    await new Promise(r => setTimeout(r, 800 * (i + 1)));
  }
  throw last || new Error('fetch failed');
}
const inflight = {};
function load(name0) {
  const path = dataPath(name0), name = path; // مفتاح الكاش هو المسار الكامل فلا تختلط الدولتان
  if (cache[name]) return Promise.resolve(cache[name]);
  if (inflight[name]) return inflight[name];
  pending++; window.__dlPending = pending; bar(true);
  inflight[name] = (async () => {
    try {
      const res = await fetchRetry(path);
      cache[name] = await res.json();
      if (name0 === 'curriculum.lite' || name0 === 'curriculum') shareReusedTopics(cache[name]);
      return cache[name];
    } catch (e) { throw new Error(`تعذر تحميل ${path}`); }
    finally { delete inflight[name]; if (--pending <= 0) { pending = 0; bar(false); setTimeout(() => window.__loadFonts && window.__loadFonts(), 200); } window.__dlPending = pending; }
  })();
  return inflight[name];
}
// دروس عليها hidden:true (إصدار قديم) تبقى في البيانات والتقدم محفوظ، لكنها لا تظهر في القوائم
function dropHidden(c) {
  for (const st of c.stages || []) for (const tr of st.tracks || []) { tr.subjects = (tr.subjects || []).filter(sb => !sb.hidden); for (const sb of tr.subjects) {
    if (!sb.topics) continue;
    sb.topics = sb.topics.filter(tp => {
      if (!tp.lessons?.some(l => l.hidden)) return true;
      tp.lessons = tp.lessons.filter(l => !l.hidden);
      return tp.lessons.length > 0;
    });
  } }
  return c;
}
let previousTawjihiEntries = [];
let egLegacyEntries = [];
export const getCurriculum = () => load('curriculum.lite').then(c => {
  const seen = new Set(egLegacyEntries.map(e => e.lesson.id));
  for (const stage of c.stages || []) for (const track of stage.tracks || []) for (const subject of track.subjects || [])
    for (const topic of subject.topics || []) for (const lesson of topic.lessons || [])
      if (isEgLegacyLesson(lesson.id) && !seen.has(lesson.id)) { seen.add(lesson.id); egLegacyEntries.push({ stage, track, subject, topic, lesson }); }
  dropHidden(c);
  if (getCountry() !== 'ps') return c;
  previousTawjihiEntries = [];
  const stages = c.stages.map(stage => ({ ...stage, tracks: stage.tracks.map(track => ({ ...track,
    subjects: track.subjects.map(subject => {
      if (subject.id !== 'subj-islamic-twj' && subject.id !== 'subj-islamic-lit') return subject;
      for (const topic of (subject.__ownTopics || subject.topics || []))
        for (const lesson of topic.lessons || []) if (isPreviousTawjihiLesson(lesson.id))
          previousTawjihiEntries.push({ stage, track, subject, topic, lesson });
      return { ...subject, topics: (subject.topics || []).map(topic => ({ ...topic, lessons: (topic.lessons || []).filter(l => !isPreviousTawjihiLesson(l.id)) })).filter(topic => topic.lessons.length) };
    })
  })) }));
  return { ...c, stages };
});
export const getPreviousTawjihiLessons = async subjectId => {
  if (!previousTawjihiEntries.length) await getCurriculum();
  return [...new Map(previousTawjihiEntries.filter(e => e.subject.id === subjectId).map(e => [e.lesson.id, e])).values()];
};
export const findPreviousTawjihiLesson = async id => {
  if (getCountry() !== 'ps' || !isPreviousTawjihiLesson(id)) return null;
  if (!previousTawjihiEntries.length) await getCurriculum();
  return previousTawjihiEntries.find(e => e.lesson.id === id) || null;
};
export const findEgLegacyLesson = async id => {
  if (getCountry() !== 'eg' || !isEgLegacyLesson(id)) return null;
  if (!egLegacyEntries.length) await getCurriculum();
  return egLegacyEntries.find(e => e.lesson.id === id) || null;

};
export const getCurriculumFull = () => load('curriculum');
export const getLessonBodies = subjectId => load('lessons/' + subjectId);
export const getSubjectQuizzes = subjectId => load('quizzes/' + subjectId);
// يُرجع الدرس كاملًا (ملخص ونقاط ومصطلحات وأمثلة) بدمجه في كائن الدرس الخفيف
export async function hydrateLesson(subjectId, lesson) {
  try { const b = (await getLessonBodies(subjectId)).lessons[lesson.id]; if (b) Object.assign(lesson, b); } catch (e) { throw e; }
  return lesson;
}
export const getResources  = () => load('resources');
export const getQuizzesIndex = () => load('quizzes.index').catch(() =>
  getQuizzes().then(qz => ({ total: qz.quizzes.length, quizzes: qz.quizzes.slice(0, 12).map(q => ({ id: q.id, title: q.title, subjectId: q.subjectId, n: (q.questions || []).length })) }))); // فهرس الاختبارات فقط: id والعنوان والمادة والعدد — للصفحة الرئيسية
export const getQuizzes    = () => load('quizzes.lite'); // أسئلة مختصرة: id والصعوبة والنوع فقط
export const getQuizzesFull = () => load('quizzes');
export const getTeachers   = () => load('teachers');
export const getVideos     = () => load('videos');
export const getExams      = () => load('exams');

// مساعدات مكتبة الفيديو
export function allVideos(vid) {
  const out = [];
  for (const stage of vid.stages || [])
    for (const sub of stage.subjects || [])
      for (const unit of sub.units || [])
        for (const v of unit.videos || [])
          out.push({ stage, subject: sub, unit, video: v });
  return out;
}
export function findVideo(vid, videoId) {
  return allVideos(vid).find(x => x.video.id === videoId) || null;
}
export function videosForLesson(vid, lessonId) {
  return allVideos(vid).filter(x => (x.video.lessons || []).includes(lessonId));
}
export function videoUrl(v) { return 'video.html?v=' + encodeURIComponent(v.id); }
export function ytWatchUrl(v) { return 'https://www.youtube.com/watch?v=' + v.yt; }

// مساعدات بحث في الهيكل
export function findSubject(cur, subjectId) {
  for (const stage of cur.stages)
    for (const track of stage.tracks)
      for (const sub of track.subjects)
        if (sub.id === subjectId) return { stage, track, subject: sub };
  return null;
}
export function findLesson(cur, lessonId) {
  for (const stage of cur.stages)
    for (const track of stage.tracks)
      for (const sub of track.subjects)
        for (const topic of sub.topics || [])
          for (const les of topic.lessons || [])
            if (les.id === lessonId) return { stage, track, subject: sub, topic, lesson: les };
  return null;
}
export function allLessons(cur) {
  const out = [];
  for (const stage of cur.stages)
    for (const track of stage.tracks)
      for (const sub of track.subjects)
        if (!sub.reuseTopicsOf) // المادة المعاد استخدامها لا تُعدّ مرة ثانية
        for (const topic of sub.topics || [])
          for (const les of topic.lessons || [])
            out.push({ stage, track, subject: sub, topic, lesson: les });
  return out;
}
