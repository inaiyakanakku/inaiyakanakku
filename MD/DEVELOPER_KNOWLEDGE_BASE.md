
---

## 68. Preserve Line Item `taxRate` on Invoice Edit (`parseInvoiceItems`)

### Root Cause
- [`parseInvoiceItems`](file:///Users/sundarracer/Documents/antigravity/Billing%20Application/src/components/views/CreateInvoiceView.tsx) checked `it.taxPercent ?? it.tax_percent ?? it.tax_rate ?? it.gst_rate`, omitting camelCase `it.taxRate` stored by `taxEngine.js`, which reset saved item GST rates to `0` when opening an invoice in Edit mode.

### Resolution
- Added `it.taxRate` to `parseInvoiceItems` in [`CreateInvoiceView.tsx`](file:///Users/sundarracer/Documents/antigravity/Billing%20Application/src/components/views/CreateInvoiceView.tsx) so saved item GST percentages remain intact across edits.

