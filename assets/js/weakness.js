// نقاط الضعف: منطق خالص. topics: [{id,name,subjectId,subjectName,lessonIds}]، mastery من store.getMastery()
export function weakTopics(mastery, topics, completed = {}, limit = 6) {
  const byId = new Map(topics.map(t => [t.id, t]));
  const rows = [];
  for (const [id, m] of Object.entries(mastery || {})) {
    if (m.status !== 'review' && m.status !== 'current') continue;
    const t = byId.get(id); if (!t) continue;
    const ids = t.lessonIds || [];
    const lessonId = ids.find(l => !(completed[l] && completed[l].status === 'completed')) || ids[0] || '';
    rows.push({ topic: t, pct: m.pct, attempts: m.attempts, status: m.status, lessonId });
  }
  rows.sort((a, b) => (a.status === b.status ? a.pct - b.pct : a.status === 'review' ? -1 : 1));
  return rows.slice(0, limit);
}
