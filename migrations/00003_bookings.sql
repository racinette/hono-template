-- +goose Up
-- The seats that are booked for a screening. Whoever books names the request, by a key of their own choosing,
-- and a booking keeps the key it was made by: so the request sent again makes no second one, as no two
-- bookings of a caller have one key. It keeps what the request was too, as its SHA-256, so that another
-- request under the same key is known for another.
CREATE TABLE bookings (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  screening bigint NOT NULL REFERENCES screenings ON DELETE CASCADE,
  seats smallint NOT NULL CHECK (seats BETWEEN 1 AND 10),
  caller text NOT NULL,
  -- what the caller named the request by
  key text NOT NULL CHECK (length(key) BETWEEN 1 AND 200),
  -- of the request that made it, in hexadecimal
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  made_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (caller, key)
);
CREATE INDEX bookings_screening_idx ON bookings (screening);

-- +goose Down
DROP TABLE bookings;
