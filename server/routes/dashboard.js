const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

// GET /api/dashboard/stats
router.get('/stats', authenticateToken, requireAdmin, (req, res) => {
  try {
    // 1. Organization & CRM Totals (active staff only)
    let totalManagers = 0, totalEmployees = 0, totalAdvocates = 0, totalLeads = 0, totalClients = 0, totalAgreements = 0;
    try { totalManagers = db.prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'manager' AND status = 'active'`).get()?.count || 0; } catch (e) {}
    try { totalEmployees = db.prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'employee' AND status = 'active'`).get()?.count || 0; } catch (e) {}
    try { totalAdvocates = db.prepare(`SELECT COUNT(*) as count FROM advocates WHERE status = 'active'`).get()?.count || 0; } catch (e) {}
    try { totalLeads = db.prepare(`SELECT COUNT(*) as count FROM leads`).get()?.count || 0; } catch (e) {}
    try { totalClients = db.prepare(`SELECT COUNT(*) as count FROM clients`).get()?.count || 0; } catch (e) {}
    try { totalAgreements = db.prepare(`SELECT COUNT(*) as count FROM agreements`).get()?.count || 0; } catch (e) {}

    // 2. Finance Highlights
    let totalFees = 0, totalReceived = 0, pendingVerificationCount = 0, pendingVerificationAmt = 0;
    try { totalFees = db.prepare(`SELECT COALESCE(SUM(total_fee), 0) as total FROM agreements`).get()?.total || 0; } catch (e) {}
    try { totalReceived = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'verified'`).get()?.total || 0; } catch (e) {}
    try { pendingVerificationCount = db.prepare(`SELECT COUNT(*) as count FROM payments WHERE status = 'pending_verification'`).get()?.count || 0; } catch (e) {}
    try { pendingVerificationAmt = db.prepare(`SELECT COALESCE(SUM(amount), 0) as total FROM payments WHERE status = 'pending_verification'`).get()?.total || 0; } catch (e) {}
    const totalPending = Math.max(0, totalFees - totalReceived);

    // 3. Operations Highlights
    let pendingTasks = 0, pendingAgreements = 0, todayFollowups = 0;
    try { pendingTasks = db.prepare(`SELECT COUNT(*) as count FROM tasks WHERE status != 'completed'`).get()?.count || 0; } catch (e) {}
    try { pendingAgreements = db.prepare(`SELECT COUNT(*) as count FROM agreements WHERE status IN ('draft', 'sent')`).get()?.count || 0; } catch (e) {}
    try { todayFollowups = db.prepare(`SELECT COUNT(*) as count FROM tasks WHERE status != 'completed' AND (due_date <= date('now', '+5 hours', '+30 minutes') OR due_date IS NULL)`).get()?.count || 0; } catch (e) {}

    // 3b. Pipeline Strip (real DB counts)
    let pipeline = {
      newLeads: 0, followUps: 0, agreementSent: 0, feesPending: 0, activeClients: 0, gracePeriod: 0,
      onboardingPending: 0, intimationDndPending: 0,
      complaintsOpen: 0, noticesPendingReply: 0, deadlinesThisWeek: 0, paymentsOverdue: 0,
    };
    try { pipeline.newLeads = db.prepare(`SELECT COUNT(*) as count FROM leads WHERE status IN ('new', 'unassigned')`).get()?.count || 0; } catch (e) {}
    try { pipeline.followUps = db.prepare(`SELECT COUNT(*) as count FROM leads WHERE status IN ('contacted', 'interested', 'in_progress', 'connected', 'follow_up')`).get()?.count || 0; } catch (e) {}
    try { pipeline.agreementSent = db.prepare(`SELECT COUNT(*) as count FROM agreements WHERE status = 'sent'`).get()?.count || 0; } catch (e) {}
    try { pipeline.feesPending = db.prepare(`SELECT COUNT(*) as count FROM clients WHERE COALESCE(fees_status, 'Pending') != 'Paid' OR COALESCE(pending_amount, 0) > 0`).get()?.count || 0; } catch (e) {}
    try { pipeline.activeClients = db.prepare(`SELECT COUNT(*) as count FROM clients WHERE status = 'active'`).get()?.count || 0; } catch (e) {}
    try {
      pipeline.onboardingPending = db.prepare(`
        SELECT COUNT(*) as count FROM clients
        WHERE status = 'active' AND (occupation IS NULL OR preferred_third_location IS NULL OR loan_reasons IS NULL)
      `).get()?.count || 0;
    } catch (e) {}
    try {
      pipeline.intimationDndPending = db.prepare(`
        SELECT COUNT(DISTINCT client_id) as count FROM lenders
        WHERE COALESCE(intimation_status, 'pending') = 'pending' OR COALESCE(dnd_status, 'pending') = 'pending'
      `).get()?.count || 0;
    } catch (e) {}
    try {
      pipeline.paymentsOverdue = db.prepare(`
        SELECT COUNT(*) as count FROM monthly_payment_records
        WHERE payment_status IN ('Pending', 'Partially Paid', 'Overdue')
          AND date(due_date) < date('now', '+5 hours', '+30 minutes')
      `).get()?.count || 0;
    } catch (e) {}
    try {
      pipeline.complaintsOpen = db.prepare(`SELECT COUNT(*) as count FROM complaints_notices WHERE status IN ('new', 'in_progress')`).get()?.count || 0;
      pipeline.noticesPendingReply = db.prepare(`SELECT COUNT(*) as count FROM complaints_notices WHERE type IN ('legal_notice', 'demand_notice') AND status IN ('new', 'in_progress')`).get()?.count || 0;
      pipeline.deadlinesThisWeek = db.prepare(`
        SELECT COUNT(*) as count FROM complaints_notices
        WHERE status IN ('new', 'in_progress') AND deadline IS NOT NULL
          AND date(deadline) >= date('now', '+5 hours', '+30 minutes')
          AND date(deadline) <= date('now', '+5 hours', '+30 minutes', '+7 days')
      `).get()?.count || 0;
    } catch (e) {}
    try {
      pipeline.gracePeriod = db.prepare(`
        SELECT COUNT(DISTINCT client_id) as count FROM monthly_payment_records
        WHERE payment_status IN ('Pending', 'Partially Paid', 'Overdue')
          AND date(due_date) < date('now', '+5 hours', '+30 minutes')
          AND date(due_date) >= date('now', '+5 hours', '+30 minutes', '-6 days')
      `).get()?.count || 0;
    } catch (e) {}

    // 4. Manager Overview
    let managerOverview = [];
    try {
      managerOverview = db.prepare(`
        SELECT 
          u.id, 
          u.name, 
          u.emp_or_mgr_id, 
          u.status,
          u.profile_image,
          COALESCE(mt.name, 'General') as manager_type,
          COALESCE(d.name, 'Unassigned') as department_name,
          (SELECT COUNT(*) FROM users e WHERE e.manager_id = u.id AND e.role = 'employee') as employee_count,
          (SELECT COUNT(*) FROM leads l WHERE l.manager_id = u.id) as lead_count,
          (SELECT COUNT(*) FROM clients c WHERE c.manager_id = u.id) as client_count
        FROM users u
        LEFT JOIN manager_types mt ON u.manager_type_id = mt.id
        LEFT JOIN departments d ON u.department_id = d.id
        WHERE u.role = 'manager'
        ORDER BY employee_count DESC, u.name ASC
      `).all();
    } catch (e) {}

    // 5. Recent Leads
    let recentLeads = [];
    try {
      recentLeads = db.prepare(`
        SELECT l.id, l.lead_number, l.name, l.phone, l.status, l.created_at,
               u.name as manager_name
        FROM leads l
        LEFT JOIN users u ON l.manager_id = u.id
        ORDER BY l.created_at DESC LIMIT 5
      `).all();
    } catch (e) {}

    // 6. Recent Clients
    let recentClients = [];
    try {
      recentClients = db.prepare(`
        SELECT c.id, c.client_number, c.name, c.phone, c.total_debt, c.status, c.created_at,
               u.name as manager_name
        FROM clients c
        LEFT JOIN users u ON c.manager_id = u.id
        ORDER BY c.created_at DESC LIMIT 5
      `).all();
    } catch (e) {}

    // 7. Recent Payments
    let recentPayments = [];
    try {
      recentPayments = db.prepare(`
        SELECT p.id, p.receipt_number, p.amount, p.payment_method, p.transaction_id, p.status, p.payment_date, p.created_at,
               c.name as client_name
        FROM payments p
        LEFT JOIN clients c ON p.client_id = c.id
        ORDER BY p.created_at DESC LIMIT 5
      `).all();
    } catch (e) {}

    // 8. Recent Audit Activity
    let recentActivity = [];
    try {
      recentActivity = db.prepare(`
        SELECT id, user_name, role, action, module, record_id, details_json, created_at
        FROM audit_logs
        ORDER BY created_at DESC LIMIT 8
      `).all();
    } catch (e) {}

    res.json({
      counts: {
        totalManagers,
        totalEmployees,
        totalAdvocates,
        totalLeads,
        totalClients,
        totalAgreements
      },
      finance: {
        totalFees,
        totalReceived,
        totalPending,
        pendingVerificationCount,
        pendingVerificationAmt
      },
      operations: {
        todayFollowups,
        pendingTasks,
        pendingAgreements
      },
      pipeline,
      managerOverview,
      recentLeads,
      recentClients,
      recentPayments,
      recentActivity
    });
  } catch (err) {
    console.error('Dashboard stats error:', err);
    res.status(500).json({ error: 'Failed to generate dashboard metrics', details: err.message });
  }
});

module.exports = router;
