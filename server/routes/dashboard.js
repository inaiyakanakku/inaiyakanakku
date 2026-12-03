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
      const [usersCount, rolesCount, auditToday, sequencesCount] = await Promise.all([
        queryRead(db, `SELECT COUNT(*) AS c FROM company_memberships WHERE company_id = $1 AND status = 'ACTIVE';`, [companyId]),
        queryRead(db, `SELECT COUNT(*) AS c FROM roles WHERE company_id = $1 OR company_id IS NULL;`, [companyId]),
        queryRead(db, `SELECT COUNT(*) AS c FROM audit_events WHERE company_id = $1 AND occurred_at >= CURRENT_DATE;`, [companyId]),
        queryRead(db, `SELECT COUNT(*) AS c FROM document_sequences WHERE company_id = $1;`, [companyId]),
      ]);

      return res.status(200).json({
        data: {
          activeMembers: parseInt(usersCount.rows[0].c, 10),
          availableRoles: parseInt(rolesCount.rows[0].c, 10),
          auditEventsToday: parseInt(auditToday.rows[0].c, 10),
          configuredSequences: parseInt(sequencesCount.rows[0].c, 10)
        }
      });
    } catch (err) {
      console.error('[DashboardRoute] Metrics error:', err);
      return res.status(500).json({ error: { code: 'FETCH_ERROR', message: 'Failed to fetch dashboard metrics.' } });
    }
  });

  return router;
}
