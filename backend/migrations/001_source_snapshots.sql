CREATE SCHEMA IF NOT EXISTS cotaneu;

CREATE TABLE IF NOT EXISTS cotaneu.source_snapshots (
    source text PRIMARY KEY,
    fetched_at timestamptz NOT NULL,
    payload jsonb NOT NULL
);
