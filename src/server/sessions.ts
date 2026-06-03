import { db } from "@/db";

export type Session = {
  id: string;
  title: string | null;
  memo: string | null;
  created_at: string;
  updated_at: string;
};

export type StoredMessage = {
  id: string;
  role: "user" | "assistant" | string;
  parts: unknown;
};

/** Sessions, most-recently-updated first. */
export async function listSessions(): Promise<Session[]> {
  const { rows } = await db().query<Session>(
    `SELECT id, title, memo, created_at, updated_at
       FROM sessions ORDER BY updated_at DESC`,
  );
  return rows;
}

export async function createSession(title?: string): Promise<Session> {
  const { rows } = await db().query<Session>(
    `INSERT INTO sessions (title) VALUES ($1)
       RETURNING id, title, memo, created_at, updated_at`,
    [title ?? null],
  );
  return rows[0];
}

export async function getSession(id: string): Promise<Session | null> {
  const { rows } = await db().query<Session>(
    `SELECT id, title, memo, created_at, updated_at FROM sessions WHERE id = $1`,
    [id],
  );
  return rows[0] ?? null;
}

export async function getMessages(sessionId: string): Promise<StoredMessage[]> {
  const { rows } = await db().query<StoredMessage>(
    `SELECT id::text, role, parts FROM messages
       WHERE session_id = $1 ORDER BY id ASC`,
    [sessionId],
  );
  return rows;
}

export async function updateSession(
  id: string,
  fields: { title?: string | null; memo?: string | null },
): Promise<Session | null> {
  const { rows } = await db().query<Session>(
    `UPDATE sessions
        SET title = COALESCE($2, title),
            memo  = COALESCE($3, memo),
            updated_at = now()
      WHERE id = $1
      RETURNING id, title, memo, created_at, updated_at`,
    [id, fields.title ?? null, fields.memo ?? null],
  );
  return rows[0] ?? null;
}

export async function deleteSession(id: string): Promise<void> {
  await db().query(`DELETE FROM sessions WHERE id = $1`, [id]);
}

/** Append a message and bump the session's updated_at. */
export async function appendMessage(
  sessionId: string,
  role: string,
  parts: unknown,
): Promise<void> {
  const pool = db();
  await pool.query(
    `INSERT INTO messages (session_id, role, parts) VALUES ($1, $2, $3::jsonb)`,
    [sessionId, role, JSON.stringify(parts)],
  );
  await pool.query(`UPDATE sessions SET updated_at = now() WHERE id = $1`, [sessionId]);
}

/** Set a title derived from the first message, only if not already set. */
export async function setTitleIfEmpty(id: string, title: string): Promise<void> {
  const clean = title.replace(/\s+/g, " ").trim().slice(0, 60);
  await db().query(
    `UPDATE sessions SET title = $2 WHERE id = $1 AND (title IS NULL OR title = '')`,
    [id, clean || "새 대화"],
  );
}
