-- +goose Up
-- Who may write, each by a key of their own. A key is said once, where it is made, `npm run key`, and only
-- its SHA-256 is kept, so nobody who reads this table has a key.
CREATE TABLE api_keys (
  -- in hexadecimal
  hash text PRIMARY KEY CHECK (hash ~ '^[0-9a-f]{64}$'),
  caller text NOT NULL CHECK (length(caller) BETWEEN 1 AND 100),
  made_at timestamptz NOT NULL DEFAULT now(),
  -- null while it is good
  revoked_at timestamptz
);

-- +goose Down
DROP TABLE api_keys;
