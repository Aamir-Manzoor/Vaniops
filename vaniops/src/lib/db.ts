import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { AuditEventType, Role } from './types';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'vaniops.db');

let _db: DatabaseSync | null = null;

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      title TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('VP_OPERATIONS','SITE_MANAGER','PROCUREMENT_COMPLIANCE','SYSTEM_ADMIN')),
      site_id TEXT NOT NULL DEFAULT 'ALL',
      allowed_tiers TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('SOP','VENDOR_SLA','COMPLIANCE','EXEC_MEMO')),
      tier TEXT NOT NULL CHECK(tier IN ('L1_PUBLIC','L2_SITE_OPS','L3_CONTRACT_SLA','L4_EXECUTIVE')),
      site_scope TEXT NOT NULL DEFAULT 'ALL',
      uploaded_by TEXT NOT NULL REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS document_chunks (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      section_ref TEXT NOT NULL,
      content TEXT NOT NULL,
      embedding_json TEXT
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS document_chunks_fts USING fts5(
      chunk_id UNINDEXED,
      document_id UNINDEXED,
      section_ref,
      content
    );

    CREATE TABLE IF NOT EXISTS kpi_snapshots (
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL,
      snapshot_date TEXT NOT NULL,
      cold_chain_compliance_pct REAL NOT NULL,
      on_time_dispatch_pct REAL NOT NULL,
      temp_excursions_count INTEGER NOT NULL,
      stockout_skus_count INTEGER NOT NULL,
      primary_carrier TEXT NOT NULL,
      financial_risk_inr INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vendor_slas (
      id TEXT PRIMARY KEY,
      vendor_name TEXT NOT NULL,
      contract_ref TEXT NOT NULL,
      breach_type TEXT NOT NULL,
      clause_number TEXT NOT NULL,
      threshold_rule TEXT NOT NULL,
      penalty_per_breach_inr INTEGER NOT NULL,
      document_id TEXT REFERENCES documents(id)
    );

    CREATE TABLE IF NOT EXISTS decision_briefs (
      id TEXT PRIMARY KEY,
      session_id TEXT,
      title TEXT NOT NULL,
      site_id TEXT NOT NULL,
      root_cause TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      estimated_impact_inr INTEGER NOT NULL,
      citation_ids TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('DRAFT','PENDING_APPROVAL','APPROVED','REJECTED','ESCALATED')),
      created_by TEXT NOT NULL REFERENCES users(id),
      approved_by TEXT REFERENCES users(id),
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      event_type TEXT NOT NULL CHECK(event_type IN ('VOICE_SESSION','TOOL_CALL','ACCESS_DENIED','DECISION_CREATED','DECISION_APPROVED','DOC_UPLOADED')),
      user_id TEXT NOT NULL REFERENCES users(id),
      user_role TEXT NOT NULL,
      resource TEXT NOT NULL,
      details_json TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);
}

export function getDb(): DatabaseSync {
  if (_db) return _db;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new DatabaseSync(DB_PATH);
  initSchema(db);
  _db = db;

  // Auto-seed if users table is empty
  const row = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  if (row.cnt === 0) {
    // Dynamic import avoids circular dependency during CLI seed runs
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { seedDatabase } = require('./seed') as { seedDatabase: (d: DatabaseSync) => void };
    seedDatabase(db);
  }
  return _db;
}

export function logAudit(params: {
  eventType: AuditEventType;
  userId: string;
  userRole: Role;
  resource: string;
  details: Record<string, unknown>;
}) {
  const db = getDb();
  const id = `AUD-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(
    `INSERT INTO audit_logs (id, event_type, user_id, user_role, resource, details_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.eventType,
    params.userId,
    params.userRole,
    params.resource,
    JSON.stringify(params.details)
  );
  return id;
}

export function getDbPath() {
  return DB_PATH;
}
