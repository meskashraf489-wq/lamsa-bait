CREATE TABLE app.store_settings (
  id integer PRIMARY KEY,
  store_name text NOT NULL,
  tagline text NOT NULL,
  delivery_fee integer NOT NULL,
  whatsapp text NOT NULL,
  is_open boolean NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE TABLE app.admin_users (
  id uuid PRIMARY KEY,
  username text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL
);
CREATE TABLE app.admin_sessions (
  id uuid PRIMARY KEY,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX admin_sessions_expires_idx ON app.admin_sessions (expires_at);
CREATE TABLE app.store_products (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  category text NOT NULL,
  price integer NOT NULL,
  cost_price integer NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  stock_quantity integer CHECK (stock_quantity >= 0),
  image_path text NOT NULL,
  is_active boolean NOT NULL,
  sort_order integer NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE INDEX store_products_sort_idx ON app.store_products (sort_order);
CREATE TABLE app.store_orders (
  id uuid PRIMARY KEY,
  order_number integer NOT NULL UNIQUE,
  customer_name text NOT NULL,
  phone text NOT NULL,
  address text NOT NULL,
  notes text NOT NULL,
  items jsonb NOT NULL,
  subtotal integer NOT NULL,
  delivery_fee integer NOT NULL,
  total integer NOT NULL,
  status text NOT NULL,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);
CREATE INDEX store_orders_created_idx ON app.store_orders (created_at);
CREATE INDEX store_orders_status_idx ON app.store_orders (status);
CREATE TABLE app.store_expenses (
  id uuid PRIMARY KEY,
  description text NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL
);
CREATE INDEX store_expenses_created_idx ON app.store_expenses (created_at);
