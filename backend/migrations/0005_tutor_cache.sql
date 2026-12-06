-- ذاكرة إجابات المدرس: إجابة مبنية على درس تُعاد لنفس السؤال بدون نداء النموذج (توفير سقف المشروع المجاني) — migration 0005
CREATE TABLE IF NOT EXISTS tutor_cache (
  k TEXT PRIMARY KEY,
  answer TEXT NOT NULL,
  sources TEXT NOT NULL DEFAULT '[]',
  hits INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
