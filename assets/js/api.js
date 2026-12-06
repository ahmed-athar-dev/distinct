// طبقة الربط بخادم Distinct (Cloudflare Worker + D1)
// عندما لا يكون الخادم مضبوطًا (API_BASE فارغ) يعمل التطبيق كاملًا محليًا دون أي اتصال.
// لا مفاتيح ولا أسرار هنا — التوكن يصدره الخادم بعد تسجيل/دخول ناجح فقط.
import { LS } from './config.js';

const TOKEN_KEY = 'nabiq.token';
const USER_KEY = 'nabiq.user';

export const api = {
  base() { return (LS.apiBase || '').replace(/\/$/, ''); },
  configured() { return !!this.base(); },
  token() { return localStorage.getItem(TOKEN_KEY); },
  user() { try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; } },
  loggedIn() { return !!this.token() && this.configured(); },

  setAuth(token, user) {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  },
  clearAuth() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  },

  // مفتاح بوابة الاختبار: يُدخل يدويًا لكل جلسة ولا يُحفظ إلا في sessionStorage — لا يدخل أي ملف منشور
  gateKey() { try { return sessionStorage.getItem('distinct.gate') || ''; } catch { return ''; } },
  setGateKey(k) { try { k ? sessionStorage.setItem('distinct.gate', k) : sessionStorage.removeItem('distinct.gate'); } catch {} },

  async req(method, path, body) {
    const headers = { 'content-type': 'application/json' };
    if (this.token()) headers.authorization = 'Bearer ' + this.token();
    if (this.gateKey()) headers['x-access-key'] = this.gateKey();
    let res;
    try {
      res = await fetch(this.base() + path, {
        method, headers, body: body != null ? JSON.stringify(body) : undefined,
      });
    } catch {
      return { status: 0, data: { error: 'تعذر الاتصال بالخادم' } };
    }
    let data = null;
    try { data = await res.json(); } catch { /* جسم فارغ */ }
    if (res.status === 401 && this.token() && path !== '/api/auth/login') this.clearAuth();
    return { status: res.status, data };
  },

  // حسابات
  register(email, password, name, phone) { return this.req('POST', '/api/auth/register', phone ? { email, password, name, phone } : { email, password, name }); },
  login(email, password) { return this.req('POST', '/api/auth/login', { email, password }); },
  async logout() {
    if (this.token()) await this.req('POST', '/api/auth/logout');
    this.clearAuth();
  },
  me() { return this.req('GET', '/api/me'); },
  setPhone(phone) { return this.req('POST', '/api/me/phone', { phone }); },
  async changePassword(current, next) {
    const r = await this.req('POST', '/api/auth/password', { current, next });
    if (r.status === 200 && r.data?.token) this.setAuth(r.data.token, r.data.user || this.user());
    return r;
  },
  async logoutAll() {
    const r = await this.req('POST', '/api/auth/logout-all');
    if (r.status === 200) this.clearAuth();
    return r;
  },
  async deleteMe(password) {
    const r = await this.req('DELETE', '/api/me', { password });
    if (r.status === 200) this.clearAuth();
    return r;
  },

  // مزامنة (الملف التعليمي + المنظم + نتيجة/بلاغ فردي)
  pull() { return this.req('GET', '/api/sync'); },
  push(payload) { return this.req('POST', '/api/sync', payload); },

  // المدرس الذكي
  tutor(question, context, extra) { return this.req('POST', '/api/ai/tutor', { question, context, ...(extra && extra.mode ? { cache_mode: String(extra.mode).slice(0, 20) } : {}), ...(extra && extra.lesson_id ? { lesson_id: String(extra.lesson_id).slice(0, 80) } : {}), country: (() => { try { const c = localStorage.getItem('nabiq.country'); return c === 'eg' || c === 'jo' ? c : 'ps'; } catch { return 'ps'; } })() }); },

  // مصادر المكتبة المضافة من الإدارة
  serverResources() { return this.req('GET', '/api/resources'); },

  // ملاحظة أو بلاغ إلى صاحب المنصة (بديل مراسلته خارج المنصة)
  rating: { send(stars, comment) { return api.req('POST', '/api/rating', { stars, ...(comment ? { comment } : {}) }); } },
  feedback: {
    send(kind, message, context) { const b = { kind, message }; if (context != null) b.context = context; return api.req('POST', '/api/feedback', b); },
  },

  // مجموعات النقاش
  groups: {
    list() { return api.req('GET', '/api/groups'); },
    join(id) { return api.req('POST', `/api/groups/${id}/join`); },
    leave(id) { return api.req('POST', `/api/groups/${id}/leave`); },
    messages(id) { return api.req('GET', `/api/groups/${id}/messages`); },
    post(id, body) { return api.req('POST', `/api/groups/${id}/messages`, { body }); },
    report(messageId, reason) { return api.req('POST', '/api/groups/messages/report', { message_id: messageId, reason }); },
    create(g) { return api.req('POST', '/api/groups', g); },
  },

  // إدارة المالك
  admin: {
    users() { return api.req('GET', '/api/admin/users'); },
    setRole(email, role) { return api.req('POST', '/api/admin/users/role', { email, role }); },
    setTier(email, tier) { return api.req('POST', '/api/admin/users/tier', { email, tier }); },
    deleteUser(email) { return api.req('DELETE', '/api/admin/users', { email }); },
    reports() { return api.req('GET', '/api/admin/reports'); },
    feedback() { return api.req('GET', '/api/admin/feedback'); },
    ratings() { return api.req('GET', '/api/admin/ratings'); },
    setFeedbackStatus(id, status) { return api.req('POST', '/api/admin/feedback/status', { id, status }); },
    setReportStatus(id, status) { return api.req('POST', '/api/admin/reports/status', { id, status }); },
    groupReports() { return api.req('GET', '/api/admin/group-reports'); },
    resolveGroupReport(id, action) { return api.req('POST', `/api/admin/group-reports/${id}/resolve`, { action }); },
    addGroupMember(groupId, phone) { return api.req('POST', `/api/admin/groups/${groupId}/members`, { phone }); },
    addResource(r) { return api.req('POST', '/api/admin/resources', r); },
    updateResource(r) { return api.req('PUT', '/api/admin/resources', r); },
    deleteResource(id) { return api.req('DELETE', '/api/admin/resources', { id }); },
  },
};

