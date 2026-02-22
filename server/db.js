import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.join(__dirname, '..', 'data', 'videos.db');

// Ensure data directory exists
import fs from 'fs';
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);

// Enable WAL mode for better concurrent read performance
db.pragma('journal_mode = WAL');

// Create videos table
db.exec(`
  CREATE TABLE IF NOT EXISTS videos (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT 'Untitled Video',
    template_type TEXT NOT NULL DEFAULT 'ThreatReport',
    badge_text TEXT NOT NULL DEFAULT 'ALERT',
    badge_theme TEXT NOT NULL DEFAULT 'info',
    entities TEXT NOT NULL DEFAULT '[]',
    scenes TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'Draft',
    video_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

// Migration: add new columns if table already exists (ignore errors if columns exist)
try { db.exec("ALTER TABLE videos ADD COLUMN badge_text TEXT NOT NULL DEFAULT 'ALERT'"); } catch (e) { }
try { db.exec("ALTER TABLE videos ADD COLUMN badge_theme TEXT NOT NULL DEFAULT 'info'"); } catch (e) { }
try { db.exec("ALTER TABLE videos ADD COLUMN entities TEXT NOT NULL DEFAULT '[]'"); } catch (e) { }

export default db;
