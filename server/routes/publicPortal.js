import express from 'express';
import {
  getPublicInvoicePortalPayload,
  submitInvoicePortalPaymentClaim,
  renderPortalInvoiceHtml,
} from '../services/invoicePortalService.js';
import { generatePdfResult } from '../services/documentEngine.js';

function sendPortalError(res, err) {
  const status = err?.statusCode || err?.status || 500;
  const code = err?.code || 'PORTAL_ERROR';
  const message =
    status >= 500
      ? 'Unable to process invoice portal request right now.'
      : err?.message || 'Invalid invoice portal request.';
  return res.status(status).json({
    error: {
      code,
      message,
    },
  });
}

export function createPublicPortalRouter(db) {
  const router = express.Router();

  router.get('/invoice/:token', async (req, res) => {
    try {
      const payload = await getPublicInvoicePortalPayload(db, req.params.token, {
        incrementView: true,
      });
      res.set('Cache-Control', 'no-store');
      return res.json(payload);
    } catch (err) {
      if (!err?.statusCode) {
        console.error('[Public Portal] Failed to load invoice portal:', err);
      }
      return sendPortalError(res, err);
    }
  });

  router.get('/invoice/:token/pdf', async (req, res) => {
    try {
      const payload = await getPublicInvoicePortalPayload(db, req.params.token, {
        incrementView: false,
      });
      const html = renderPortalInvoiceHtml(payload);
      const { buffer } = await generatePdfResult(html, { db });
      const safeInvNumber = String(payload.invoice?.invoiceNumber || 'Invoice')
        .replace(/[^a-zA-Z0-9._-]+/g, '-');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${safeInvNumber}.pdf"`);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(buffer);
    } catch (err) {
      if (!err?.statusCode) {
        console.error('[Public Portal] Failed to generate portal PDF:', err);
      }
      return sendPortalError(res, err);
    }
  });

  router.post('/invoice/:token/claim-payment', async (req, res) => {
    try {
      const result = await submitInvoicePortalPaymentClaim(db, req.params.token, req.body || {});
      return res.status(200).json(result);
    } catch (err) {
      if (!err?.statusCode) {
        console.error('[Public Portal] Failed to record payment claim:', err);
      }
      return sendPortalError(res, err);
    }
  });

  return router;
}
