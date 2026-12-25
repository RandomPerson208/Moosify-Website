-- Owner dashboard: lucky moose codes, banned accounts and the AI off switch.
CREATE TABLE IF NOT EXISTS lucky_codes (
  code TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  claimed INTEGER NOT NULL DEFAULT 0
);
-- id is the scrambled email; email is sealed, so the database alone shows neither.
CREATE TABLE IF NOT EXISTS bans (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  name TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
