// Distinct API — Cloudflare Worker
// حسابات (PBKDF2 WebCrypto) + جلسات + مزامنة + AI بحدود ذرّية + إدارة مالك كاملة
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const MAX_BODY = 65536;          // حد أقصى لجسم الطلب قبل أي parsing
const MAX_FIELD = 20000;         // حد حمولة profile/plan
const AI_DAILY_PER_USER = 30;

function cors(env, extra = {}) {
  return {
    'access-control-allow-origin': env.ALLOWED_ORIGIN,
    'access-control-allow-methods': 'GET,POST,PUT,DELETE,OPTIONS',
    'access-control-allow-headers': 'content-type,authorization',
    'vary': 'Origin',
    ...extra,
  };
}
function json(env, data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...cors(env) } });
}
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));

async function hashPassword(password, saltB64) {
  const salt = Uint8Array.from(atob(saltB64), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100000 }, key, 256);
  return b64(bits);
}
async function sha256(text) { return b64(await crypto.subtle.digest('SHA-256', enc.encode(text))); }
const uuid = () => crypto.randomUUID();

// تحقق صارم: يجب أن تكون سلسلة نصية بالطول المطلوب — لا coercion ولا 500
const asStr = (v, max) => (typeof v === 'string' && v.length >= 1 && v.length <= max) ? v : null;

async function readBody(request, env) {
  const len = parseInt(request.headers.get('content-length') || '0', 10);
  if (len > MAX_BODY) return { error: json(env, { error: 'الطلب أكبر من المسموح' }, 413) };
  let text;
  try { text = await request.text(); }
  catch { return { error: json(env, { error: 'جسم الطلب غير صالح' }, 400) } };
  // لا نثق بـ content-length: نقيس البايتات الفعلية قبل أي parsing
  if (new TextEncoder().encode(text).length > MAX_BODY) return { error: json(env, { error: 'الطلب أكبر من المسموح' }, 413) };
  try { return { body: JSON.parse(text) }; }
  catch { return { error: json(env, { error: 'جسم الطلب غير صالح' }, 400) } };
}

