CREATE TABLE rooms (
  code TEXT PRIMARY KEY,
  host TEXT NOT NULL,
  phase TEXT NOT NULL DEFAULT 'lobby',
  created INTEGER NOT NULL,
  started INTEGER
);
--> statement-breakpoint
CREATE TABLE players (
  token TEXT PRIMARY KEY,
  code TEXT NOT NULL REFERENCES rooms(code),
  name TEXT NOT NULL,
  joined INTEGER NOT NULL,
  score INTEGER,
  elapsed INTEGER
);
--> statement-breakpoint
CREATE INDEX players_by_room ON players(code);
