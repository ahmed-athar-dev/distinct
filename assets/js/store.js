// طبقة البيانات القابلة للتبديل — LocalAdapter (الإصدار 1)
// عند الانتقال إلى Supabase: نفّذ نفس الدوال بمحول جديد واستبدل السطر الأخير فقط.
import { LS } from './config.js';
import { pushSilently } from './api.js';

function read(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
}
function write(key, val) { localStorage.setItem(key, JSON.stringify(val)); }

export const store = {
  // الملف التعليمي
  getProfile() { return read(LS.profile, null); },
  saveProfile(p) {
    write(LS.profile, { ...p, updatedAt: new Date().toISOString() });
    pushSilently({ profile: read(LS.profile, null) });
  },

  // نتائج الاختبارات: {id, quizId, lessonId, topicId, subjectId, score, total, at, answers:[{qId, correct}]}
  getResults() { return read(LS.results, []); },
  addResult(r) {
    const all = read(LS.results, []);
    all.push({ ...r, id: 'att-' + Date.now() + '-' + all.length, attemptId: r.attemptId || null, at: new Date().toISOString() });
    write(LS.results, all);
    const saved = all[all.length - 1];
    if (saved.quizId && Number.isInteger(saved.score) && Number.isInteger(saved.total))
      pushSilently({ result: { ...saved, quiz_id: saved.quizId } });
    return saved;
  },

  // عدّ المحاولات الفعلية: سجلات المحاولة الواحدة (attemptId مشترك) تُعدّ محاولة واحدة؛
  // السجلات القديمة بلا attemptId تُعدّ كلٌّ على حدة (لا دمج بالتخمين).
  countAttempts(results) {
    const seen = new Set();
    let n = 0;
    for (const r of results) {
      if (r.attemptId) { if (!seen.has(r.attemptId)) { seen.add(r.attemptId); n++; } }
      else n++;
    }
    return n;
  },

  // تقدّم اختبار غير مكتمل — مفتاح مستقل لكل اختبار
  saveQuizProgress(quizId, state) { write(LS.quizProgress + quizId, { ...state, at: new Date().toISOString() }); },
  getQuizProgress(quizId) { return read(LS.quizProgress + quizId, null); },
  clearQuizProgress(quizId) { try { localStorage.removeItem(LS.quizProgress + quizId); } catch {} },

  // إتقان الموضوعات المحسوب من النتائج: {topicId: {pct, attempts, lastAt}}
  getMastery() {
    const byTopic = {};
    for (const r of this.getResults()) {
      if (!r.topicId) continue;
      const t = byTopic[r.topicId] ||= { correct: 0, total: 0, attempts: 0, lastAt: null };
      t.correct += r.score; t.total += r.total; t.attempts += 1; t.lastAt = r.at;
    }
    const out = {};
    for (const [topicId, t] of Object.entries(byTopic)) {
      const pct = t.total ? Math.round((t.correct / t.total) * 100) : 0;
      out[topicId] = {
        pct, attempts: t.attempts, lastAt: t.lastAt,
        // لا حكم بلا بيانات كافية: محاولتان على الأقل لتصنيف «متقن»
        status: t.attempts >= 2 && pct >= 80 ? 'mastered'
              : t.attempts >= 1 && pct < 60 ? 'review'
              : t.attempts >= 1 ? 'current' : 'locked',
        confidence: t.attempts >= 3 ? 'عالية' : t.attempts === 2 ? 'متوسطة' : 'منخفضة — نتائج قليلة',
      };
    }
    return out;
  },

  // المنظم
  getPlanner() { return read(LS.planner, { sessions: [], exams: [], goals: [] }); },
  savePlanner(p) { write(LS.planner, { ...p, updatedAt: new Date().toISOString() }); pushSilently({ plan: read(LS.planner, null) }); },

  // بلاغات الروابط المعطلة (تبقى على الجهاز حتى توفر لوحة الإدارة)
  getReports() { return read(LS.reports, []); },
  addReport(rep) {
    const all = read(LS.reports, []);
    all.push({ ...rep, at: new Date().toISOString(), status: 'مسجّل للمراجعة' });
    write(LS.reports, all);
    if (rep.resourceId) pushSilently({ report: { resource_id: rep.resourceId, reason: rep.reason || rep.title } });
  },

  // المفضلة (دروس/مصادر)
  // سجل التعلم: أحداث مشاهدة/اختبار/فيديو بترتيب زمني — يغذي «آخر نشاط» و«سجل التعلم» في اللوحة
  getActivity() { return read(LS.activity, []); },
  logActivity(a) {
    const all = read(LS.activity, []);
    all.push({ ...a, at: new Date().toISOString() });
    write(LS.activity, all.slice(-300));
  },

  getFavs() { return read(LS.favs, []); },
  toggleFav(item) {
    let all = read(LS.favs, []);
    const i = all.findIndex(f => f.id === item.id && f.kind === item.kind);
    if (i >= 0) all.splice(i, 1); else all.push({ ...item, at: new Date().toISOString() });
    write(LS.favs, all);
    return i < 0;
  },

  resetAll() { Object.values(LS).forEach(k => localStorage.removeItem(k)); },
};