async function getUser(request, env) {
  const auth = request.headers.get('authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token || token.length > 200) return null;
  const th = await sha256(token);
  return await env.DB.prepare(
    `SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > datetime('now')`).bind(th).first() || null;
}

async function issueSession(env, user) {
  const token = b64(crypto.getRandomValues(new Uint8Array(32)));
  const ttl = parseInt(env.SESSION_TTL_DAYS || '30', 10);
  await env.DB.prepare(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?,?, datetime('now', '+' || ? || ' days'))`)
    .bind(await sha256(token), user.id, ttl).run();
  return { token, user: { id: user.id, email: user.email, name: user.name, role: user.role } };
}

// حد تسجيل الحسابات: لكل IP (مجزأ) 5/ساعة، وللمشروع كله 50/يوم — يفشل مغلقًا
async function registrationAllowed(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const ih = await sha256(ip);
  const day = new Date().toISOString().slice(0, 10);
  const g = await env.DB.prepare(
    `INSERT INTO reg_daily (day, count) VALUES (?, 1)
     ON CONFLICT(day) DO UPDATE SET count = count + 1
     WHERE (SELECT count FROM reg_daily WHERE day = ?) < 50
     RETURNING count`).bind(day, day).first().catch(() => null);
  if (!g) return false;
  const w = await env.DB.prepare(
    `INSERT INTO reg_ip (ip_hash, count, window_start) VALUES (?, 1, datetime('now'))
     ON CONFLICT(ip_hash) DO UPDATE SET
       count = CASE WHEN window_start <= datetime('now','-1 hour') THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start <= datetime('now','-1 hour') THEN datetime('now') ELSE window_start END
     WHERE window_start <= datetime('now','-1 hour') OR count < 5
     RETURNING count`).bind(ih).first().catch(() => null);
  return !!w;
}

// حد AI ذرّي: إدراج الاستخدام بشرط العدد في نفس العبارة — لا check-then-act قابل للتسابق
async function consumeAiQuota(env, userId) {
  const day = new Date().toISOString().slice(0, 10);
  // سقف طلبات يومي (لا سقف عملة): عدم الإنفاق مضمون إجرائيًا بخطة Free بلا دفع/ترقية
  const budget = parseInt(env.DAILY_AI_BUDGET || '300', 10);
  const g = await env.DB.prepare(
    `INSERT INTO ai_daily (day, calls) VALUES (?, 1)
     ON CONFLICT(day) DO UPDATE SET calls = calls + 1
     WHERE (SELECT calls FROM ai_daily WHERE day = ?) < ?
     RETURNING calls`).bind(day, day, budget).first().catch(() => null);
  if (!g) return 'global';
  const u = await env.DB.prepare(
    `INSERT INTO results (id, user_id, quiz_id, score, total)
     SELECT ?, ?, '__ai__', 0, 0
     WHERE (SELECT COUNT(*) FROM results WHERE user_id = ? AND quiz_id = '__ai__' AND created_at >= ?) < ?
     RETURNING id`).bind(uuid(), userId, userId, day, AI_DAILY_PER_USER).first().catch(() => null);
  return u ? 'ok' : 'user';
}

const routes = {
  'POST /api/auth/register': async (request, env) => {
    const { body, error } = await readBody(request, env); if (error) return error;
    const email = asStr(body.email, 254), name = asStr(body.name, 80), password = asStr(body.password, 200);
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(env, { error: 'بريد غير صالح' }, 400);
    if (!password || password.length < 8) return json(env, { error: 'كلمة السر 8 أحرف على الأقل' }, 400);
    if (!name || name.trim().length < 2) return json(env, { error: 'الاسم مطلوب' }, 400);
    if (!(await registrationAllowed(request, env))) return json(env, { error: 'حد التسجيل مؤقتًا — أعد المحاولة لاحقًا' }, 429);
    const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
    const pass_hash = await hashPassword(password, salt);
    try {
      await env.DB.prepare('INSERT INTO users (id, email, pass_hash, salt, name) VALUES (?,?,?,?,?)')
        .bind(uuid(), email.toLowerCase(), pass_hash, salt, name.trim()).run();
    } catch { return json(env, { error: 'هذا البريد مسجل مسبقًا' }, 409); }
    const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email.toLowerCase()).first();
    return json(env, await issueSession(env, user));
  },
  'POST /api/auth/login': async (request, env) => {
    const { body, error } = await readBody(request, env); if (error) return error;
    const email = asStr(body.email, 254), password = asStr(body.password, 200);
    if (!email || !password) return json(env, { error: 'بيانات الدخول غير صحيحة' }, 401);
    const em = email.toLowerCase();
    const att = await env.DB.prepare('SELECT fails, locked_until FROM login_attempts WHERE email = ?').bind(em).first();
    if (att?.locked_until && att.locked_until > new Date().toISOString())
      return json(env, { error: 'محاولات كثيرة — أعد المحاولة بعد 15 دقيقة' }, 429);
    const user = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(em).first();
    const pass_hash = user ? await hashPassword(password, user.salt) : '';
    if (!user || pass_hash !== user.pass_hash) {
      const fails = (att?.fails || 0) + 1;
      const lock = fails >= 5 ? new Date(Date.now() + 15 * 60000).toISOString() : null;
      await env.DB.prepare(`INSERT INTO login_attempts (email, fails, locked_until) VALUES (?,?,?)
        ON CONFLICT(email) DO UPDATE SET fails=excluded.fails, locked_until=excluded.locked_until`).bind(em, fails, lock).run();
      return json(env, { error: 'بيانات الدخول غير صحيحة' }, 401);
    }
    await env.DB.prepare('DELETE FROM login_attempts WHERE email = ?').bind(em).run();
    return json(env, await issueSession(env, user));
  },
  'POST /api/auth/logout': async (request, env) => {
    const auth = request.headers.get('authorization') || '';
    if (auth.startsWith('Bearer '))
      await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(auth.slice(7))).run();
    return json(env, { ok: true });
  },
  'GET /api/me': async (request, env) => {
    const u = await getUser(request, env);
    return u ? json(env, { user: u }) : json(env, { error: 'غير مسجل' }, 401);
  },
  'GET /api/sync': async (request, env) => {
    const u = await getUser(request, env);
    if (!u) return json(env, { error: 'غير مسجل' }, 401);
    const [profile, plan, results] = await Promise.all([
      env.DB.prepare('SELECT payload, updated_at FROM profiles WHERE user_id = ?').bind(u.id).first(),
      env.DB.prepare('SELECT payload, updated_at FROM plans WHERE user_id = ?').bind(u.id).first(),
      env.DB.prepare(`SELECT quiz_id, score, total, payload, created_at FROM results
                      WHERE user_id = ? AND quiz_id NOT LIKE '\\_\\_%' ESCAPE '\\' ORDER BY created_at DESC LIMIT 100`).bind(u.id).all(),
    ]);
    return json(env, {
      profile: profile ? JSON.parse(profile.payload) : null,
      plan: plan ? JSON.parse(plan.payload) : null,
      results: results.results || [],
    });
  },
  'POST /api/sync': async (request, env) => {
    const u = await getUser(request, env);
    if (!u) return json(env, { error: 'غير مسجل' }, 401);
    const { body, error } = await readBody(request, env); if (error) return error;
    const tooBig = o => JSON.stringify(o).length > MAX_FIELD;
    if ((body.profile && tooBig(body.profile)) || (body.plan && tooBig(body.plan)))
      return json(env, { error: 'الحجم أكبر من المسموح (20KB)' }, 413);
    if (body.profile) await env.DB.prepare(
      `INSERT INTO profiles (user_id, payload, updated_at) VALUES (?,?,datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at`)
      .bind(u.id, JSON.stringify(body.profile)).run();
    if (body.plan) await env.DB.prepare(
      `INSERT INTO plans (user_id, payload, updated_at) VALUES (?,?,datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at`)
      .bind(u.id, JSON.stringify(body.plan)).run();
    if (body.result != null) {
      const r = body.result;
      const qid = asStr(r.quiz_id, 100);
      if (!qid || qid.startsWith('__')) return json(env, { error: 'معرّف اختبار غير صالح' }, 400);
      if (!Number.isInteger(r.score) || !Number.isInteger(r.total) || r.score < 0 || r.total < 0 || r.score > 10000 || r.total > 10000)
        return json(env, { error: 'نتيجة غير صالحة' }, 400);
      if (JSON.stringify(r).length > 5000) return json(env, { error: 'النتيجة أكبر من المسموح' }, 413);
      await env.DB.prepare('INSERT INTO results (id, user_id, quiz_id, score, total, payload) VALUES (?,?,?,?,?,?)')
        .bind(uuid(), u.id, qid, r.score, r.total, JSON.stringify(r)).run();
    }
    if (body.report != null) {
      const rid = asStr(body.report.resource_id, 100);
      const reason = asStr(body.report.reason || 'بلا سبب', 500);
      if (!rid) return json(env, { error: 'بلاغ غير صالح' }, 400);
      await env.DB.prepare('INSERT INTO reports (id, user_id, resource_id, reason) VALUES (?,?,?,?)')
        .bind(uuid(), u.id, rid, reason).run();
    }
    return json(env, { ok: true });
  },
  'POST /api/ai/tutor': async (request, env) => {
    const u = await getUser(request, env);
    if (!u) return json(env, { error: 'غير مسجل' }, 401);
    const { body, error } = await readBody(request, env); if (error) return error;
    const question = asStr(body.question, 2000);
    if (!question) return json(env, { error: 'سؤال غير صالح' }, 400);
    const context = asStr(body.context || '', 1000);
    // الحد يُستهلك ذرّيًا قبل نداء المزود: فشل المزود لا يعيد الرصيد (فشل مغلق مقصود)
    const quota = await consumeAiQuota(env, u.id);
    if (quota === 'user') return json(env, { error: `وصلت للحد اليومي (${AI_DAILY_PER_USER} سؤالًا)` }, 429);
    if (quota === 'global') return json(env, { error: 'خدمة المدرس متوقفة مؤقتًا (حد المشروع اليومي)' }, 503);
    try {
      const resp = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
        messages: [
          { role: 'system', content: 'أنت مدرس عربي مساعد في منصة Distinct التعليمية. أجب بدقة واختصار بالعربية الفصحى المبسطة، واشرح خطوة بخطوة. إن لم تعرف قل لا أعرف. لا تختلق مصادر.' },
          ...(context ? [{ role: 'user', content: 'سياق الدرس: ' + context }] : []),
          { role: 'user', content: question },
        ],
        max_tokens: 600,
      });
      return json(env, { answer: resp.response || '' });
    } catch {
      return json(env, { error: 'خدمة المدرس غير متاحة الآن — جرّب لاحقًا' }, 502);
    }
  },
  // ---------- مكتبة المصادر (عامة للقراءة، إدارة للمالك) ----------
  'GET /api/resources': async (request, env) => {
    const rows = await env.DB.prepare('SELECT * FROM resources WHERE active = 1 ORDER BY rowid').all();
    return json(env, { resources: (rows.results || []).map(r => ({ ...r, subjects: JSON.parse(r.subjects || '[]') })) });
  },
  'POST /api/admin/resources': async (request, env) => {
    const u = await getUser(request, env);
    if (!u || u.role !== 'admin') return json(env, { error: 'ممنوع' }, 403);
    const { body, error } = await readBody(request, env); if (error) return error;
    const title = asStr(body.title, 150), url = asStr(body.url, 500);
    if (!title || !url || !/^https:\/\//.test(url)) return json(env, { error: 'عنوان ورابط https مطلوبان' }, 400);
    const id = 'res-' + uuid().slice(0, 8);
    await env.DB.prepare(
      `INSERT INTO resources (id, title, org, type, language, url, description, subjects, reliability, verified, verified_at, active)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,1)`)
      .bind(id, title, asStr(body.org, 100) || '', asStr(body.type, 60) || '', asStr(body.language, 30) || 'العربية',
        url, asStr(body.description, 600) || '', JSON.stringify(Array.isArray(body.subjects) ? body.subjects.slice(0, 10) : []),
        asStr(body.reliability, 120) || '', 'owner-added', new Date().toISOString().slice(0, 10)).run();
    return json(env, { ok: true, id });
  },
  'PUT /api/admin/resources': async (request, env) => {
    const u = await getUser(request, env);
    if (!u || u.role !== 'admin') return json(env, { error: 'ممنوع' }, 403);
    const { body, error } = await readBody(request, env); if (error) return error;
    const id = asStr(body.id, 100);
    if (!id) return json(env, { error: 'معرّف مطلوب' }, 400);
    const cur = await env.DB.prepare('SELECT * FROM resources WHERE id = ?').bind(id).first();
    if (!cur) return json(env, { error: 'غير موجود' }, 404);
    const url = body.url != null ? asStr(body.url, 500) : cur.url;
    if (!url || !/^https:\/\//.test(url)) return json(env, { error: 'رابط https مطلوب' }, 400);
    await env.DB.prepare(
      `UPDATE resources SET title=?, org=?, type=?, language=?, url=?, description=?, subjects=?, reliability=? WHERE id=?`)
      .bind(asStr(body.title, 150) || cur.title, asStr(body.org, 100) ?? cur.org, asStr(body.type, 60) ?? cur.type,
        asStr(body.language, 30) ?? cur.language, url, asStr(body.description, 600) ?? cur.description,
        body.subjects ? JSON.stringify(body.subjects.slice(0, 10)) : cur.subjects,
        asStr(body.reliability, 120) ?? cur.reliability, id).run();
    return json(env, { ok: true });
  },
  'DELETE /api/admin/resources': async (request, env) => {
    const u = await getUser(request, env);
    if (!u || u.role !== 'admin') return json(env, { error: 'ممنوع' }, 403);
    const { body, error } = await readBody(request, env); if (error) return error;
    const id = asStr(body.id, 100);
    if (!id) return json(env, { error: 'معرّف مطلوب' }, 400);
    await env.DB.prepare('UPDATE resources SET active = 0 WHERE id = ?').bind(id).run();
    return json(env, { ok: true });
  },
  // ---------- إدارة المالك ----------
  'GET /api/admin/users': async (request, env) => {
    const u = await getUser(request, env);
    if (!u || u.role !== 'admin') return json(env, { error: 'ممنوع' }, 403);
    const rows = await env.DB.prepare(
      `SELECT u.id, u.email, u.name, u.role, u.created_at,
        (SELECT COUNT(*) FROM results r WHERE r.user_id = u.id AND r.quiz_id NOT LIKE '\\_\\_%' ESCAPE '\\') AS results_count,
        (SELECT COUNT(*) FROM results r WHERE r.user_id = u.id AND r.quiz_id = '__ai__') AS ai_count
       FROM users u ORDER BY u.created_at DESC LIMIT 500`).all();
    return json(env, { users: rows.results || [] });
  },
  'POST /api/admin/users/role': async (request, env) => {
    const u = await getUser(request, env);
    if (!u || u.role !== 'admin') return json(env, { error: 'ممنوع' }, 403);
    const { body, error } = await readBody(request, env); if (error) return error;
    const email = asStr(body.email, 254), role = asStr(body.role, 20);
    if (!email || !['student', 'admin'].includes(role)) return json(env, { error: 'غير صالح' }, 400);
    if (email.toLowerCase() === u.email) return json(env, { error: 'لا يمكن تغيير دورك بنفسك' }, 400);
    await env.DB.prepare('UPDATE users SET role = ? WHERE email = ?').bind(role, email.toLowerCase()).run();
    return json(env, { ok: true });
  },
  'DELETE /api/admin/users': async (request, env) => {
    const u = await getUser(request, env);
    if (!u || u.role !== 'admin') return json(env, { error: 'ممنوع' }, 403);
    const { body, error } = await readBody(request, env); if (error) return error;
    const email = asStr(body.email, 254);
    if (!email) return json(env, { error: 'غير صالح' }, 400);
    if (email.toLowerCase() === u.email) return json(env, { error: 'لا يمكن حذف حسابك بنفسك' }, 400);
    await env.DB.prepare('DELETE FROM users WHERE email = ?').bind(email.toLowerCase()).run();
    return json(env, { ok: true });
  },
  'GET /api/admin/reports': async (request, env) => {
    const u = await getUser(request, env);
    if (!u || u.role !== 'admin') return json(env, { error: 'ممنوع' }, 403);
    const rows = await env.DB.prepare(`SELECT r.*, u.email FROM reports r LEFT JOIN users u ON u.id=r.user_id ORDER BY r.created_at DESC LIMIT 200`).all();
    return json(env, { reports: rows.results || [] });
  },
  'POST /api/admin/reports/status': async (request, env) => {
    const u = await getUser(request, env);
    if (!u || u.role !== 'admin') return json(env, { error: 'ممنوع' }, 403);
    const { body, error } = await readBody(request, env); if (error) return error;
    const id = asStr(body.id, 100), status = asStr(body.status, 20);
    if (!id || !['pending', 'reviewed', 'fixed'].includes(status)) return json(env, { error: 'غير صالح' }, 400);
    await env.DB.prepare('UPDATE reports SET status=? WHERE id=?').bind(status, id).run();
    return json(env, { ok: true });
  },
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
    if (url.pathname === '/api/health') return json(env, { ok: true, service: 'distinct-api' });
    const handler = routes[`${request.method} ${url.pathname}`];
    if (!handler) return json(env, { error: 'غير موجود' }, 404);
    try {
      return await handler(request, env);
    } catch {
      return json(env, { error: 'خطأ داخلي' }, 500);
    }
  },
};
