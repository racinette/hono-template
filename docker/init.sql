-- Runs once, when the container starts on an empty volume: the role the migrations run as, which owns
-- the database, and the one the API connects as, which may read every table and write none.
CREATE ROLE api_writer LOGIN PASSWORD 'writer';
CREATE ROLE api_reader LOGIN PASSWORD 'reader';
GRANT pg_read_all_data TO api_reader;
CREATE DATABASE api OWNER api_writer;
