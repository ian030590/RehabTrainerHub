-- One row per started session. It was finished when finished_at is set or training_records has the same id;
-- a result can exist without a saved record when saving failed.
CREATE TABLE play_sessions (
  record_id TEXT PRIMARY KEY,
  game_id TEXT NOT NULL,
  release_version TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  user_id TEXT REFERENCES app_users(id) ON DELETE CASCADE,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  active_ms INTEGER CHECK (active_ms IS NULL OR (typeof(active_ms) = 'integer' AND active_ms BETWEEN 0 AND 86400000)),
  difficulty TEXT CHECK (difficulty IS NULL OR difficulty IN ('easy', 'right', 'hard')),
  play_again TEXT CHECK (play_again IS NULL OR play_again IN ('yes', 'no'))
);

CREATE INDEX idx_play_sessions_game ON play_sessions(game_id, started_at);
CREATE INDEX idx_play_sessions_user ON play_sessions(user_id);
