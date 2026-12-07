// تحدي اليوم (منطق خالص): اختيار ثابت لكل يوم، سلسلة أيام متتالية ونقاط. كل شيء على جهاز الطالب.
export const DAILY_SIZE = 5;
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let s = seed || 1; return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296; }
// يختار n عنصرًا بترتيب ثابت لنفس المفتاح (نفس اليوم والمادة = نفس الأسئلة)
export function seededPick(arr, key, n) {
  const a = arr.slice(), r = rng(hash(key));
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
export function pickSubject(subjectIds, day, country = 'ps') {
  const ids = [...subjectIds].sort(); if (!ids.length) return null;
  return ids[hash(day + '|' + country) % ids.length];
}
const prevDay = k => { const [y, m, d] = k.split('-').map(Number); const t = new Date(y, m - 1, d - 1); return dateKey(t); };
// days: { 'YYYY-MM-DD': { score, total } }. السلسلة تستمر إن أُنجز اليوم أو أمس.
export function streak(days, today) {
  let k = days[today] ? today : prevDay(today), n = 0;
  while (days[k]) { n++; k = prevDay(k); }
  return n;
}
export const pointsFor = (score, total, st) => score * 10 + (score === total && total > 0 ? 20 : 0) + Math.min(st, 7) * 5;
export function complete(state, today, score, total) {
  const s = { days: { ...(state?.days || {}) }, points: state?.points || 0 };
  if (s.days[today]) return { state: s, gained: 0, already: true };
  s.days[today] = { score, total };
  const gained = pointsFor(score, total, streak(s.days, today));
  s.points += gained;
  return { state: s, gained, already: false };
}
