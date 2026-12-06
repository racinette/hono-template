-- +goose Up
-- The films, who is in them, and when they are shown.

-- A name as a URL has it: lower case, with dashes.
CREATE DOMAIN slug AS text
  CHECK (VALUE ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND length(VALUE) <= 100);

CREATE TABLE films (
  film slug PRIMARY KEY,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  year smallint NOT NULL,
  minutes smallint NOT NULL CHECK (minutes > 0)
);
-- The order of the list of films.
CREATE INDEX films_title_idx ON films (title, film);

CREATE TABLE actors (
  film slug NOT NULL REFERENCES films ON DELETE CASCADE,
  -- 1 for who is named first
  billing smallint NOT NULL CHECK (billing > 0),
  name text NOT NULL,
  PRIMARY KEY (film, billing)
);

CREATE TABLE screenings (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  film slug NOT NULL REFERENCES films ON DELETE CASCADE,
  starts_at timestamptz NOT NULL,
  auditorium text NOT NULL,
  UNIQUE (auditorium, starts_at)
);
CREATE INDEX screenings_film_idx ON screenings (film, starts_at);

-- +goose Down
DROP TABLE screenings;
DROP TABLE actors;
DROP TABLE films;
DROP DOMAIN slug;