// دفع تقدّم الطالب (المرحلة A) إلى /api/progress — صامت، ويفشل بهدوء بلا خادم
export function pushProgress(payload) {
  if (!api.loggedIn()) return;
  api.req('POST', '/api/progress', payload).catch(() => {});
}

// دفع صامت للمزامنة — لا يعطّل الواجهة أبدًا ويفشل بهدوء دون خادم
export function pushSilently(payload) {
  if (!api.loggedIn()) return;
  api.push(payload).catch(() => {});
}

// دمج ما يعود من الخادم في التخزين المحلي (يُستدعى بعد الدخول/التسجيل)
export async function pullAndMerge(store) {
  if (!api.loggedIn()) return { ok: false };
  const { status, data } = await api.pull();
  if (status !== 200) return { ok: false };
  // الملف: الأحدث بـ updatedAt يفوز
  if (data.profile) {
    const local = store.getProfile();
    if (!local || String(data.profile.updatedAt || '') > String(local.updatedAt || '')) store.saveProfile(data.profile);
  }
  if (data.plan) {
    const local = store.getPlanner();
    const lu = local?.updatedAt || '', su = data.plan.updatedAt || '';
    if (su > lu) store.savePlanner(data.plan);
  }
  // النتائج: دمج بلا تكرار على (quizId, at)
  if (Array.isArray(data.results)) {
    const local = store.getResults();
    const seen = new Set(local.map(r => r.quizId + '|' + r.at));
    for (const row of data.results) {
      let p = null;
      try { p = JSON.parse(row.payload); } catch { continue; }
      if (p && p.quizId && p.at && !seen.has(p.quizId + '|' + p.at)) { local.push(p); seen.add(p.quizId + '|' + p.at); }
    }
    local.sort((a, b) => String(a.at).localeCompare(String(b.at)));
    localStorage.setItem(LS.results, JSON.stringify(local));
  }
  return { ok: true };
}
