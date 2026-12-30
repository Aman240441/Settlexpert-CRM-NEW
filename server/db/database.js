const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'settl_expert.db');
const db = new Database(dbPath);
db.pragma('foreign_keys = ON');

// Safe idempotent migration for 36-question client onboarding columns
const ONBOARDING_COLUMNS = [
  ['occupation', 'TEXT'],
  ['is_married', 'TEXT'],
  ['living_with', 'TEXT'],
  ['accommodation', 'TEXT'],
  ['spouse_phone', 'TEXT'],
  ['num_lenders', 'INTEGER'],
  ['salary_account_bank', 'TEXT'],
  ['salary_date', 'TEXT'],
  ['auto_debit_lenders', 'TEXT'],
  ['blank_cheque_lenders', 'TEXT'],
  ['spouse_monthly_income', 'REAL'],
  ['parents_monthly_income', 'REAL'],
  ['other_monthly_income', 'REAL'],
  ['family_monthly_income', 'REAL'],
  ['family_monthly_expenses', 'REAL'],
  ['monthly_emi', 'REAL'],
  ['emi_income_ratio', 'REAL'],
  ['emi_management_earlier', 'TEXT'],
  ['loan_reasons', 'TEXT'],
  ['default_reasons', 'TEXT'],
  ['settlement_fund_source', 'TEXT'],
  ['onboarding_points_explained', 'TEXT'],
  ['agreed_truecaller', 'TEXT'],
  ['agreed_cctv', 'TEXT'],
  ['spouse_aware', 'TEXT'],
  ['parents_aware', 'TEXT'],
  ['early_drop_likelihood', 'TEXT'],
  ['onboarding_comments', 'TEXT'],
  ['onboarding_advocate_name', 'TEXT'],
  ['onboarding_advocate_email', 'TEXT'],
  ['preferred_third_location', 'TEXT'],
];

const LEAD_PIPELINE_COLUMNS = [
  ['whatsapp', 'TEXT'],
  ['source', 'TEXT'],
  ['monthly_emi', 'REAL'],
  ['missed_emis', 'INTEGER'],
  ['salary_date', 'TEXT'],
  ['priority', 'TEXT'],
  ['next_follow_up_at', 'TEXT'],
  ['last_remark', 'TEXT'],
  ['fees_paid', 'INTEGER DEFAULT 0'],
];

const LENDER_TRACKER_COLUMNS = [
  ['account_last4', 'TEXT'],
  ['intimation_status', "TEXT DEFAULT 'pending'"],
  ['intimation_sent_at', 'TEXT'],
  ['intimation_sent_by', 'TEXT'],
  ['intimation_mail_ref', 'TEXT'],
  ['dnd_status', "TEXT DEFAULT 'pending'"],
  ['dnd_sent_at', 'TEXT'],
  ['dnd_sent_by', 'TEXT'],
  ['dnd_mail_ref', 'TEXT'],
];

function addMissingColumns(table, cols) {
  const existing = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name));
  for (const [col, type] of cols) {
    if (!existing.has(col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
    }
  }
}

try {
  addMissingColumns('clients', [
    ...ONBOARDING_COLUMNS,
    ['finance_id', 'TEXT'],
    ['portal_locked', 'INTEGER DEFAULT 0'],
    ['portal_lock_reason', 'TEXT'],
    ['portal_locked_by', 'TEXT'],
    ['portal_locked_at', 'TEXT'],
  ]);
  addMissingColumns('leads', LEAD_PIPELINE_COLUMNS);
  addMissingColumns('lenders', LENDER_TRACKER_COLUMNS);
  addMissingColumns('payments', [['collected_by', 'TEXT']]);
  addMissingColumns('users', [['monthly_target', 'REAL']]);
  db.exec(`
    CREATE TABLE IF NOT EXISTS client_assignments (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL,
      role_type TEXT NOT NULL,
      assigned_to_id TEXT,
      assigned_to_name TEXT,
      assigned_by TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS complaints_notices (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL,
      lender_name TEXT,
      type TEXT NOT NULL,
      received_date TEXT,
      description TEXT,
      file_url TEXT,
      file_name TEXT,
      deadline TEXT,
      assigned_advocate_id TEXT,
      reply_sent_date TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      created_by TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL,
      lender_id TEXT,
      doc_type TEXT NOT NULL,
      title TEXT NOT NULL,
      file_url TEXT NOT NULL,
      file_name TEXT,
      uploaded_by TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);
} catch (e) {
  console.warn('[DB Migration] columns:', e.message);
}

module.exports = db;
