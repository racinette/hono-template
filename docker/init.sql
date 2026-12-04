-- Runs once, when the container starts on an empty volume: the role the migrations run as, which owns
-- the database, and the two the API connects as, of which one may write the rows of every table and the
-- other only read them. Neither may change the schema.
CREATE ROLE api_owner LOGIN PASSWORD 'owner';
CREATE ROLE api_writer LOGIN PASSWORD 'writer';
CREATE ROLE api_reader LOGIN PASSWORD 'reader';
GRANT pg_read_all_data, pg_write_all_data TO api_writer;
GRANT pg_read_all_data TO api_reader;
CREATE DATABASE api OWNER api_owner;
