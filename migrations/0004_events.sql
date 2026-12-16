CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  date TEXT NOT NULL, -- UTC, ISO 8601
  location TEXT,
  source_url TEXT NOT NULL,
  source_platform TEXT NOT NULL,
  track TEXT NOT NULL CHECK (track IN ('Eventos', 'Educacion', 'Emprendimiento', 'Impacto Local', 'Puente')),
  submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK (review_status IN ('pending', 'approved', 'rejected')),
  reviewed_at TEXT,
  reviewed_by TEXT
);

CREATE INDEX idx_events_review_status_date ON events(review_status, date);
