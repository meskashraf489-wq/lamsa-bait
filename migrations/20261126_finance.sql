CREATE TABLE IF NOT EXISTS app.store_expenses (
  id uuid PRIMARY KEY,
  description text NOT NULL,
  amount integer NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS store_expenses_created_idx ON app.store_expenses (created_at);
