-- تقييم المنصة: نجوم 1-5 وتعليق اختياري، مجهول الهوية (لا user_id ولا IP؛ فقط بصمة مجزّأة للحد من التكرار) — migration 0006
CREATE TABLE IF NOT EXISTS platform_ratings (
  id TEXT PRIMARY KEY,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT,
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ratings_created ON platform_ratings(created_at);
CREATE INDEX IF NOT EXISTS idx_ratings_ip ON platform_ratings(ip_hash, created_at);
