-- AI Code Typer — Shared Global Snippet Pool (Cloudflare D1 Schema)
-- Version: v3.2 (Final Locked)
-- Run locally:  npx wrangler d1 execute ai-code-typer-snippets --local --file=schema.sql
-- Run remotely: npx wrangler d1 execute ai-code-typer-snippets --remote --file=schema.sql

-- 1. Main Snippet Pool
CREATE TABLE IF NOT EXISTS snippets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  combo_key TEXT NOT NULL,
  mode TEXT NOT NULL,                     -- 'code' | 'general'
  language TEXT,                          -- 'python', ... (NULL for general)
  length TEXT NOT NULL,                   -- 'short' | 'medium' | 'long'
  level TEXT NOT NULL,                    -- 'easy' | 'medium' | 'hard'
  content_types TEXT,                     -- sorted CSV (NULL for code)
  content TEXT NOT NULL,
  content_hash TEXT NOT NULL,             -- SHA-256 hex (mode-aware normalization)
  prompt_version INTEGER NOT NULL DEFAULT 1,
  serve_count INTEGER NOT NULL DEFAULT 0,
  practice_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',  -- 'active' | 'retired'
  created_at INTEGER NOT NULL,
  UNIQUE (combo_key, content_hash)        -- configuration-aware deduplication
);

CREATE INDEX IF NOT EXISTS idx_snippets_combo_serve
  ON snippets (combo_key, status, serve_count, id);

-- 2. Authenticated Cross-Device Seen Tracking (served vs practiced)
CREATE TABLE IF NOT EXISTS user_seen_snippets (
  user_id TEXT NOT NULL,                  -- verified Firebase UID ONLY
  snippet_id INTEGER NOT NULL,
  state TEXT NOT NULL DEFAULT 'served',   -- 'served' | 'practiced'
  served_at INTEGER NOT NULL,             -- updated on reuse for 10-min cooldown
  practiced_at INTEGER,
  PRIMARY KEY (user_id, snippet_id),
  FOREIGN KEY (snippet_id) REFERENCES snippets(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_user_seen_lookup
  ON user_seen_snippets (user_id, state, served_at ASC);

-- 3. Per-Combination Refill & Single-Flight Lock Table
CREATE TABLE IF NOT EXISTS combo_refill_locks (
  combo_key TEXT PRIMARY KEY,
  locked_until INTEGER NOT NULL,          -- unix epoch ms
  lock_owner TEXT NOT NULL                -- crypto.randomUUID()
);

-- 4. API Quota & Refill Budget Counters (atomic conditional upsert)
CREATE TABLE IF NOT EXISTS generation_counters (
  bucket_key TEXT PRIMARY KEY,            -- 'global|YYYY-MM-DD' or 'combo|<combo_key>|YYYY-MM-DD'
  count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
