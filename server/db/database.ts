import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DB_PATH = process.env.RE01_DB_PATH
  ? path.resolve(process.env.RE01_DB_PATH)
  : path.join(path.resolve(process.cwd(), 'data'), 're01_valuation.sqlite');
const DATA_DIR = path.dirname(DB_PATH);

let dbInstance: DatabaseSync | null = null;

export function getDb(customPath?: string): DatabaseSync {
  if (customPath) {
    const dir = path.dirname(customPath);
    if (customPath !== ':memory:' && !fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const db = new DatabaseSync(customPath);
    initSchema(db);
    return db;
  }

  if (!dbInstance) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    dbInstance = new DatabaseSync(DB_PATH);
    dbInstance.exec('PRAGMA journal_mode = WAL;');
    dbInstance.exec('PRAGMA foreign_keys = ON;');
    initSchema(dbInstance);
  }
  return dbInstance;
}

export function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('director','reviewer','inspector','agency')),
      department TEXT NOT NULL,
      license_no TEXT,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      permissions_json TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS zones (
      id TEXT PRIMARY KEY,
      city TEXT NOT NULL,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      center_lng REAL NOT NULL,
      center_lat REAL NOT NULL,
      residential_avg REAL,
      commercial_avg REAL,
      admin_avg REAL,
      industrial_avg REAL,
      hotel_avg REAL,
      land_avg REAL,
      confidence INTEGER NOT NULL,
      case_count INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      last_updated TEXT NOT NULL,
      settings_version INTEGER NOT NULL DEFAULT 4
    );

    CREATE TABLE IF NOT EXISTS properties (
      id TEXT PRIMARY KEY,
      zone_id TEXT NOT NULL,
      city TEXT NOT NULL,
      district TEXT NOT NULL,
      title TEXT NOT NULL,
      usage TEXT NOT NULL CHECK(usage IN ('سكني','تجاري','إداري','صناعي','فندقي','أراضي')),
      property_type TEXT NOT NULL,
      area_m2 REAL NOT NULL,
      floor INTEGER NOT NULL DEFAULT 0,
      rooms INTEGER NOT NULL DEFAULT 0,
      finishing TEXT NOT NULL,
      view_type TEXT NOT NULL,
      year_built INTEGER NOT NULL,
      utilities TEXT NOT NULL,
      structural_state TEXT NOT NULL,
      price_total REAL NOT NULL,
      price_per_m2 REAL NOT NULL,
      monthly_rent REAL,
      is_installment INTEGER NOT NULL DEFAULT 0,
      installment_years INTEGER NOT NULL DEFAULT 0,
      source_type TEXT NOT NULL CHECK(source_type IN ('صفقة موثقة','معاينة ميدانية','طرح حكومي','إعلان مؤشر')),
      source_label TEXT NOT NULL,
      recorded_date TEXT NOT NULL,
      lng REAL NOT NULL,
      lat REAL NOT NULL,
      image_hash TEXT,
      photos_json TEXT,
      inspector_notes TEXT,
      entered_by TEXT,
      is_excluded INTEGER NOT NULL DEFAULT 0,
      exclude_reason TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY(zone_id) REFERENCES zones(id)
    );

    CREATE TABLE IF NOT EXISTS settings_versions (
      version INTEGER PRIMARY KEY,
      created_by TEXT NOT NULL,
      created_by_role TEXT NOT NULL,
      reason TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 0,
      config_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS valuations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      user_name TEXT NOT NULL,
      user_role TEXT NOT NULL,
      zone_id TEXT NOT NULL,
      city TEXT NOT NULL,
      scope_json TEXT NOT NULL,
      basis_of_value TEXT NOT NULL,
      input_json TEXT NOT NULL,
      result_json TEXT NOT NULL,
      settings_version INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'indicative',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS zone_change_requests (
      id TEXT PRIMARY KEY,
      zone_id TEXT NOT NULL,
      zone_name TEXT NOT NULL,
      proposed_by TEXT NOT NULL,
      proposed_by_name TEXT NOT NULL,
      field_name TEXT NOT NULL,
      field_label TEXT NOT NULL,
      old_value REAL NOT NULL,
      new_value REAL NOT NULL,
      change_pct REAL NOT NULL,
      requires_alert INTEGER NOT NULL DEFAULT 0,
      reason TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('draft','reviewed','approved','published','rejected')),
      reviewed_by TEXT,
      reviewed_by_name TEXT,
      approved_by TEXT,
      approved_by_name TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(zone_id) REFERENCES zones(id)
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      before_json TEXT,
      after_json TEXT,
      settings_version INTEGER,
      prev_hash TEXT NOT NULL,
      entry_hash TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_properties_zone ON properties(zone_id);
    CREATE INDEX IF NOT EXISTS idx_properties_usage ON properties(usage);
    CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON audit_log(timestamp DESC);
  `);

  // Safe backwards-compatible migration for existing SQLite files
  const userCols = (db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>).map((c) => c.name);
  if (!userCols.includes('permissions_json')) {
    db.exec('ALTER TABLE users ADD COLUMN permissions_json TEXT;');
  }
  if (!userCols.includes('is_active')) {
    db.exec('ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;');
  }
  if (!userCols.includes('updated_at')) {
    db.exec('ALTER TABLE users ADD COLUMN updated_at TEXT;');
  }

  // Strict G2G Migration (Dec 10 Official Q&A): safely migrate legacy 'citizen' role constraint -> 'agency' without losing custom users!
  const usersTableSql = (
    db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'").get() as { sql?: string } | undefined
  )?.sql || '';
  if (usersTableSql.includes("'citizen'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN TRANSACTION;');
    try {
      db.exec(`
        CREATE TABLE users_g2g_new (
          id TEXT PRIMARY KEY,
          email TEXT UNIQUE NOT NULL,
          name TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('director','reviewer','inspector','agency')),
          department TEXT NOT NULL,
          license_no TEXT,
          password_hash TEXT NOT NULL,
          password_salt TEXT NOT NULL,
          permissions_json TEXT,
          is_active INTEGER NOT NULL DEFAULT 1,
          updated_at TEXT,
          created_at TEXT NOT NULL
        );
        INSERT INTO users_g2g_new (id, email, name, role, department, license_no, password_hash, password_salt, permissions_json, is_active, updated_at, created_at)
        SELECT id, email, name,
               CASE WHEN role = 'citizen' THEN 'agency' ELSE role END,
               department, license_no, password_hash, password_salt, permissions_json, is_active, updated_at, created_at
        FROM users;
        DROP TABLE users;
        ALTER TABLE users_g2g_new RENAME TO users;
      `);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
}
