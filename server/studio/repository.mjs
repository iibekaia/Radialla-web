import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

/** SQLite adapter for a single API deployment; the file belongs on a persistent volume. */
export function createStudioRepository(filename = ':memory:') {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true });
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS studio_users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS studio_sessions (
      hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES studio_users(id) ON DELETE CASCADE, expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS studio_radios (
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL REFERENCES studio_users(id) ON DELETE CASCADE, data TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS studio_radios_owner ON studio_radios(owner_id);
  `);
  return {
    userByEmail: (email) => db.prepare('SELECT * FROM studio_users WHERE email = ?').get(email),
    addUser: (u) =>
      db
        .prepare('INSERT INTO studio_users VALUES (?, ?, ?, ?)')
        // Keep the legacy NOT NULL column compatible with existing database files.
        .run(u.id, '', u.email, u.password),
    addSession(hash, userId, expires) {
      db.prepare('DELETE FROM studio_sessions WHERE expires <= ?').run(Date.now());
      // Bound session accumulation while keeping multiple devices usable.
      db.prepare(
        'DELETE FROM studio_sessions WHERE hash IN (SELECT hash FROM studio_sessions WHERE user_id = ? ORDER BY expires DESC LIMIT -1 OFFSET 9)',
      ).run(userId);
      db.prepare('INSERT INTO studio_sessions VALUES (?, ?, ?)').run(hash, userId, expires);
    },
    session: (hash, now) =>
      db
        .prepare(
          'SELECT u.id, u.email FROM studio_users u JOIN studio_sessions s ON s.user_id = u.id WHERE s.hash = ? AND s.expires > ?',
        )
        .get(hash, now),
    removeSession: (hash) => db.prepare('DELETE FROM studio_sessions WHERE hash = ?').run(hash),
    removeSessions: () => db.prepare('DELETE FROM studio_sessions').run(),
    radios: () =>
      db
        .prepare('SELECT data FROM studio_radios ORDER BY rowid DESC LIMIT 10000')
        .all()
        .map((row) => JSON.parse(row.data)),
    owned: (id) =>
      db
        .prepare('SELECT data FROM studio_radios WHERE owner_id = ? ORDER BY rowid DESC')
        .all(id)
        .map((row) => JSON.parse(row.data)),
    radio(id) {
      const row = db.prepare('SELECT data FROM studio_radios WHERE id = ?').get(id);
      return row ? JSON.parse(row.data) : null;
    },
    count: () => Number(db.prepare('SELECT count(*) AS n FROM studio_radios').get().n),
    addRadio: (owner, radio) =>
      db
        .prepare('INSERT INTO studio_radios VALUES (?, ?, ?)')
        .run(radio.id, owner, JSON.stringify(radio)),
    removeRadio: (owner, id) =>
      db.prepare('DELETE FROM studio_radios WHERE owner_id = ? AND id = ?').run(owner, id).changes >
      0,
    updateRadio: (owner, radio) =>
      db
        .prepare('UPDATE studio_radios SET data = ? WHERE owner_id = ? AND id = ?')
        .run(JSON.stringify(radio), owner, radio.id).changes > 0,
    close: () => db.close(),
  };
}
