// تحميل محتوى المنصة (بيانات JSON) مع تخزين مؤقت بالذاكرة
const cache = {};
async function load(name) {
  if (cache[name]) return cache[name];
  const res = await fetch(`data/${name}.json`);
  if (!res.ok) throw new Error(`تعذر تحميل data/${name}.json`);
  cache[name] = await res.json();
  return cache[name];
}
export const getCurriculum = () => load('curriculum');
export const getResources  = () => load('resources');
export const getQuizzes    = () => load('quizzes');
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
