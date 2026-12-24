-- One row per person holding their whole chat, compressed and encrypted. It replaces chat_messages,
-- whose rows are moved here when their owner next visits.
CREATE TABLE IF NOT EXISTS chat_logs (
  owner TEXT PRIMARY KEY,
  messages BLOB NOT NULL
) WITHOUT ROWID;
