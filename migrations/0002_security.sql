-- session_key: changes on logout, so older login tokens stop working.
-- writes_*: how much of today's saving allowance an account has used.
ALTER TABLE users ADD COLUMN session_key TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN writes_day INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN writes_used INTEGER NOT NULL DEFAULT 0;

-- Chat messages per day, per network (hashed) and for everyone together.
CREATE TABLE IF NOT EXISTS chat_usage (
  day INTEGER NOT NULL,
  who TEXT NOT NULL,
  used INTEGER NOT NULL,
  PRIMARY KEY (day, who)
) WITHOUT ROWID;
