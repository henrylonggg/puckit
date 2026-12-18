CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  usertag TEXT NOT NULL,
  usertag_lower TEXT NOT NULL UNIQUE,
  player TEXT NOT NULL,
  recovery_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS users_by_player ON users(player);
CREATE TABLE IF NOT EXISTS friends (
  user_id TEXT NOT NULL REFERENCES users(id),
  friend_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(user_id,friend_id)
);
CREATE TABLE IF NOT EXISTS matches (
  code TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  creator_id TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS match_players (
  code TEXT NOT NULL REFERENCES matches(code),
  user_id TEXT NOT NULL REFERENCES users(id),
  order_json TEXT NOT NULL,
  started_at INTEGER,
  completed_at INTEGER,
  next_round INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(code,user_id)
);
CREATE TABLE IF NOT EXISTS match_answers (
  code TEXT NOT NULL,
  user_id TEXT NOT NULL,
  round INTEGER NOT NULL,
  raw_answer TEXT,
  answer TEXT,
  tier TEXT,
  score INTEGER NOT NULL CHECK(score IN (0,10,15,30,60,85,100)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY(code,user_id,round)
);
