-- ============================================================================
-- SETTLEXPERT CRM — COMPLETE IDEMPOTENT SUPABASE DEPLOYMENT SCHEMA (FIX 1–7)
-- Safe to run once or multiple times. Does NOT touch existing 'lenders' email
-- directory table; CRM client lender cases use 'client_lenders'.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Departments
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  head_manager_id TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Manager Types
CREATE TABLE IF NOT EXISTS manager_types (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  description TEXT,
  permissions_json TEXT DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Users
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'manager', 'employee', 'advocate', 'finance', 'finance_manager')),
  manager_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  team_id TEXT,
  manager_type_id TEXT REFERENCES manager_types(id) ON DELETE SET NULL,
  emp_or_mgr_id TEXT UNIQUE,
  profile_image TEXT,
  joining_date TEXT,
  id_type TEXT,
  id_front TEXT,
  id_back TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  monthly_target NUMERIC(12, 2),
  failed_login_attempts INTEGER DEFAULT 0,
  locked_until TIMESTAMPTZ,
  last_failed_login_at TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE departments DROP CONSTRAINT IF EXISTS fk_departments_head_manager;
ALTER TABLE departments ADD CONSTRAINT fk_departments_head_manager FOREIGN KEY (head_manager_id) REFERENCES users(id) ON DELETE SET NULL;

-- 4. Teams
CREATE TABLE IF NOT EXISTS teams (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  manager_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE users DROP CONSTRAINT IF EXISTS fk_users_team;
ALTER TABLE users ADD CONSTRAINT fk_users_team FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL;

-- 5. User Permissions
CREATE TABLE IF NOT EXISTS user_permissions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module TEXT NOT NULL,
  can_view INTEGER NOT NULL DEFAULT 1,
  can_create INTEGER NOT NULL DEFAULT 0,
  can_edit INTEGER NOT NULL DEFAULT 0,
  can_delete INTEGER NOT NULL DEFAULT 0,
  can_assign INTEGER NOT NULL DEFAULT 0,
  can_verify INTEGER NOT NULL DEFAULT 0,
  UNIQUE(user_id, module)
);

-- 6. Advocates
CREATE TABLE IF NOT EXISTS advocates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  advocate_id TEXT NOT NULL UNIQUE,
  mobile TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  registration_number TEXT NOT NULL UNIQUE,
  specialization TEXT NOT NULL,
  address TEXT,
  profile_image TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Fee Plans
