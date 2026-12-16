-- Orders placed from the shop. Items are a JSON snapshot (title, variant, qty, unit price)
-- so an order stays readable after the catalog changes.
CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  province TEXT NOT NULL,
  address TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  items TEXT NOT NULL,
  subtotal INTEGER NOT NULL,
  delivery INTEGER NOT NULL,
  total INTEGER NOT NULL,
  catalog_version TEXT NOT NULL
);
CREATE INDEX orders_phone_time ON orders (phone, created_at);
CREATE INDEX orders_time ON orders (created_at);
