-- The name a winner types to get their code, sealed like the emails in bans. Empty until they do.
ALTER TABLE lucky_codes ADD COLUMN name TEXT NOT NULL DEFAULT '';
