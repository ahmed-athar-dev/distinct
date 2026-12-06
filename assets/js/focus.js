// جلسات التركيز (بومودورو): تخزين محلي لدقائق التركيز اليومية. منطق خالص + تخزين اختياري.
export const KEY = 'distinct.focus';
const pad = n => String(n).padStart(2, '0');
export const dayKey = d => { d = new Date(d); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export function addMinutes(data, minutes, now = new Date()) {
  const k = dayKey(now), out = { ...(data || {}) };
  out[k] = (out[k] || 0) + Math.max(0, Math.round(minutes));
  const keys = Object.keys(out).sort(); while (keys.length > 120) delete out[keys.shift()];
  return out;
}
export function totals(data, now = new Date()) {
  const today = (data || {})[dayKey(now)] || 0; let week = 0;
  for (let i = 0; i < 7; i++) { const d = new Date(now); d.setDate(d.getDate() - i); week += (data || {})[dayKey(d)] || 0; }
  return { today, week };
}
export const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
export const save = d => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} };
export const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)} س ${m % 60} د` : `${m} د`;
// مؤقت يعتمد على الوقت المطلق: لا يتأخر إن نام التبويب
export function remaining(endAt, now = Date.now()) { return Math.max(0, Math.ceil((endAt - now) / 1000)); }
