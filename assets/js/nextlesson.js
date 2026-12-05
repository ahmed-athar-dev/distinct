// ميزة «الدرس التالي»: الترتيب هو ترتيب المنهاج داخل المادة نفسها (موضوع بعد موضوع). منطق خالص بلا واجهة.
// يعيد { prev, next, nextTopicChanged, position, total, subject } أو null إن لم يوجد الدرس.
export function lessonNeighbors(cur, lessonId) {
  for (const stage of cur.stages || []) for (const track of stage.tracks || []) for (const subject of track.subjects || []) {
    if (subject.sharedAlias) continue;
    const flat = [];
    for (const topic of subject.topics || []) for (const lesson of topic.lessons || []) if (!lesson.hidden) flat.push({ lesson, topic });
    const i = flat.findIndex(x => x.lesson.id === lessonId);
    if (i < 0) continue;
    const prev = i > 0 ? flat[i - 1] : null, next = i < flat.length - 1 ? flat[i + 1] : null;
    return { subject, prev, next, nextTopicChanged: !!next && next.topic.id !== flat[i].topic.id, position: i + 1, total: flat.length };
  }
  return null;
}
