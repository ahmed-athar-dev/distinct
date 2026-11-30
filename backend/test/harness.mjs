// Test harness: real worker code + real SQLite (node:sqlite) behind a D1-compatible shim + mocked Workers AI.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

export function makeEnv({ aiImpl } = {}) {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));
  const shim = {
    _db: db,
    prepare(sql) {
      const stmt = db.prepare(sql);
      const bound = (...args) => ({
        async run() { stmt.run(...args); return { success: true }; },
        async first() { return stmt.get(...args) ?? null; },
        async all() { return { results: stmt.all(...args) }; },
      });
      return { bind: (...args) => bound(...args), run: () => bound().run(), first: () => bound().first(), all: () => bound().all() };
    },
  };
  return {
    DB: shim,
    AI: { calls: 0, async run(model, opts) { this.calls++; return (aiImpl || (() => ({ response: 'إجابة تجريبية' })))(model, opts); } },
    LESSONS_LOADER: async () => ({ stages: [] }), // لا شبكة في الاختبارات؛ run-tutor.mjs يحقن المنهاج الحقيقي
    STUDENT_AI: '1', // الاختبارات القديمة تفترض مدرسًا مفتوحًا؛ القفل الافتراضي يُختبر في run-lock.mjs
    ALLOWED_ORIGIN: 'https://ahmed-athar-dev.github.io',
    SESSION_TTL_DAYS: '30',
  };
}

export async function call(worker, env, method, path, { body, token, headers = {} } = {}) {
  const h = { 'content-type': 'application/json', ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  const res = await worker.fetch(new Request('https://api.test' + path, {
    method, headers: h, body: body ? JSON.stringify(body) : undefined,
  }), env);
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data, headers: res.headers };
}