CREATE TABLE IF NOT EXISTS fee_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  duration TEXT NOT NULL,
  default_fee NUMERIC(12, 2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  user_name TEXT,
  role TEXT,
  action TEXT NOT NULL,
  module TEXT NOT NULL,
  record_id TEXT,
  details_json TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 9. Leads
CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  lead_number TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  city TEXT,
  state TEXT,
  total_debt NUMERIC(12, 2) DEFAULT 0,
  monthly_income NUMERIC(12, 2) DEFAULT 0,
  service_needed TEXT,
  paying_emis TEXT DEFAULT 'Yes',
  harassment_calls TEXT DEFAULT 'No',
  employment_status TEXT DEFAULT 'Employed',
  employment_type TEXT DEFAULT 'Salaried',
  settlement_needed TEXT DEFAULT 'Yes',
  consultation_timing TEXT,
  credit_card_dues NUMERIC(12, 2) DEFAULT 0,
  personal_loan_dues NUMERIC(12, 2) DEFAULT 0,
  service_fee NUMERIC(12, 2) DEFAULT 0,
  bank_name TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  manager_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  employee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
  created_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 10. Follow-ups
CREATE TABLE IF NOT EXISTS follow_ups (
  id TEXT PRIMARY KEY,
  lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  user_name TEXT,
  call_status TEXT NOT NULL,
  interested_level TEXT,
  final_status TEXT NOT NULL,
  remark TEXT,
  next_follow_up_date TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 11. Clients
CREATE TABLE IF NOT EXISTS clients (
  id TEXT PRIMARY KEY,
  client_number TEXT UNIQUE NOT NULL,
  lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT NOT NULL,
  city TEXT,
  employment_status TEXT DEFAULT 'Employed',
  employment_type TEXT DEFAULT 'Salaried',
  total_debt NUMERIC(12, 2) DEFAULT 0,
  monthly_income NUMERIC(12, 2) DEFAULT 0,
  credit_card_dues NUMERIC(12, 2) DEFAULT 0,
  personal_loan_dues NUMERIC(12, 2) DEFAULT 0,
  loan_type TEXT DEFAULT 'Credit Card & Personal Loan',
  paying_emis TEXT DEFAULT 'Yes',
  harassment_calls TEXT DEFAULT 'No',
  settlement_needed TEXT DEFAULT 'Yes',
  consultation_timing TEXT,
  settlement_target NUMERIC(12, 2) DEFAULT 0,
  sx_fee NUMERIC(12, 2) DEFAULT 0,
  fees_date TEXT,
  fees_status TEXT DEFAULT 'Pending',
  pending_amount NUMERIC(12, 2) DEFAULT 0,
  total_received NUMERIC(12, 2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'dropped', 'closed')),
  case_status TEXT DEFAULT 'active' CHECK (case_status IN ('active', 'closed', 'on_hold', 'dropped')),
  notes TEXT,
  employee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  manager_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  advocate_id TEXT REFERENCES advocates(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 12. Client Lenders (CRM Lender Cases — isolated from email-directory 'lenders')
CREATE TABLE IF NOT EXISTS client_lenders (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  bank_name TEXT NOT NULL,
  account_last4 TEXT,
  loan_type TEXT,
  balance NUMERIC(12, 2) DEFAULT 0,
  default_date TEXT,
  status TEXT DEFAULT 'intimation_pending',
  lender_email TEXT,
  pdf_url TEXT,
  intimation_status TEXT DEFAULT 'pending',
  intimation_sent_at TEXT,
  intimation_sent_by TEXT,
  intimation_mail_ref TEXT,
  dnd_status TEXT DEFAULT 'pending',
  dnd_sent_at TEXT,
  dnd_sent_by TEXT,
  dnd_mail_ref TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 13. Agreements
CREATE TABLE IF NOT EXISTS agreements (
  id TEXT PRIMARY KEY,
  agreement_number TEXT UNIQUE NOT NULL,
  client_id TEXT REFERENCES clients(id) ON DELETE CASCADE,
  fee_plan_id TEXT REFERENCES fee_plans(id) ON DELETE SET NULL,
  name TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  pin_number TEXT,
  dob TEXT,
  start_date TEXT,
  end_date TEXT,
  total_fee NUMERIC(12, 2) NOT NULL,
  monthly_fee NUMERIC(12, 2) DEFAULT 0,
  resolution_duration TEXT,
  prepared_by TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'sent', 'signed', 'active', 'completed', 'cancelled')),
  agreement_body TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 14. Monthly Payment Records & History
CREATE TABLE IF NOT EXISTS monthly_payment_records (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  agreement_id TEXT REFERENCES agreements(id) ON DELETE SET NULL,
  month_number INTEGER NOT NULL,
  due_date TEXT NOT NULL,
  expected_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  received_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_date TEXT,
  payment_status TEXT NOT NULL DEFAULT 'Pending' CHECK (payment_status IN ('Pending', 'Partially Paid', 'Paid', 'Overdue')),
  remarks TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS monthly_payment_history (
  id TEXT PRIMARY KEY,
  monthly_record_id TEXT NOT NULL REFERENCES monthly_payment_records(id) ON DELETE CASCADE,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  agreement_id TEXT REFERENCES agreements(id) ON DELETE SET NULL,
  month_number INTEGER NOT NULL,
  payment_date TEXT NOT NULL,
  amount_received NUMERIC(12, 2) NOT NULL,
  cumulative_received NUMERIC(12, 2) NOT NULL,
  payment_status TEXT NOT NULL,
  remarks TEXT,
  updated_by_id TEXT,
  updated_by_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 15. Payments
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  receipt_number TEXT UNIQUE,
  client_id TEXT REFERENCES clients(id) ON DELETE CASCADE,
  agreement_id TEXT REFERENCES agreements(id) ON DELETE SET NULL,
  amount NUMERIC(12, 2) NOT NULL,
  payment_method TEXT NOT NULL,
  transaction_id TEXT,
  status TEXT NOT NULL DEFAULT 'pending_verification' CHECK (status IN ('pending_verification', 'verified', 'rejected')),
  verified_by TEXT,
  verified_at TIMESTAMPTZ,
  payment_date TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 16. Tasks & Assignment/Notification Tables
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  module TEXT,
  priority TEXT DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS client_assignments (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  role_type TEXT NOT NULL,
  assigned_to_id TEXT,
  assigned_to_name TEXT,
  assigned_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS complaints_notices (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  lender_name TEXT,
  type TEXT NOT NULL CHECK (type IN ('harassment_call', 'legal_notice', 'demand_notice', 'other')),
  received_date TEXT,
  description TEXT,
  file_url TEXT,
  file_name TEXT,
  deadline TEXT,
  assigned_advocate_id TEXT,
  reply_sent_date TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'reply_sent', 'closed')),
  created_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS documents (
  id TEXT PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  lender_id TEXT REFERENCES client_lenders(id) ON DELETE SET NULL,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('kyc', 'agreement', 'intimation_dnd', 'complaint_proof', 'settlement_letter', 'noc', 'other')),
  title TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_name TEXT,
  uploaded_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================================
-- IDEMPOTENT ALTER STATEMENTS (Fix 2–7 columns if tables already existed)
-- ============================================================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS monthly_target NUMERIC(12, 2);

ALTER TABLE leads ADD COLUMN IF NOT EXISTS whatsapp TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS source TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS monthly_emi NUMERIC(12, 2);
ALTER TABLE leads ADD COLUMN IF NOT EXISTS missed_emis INTEGER;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS salary_date TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS priority TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS next_follow_up_at TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS last_remark TEXT;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS fees_paid INTEGER DEFAULT 0;

ALTER TABLE clients ADD COLUMN IF NOT EXISTS occupation TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS is_married TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS living_with TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS accommodation TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS spouse_phone TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS num_lenders INTEGER;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS salary_account_bank TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS salary_date TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS auto_debit_lenders TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS blank_cheque_lenders TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS spouse_monthly_income NUMERIC(12, 2);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS parents_monthly_income NUMERIC(12, 2);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS other_monthly_income NUMERIC(12, 2);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS family_monthly_income NUMERIC(12, 2);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS family_monthly_expenses NUMERIC(12, 2);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS monthly_emi NUMERIC(12, 2);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS emi_income_ratio NUMERIC(6, 2);
ALTER TABLE clients ADD COLUMN IF NOT EXISTS emi_management_earlier TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS loan_reasons TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS default_reasons TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS settlement_fund_source TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS onboarding_points_explained TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS agreed_truecaller TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS agreed_cctv TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS spouse_aware TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS parents_aware TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS early_drop_likelihood TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS onboarding_comments TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS onboarding_advocate_name TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS onboarding_advocate_email TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS preferred_third_location TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS finance_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS portal_locked INTEGER DEFAULT 0;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS portal_lock_reason TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS portal_locked_by TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS portal_locked_at TEXT;

ALTER TABLE payments ADD COLUMN IF NOT EXISTS collected_by TEXT;

-- Indexes
CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_employee ON leads(employee_id);
CREATE INDEX IF NOT EXISTS idx_clients_employee ON clients(employee_id);
CREATE INDEX IF NOT EXISTS idx_client_lenders_client ON client_lenders(client_id);
CREATE INDEX IF NOT EXISTS idx_payments_client ON payments(client_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at);
