-- Shopper accounts, their sessions and the links that set a new password. Never edit this file once it has been applied.
CREATE TABLE customers (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE CHECK (length(id) = 32),
  email TEXT NOT NULL UNIQUE CHECK (length(email) BETWEEN 3 AND 254 AND email = lower(email)),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 80),
  mobile TEXT NOT NULL DEFAULT '',
  hash TEXT NOT NULL CHECK (length(hash) = 64),
  salt TEXT NOT NULL CHECK (length(salt) = 32),
  rounds INTEGER NOT NULL CHECK (rounds BETWEEN 10000 AND 100000),
  generation INTEGER NOT NULL DEFAULT 1,
  at TEXT NOT NULL
);
CREATE TABLE customer_sessions (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  generation INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX customer_sessions_by_customer ON customer_sessions (customer_id);
CREATE TABLE password_resets (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  generation INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX password_resets_by_customer ON password_resets (customer_id);
-- Orders placed while signed in. Guests' orders keep NULL and are never matched by phone number.
ALTER TABLE orders ADD COLUMN customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL;
CREATE INDEX orders_by_customer ON orders (customer_id, seq DESC);
