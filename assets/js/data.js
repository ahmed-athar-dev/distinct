// تحميل محتوى المنصة (بيانات JSON) مع تخزين مؤقت بالذاكرة
const cache = {};
async function load(name) {
  if (cache[name]) return cache[name];
  const res = await fetch(`data/${name}.json`);
  if (!res.ok) throw new Error(`تعذر تحميل data/${name}.json`);
  cache[name] = await res.json();
  return cache[name];
}
// البيانات خفيفة افتراضيًا (هيكل + عناوين) لتخفيف التحميل على الهاتف؛ المتن الكامل يُجلب عند الطلب.
export const getCurriculum = () => load('curriculum.lite');
export const getCurriculumFull = () => load('curriculum');
export const getLessonBodies = subjectId => load('lessons/' + subjectId);
export const getSubjectQuizzes = subjectId => load('quizzes/' + subjectId);
// يُرجع الدرس كاملًا (ملخص ونقاط ومصطلحات وأمثلة) بدمجه في كائن الدرس الخفيف
export async function hydrateLesson(subjectId, lesson) {
  try { const b = (await getLessonBodies(subjectId)).lessons[lesson.id]; if (b) Object.assign(lesson, b); } catch (e) { throw e; }
  return lesson;
}
export const getResources  = () => load('resources');
export const getQuizzes    = () => load('quizzes.lite'); // أسئلة مختصرة: id والصعوبة والنوع فقط
export const getQuizzesFull = () => load('quizzes');
export const getTeachers   = () => load('teachers');
export const getVideos     = () => load('videos');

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
        for (const topic of sub.topics || [])
          for (const les of topic.lessons || [])
            out.push({ stage, track, subject: sub, topic, lesson: les });
  return out;
}
