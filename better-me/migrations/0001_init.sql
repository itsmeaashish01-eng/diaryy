-- Better Me. The server stores journal records as ciphertext it cannot read
-- (docs.blob), and in the clear only what sending a reminder requires.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,            -- client-side key derivation salt
  auth_hash TEXT NOT NULL,       -- SHA-256 of the derived auth key, never the password
  wrapped TEXT NOT NULL,         -- data key, encrypted under the password-derived key
  rec_hash TEXT NOT NULL,
  rec_wrapped TEXT NOT NULL,     -- data key, encrypted under the recovery code
  seq INTEGER NOT NULL DEFAULT 0,
  note_token_hash TEXT,          -- write-only token for the daily note
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  seen_at INTEGER NOT NULL
);

CREATE TABLE docs (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  oid TEXT NOT NULL,             -- HMAC of the record name, so dates don't leak
  rev INTEGER NOT NULL,
  seq INTEGER NOT NULL,
  blob TEXT NOT NULL,
  PRIMARY KEY (user_id, oid)
);
CREATE INDEX docs_seq ON docs(user_id, seq);

CREATE TABLE push_subs (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  last_ok INTEGER,
  last_error TEXT
);
CREATE INDEX push_user ON push_subs(user_id);

CREATE TABLE reminder_state (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  state TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- The primary key is what guarantees a reminder is sent once.
CREATE TABLE sent (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, key)
);

CREATE TABLE snoozes (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key TEXT NOT NULL,             -- reminder@date; snoozing again replaces
  fire_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, key)
);
CREATE INDEX snooze_due ON snoozes(fire_at);

CREATE TABLE notes (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  text TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  reflect TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, date)
);

CREATE TABLE attempts (key TEXT NOT NULL, at INTEGER NOT NULL);
CREATE INDEX attempts_key ON attempts(key, at);

CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
