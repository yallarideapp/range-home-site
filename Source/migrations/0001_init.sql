-- First tables. Never edit this file once it has been applied; add a new numbered file instead.
CREATE TABLE content (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL,
  json TEXT NOT NULL,          -- everything, for the panel
  public_json TEXT NOT NULL,   -- what visitors receive
  saved_at TEXT NOT NULL
);
CREATE TABLE counters (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
INSERT INTO counters (name, value) VALUES ('order', 1000);
CREATE TABLE orders (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  no TEXT NOT NULL UNIQUE,
  token TEXT NOT NULL UNIQUE CHECK (length(token) = 32),   -- one per form
  at TEXT NOT NULL,
  status TEXT NOT NULL,
  lang TEXT NOT NULL CHECK (lang IN ('ar', 'en')),
  name TEXT NOT NULL,
  mobile TEXT NOT NULL,
  data TEXT NOT NULL,          -- the order itself, as checked by the server
  total INTEGER,               -- fils; NULL when the order has no price
  note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX orders_by_status ON orders (status, seq DESC);

-- One admin. The password is kept only as a salted hash.
CREATE TABLE admin (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  hash TEXT NOT NULL CHECK (length(hash) = 64),
  salt TEXT NOT NULL CHECK (length(salt) = 32),
  rounds INTEGER NOT NULL CHECK (rounds BETWEEN 10000 AND 100000),
  generation INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  generation INTEGER NOT NULL,
  expires INTEGER NOT NULL
);

-- Counts tries per hour or day. The key holds a scrambled address, never the address itself.
CREATE TABLE attempts (key TEXT PRIMARY KEY, count INTEGER NOT NULL, resets INTEGER NOT NULL);
CREATE INDEX attempts_by_reset ON attempts (resets);
CREATE TABLE meta (name TEXT PRIMARY KEY, value TEXT NOT NULL);
INSERT INTO meta (name, value) VALUES ('ip-salt', lower(hex(randomblob(16))));

-- The Telegram connection for order alerts. The token never leaves the server.
CREATE TABLE alerts (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  token TEXT NOT NULL,
  bot TEXT NOT NULL DEFAULT '',
  chat TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  revision TEXT NOT NULL,
  ok_at TEXT NOT NULL DEFAULT '',
  failed_at TEXT NOT NULL DEFAULT '',
  failure TEXT NOT NULL DEFAULT ''
);

-- The owner's phone and computer alerts, and the email settings typed in the admin panel.
-- Everything here is private: only the signed-in admin reaches it, and the secrets never leave the server.
CREATE TABLE mail (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  api_key TEXT NOT NULL,
  sender TEXT NOT NULL,
  owner TEXT NOT NULL,
  site TEXT NOT NULL,
  orders_on INTEGER NOT NULL DEFAULT 1 CHECK (orders_on IN (0, 1)),
  resets_on INTEGER NOT NULL DEFAULT 0 CHECK (resets_on IN (0, 1)),
  revision TEXT NOT NULL,
  last_at TEXT,
  last_result TEXT
);
-- One pair of keys for the whole site, made by the server the first time. Changing it would
-- silence every device, so nothing in the site ever replaces it.
CREATE TABLE push_keys (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  public_key TEXT NOT NULL,
  private_key TEXT NOT NULL
);
CREATE TABLE push_devices (
  id TEXT PRIMARY KEY CHECK (length(id) = 32),
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'ar' CHECK (lang IN ('ar', 'en')),
  created_at TEXT NOT NULL,
  last_at TEXT,
  last_result TEXT
);
