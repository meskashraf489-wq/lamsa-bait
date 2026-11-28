ALTER TABLE app.store_products
  ADD COLUMN IF NOT EXISTS cost_price integer NOT NULL DEFAULT 0 CHECK (cost_price >= 0);

ALTER TABLE app.store_products
  ADD COLUMN IF NOT EXISTS stock_quantity integer CHECK (stock_quantity >= 0);
