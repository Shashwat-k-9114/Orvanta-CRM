-- One statement per line. Safe to run again. Every tenant table carries org_id.
CREATE TABLE IF NOT EXISTS orgs (id TEXT PRIMARY KEY, name TEXT NOT NULL, industry TEXT NOT NULL, public_key TEXT NOT NULL UNIQUE, is_platform INTEGER NOT NULL DEFAULT 0, suspended INTEGER NOT NULL DEFAULT 0, plan TEXT NOT NULL DEFAULT 'free', seats INTEGER NOT NULL DEFAULT 2, storage_addons INTEGER NOT NULL DEFAULT 0, cycle TEXT NOT NULL DEFAULT 'annual', currency TEXT NOT NULL DEFAULT 'inr', trial_ends TEXT, paid_until TEXT, settings TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, org_id TEXT NOT NULL, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL, pass TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, last_login TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, org_id TEXT NOT NULL, type TEXT NOT NULL, data TEXT NOT NULL, share_token TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, created_by TEXT, deleted_at TEXT);
CREATE INDEX IF NOT EXISTS records_org_type ON records (org_id, type, deleted_at, created_at);
CREATE INDEX IF NOT EXISTS records_share ON records (share_token);
CREATE TABLE IF NOT EXISTS counters (org_id TEXT NOT NULL, name TEXT NOT NULL, value INTEGER NOT NULL, PRIMARY KEY (org_id, name));
CREATE TABLE IF NOT EXISTS audit (id SERIAL PRIMARY KEY, org_id TEXT NOT NULL, at TEXT NOT NULL, user_name TEXT, action TEXT NOT NULL, type TEXT, record_id TEXT, summary TEXT);
CREATE INDEX IF NOT EXISTS audit_org ON audit (org_id, id);
CREATE TABLE IF NOT EXISTS files (key TEXT PRIMARY KEY, org_id TEXT NOT NULL, content_type TEXT, size INTEGER NOT NULL, gzipped INTEGER NOT NULL DEFAULT 0, data BYTEA NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS moves (org_id TEXT NOT NULL, move_key TEXT NOT NULL, state TEXT NOT NULL, until TEXT NOT NULL, user_id TEXT, PRIMARY KEY (org_id, move_key));
CREATE TABLE IF NOT EXISTS locks (key TEXT PRIMARY KEY, expires BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS rate_limits (bucket TEXT PRIMARY KEY, window_start BIGINT NOT NULL, hits INTEGER NOT NULL);
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa TEXT;
CREATE TABLE IF NOT EXISTS resets (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at BIGINT NOT NULL);
ALTER TABLE files ADD COLUMN IF NOT EXISTS location TEXT;
ALTER TABLE files ALTER COLUMN data DROP NOT NULL;
