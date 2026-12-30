const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const db = require('../db/database');
const { authenticateToken, requireAdmin, getManagerScope, logAudit } = require('../middleware/auth');

// --- LEADS ---
function canAccessLead(req, lead) {
  if (!req.user || !lead) return false;
  if (req.user.role === 'admin') return true;
  if (req.user.role === 'employee') return lead.employee_id === req.user.id;
  if (req.user.role === 'manager') {
    const scope = getManagerScope(req);
    return lead.manager_id === req.user.id || scope.employeeIds.includes(lead.employee_id);
  }
  return false;
}

const istNow = () => new Date(Date.now() + 5.5 * 3600 * 1000);
const istTodayStr = () => istNow().toISOString().slice(0, 10);
const istNowStr = () => istNow().toISOString().slice(0, 16);

router.get('/leads/check-duplicate', authenticateToken, (req, res) => {
  try {
    const digits = String(req.query.phone || '').replace(/\D/g, '').slice(-10);
    if (digits.length < 7) return res.json({ duplicate: false });
    const match = db.prepare(`
      SELECT l.id, l.lead_number, l.name, l.phone, COALESCE(e.name, m.name, 'Unassigned') as owner_name
      FROM leads l
      LEFT JOIN users e ON l.employee_id = e.id
      LEFT JOIN users m ON l.manager_id = m.id
      WHERE REPLACE(REPLACE(REPLACE(l.phone, ' ', ''), '-', ''), '+', '') LIKE ?
      LIMIT 1
    `).get(`%${digits}`);
    if (!match) return res.json({ duplicate: false });
    res.json({ duplicate: true, lead: match });
  } catch (err) {
    res.status(500).json({ error: 'Duplicate check failed' });
  }
});

