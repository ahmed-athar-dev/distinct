// خطة حتى الامتحان: توزّع الدروس غير المكتملة على الأيام المتبقية. منطق خالص.
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = s => new Date(s + 'T12:00:00');
export function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 864e5); }
// lessons: [{id,title,minutes?}] بالترتيب؛ done: كائن حالة الدروس؛ يترك آخر يوم قبل الامتحان للمراجعة
export function planUntilExam({ lessons, done = {}, examDate, today, maxPerDay = 3, examTitle = '' }) {
  const todo = lessons.filter(l => !(done[l.id] && done[l.id].status === 'completed'));
  const left = daysBetween(today, examDate);
  if (left < 1) return { sessions: [], overflow: todo.length, days: 0, todo: todo.length, reason: 'past' };
  const days = Math.max(1, left - 1);
  const sessions = [];
  let i = 0, placed = 0;
  const perDay = Math.min(maxPerDay, Math.max(1, Math.ceil(todo.length / days)));
  for (let k = 1; k <= days && i < todo.length; k++) {
    const d = parse(today); d.setDate(d.getDate() + k);
    for (let j = 0; j < perDay && i < todo.length; j++, i++) {
      const l = todo[i];
      sessions.push({ title: `درس «${l.title}»`, lessonId: l.id, forDate: fmt(d), weekday: (d.getDay() + 1) % 7, mins: l.minutes || 30, done: false });
      placed++;
    }
  }
  if (left >= 2) {
    const d = parse(examDate); d.setDate(d.getDate() - 1);
    sessions.push({ title: `مراجعة أخيرة${examTitle ? ' قبل ' + examTitle : ''}`, forDate: fmt(d), weekday: (d.getDay() + 1) % 7, mins: 45, done: false });
  }
  return { sessions, overflow: todo.length - placed, days, todo: todo.length };
}
