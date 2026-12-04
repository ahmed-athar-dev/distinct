-- المرحلة A: تقدّم الطالب (دروس، محاولات الأسئلة، المراجعة المتباعدة، الأهداف) — migration 0004
-- كل الجداول مرتبطة بالمستخدم وتُحذف معه؛ المفاتيح مركّبة (user_id, id) فلا تصادم بين المستخدمين.
CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'started',   -- started | completed
  completed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, lesson_id)
);
CREATE TABLE IF NOT EXISTS question_attempts (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quiz_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  correct INTEGER NOT NULL,                 -- 0 | 1
  chosen TEXT,
  ts TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_attempts_user_ts ON question_attempts(user_id, ts);
CREATE TABLE IF NOT EXISTS review_queue (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  due_at TEXT NOT NULL,
  interval_days REAL NOT NULL DEFAULT 1,
  ease REAL NOT NULL DEFAULT 2.5,
  reps INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, item_id)
);
CREATE INDEX IF NOT EXISTS idx_review_due ON review_queue(user_id, due_at);
CREATE TABLE IF NOT EXISTS goals (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  target_date TEXT,
  done INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, id)
);
