-- Accounts (customers and staff, signed in by phone), the editable catalog,
-- and small store settings. The published catalog is a JSON file on R2.
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  pass_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer', -- customer | admin | owner
  session_version INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

CREATE TABLE login_attempts (
  key TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX login_attempts_key ON login_attempts (key, at);

-- One row per product; `data` is the product as the app sees it (see src/lib/types.ts).
CREATE TABLE products (
  handle TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- active | draft
  sort INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

-- categories, brands, banners, settings (JSON); published_version, dirty, session_secret, setup_code.
CREATE TABLE store (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

ALTER TABLE orders ADD COLUMN user_id INTEGER;
ALTER TABLE orders ADD COLUMN admin_note TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN updated_at INTEGER;
CREATE INDEX orders_user ON orders (user_id, created_at);
CREATE INDEX orders_status ON orders (status, created_at);