router.get('/leads', authenticateToken, (req, res) => {
  try {
    const role = req.user.role;
    if (!['admin', 'manager', 'employee'].includes(role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { search, status, source, counsellor, city, followup } = req.query;
    const where = [];
    const params = [];

    if (role === 'employee') {
      where.push('l.employee_id = ?');
      params.push(req.user.id);
    } else if (role === 'manager') {
      const scope = getManagerScope(req);
      if (scope.employeeIds.length > 0) {
        where.push(`(l.manager_id = ? OR l.employee_id IN (${scope.employeeIds.map(() => '?').join(',')}))`);
        params.push(req.user.id, ...scope.employeeIds);
      } else {
        where.push('l.manager_id = ?');
        params.push(req.user.id);
      }
    }

    if (search) {
      const s = `%${String(search).trim()}%`;
      where.push('(l.name LIKE ? OR l.phone LIKE ? OR l.lead_number LIKE ?)');
      params.push(s, s, s);
    }
    if (status) {
      where.push('l.status = ?');
      params.push(status);
    }
    if (source) {
      where.push('l.source = ?');
      params.push(source);
    }
    if (city) {
      where.push('LOWER(l.city) LIKE ?');
      params.push(`%${String(city).trim().toLowerCase()}%`);
    }
    if (counsellor && role !== 'employee') {
      where.push('l.employee_id = ?');
      params.push(counsellor);
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    let leads = db.prepare(`
      SELECT l.*, 
             m.name as manager_name,
             e.name as employee_name,
             d.name as department_name
      FROM leads l
      LEFT JOIN users m ON l.manager_id = m.id
      LEFT JOIN users e ON l.employee_id = e.id
      LEFT JOIN departments d ON l.department_id = d.id
      ${whereSql}
      ORDER BY l.created_at DESC
    `).all(...params);

    const today = istTodayStr();
    const nowStr = istNowStr();
    leads = leads.map((l) => {
      const nf = l.next_follow_up_at || '';
      const isOverdue = Boolean(nf && l.status !== 'converted' && l.status !== 'dropped' && nf.slice(0, 16) < nowStr);
      const isDueToday = Boolean(nf && l.status !== 'converted' && l.status !== 'dropped' && nf.slice(0, 10) === today);
      return { ...l, is_overdue: isOverdue, is_due_today: isDueToday };
    });

    if (followup === 'today') {
      leads = leads.filter((l) => l.is_overdue || l.is_due_today);
    } else if (followup === 'overdue') {
      leads = leads.filter((l) => l.is_overdue);
    }

    // Overdue follow-ups always on top, then due today, then newest
    leads.sort((a, b) => {
      if (a.is_overdue !== b.is_overdue) return a.is_overdue ? -1 : 1;
      if (a.is_due_today !== b.is_due_today) return a.is_due_today ? -1 : 1;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });

    res.json({ leads });
  } catch (err) {
    console.error('GET /leads error:', err);
    res.status(500).json({ error: 'Failed to fetch leads' });
  }
});

router.post('/leads', authenticateToken, (req, res) => {
  try {
    if (!['admin', 'manager', 'employee'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const {
      name, phone, whatsapp, email, city, source, bank_name,
      loan_amount, monthly_emi, missed_emis, monthly_income, salary_date,
      employment_type, priority, last_remark, next_follow_up_at,
      status = 'new', manager_id, employee_id, department_id
    } = req.body;
    if (!name || !phone) return res.status(400).json({ error: 'Name and phone are required' });

    const digits = String(phone).replace(/\D/g, '').slice(-10);
    if (digits.length >= 7) {
      const dup = db.prepare(`
        SELECT l.id, l.lead_number, COALESCE(e.name, m.name, 'Unassigned') as owner_name
        FROM leads l
        LEFT JOIN users e ON l.employee_id = e.id
        LEFT JOIN users m ON l.manager_id = m.id
        WHERE REPLACE(REPLACE(REPLACE(l.phone, ' ', ''), '-', ''), '+', '') LIKE ?
        LIMIT 1
      `).get(`%${digits}`);
      if (dup) {
        return res.status(409).json({
          error: `Duplicate phone: already exists as ${dup.lead_number} (Owner: ${dup.owner_name})`,
          duplicateLead: dup
        });
      }
    }

    const id = 'lead-' + uuidv4().slice(0, 8);
    const count = db.prepare(`SELECT COUNT(*) as count FROM leads`).get().count + 1;
    const leadNumber = `LD-${new Date().getFullYear()}-${String(count).padStart(3, '0')}`;
    const empId = req.user.role === 'employee' ? req.user.id : (employee_id || null);
    const mgrId = req.user.role === 'manager' ? req.user.id : (manager_id || null);
    const safeStatus = status === 'converted' ? 'new' : status;

    db.prepare(`
      INSERT INTO leads (
        id, lead_number, name, email, phone, whatsapp, city, source, bank_name,
        loan_amount, total_debt, monthly_emi, missed_emis, monthly_income, salary_date,
        employment_type, priority, last_remark, next_follow_up_at, status,
        manager_id, employee_id, department_id, created_by
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id, leadNumber, String(name).trim(), email || null, String(phone).trim(), whatsapp || null,
      city || null, source || null, bank_name || null,
      toNumOrNull(loan_amount), toNumOrNull(loan_amount), toNumOrNull(monthly_emi),
      toNumOrNull(missed_emis, true), toNumOrNull(monthly_income), salary_date || null,
      employment_type || null, priority || null, last_remark || null, next_follow_up_at || null,
      safeStatus, mgrId, empId, department_id || null, req.user.name
    );

    if (last_remark || next_follow_up_at) {
      db.prepare(`
        INSERT INTO follow_ups (id, lead_id, user_id, user_name, call_status, final_status, remark, next_follow_up_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run('fu-' + uuidv4().slice(0, 8), id, req.user.id, req.user.name, 'Initial', safeStatus, last_remark || null, next_follow_up_at || null);
    }

    logAudit(req, 'Lead Created', 'Leads', id, { leadNumber, name });
    res.status(201).json({ message: 'Lead created successfully', id, lead_number: leadNumber });
  } catch (err) {
    console.error('POST /leads error:', err);
    res.status(500).json({ error: 'Failed to create lead' });
  }
});

router.patch('/leads/:id/status', authenticateToken, (req, res) => {
  try {
    const lead = db.prepare(`SELECT * FROM leads WHERE id = ?`).get(req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found' });
    if (!canAccessLead(req, lead)) return res.status(403).json({ error: 'Forbidden' });

    const { status } = req.body;
    const allowed = ['new', 'follow_up', 'agreement_sent', 'fees_waiting', 'fees_paid', 'converted', 'dropped'];
    if (!allowed.includes(status)) return res.status(400).json({ error: 'Invalid stage status' });

    const isFeesPaid = lead.fees_paid === 1 || lead.status === 'fees_paid' || status === 'fees_paid';
    if (status === 'converted' && !isFeesPaid) {
      return res.status(400).json({ error: 'Cannot move to Client before fees are paid.' });
    }

    const feesPaidFlag = status === 'fees_paid' ? 1 : (lead.fees_paid || 0);
    db.prepare(`UPDATE leads SET status = ?, fees_paid = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
      .run(status, feesPaidFlag, req.params.id);

    logAudit(req, 'Lead Stage Updated', 'Leads', req.params.id, { from: lead.status, to: status });
    res.json({ message: 'Lead status updated', status, fees_paid: feesPaidFlag });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update lead status' });
  }
});

router.get('/leads/:id/follow-ups', authenticateToken, (req, res) => {
  try {
    const lead = db.prepare(`SELECT * FROM leads WHERE id = ?`).get(req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found' });
    if (!canAccessLead(req, lead)) return res.status(403).json({ error: 'Forbidden' });

    const followUps = db.prepare(`
      SELECT * FROM follow_ups WHERE lead_id = ? ORDER BY created_at DESC
    `).all(req.params.id);
    res.json({ followUps });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch follow-ups' });
  }
});

router.post('/leads/:id/follow-ups', authenticateToken, (req, res) => {
  try {
    const lead = db.prepare(`SELECT * FROM leads WHERE id = ?`).get(req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found' });
    if (!canAccessLead(req, lead)) return res.status(403).json({ error: 'Forbidden' });

    const { call_status = 'Connected', final_status, remark, next_follow_up_at } = req.body;
    if (!remark && !next_follow_up_at) {
      return res.status(400).json({ error: 'Remark or next follow-up date/time is required' });
    }
    const nextStage = final_status || (lead.status === 'new' ? 'follow_up' : lead.status);
    if (nextStage === 'converted' && lead.fees_paid !== 1 && lead.status !== 'fees_paid') {
      return res.status(400).json({ error: 'Cannot move to Client before fees are paid.' });
    }

    const fuId = 'fu-' + uuidv4().slice(0, 8);
    db.prepare(`
      INSERT INTO follow_ups (id, lead_id, user_id, user_name, call_status, final_status, remark, next_follow_up_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(fuId, req.params.id, req.user.id, req.user.name, call_status, nextStage, remark || null, next_follow_up_at || null);

    db.prepare(`
      UPDATE leads
      SET status = ?,
          last_remark = COALESCE(?, last_remark),
          next_follow_up_at = COALESCE(?, next_follow_up_at),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(nextStage, remark || null, next_follow_up_at || null, req.params.id);

    logAudit(req, 'Follow-up Logged', 'Leads', req.params.id, { call_status, nextStage, next_follow_up_at });
    res.status(201).json({ message: 'Follow-up saved', id: fuId });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save follow-up' });
  }
});

router.post('/leads/:id/convert', authenticateToken, (req, res) => {
  try {
    const lead = db.prepare(`SELECT * FROM leads WHERE id = ?`).get(req.params.id);
    if (!lead) return res.status(404).json({ error: 'Lead not found' });
    if (!canAccessLead(req, lead)) return res.status(403).json({ error: 'Forbidden' });
    if (lead.status === 'converted') return res.status(400).json({ error: 'Lead is already converted' });

    if (lead.fees_paid !== 1 && lead.status !== 'fees_paid') {
      return res.status(400).json({ error: 'Cannot move to Client before fees are paid.' });
    }

    const clientId = 'cli-' + uuidv4().slice(0, 8);
    const count = db.prepare(`SELECT COUNT(*) as count FROM clients`).get().count + 1;
    const clientNumber = `CL-${String(8800 + count)}`;

    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO clients (
          id, client_number, lead_id, name, email, phone, city,
          total_debt, monthly_income, employment_type, fees_status,
          status, manager_id, employee_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Paid', 'active', ?, ?)
      `).run(
        clientId, clientNumber, lead.id, lead.name, lead.email || null, lead.phone, lead.city || null,
        lead.loan_amount || lead.total_debt || null, lead.monthly_income || null,
        lead.employment_type || null, lead.manager_id || null, lead.employee_id || null
      );
      db.prepare(`UPDATE leads SET status = 'converted', updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(lead.id);
    });
    tx();

    logAudit(req, 'Lead Converted to Client', 'Leads', lead.id, { clientId, clientNumber });
    res.status(201).json({ message: 'Lead converted to client', clientId, client_number: clientNumber });
  } catch (err) {
    console.error('POST /leads/:id/convert error:', err);
    res.status(500).json({ error: 'Failed to convert lead' });
  }
});

router.get('/my-target', authenticateToken, (req, res) => {
  try {
    const u = db.prepare(`SELECT id, name, monthly_target FROM users WHERE id = ?`).get(req.user.id);
    res.json({ monthly_target: u?.monthly_target ?? null });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch target' });
  }
});

// --- CLIENTS ---
function canAccessClient(req, client) {
  if (!req.user || !client) return false;
  if (req.user.role === 'admin') return true;
  if (req.user.role === 'employee') return client.employee_id === req.user.id;
  if (req.user.role === 'manager') {
    const scope = getManagerScope(req);
    return client.manager_id === req.user.id || scope.employeeIds.includes(client.employee_id);
  }
  return false;
}

const ONBOARDING_TEXT_FIELDS = [
  'name', 'email', 'phone', 'occupation', 'is_married', 'living_with',
  'accommodation', 'spouse_phone', 'salary_account_bank', 'salary_date',
  'auto_debit_lenders', 'blank_cheque_lenders', 'emi_management_earlier',
  'loan_reasons', 'default_reasons', 'settlement_fund_source',
  'onboarding_points_explained', 'agreed_truecaller', 'agreed_cctv',
  'spouse_aware', 'parents_aware', 'early_drop_likelihood',
  'onboarding_comments', 'onboarding_advocate_name',
  'onboarding_advocate_email', 'preferred_third_location',
];

const ONBOARDING_NUM_FIELDS = [
  'total_debt', 'num_lenders', 'monthly_income', 'spouse_monthly_income',
  'parents_monthly_income', 'other_monthly_income', 'family_monthly_expenses', 'monthly_emi',
];

const toNumOrNull = (val, isInt = false) => {
  if (val === '' || val === null || val === undefined) return null;
  const n = isInt ? parseInt(val, 10) : parseFloat(val);
  return Number.isFinite(n) ? n : null;
};

const ALL_36_FIELDS = [...ONBOARDING_TEXT_FIELDS, ...ONBOARDING_NUM_FIELDS, 'family_monthly_income', 'emi_income_ratio'];
function countOnboardingDone(c) {
  if (!c) return 0;
  return ALL_36_FIELDS.filter((k) => c[k] !== null && c[k] !== undefined && String(c[k]).trim() !== '').length;
}

router.get('/clients', authenticateToken, (req, res) => {
  try {
    const role = req.user.role;
    if (!['admin', 'manager', 'employee', 'advocate'].includes(role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    let where = '';
    const params = [];
    if (role === 'employee') {
      where = 'WHERE c.employee_id = ?';
      params.push(req.user.id);
    } else if (role === 'advocate') {
      where = 'WHERE c.advocate_id = ?';
      params.push(req.user.id);
    } else if (role === 'manager') {
      const scope = getManagerScope(req);
      const ids = scope.employeeIds;
      if (ids.length > 0) {
        where = `WHERE (c.manager_id = ? OR c.employee_id IN (${ids.map(() => '?').join(',')}))`;
        params.push(req.user.id, ...ids);
      } else {
        where = 'WHERE c.manager_id = ?';
        params.push(req.user.id);
      }
    }
    const rows = db.prepare(`
      SELECT c.*, 
             fp.name as fee_plan_name,
             m.name as manager_name,
             e.name as employee_name,
             f.name as finance_name,
             COALESCE(a.name, au.name) as advocate_name,
             (SELECT COUNT(*) FROM lenders l WHERE l.client_id = c.id) as lender_count,
             (SELECT COUNT(*) FROM lenders l WHERE l.client_id = c.id AND (COALESCE(l.intimation_status,'pending') = 'pending' OR COALESCE(l.dnd_status,'pending') = 'pending')) as intimation_pending_count
      FROM clients c
      LEFT JOIN fee_plans fp ON c.fee_plan_id = fp.id
      LEFT JOIN users m ON c.manager_id = m.id
      LEFT JOIN users e ON c.employee_id = e.id
      LEFT JOIN users f ON c.finance_id = f.id
      LEFT JOIN advocates a ON c.advocate_id = a.id
      LEFT JOIN users au ON c.advocate_id = au.id
      ${where}
      ORDER BY c.created_at DESC
    `).all(...params);
    const clients = rows.map((c) => ({ ...c, onboarding_done: countOnboardingDone(c) }));
    res.json({ clients });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch clients' });
  }
});

router.get('/clients/:id', authenticateToken, (req, res) => {
  try {
    const client = db.prepare(`
      SELECT c.*, fp.name as fee_plan_name, m.name as manager_name,
             e.name as employee_name, f.name as finance_name,
             COALESCE(a.name, au.name) as advocate_name
      FROM clients c
      LEFT JOIN fee_plans fp ON c.fee_plan_id = fp.id
      LEFT JOIN users m ON c.manager_id = m.id
      LEFT JOIN users e ON c.employee_id = e.id
      LEFT JOIN users f ON c.finance_id = f.id
      LEFT JOIN advocates a ON c.advocate_id = a.id
      LEFT JOIN users au ON c.advocate_id = au.id
      WHERE c.id = ?
    `).get(req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found' });
    if (!canAccessClient(req, client)) return res.status(403).json({ error: 'Forbidden' });
    const lenders = db.prepare(`SELECT * FROM lenders WHERE client_id = ? ORDER BY created_at DESC`).all(req.params.id);
    const assignments = db.prepare(`SELECT * FROM client_assignments WHERE client_id = ? ORDER BY created_at DESC`).all(req.params.id);
    res.json({ client: { ...client, onboarding_done: countOnboardingDone(client) }, lenders, assignments });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch client' });
  }
});

router.patch('/clients/:id/assign', authenticateToken, (req, res) => {
  try {
    if (!['admin', 'manager'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
    const existing = db.prepare(`SELECT * FROM clients WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Client not found' });
    if (!canAccessClient(req, existing)) return res.status(403).json({ error: 'Forbidden' });

    const { employee_id, finance_id, advocate_id } = req.body;
    const updates = [];
    const vals = [];
    const changes = [];

    if (employee_id !== undefined && employee_id !== existing.employee_id) {
      const u = employee_id ? db.prepare(`SELECT name FROM users WHERE id = ?`).get(employee_id) : null;
      updates.push('employee_id = ?');
      vals.push(employee_id || null);
      changes.push({ role_type: 'counsellor', id: employee_id || null, name: u?.name || 'Unassigned' });
    }
    if (finance_id !== undefined && finance_id !== existing.finance_id) {
      const u = finance_id ? db.prepare(`SELECT name FROM users WHERE id = ?`).get(finance_id) : null;
      updates.push('finance_id = ?');
      vals.push(finance_id || null);
      changes.push({ role_type: 'finance', id: finance_id || null, name: u?.name || 'Unassigned' });
    }
    if (advocate_id !== undefined && advocate_id !== existing.advocate_id) {
      const a = advocate_id
        ? (db.prepare(`SELECT name FROM advocates WHERE id = ?`).get(advocate_id) || db.prepare(`SELECT name FROM users WHERE id = ?`).get(advocate_id))
        : null;
      updates.push('advocate_id = ?');
      vals.push(advocate_id || null);
      changes.push({ role_type: 'advocate', id: advocate_id || null, name: a?.name || 'Unassigned' });
    }

    if (updates.length > 0) {
      db.prepare(`UPDATE clients SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...vals, req.params.id);
      const ins = db.prepare(`INSERT INTO client_assignments (id, client_id, role_type, assigned_to_id, assigned_to_name, assigned_by) VALUES (?, ?, ?, ?, ?, ?)`);
      for (const ch of changes) {
        ins.run('asg-' + uuidv4().slice(0, 8), req.params.id, ch.role_type, ch.id, ch.name, req.user.name);
      }
      logAudit(req, 'Client Assigned', 'Clients', req.params.id, changes);
    }
    const assignments = db.prepare(`SELECT * FROM client_assignments WHERE client_id = ? ORDER BY created_at DESC`).all(req.params.id);
    res.json({ message: 'Assignment updated', assignments });
  } catch (err) {
    console.error('PATCH /clients/:id/assign error:', err);
    res.status(500).json({ error: 'Failed to assign client' });
  }
});

router.post('/clients/:id/lenders', authenticateToken, (req, res) => {
  try {
    const client = db.prepare(`SELECT * FROM clients WHERE id = ?`).get(req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found' });
    if (!canAccessClient(req, client)) return res.status(403).json({ error: 'Forbidden' });

    const { bank_name, account_last4, loan_type, balance, loan_amount, lender_email, status = 'intimation_pending' } = req.body;
    if (!bank_name) return res.status(400).json({ error: 'Lender bank name is required' });
    const last4 = account_last4 ? String(account_last4).replace(/\D/g, '').slice(-4) : null;
    const id = 'lnd-' + uuidv4().slice(0, 8);
    db.prepare(`
      INSERT INTO lenders (id, client_id, bank_name, account_last4, loan_type, balance, lender_email, status, intimation_status, dnd_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'pending')
    `).run(id, req.params.id, String(bank_name).trim(), last4, loan_type || 'Personal Loan', toNumOrNull(balance ?? loan_amount) || 0, lender_email || null, status);

    logAudit(req, 'Lender Added', 'Clients', req.params.id, { bank_name, last4 });
    const lenders = db.prepare(`SELECT * FROM lenders WHERE client_id = ? ORDER BY created_at DESC`).all(req.params.id);
    res.status(201).json({ id, lenders });
  } catch (err) {
    res.status(500).json({ error: 'Failed to add lender' });
  }
});

router.patch('/clients/:id/lenders/:lenderId', authenticateToken, (req, res) => {
  try {
    const client = db.prepare(`SELECT * FROM clients WHERE id = ?`).get(req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found' });
    if (!canAccessClient(req, client)) return res.status(403).json({ error: 'Forbidden' });

    const lender = db.prepare(`SELECT * FROM lenders WHERE id = ? AND client_id = ?`).get(req.params.lenderId, req.params.id);
    if (!lender) return res.status(404).json({ error: 'Lender not found' });

    const { status, intimation_status, intimation_mail_ref, dnd_status, dnd_mail_ref } = req.body;
    const nowIso = new Date().toISOString();
    const nextIntStatus = intimation_status || lender.intimation_status || 'pending';
    const nextDndStatus = dnd_status || lender.dnd_status || 'pending';

    db.prepare(`
      UPDATE lenders SET
        status = COALESCE(?, status),
        intimation_status = ?,
        intimation_sent_at = CASE WHEN ? IN ('sent','replied') AND intimation_sent_at IS NULL THEN ? ELSE intimation_sent_at END,
        intimation_sent_by = CASE WHEN ? IN ('sent','replied') AND intimation_sent_by IS NULL THEN ? ELSE intimation_sent_by END,
        intimation_mail_ref = COALESCE(?, intimation_mail_ref),
        dnd_status = ?,
        dnd_sent_at = CASE WHEN ? IN ('sent','replied') AND dnd_sent_at IS NULL THEN ? ELSE dnd_sent_at END,
        dnd_sent_by = CASE WHEN ? IN ('sent','replied') AND dnd_sent_by IS NULL THEN ? ELSE dnd_sent_by END,
        dnd_mail_ref = COALESCE(?, dnd_mail_ref)
      WHERE id = ? AND client_id = ?
    `).run(
      status || null,
      nextIntStatus, nextIntStatus, nowIso, nextIntStatus, req.user.name, intimation_mail_ref || null,
      nextDndStatus, nextDndStatus, nowIso, nextDndStatus, req.user.name, dnd_mail_ref || null,
      req.params.lenderId, req.params.id
    );

    logAudit(req, 'Lender Intimation/DND Updated', 'Clients', req.params.id, { lenderId: req.params.lenderId, nextIntStatus, nextDndStatus });
    const lenders = db.prepare(`SELECT * FROM lenders WHERE client_id = ? ORDER BY created_at DESC`).all(req.params.id);
    res.json({ message: 'Lender updated', lenders });
  } catch (err) {
    console.error('PATCH lender error:', err);
    res.status(500).json({ error: 'Failed to update lender' });
  }
});

router.delete('/clients/:id/lenders/:lenderId', authenticateToken, (req, res) => {
  try {
    const client = db.prepare(`SELECT * FROM clients WHERE id = ?`).get(req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found' });
    if (!canAccessClient(req, client)) return res.status(403).json({ error: 'Forbidden' });
    db.prepare(`DELETE FROM lenders WHERE id = ? AND client_id = ?`).run(req.params.lenderId, req.params.id);
    res.json({ message: 'Lender removed' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to remove lender' });
  }
});

router.post('/clients', authenticateToken, (req, res) => {
  try {
    if (!['admin', 'manager', 'employee'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { name, phone, email, total_debt, settlement_target, fee_plan_id, status = 'active', manager_id, employee_id, advocate_id } = req.body;
    if (!name || !phone) return res.status(400).json({ error: 'Name and phone are required' });

    const id = 'cli-' + uuidv4().slice(0, 8);
    const count = db.prepare(`SELECT COUNT(*) as count FROM clients`).get().count + 1;
    const clientNumber = `CL-${String(8800 + count)}`;
    const empId = req.user.role === 'employee' ? req.user.id : (employee_id || null);
    const mgrId = req.user.role === 'manager' ? req.user.id : (manager_id || null);

    db.prepare(`
      INSERT INTO clients (id, client_number, name, email, phone, total_debt, settlement_target, fee_plan_id, status, manager_id, employee_id, advocate_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, clientNumber, name, email || null, phone, toNumOrNull(total_debt), toNumOrNull(settlement_target), fee_plan_id || null, status, mgrId, empId, advocate_id || null);

    logAudit(req, 'Client Created', 'Clients', id, { clientNumber, name, total_debt });
    res.status(201).json({ message: 'Client created successfully', id, client_number: clientNumber });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create client' });
  }
});

router.put('/clients/:id', authenticateToken, (req, res) => {
  try {
    const existing = db.prepare(`SELECT * FROM clients WHERE id = ?`).get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Client not found' });
    if (!canAccessClient(req, existing)) return res.status(403).json({ error: 'Forbidden' });

    const updates = {};
    for (const f of ONBOARDING_TEXT_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(req.body, f)) {
        const v = req.body[f];
        updates[f] = (v === undefined || v === null || String(v).trim() === '') ? null : String(v).trim();
      }
    }
    for (const f of ONBOARDING_NUM_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(req.body, f)) {
        updates[f] = toNumOrNull(req.body[f], f === 'num_lenders');
      }
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'name') && !updates.name) {
      return res.status(400).json({ error: 'Client name is required' });
    }
    if (Object.prototype.hasOwnProperty.call(updates, 'phone') && !updates.phone) {
      return res.status(400).json({ error: 'Client phone is required' });
    }

    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const cInc = Object.prototype.hasOwnProperty.call(updates, 'monthly_income') ? n(updates.monthly_income) : n(existing.monthly_income);
    const sInc = Object.prototype.hasOwnProperty.call(updates, 'spouse_monthly_income') ? n(updates.spouse_monthly_income) : n(existing.spouse_monthly_income);
    const pInc = Object.prototype.hasOwnProperty.call(updates, 'parents_monthly_income') ? n(updates.parents_monthly_income) : n(existing.parents_monthly_income);
    const oInc = Object.prototype.hasOwnProperty.call(updates, 'other_monthly_income') ? n(updates.other_monthly_income) : n(existing.other_monthly_income);
    const emi = Object.prototype.hasOwnProperty.call(updates, 'monthly_emi') ? n(updates.monthly_emi) : n(existing.monthly_emi);

    updates.family_monthly_income = Number((cInc + sInc + pInc + oInc).toFixed(2));
    updates.emi_income_ratio = cInc > 0 ? Number(((emi / cInc) * 100).toFixed(2)) : 0;

    const cols = Object.keys(updates);
    const setSql = cols.map((c) => `${c} = ?`).join(', ');
    const vals = cols.map((c) => updates[c]);

    db.prepare(`UPDATE clients SET ${setSql}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(...vals, req.params.id);
    const client = db.prepare(`SELECT * FROM clients WHERE id = ?`).get(req.params.id);

    logAudit(req, 'Client Onboarding Updated', 'Clients', req.params.id, { client_number: client.client_number });
    res.json({ message: 'Client updated successfully', client });
  } catch (err) {
    console.error('PUT /clients/:id error:', err);
    res.status(500).json({ error: 'Failed to update client' });
  }
});

// --- AGREEMENTS ---
router.get('/agreements', authenticateToken, requireAdmin, (req, res) => {
  try {
    const agreements = db.prepare(`
      SELECT a.*, 
             c.name as client_name, c.client_number, c.phone as client_phone,
             fp.name as fee_plan_name, fp.duration as fee_plan_duration
      FROM agreements a
      LEFT JOIN clients c ON a.client_id = c.id
      LEFT JOIN fee_plans fp ON a.fee_plan_id = fp.id
      ORDER BY a.created_at DESC
    `).all();
    res.json({ agreements });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch agreements' });
  }
});

router.post('/agreements', authenticateToken, requireAdmin, (req, res) => {
  try {
    const { client_id, fee_plan_id, total_fee, status = 'active', start_date, end_date } = req.body;
    if (!client_id || total_fee === undefined) return res.status(400).json({ error: 'Client ID and total fee are required' });

    const id = 'agr-' + uuidv4().slice(0, 8);
    const count = db.prepare(`SELECT COUNT(*) as count FROM agreements`).get().count + 1;
    const agreementNumber = `AGR-${new Date().getFullYear()}-${String(count).padStart(2, '0')}`;

    db.prepare(`
      INSERT INTO agreements (id, agreement_number, client_id, fee_plan_id, total_fee, status, start_date, end_date, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, agreementNumber, client_id, fee_plan_id || null, parseFloat(total_fee) || 0, status, start_date || null, end_date || null, req.user.name);

    logAudit(req, 'Agreement Created', 'Agreements', id, { agreementNumber, client_id, total_fee });
    res.status(201).json({ message: 'Agreement created successfully', id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create agreement' });
  }
});

// --- PAYMENTS, DUE-DATE ENGINE & PORTAL LOCK ---
function isFinanceRole(req) {
  if (!req.user) return false;
  if (['admin', 'finance', 'finance_manager'].includes(req.user.role)) return true;
  if (req.user.role === 'manager') return getManagerScope(req).managerType.includes('FINANCE');
  return false;
}

function isFinanceManagerRole(req) {
  if (!req.user) return false;
  if (['admin', 'finance_manager'].includes(req.user.role)) return true;
  if (req.user.role === 'manager') return getManagerScope(req).managerType.includes('FINANCE');
  return false;
}

router.get('/payments', authenticateToken, (req, res) => {
  try {
    const role = req.user.role;
    if (isFinanceRole(req)) {
      const { status } = req.query;
      const where = status ? 'WHERE p.status = ?' : '';
      const params = status ? [status] : [];
      const payments = db.prepare(`
        SELECT p.*, c.name as client_name, c.client_number, a.agreement_number
        FROM payments p
        LEFT JOIN clients c ON p.client_id = c.id
        LEFT JOIN agreements a ON p.agreement_id = a.id
        ${where}
        ORDER BY p.created_at DESC
      `).all(...params);
      return res.json({ payments });
    }
    if (role === 'employee') {
      // Counsellor sees only own clients' payment status (no full finance data)
      const payments = db.prepare(`
        SELECT p.id, p.receipt_number, p.client_id, c.name as client_name, c.client_number,
               p.status, p.payment_date, p.amount
        FROM payments p
        JOIN clients c ON p.client_id = c.id
        WHERE c.employee_id = ?
        ORDER BY p.created_at DESC
      `).all(req.user.id);
      return res.json({ payments });
    }
    return res.status(403).json({ error: 'Forbidden' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch payments' });
  }
});

router.post('/payments', authenticateToken, (req, res) => {
  try {
    if (!isFinanceRole(req) && req.user.role !== 'employee') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { client_id, agreement_id, amount, payment_method, transaction_id, status = 'pending_verification', payment_date } = req.body;
    if (!client_id || !amount || !payment_method) return res.status(400).json({ error: 'Client, amount, and payment method are required' });

    const id = 'pay-' + uuidv4().slice(0, 8);
    const count = db.prepare(`SELECT COUNT(*) as count FROM payments`).get().count + 1;
    const receiptNumber = `REC-${new Date().getFullYear()}-${String(count).padStart(3, '0')}`;
    const safeStatus = isFinanceRole(req) ? status : 'pending_verification';

    db.prepare(`
      INSERT INTO payments (id, receipt_number, client_id, agreement_id, amount, payment_method, transaction_id, status, payment_date, collected_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, receiptNumber, client_id, agreement_id || null, parseFloat(amount), payment_method, transaction_id || null, safeStatus, payment_date || istTodayStr(), req.user.name);

    logAudit(req, 'Payment Recorded', 'Payments', id, { receiptNumber, amount, method: payment_method });
    res.status(201).json({ message: 'Payment recorded successfully', id, receipt_number: receiptNumber });
  } catch (err) {
    res.status(500).json({ error: 'Failed to record payment' });
  }
});

// PATCH /api/crm/payments/:id/verify
router.patch('/payments/:id/verify', authenticateToken, (req, res) => {
  try {
    if (!isFinanceRole(req)) return res.status(403).json({ error: 'Forbidden: Finance access required' });
    const { status = 'verified' } = req.body;
    const payment = db.prepare(`SELECT * FROM payments WHERE id = ?`).get(req.params.id);
    if (!payment) return res.status(404).json({ error: 'Payment not found' });

    const tx = db.transaction(() => {
      db.prepare(`
        UPDATE payments SET status = ?, verified_by = ?, verified_at = CURRENT_TIMESTAMP WHERE id = ?
      `).run(status, req.user.name, req.params.id);

      if (status === 'verified' && payment.status !== 'verified' && payment.client_id) {
        db.prepare(`
          UPDATE clients
          SET total_received = COALESCE(total_received, 0) + ?,
              pending_amount = MAX(0, COALESCE(pending_amount, 0) - ?),
              fees_status = CASE WHEN MAX(0, COALESCE(pending_amount, 0) - ?) = 0 THEN 'Paid' ELSE fees_status END,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(payment.amount, payment.amount, payment.amount, payment.client_id);
      }
    });
    tx();

    logAudit(req, 'Payment Verified', 'Payments', req.params.id, { receipt: payment.receipt_number, amount: payment.amount, status });
    res.json({ message: `Payment marked as ${status}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to verify payment' });
  }
});

router.get('/finance/due-grace', authenticateToken, (req, res) => {
  try {
    if (!isFinanceRole(req)) return res.status(403).json({ error: 'Forbidden: Finance access required' });
    const rows = db.prepare(`
      SELECT m.*, c.name as client_name, c.client_number, c.phone as client_phone,
             c.portal_locked, c.portal_lock_reason, c.portal_locked_by, c.portal_locked_at
      FROM monthly_payment_records m
      JOIN clients c ON m.client_id = c.id
      WHERE m.payment_status IN ('Pending', 'Partially Paid', 'Overdue')
      ORDER BY m.due_date ASC
    `).all();

    const todayStr = istTodayStr();
    const todayMs = Date.parse(todayStr + 'T00:00:00Z');
    const dueToday = [];
    const graceList = [];
    const overdue = [];

    for (const r of rows) {
      const dueStr = String(r.due_date || '').slice(0, 10);
      if (!dueStr) continue;
      const dueMs = Date.parse(dueStr + 'T00:00:00Z');
      const daysOverdue = Math.floor((todayMs - dueMs) / 86400000);
      if (daysOverdue === 0) {
        dueToday.push({ ...r, days_overdue: 0 });
      } else if (daysOverdue >= 1 && daysOverdue <= 6) {
        graceList.push({ ...r, days_overdue: daysOverdue, grace_day: daysOverdue });
      } else if (daysOverdue > 6) {
        overdue.push({ ...r, days_overdue: daysOverdue });
      }
    }

    res.json({ dueToday, graceList, overdue });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch due and grace list' });
  }
});

router.patch('/clients/:id/portal-lock', authenticateToken, (req, res) => {
  try {
    if (!isFinanceManagerRole(req)) return res.status(403).json({ error: 'Forbidden: Finance Manager or Admin required' });
    const client = db.prepare(`SELECT id, name, client_number FROM clients WHERE id = ?`).get(req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found' });

    const { locked, reason } = req.body;
    const isLock = Boolean(locked);
    if (isLock && (!reason || !String(reason).trim())) {
      return res.status(400).json({ error: 'Lock reason is mandatory' });
    }

    db.prepare(`
      UPDATE clients
      SET portal_locked = ?,
          portal_lock_reason = ?,
          portal_locked_by = ?,
          portal_locked_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(isLock ? 1 : 0, isLock ? String(reason).trim() : (reason ? String(reason).trim() : 'Unlocked after payment'), req.user.name, req.params.id);

    logAudit(req, isLock ? 'Portal Locked' : 'Portal Unlocked', 'Finance', req.params.id, {
      client_number: client.client_number,
      reason: reason || 'Unlocked after payment',
    });
    res.json({ message: isLock ? 'Client portal locked' : 'Client portal unlocked', portal_locked: isLock ? 1 : 0 });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update portal lock' });
  }
});

router.get('/client-portal/:clientId', authenticateToken, (req, res) => {
  try {
    const client = db.prepare(`SELECT * FROM clients WHERE id = ?`).get(req.params.clientId);
    if (!client) return res.status(404).json({ error: 'Client not found' });
    if (client.portal_locked === 1) {
      return res.status(423).json({
        locked: true,
        error: 'Your SettleXpert client portal is currently locked.',
        reason: client.portal_lock_reason || 'Pending fee payment',
        support: 'Contact SettleXpert Support / Finance Desk to clear dues and restore access.',
      });
    }
    const installments = db.prepare(`SELECT * FROM monthly_payment_records WHERE client_id = ? ORDER BY month_number ASC`).all(req.params.clientId);
    res.json({ locked: false, client, installments });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load client portal' });
  }
});

// --- TASKS & OPERATIONS ---
router.get('/tasks', authenticateToken, requireAdmin, (req, res) => {
  try {
    const tasks = db.prepare(`
      SELECT t.*, 
             u.name as assigned_to_name, u.emp_or_mgr_id as assigned_to_code
      FROM tasks t
      LEFT JOIN users u ON t.assigned_to = u.id
      ORDER BY t.created_at DESC
    `).all();
    res.json({ tasks });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

router.post('/tasks', authenticateToken, requireAdmin, (req, res) => {
  try {
    const { title, description, module, priority = 'medium', due_date, assigned_to } = req.body;
    if (!title) return res.status(400).json({ error: 'Task title is required' });

    const id = 'task-' + uuidv4().slice(0, 8);
    db.prepare(`
      INSERT INTO tasks (id, title, description, module, priority, due_date, status, assigned_to, created_by)
      VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)
    `).run(id, title.trim(), description || null, module || 'General', priority, due_date || null, assigned_to || null, req.user.name);

    logAudit(req, 'Task Created', 'Tasks', id, { title, priority, due_date });
    res.status(201).json({ message: 'Task created successfully', id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create task' });
  }
});

router.patch('/tasks/:id/status', authenticateToken, requireAdmin, (req, res) => {
  try {
    const { status } = req.body;
    db.prepare(`UPDATE tasks SET status = ? WHERE id = ?`).run(status, req.params.id);
    res.json({ message: 'Task status updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update task status' });
  }
});

// --- REPORTS SUMMARY (Admin / Manager only, date-filtered) ---
function handleReportsSummary(req, res) {
  try {
    if (!['admin', 'manager'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: Reports require Admin or Manager role' });
    }
    const { from_date, to_date } = req.query;
    const dateCond = (col) => {
      const conds = [];
      const params = [];
      if (from_date) { conds.push(`date(${col}) >= date(?)`); params.push(from_date); }
      if (to_date) { conds.push(`date(${col}) <= date(?)`); params.push(to_date); }
      return { sql: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
    };

    const ld = dateCond('created_at');
    const leadsBySource = db.prepare(`
      SELECT COALESCE(source, 'Unspecified') as source, COUNT(*) as total,
             SUM(CASE WHEN status = 'converted' THEN 1 ELSE 0 END) as converted
      FROM leads ${ld.sql} GROUP BY COALESCE(source, 'Unspecified') ORDER BY total DESC
    `).all(...ld.params);

    const counsellorConversion = db.prepare(`
      SELECT COALESCE(u.name, 'Unassigned') as counsellor, COUNT(l.id) as total_leads,
             SUM(CASE WHEN l.status = 'converted' THEN 1 ELSE 0 END) as converted
      FROM leads l LEFT JOIN users u ON l.employee_id = u.id
      ${ld.sql ? ld.sql.replace(/created_at/g, 'l.created_at') : ''}
      GROUP BY l.employee_id, u.name ORDER BY total_leads DESC
    `).all(...ld.params);

    const ag = dateCond('created_at');
    const agreementsVsFees = db.prepare(`
      SELECT COUNT(*) as total_agreements,
             SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) as sent_count,
             (SELECT COUNT(*) FROM leads WHERE fees_paid = 1 OR status IN ('fees_paid', 'converted')) as fees_paid_count
      FROM agreements ${ag.sql}
    `).get(...ag.params);

    const py = dateCond('payment_date');
    const collections = db.prepare(`
      SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as total_amount
      FROM payments ${py.sql ? py.sql + " AND status = 'verified'" : "WHERE status = 'verified'"}
    `).get(...py.params);

    const todayStr = istTodayStr();
    const overdueAndGrace = db.prepare(`
      SELECT
        SUM(CASE WHEN date(due_date) < date(?) AND date(due_date) >= date(?, '-6 days') THEN 1 ELSE 0 END) as grace_count,
        SUM(CASE WHEN date(due_date) < date(?, '-6 days') THEN 1 ELSE 0 END) as overdue_count
      FROM monthly_payment_records
      WHERE payment_status IN ('Pending', 'Partially Paid', 'Overdue')
    `).get(todayStr, todayStr, todayStr);

    const lenderSettlements = db.prepare(`
      SELECT bank_name, COUNT(*) as total_cases,
             SUM(CASE WHEN status IN ('settled', 'noc_received') THEN 1 ELSE 0 END) as settled_count
      FROM lenders GROUP BY bank_name ORDER BY total_cases DESC
    `).all();

    const advocateTurnaround = db.prepare(`
      SELECT COALESCE(a.name, au.name, 'Unassigned') as advocate,
             COUNT(cn.id) as total_items,
             SUM(CASE WHEN cn.status IN ('reply_sent', 'closed') THEN 1 ELSE 0 END) as replied_count
      FROM complaints_notices cn
      LEFT JOIN advocates a ON cn.assigned_advocate_id = a.id
      LEFT JOIN users au ON cn.assigned_advocate_id = au.id
      GROUP BY cn.assigned_advocate_id
    `).all();

    res.json({
      leadsBySource,
      counsellorConversion,
      agreementsVsFees,
      collections,
      overdueAndGrace,
      lenderSettlements,
      advocateTurnaround,
    });
  } catch (err) {
    console.error('Reports error:', err);
    res.status(500).json({ error: 'Failed to generate reports' });
  }
}

router.get('/reports/summary', authenticateToken, handleReportsSummary);
router.get('/reports-summary', authenticateToken, handleReportsSummary);

// --- DOCUMENTS REPOSITORY ---
router.get('/documents', authenticateToken, (req, res) => {
  try {
    const role = req.user.role;
    if (!['admin', 'manager', 'employee', 'advocate'].includes(role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { client_id, doc_type } = req.query;
    const where = [];
    const params = [];
    if (role === 'employee') { where.push('c.employee_id = ?'); params.push(req.user.id); }
    else if (role === 'advocate') { where.push('c.advocate_id = ?'); params.push(req.user.id); }
    else if (role === 'manager') {
      const scope = getManagerScope(req);
      if (scope.employeeIds.length > 0) {
        where.push(`(c.manager_id = ? OR c.employee_id IN (${scope.employeeIds.map(() => '?').join(',')}))`);
        params.push(req.user.id, ...scope.employeeIds);
      } else { where.push('c.manager_id = ?'); params.push(req.user.id); }
    }
    if (client_id) { where.push('d.client_id = ?'); params.push(client_id); }
    if (doc_type) { where.push('d.doc_type = ?'); params.push(doc_type); }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const documents = db.prepare(`
      SELECT d.*, c.name as client_name, c.client_number, l.bank_name as lender_name
      FROM documents d
      JOIN clients c ON d.client_id = c.id
      LEFT JOIN lenders l ON d.lender_id = l.id
      ${whereSql}
      ORDER BY d.created_at DESC
    `).all(...params);
    res.json({ documents });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

router.post('/documents', authenticateToken, (req, res) => {
  try {
    const { client_id, lender_id, doc_type = 'other', title, file_url, file_name } = req.body;
    if (!client_id || !title || !file_url) return res.status(400).json({ error: 'Client, title, and file URL are required' });
    const client = db.prepare(`SELECT * FROM clients WHERE id = ?`).get(client_id);
    if (!client) return res.status(404).json({ error: 'Client not found' });
    if (!canAccessClient(req, client) && req.user.role !== 'advocate') return res.status(403).json({ error: 'Forbidden' });

    const id = 'doc-' + uuidv4().slice(0, 8);
    db.prepare(`
      INSERT INTO documents (id, client_id, lender_id, doc_type, title, file_url, file_name, uploaded_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, client_id, lender_id || null, doc_type, String(title).trim(), String(file_url).trim(), file_name || null, req.user.name);
    logAudit(req, 'Document Added', 'Documents', id, { client_id, doc_type, title });
    res.status(201).json({ id, message: 'Document saved' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save document' });
  }
});

router.delete('/documents/:id', authenticateToken, (req, res) => {
  try {
    const doc = db.prepare(`SELECT d.*, c.employee_id, c.manager_id FROM documents d JOIN clients c ON d.client_id = c.id WHERE d.id = ?`).get(req.params.id);
    if (!doc) return res.status(404).json({ error: 'Document not found' });
    if (!canAccessClient(req, doc)) return res.status(403).json({ error: 'Forbidden' });
    db.prepare(`DELETE FROM documents WHERE id = ?`).run(req.params.id);
    res.json({ message: 'Document deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

// --- ADVOCATE QUEUE: COMPLAINTS & NOTICES ---
router.get('/complaints', authenticateToken, (req, res) => {
  try {
    const role = req.user.role;
    if (!['admin', 'advocate', 'manager', 'employee'].includes(role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    let where = '';
    const params = [];
    if (role === 'advocate') {
      where = 'WHERE (cn.assigned_advocate_id = ? OR c.advocate_id = ?)';
      params.push(req.user.id, req.user.id);
    } else if (role === 'employee') {
      where = 'WHERE c.employee_id = ?';
      params.push(req.user.id);
    } else if (role === 'manager') {
      const scope = getManagerScope(req);
      if (scope.employeeIds.length > 0) {
        where = `WHERE (c.manager_id = ? OR c.employee_id IN (${scope.employeeIds.map(() => '?').join(',')}))`;
        params.push(req.user.id, ...scope.employeeIds);
      } else {
        where = 'WHERE c.manager_id = ?';
        params.push(req.user.id);
      }
    }
    const complaints = db.prepare(`
      SELECT cn.*, c.name as client_name, c.client_number,
             COALESCE(a.name, au.name) as advocate_name
      FROM complaints_notices cn
      LEFT JOIN clients c ON cn.client_id = c.id
      LEFT JOIN advocates a ON cn.assigned_advocate_id = a.id
      LEFT JOIN users au ON cn.assigned_advocate_id = au.id
      ${where}
      ORDER BY CASE WHEN cn.status IN ('new','in_progress') THEN 0 ELSE 1 END, cn.deadline ASC, cn.created_at DESC
    `).all(...params);
    res.json({ complaints });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch complaints' });
  }
});

router.post('/complaints', authenticateToken, (req, res) => {
  try {
    if (!['admin', 'advocate', 'manager', 'employee'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const { client_id, lender_name, type, received_date, description, file_url, file_name, deadline, assigned_advocate_id } = req.body;
    if (!client_id || !type) return res.status(400).json({ error: 'Client and type are required' });
    const allowedTypes = ['harassment_call', 'legal_notice', 'demand_notice', 'other'];
    if (!allowedTypes.includes(type)) return res.status(400).json({ error: 'Invalid complaint/notice type' });

    const client = db.prepare(`SELECT id, advocate_id FROM clients WHERE id = ?`).get(client_id);
    if (!client) return res.status(404).json({ error: 'Client not found' });

    const id = 'cmp-' + uuidv4().slice(0, 8);
    const advId = assigned_advocate_id || client.advocate_id || (req.user.role === 'advocate' ? req.user.id : null);
    db.prepare(`
      INSERT INTO complaints_notices (
        id, client_id, lender_name, type, received_date, description,
        file_url, file_name, deadline, assigned_advocate_id, status, created_by
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?)
    `).run(id, client_id, lender_name || null, type, received_date || istTodayStr(), description || null, file_url || null, file_name || null, deadline || null, advId, req.user.name);

    logAudit(req, 'Complaint/Notice Logged', 'AdvocateQueue', id, { client_id, type, lender_name });
    res.status(201).json({ message: 'Complaint/Notice added', id });
  } catch (err) {
    console.error('POST /complaints error:', err);
    res.status(500).json({ error: 'Failed to add complaint/notice' });
  }
});

router.patch('/complaints/:id', authenticateToken, (req, res) => {
  try {
    if (!['admin', 'advocate'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
    const existing = db.prepare(`
      SELECT cn.*, c.advocate_id as client_advocate_id
      FROM complaints_notices cn LEFT JOIN clients c ON cn.client_id = c.id
      WHERE cn.id = ?
    `).get(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Record not found' });
    if (req.user.role === 'advocate' && existing.assigned_advocate_id !== req.user.id && existing.client_advocate_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    const { status, reply_sent_date, assigned_advocate_id } = req.body;
    const allowed = ['new', 'in_progress', 'reply_sent', 'closed'];
    if (status && !allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });

    const replyDate = status === 'reply_sent' ? (reply_sent_date || istTodayStr()) : (reply_sent_date || existing.reply_sent_date);
    db.prepare(`
      UPDATE complaints_notices
      SET status = COALESCE(?, status),
          reply_sent_date = ?,
          assigned_advocate_id = COALESCE(?, assigned_advocate_id),
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(status || null, replyDate || null, assigned_advocate_id || null, req.params.id);

    logAudit(req, 'Complaint/Notice Updated', 'AdvocateQueue', req.params.id, { status, replyDate });
    res.json({ message: 'Updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update complaint/notice' });
  }
});

module.exports = router;
