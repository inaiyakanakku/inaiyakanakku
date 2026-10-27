import express from 'express';

export function createModulesRouter(db, authenticate) {
  const router = express.Router();

  // GET /api/v1/modules
  router.get('/', authenticate, async (req, res) => {
    try {
      const result = await db.query(
        `SELECT id, module_key, display_name, description, icon, is_system, status, display_order
         FROM module_registry
         WHERE status = 'ACTIVE'
         ORDER BY display_order ASC;`
      );

      return res.status(200).json({
        data: result.rows
      });
    } catch (err) {
      console.error('[ModulesRoute] Error fetching module registry:', err);
      return res.status(500).json({
        error: { code: 'FETCH_ERROR', message: 'Failed to fetch module registry.' }
      });
    }
  });

  return router;
}
