import express from 'express';
import { queryRead } from '../db/connection.js';

export function createDashboardRouter(db, authenticate) {
  const router = express.Router();

  // GET /api/v1/dashboard/setup-status
  router.get('/setup-status', authenticate, async (req, res) => {
    if (!req.company) {
      return res.status(400).json({ error: { code: 'NO_COMPANY_CONTEXT', message: 'Active company context required.' } });
    }

    const companyId = req.company.id;

    try {
      // 1. Check Company Profile
      const profileRes = await db.query(
        `SELECT address_line1, city, contact_phone, contact_email FROM company_profiles WHERE company_id = $1;`,
        [companyId]
      );
      const hasProfile = profileRes.rows.length > 0 && !!profileRes.rows[0].address_line1 && !!profileRes.rows[0].city;

      // 2. Check GST Profile
      const gstRes = await db.query(
        `SELECT gstin, verification_status FROM company_gst_profiles WHERE company_id = $1;`,
        [companyId]
      );
      const hasGst = gstRes.rows.length > 0 && !!gstRes.rows[0].gstin;

      // 3. Check Document Sequences
      const seqRes = await db.query(
        `SELECT id, prefix FROM document_sequences WHERE company_id = $1 AND active = true;`,
        [companyId]
      );
      const hasSequences = seqRes.rows.length > 0 && !!seqRes.rows[0].prefix;

      // 4. Check Team Members
      const membersRes = await db.query(
        `SELECT COUNT(*) AS total FROM company_memberships WHERE company_id = $1 AND status = 'ACTIVE';`,
        [companyId]
      );
      const memberCount = parseInt(membersRes.rows[0].total, 10);
      const hasTeam = memberCount > 1;

      // 5. Check System Modules
      const modulesRes = await db.query(`SELECT COUNT(*) AS total FROM module_registry WHERE status = 'ACTIVE';`);
      const hasModules = parseInt(modulesRes.rows[0].total, 10) > 0;

      const checklist = [
        {
          key: 'company_profile',
          label: 'Company Profile & Address',
          description: 'Define your registered business address, contact numbers and financial year.',
          completed: hasProfile,
          tab: 'settings'
        },
        {
          key: 'gst_profile',
          label: 'GST & Tax Registration',
          description: 'Configure your 15-digit GSTIN, trade name and state tax jurisdiction.',
          completed: hasGst,
          tab: 'gst'
        },
        {
          key: 'sequences',
          label: 'Document Sequence & Prefixes',
          description: 'Configure automatic sequential invoice numbering (e.g. AKM-0001).',
          completed: hasSequences,
          tab: 'sequences'
        },
        {
          key: 'team_members',
          label: 'Team Members & RBAC',
          description: 'Invite operators, accountants or billing staff with assigned roles.',
          completed: hasTeam,
          tab: 'users'
        },
        {
          key: 'modules',
          label: 'System & Custom Modules',
          description: 'Core billing, inventory, and payment modules active in registry.',
          completed: hasModules,
          tab: 'modules'
        }
      ];

      const completedCount = checklist.filter(c => c.completed).length;
      const progressPercent = Math.round((completedCount / checklist.length) * 100);

      return res.status(200).json({
        data: {
          companyId,
          progressPercent,
          completedCount,
          totalCount: checklist.length,
          isFullySetup: progressPercent === 100,
          checklist
        }
      });
    } catch (err) {
      console.error('[DashboardRoute] Setup status error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to compute setup status.' } });
    }
  });

  // GET /api/v1/dashboard/metrics
  router.get('/metrics', authenticate, async (req, res) => {
    if (!req.company) {
      return res.status(400).json({ error: { code: 'NO_COMPANY_CONTEXT', message: 'Active company context required.' } });
    }

    const companyId = req.company.id;

    try {
      const [
        usersCount,
        rolesCount,
        auditToday,
        sequencesCount,
        invoiceAggRes,
        paymentPendingRes,
        quotationAggRes,
        tasksAggRes,
        upcomingTasksRes,
        recentInvoicesRes,
        monthlyInvoicesRes,
        monthlyPaymentsRes,
        recentAuditRes,
      ] = await Promise.all([
        queryRead(db, `SELECT COUNT(*) AS c FROM company_memberships WHERE company_id = $1 AND status = 'ACTIVE';`, [companyId]),
        queryRead(db, `SELECT COUNT(*) AS c FROM roles WHERE company_id = $1 OR company_id IS NULL;`, [companyId]),
        queryRead(db, `SELECT COUNT(*) AS c FROM audit_events WHERE company_id = $1 AND occurred_at >= CURRENT_DATE;`, [companyId]),
        queryRead(db, `SELECT COUNT(*) AS c FROM document_sequences WHERE company_id = $1;`, [companyId]),
        queryRead(
          db,
          `SELECT
             COUNT(*) FILTER (WHERE status <> 'CANCELLED') AS total_count,
             COALESCE(SUM(grand_total) FILTER (WHERE status <> 'CANCELLED'), 0) AS invoiced_total,
             COALESCE(SUM(amount_paid) FILTER (WHERE status <> 'CANCELLED'), 0) AS collected_total,
             COALESCE(SUM(GREATEST(balance_due, 0)) FILTER (WHERE status NOT IN ('CANCELLED', 'PAID')), 0) AS outstanding_total,
             COUNT(*) FILTER (WHERE status NOT IN ('CANCELLED', 'PAID') AND balance_due > 0 AND due_date IS NOT NULL AND due_date < CURRENT_DATE) AS overdue_count,
             COALESCE(SUM(GREATEST(balance_due, 0)) FILTER (WHERE status NOT IN ('CANCELLED', 'PAID') AND balance_due > 0 AND due_date IS NOT NULL AND due_date < CURRENT_DATE), 0) AS overdue_amount,
             COUNT(*) FILTER (WHERE status NOT IN ('CANCELLED', 'PAID') AND balance_due > 0) AS follow_up_count,
             COALESCE(SUM(GREATEST(balance_due, 0)) FILTER (WHERE status NOT IN ('CANCELLED', 'PAID') AND balance_due > 0), 0) AS follow_up_amount
           FROM invoices
           WHERE company_id = $1 AND deleted_at IS NULL;`,
          [companyId]
        ),
        queryRead(
          db,
          `SELECT COUNT(*) FILTER (WHERE status = 'PENDING') AS pending_count
           FROM payments
           WHERE company_id = $1 AND deleted_at IS NULL;`,
          [companyId]
        ),
        queryRead(
          db,
          `SELECT
             COUNT(*) FILTER (WHERE status IN ('DRAFT', 'SENT')) AS awaiting_count,
             COALESCE(SUM(grand_total) FILTER (WHERE status = 'DRAFT'), 0) AS draft_total,
             COALESCE(SUM(grand_total) FILTER (WHERE status = 'SENT'), 0) AS sent_total,
             COALESCE(SUM(grand_total) FILTER (WHERE status = 'ACCEPTED'), 0) AS accepted_total,
             COALESCE(SUM(grand_total) FILTER (WHERE status = 'CONVERTED'), 0) AS converted_total,
             COUNT(*) FILTER (WHERE status IN ('DRAFT', 'SENT')) AS open_deals_count,
             COUNT(*) FILTER (WHERE status IN ('ACCEPTED', 'CONVERTED')) AS won_deals_count
           FROM quotations
           WHERE company_id = $1 AND deleted_at IS NULL;`,
          [companyId]
        ),
        queryRead(
          db,
          `SELECT
             COUNT(*) FILTER (WHERE status IN ('OPEN', 'IN_PROGRESS') AND due_date = CURRENT_DATE) AS due_today_count,
             COUNT(*) FILTER (WHERE status IN ('OPEN', 'IN_PROGRESS') AND due_date = CURRENT_DATE AND priority IN ('HIGH', 'URGENT')) AS high_priority_due_count
           FROM tasks
           WHERE company_id = $1 AND deleted_at IS NULL;`,
          [companyId]
        ),
        queryRead(
          db,
          `SELECT id, title, due_date, priority, status
           FROM tasks
           WHERE company_id = $1 AND deleted_at IS NULL AND status IN ('OPEN', 'IN_PROGRESS')
           ORDER BY due_date ASC NULLS LAST, created_at DESC
           LIMIT 5;`,
          [companyId]
        ),
        queryRead(
          db,
          `SELECT id, invoice_number, customer_name, issue_date, due_date, grand_total, status
           FROM invoices
           WHERE company_id = $1 AND deleted_at IS NULL
           ORDER BY issue_date DESC, created_at DESC
           LIMIT 5;`,
          [companyId]
        ),
        queryRead(
          db,
          `SELECT
             TO_CHAR(date_trunc('month', issue_date), 'YYYY-MM') AS ym,
             COALESCE(SUM(grand_total) FILTER (WHERE status <> 'CANCELLED'), 0) AS invoiced
           FROM invoices
           WHERE company_id = $1 AND deleted_at IS NULL
             AND issue_date >= date_trunc('month', CURRENT_DATE) - interval '5 months'
           GROUP BY 1;`,
          [companyId]
        ),
        queryRead(
          db,
          `SELECT
             TO_CHAR(date_trunc('month', payment_date), 'YYYY-MM') AS ym,
             COALESCE(SUM(amount) FILTER (WHERE status = 'COMPLETED'), 0) AS collected
           FROM payments
           WHERE company_id = $1 AND deleted_at IS NULL
             AND payment_date >= date_trunc('month', CURRENT_DATE) - interval '5 months'
           GROUP BY 1;`,
          [companyId]
        ),
        queryRead(
          db,
          `SELECT id, action, target_type AS entity_type, target_id AS entity_id, occurred_at
           FROM audit_events
           WHERE company_id = $1
           ORDER BY occurred_at DESC
           LIMIT 5;`,
          [companyId]
        ),
      ]);

      const inv = invoiceAggRes.rows[0] || {};
      const pay = paymentPendingRes.rows[0] || {};
      const quo = quotationAggRes.rows[0] || {};
      const tsk = tasksAggRes.rows[0] || {};

      // Build last 6 calendar months series
      const invByMonth = new Map(monthlyInvoicesRes.rows.map((r) => [r.ym, Number(r.invoiced || 0)]));
      const payByMonth = new Map(monthlyPaymentsRes.rows.map((r) => [r.ym, Number(r.collected || 0)]));
      const monthlySeries = [];
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const month = d.toLocaleString('en-US', { month: 'short' });
        const invoiced = invByMonth.get(ym) || 0;
        const collected = payByMonth.get(ym) || 0;
        monthlySeries.push({
          month,
          invoiced,
          collected,
          outstanding: Math.max(0, invoiced - collected),
        });
      }

      const draftTotal = Number(quo.draft_total || 0);
      const sentTotal = Number(quo.sent_total || 0);
      const acceptedTotal = Number(quo.accepted_total || 0);
      const convertedTotal = Number(quo.converted_total || 0);
      const pipelineTotal = draftTotal + sentTotal + acceptedTotal + convertedTotal;

      return res.status(200).json({
        data: {
          activeMembers: parseInt(usersCount.rows[0].c, 10),
          availableRoles: parseInt(rolesCount.rows[0].c, 10),
          auditEventsToday: parseInt(auditToday.rows[0].c, 10),
          configuredSequences: parseInt(sequencesCount.rows[0].c, 10),
          invoicesSummary: {
            totalCount: parseInt(inv.total_count || 0, 10),
            invoicedTotal: Number(inv.invoiced_total || 0),
            collectedTotal: Number(inv.collected_total || 0),
            outstandingTotal: Number(inv.outstanding_total || 0),
            overdueCount: parseInt(inv.overdue_count || 0, 10),
            overdueAmount: Number(inv.overdue_amount || 0),
            followUpCount: parseInt(inv.follow_up_count || 0, 10),
            followUpAmount: Number(inv.follow_up_amount || 0),
          },
          paymentsSummary: {
            pendingCount: parseInt(pay.pending_count || 0, 10),
          },
          quotationsSummary: {
            awaitingCount: parseInt(quo.awaiting_count || 0, 10),
            openDealsCount: parseInt(quo.open_deals_count || 0, 10),
            wonDealsCount: parseInt(quo.won_deals_count || 0, 10),
            openPipelineTotal: draftTotal + sentTotal,
            wonPipelineTotal: acceptedTotal + convertedTotal,
            pipelineTotal,
            stages: [
              { label: 'Draft Quotes', value: draftTotal, slot: 1 },
              { label: 'Sent Quotes', value: sentTotal, slot: 2 },
              { label: 'Accepted', value: acceptedTotal, slot: 3 },
              { label: 'Converted', value: convertedTotal, slot: 5 },
            ].filter((s) => s.value > 0),
          },
          tasksSummary: {
            dueTodayCount: parseInt(tsk.due_today_count || 0, 10),
            highPriorityDueCount: parseInt(tsk.high_priority_due_count || 0, 10),
          },
          upcomingTasks: upcomingTasksRes.rows.map((t) => ({
            id: t.id,
            title: t.title,
            dueDate: t.due_date,
            priority: t.priority,
            status: t.status,
          })),
          recentInvoices: recentInvoicesRes.rows.map((r) => ({
            id: r.id,
            invoiceNumber: r.invoice_number,
            customerName: r.customer_name,
            issueDate: r.issue_date,
            dueDate: r.due_date,
            grandTotal: Number(r.grand_total || 0),
            status: r.status,
          })),
          monthlySeries,
          recentActivity: recentAuditRes.rows.map((a) => ({
            id: a.id,
            action: a.action,
            entityType: a.entity_type,
            entityId: a.entity_id,
            occurredAt: a.occurred_at,
          })),
        }
      });
    } catch (err) {
      console.error('[DashboardRoute] Metrics error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch dashboard metrics.' } });
    }
  });

  return router;
}
