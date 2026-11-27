// البحث الموحد: مواد، دروس، مصادر — نتائج حقيقية فقط
import { getCurriculum, getResources, allLessons } from './data.js';
import { emptyState } from './ui.js';

export async function runSearch(q) {
  const cur = await getCurriculum();
  const res = await getResources();
  const needle = q.trim();
  const out = { lessons: [], subjects: [], resources: [] };

  for (const stage of cur.stages)
    for (const track of stage.tracks)
      for (const sub of track.subjects) {
        if (sub.name.includes(needle)) out.subjects.push({ stage, sub });
        for (const tp of sub.topics || [])
          for (const les of tp.lessons || [])
            if (les.title.includes(needle) || (les.summary || '').includes(needle) || tp.name.includes(needle))
              out.lessons.push({ stage, sub, topic: tp, lesson: les });
      }
  for (const r of res.resources)
    if (r.title.includes(needle) || r.description.includes(needle) || r.org.includes(needle))
      out.resources.push(r);
  return out;
}

export async function renderResults(q) {
  const r = await runSearch(q);
  const total = r.lessons.length + r.subjects.length + r.resources.length;
  if (!total) return emptyState('search-x', `لا نتائج عن «${q}»`, 'جرّب كلمة أخرى مثل: تفاضل، فيزياء، بايثون.');
  const esc = s => s; // المحتوى داخلي موثوق
  let html = `<div class="stack" style="margin-bottom:16px">`;
  for (const x of r.subjects)
    html += `<a class="card hover row" href="subject.html?subject=${x.sub.id}"><span class="chip info">مادة</span><strong>${x.sub.name}</strong><span class="muted small">${x.stage.name}</span></a>`;
  for (const x of r.lessons)
    html += `<a class="card hover row" href="lesson.html?lesson=${x.lesson.id}"><span class="chip">درس</span><strong>${x.lesson.title}</strong><span class="muted small">${x.sub.name} · ${x.topic.name}</span></a>`;
  for (const x of r.resources)
    html += `<a class="card hover row" href="${x.url}" target="_blank" rel="noopener"><span class="chip ok">مصدر</span><strong>${x.title}</strong><span class="muted small">${x.org}</span></a>`;
  return html + '</div>';
}
