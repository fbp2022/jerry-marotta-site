-- Private pilot logbook; never included in the public content feed.
CREATE TABLE IF NOT EXISTS logbook_records (
  kind TEXT NOT NULL CHECK (kind IN ('flight','carryover','endorsement','audit')),
  id TEXT NOT NULL,
  payload TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(kind,id)
);
