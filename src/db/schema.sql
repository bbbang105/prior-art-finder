-- Hippo schema (applied to the hippo-pg pgvector container; data lives in the
-- named volume hippo-pgdata so it survives container restart/recreate).

CREATE EXTENSION IF NOT EXISTS vector;

-- Embedded vault notes (semantic search).
CREATE TABLE IF NOT EXISTS notes (
  path         text PRIMARY KEY,
  title        text,
  domain       text,
  kind         text,
  body         text,
  embedding    vector(1024),
  content_hash text
);
CREATE INDEX IF NOT EXISTS notes_embedding_idx
  ON notes USING hnsw (embedding vector_cosine_ops);

-- Chat sessions (user-editable title/memo, sorted by recency).
CREATE TABLE IF NOT EXISTS sessions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title      text,
  memo       text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_updated_idx ON sessions (updated_at DESC);

-- Every turn of every conversation (full logging).
CREATE TABLE IF NOT EXISTS messages (
  id         bigserial PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role       text NOT NULL,    -- 'user' | 'assistant'
  parts      jsonb NOT NULL,   -- UIMessage parts (text + tool calls)
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_session_idx ON messages (session_id, id);
