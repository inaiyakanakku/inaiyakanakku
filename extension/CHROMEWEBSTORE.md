# Chrome Web Store Listing — Inaiya Kanakku — GST Billing & Quick Invoice

> Last Updated: 2026-12-07

## Store Listing

**Extension Name**
Inaiya Kanakku — GST Billing & Quick Invoice

**Short Description**
Issue GST invoices, look up customers & stock, record payments, and monitor overdue bills from Chrome's side panel.

**Detailed Description**
Create GST-compliant invoices, record customer payments, and check product rates right beside any browser tab in Chrome's side panel.

Key features:
Quick Bill: Pick or create customers and products inline with automatic CGST/SGST inclusive or exclusive tax math, apply overall discounts in currency or percentage, issue invoices in one click, and copy a ready-to-share WhatsApp bill summary.
Instant Print & Invoice Preview: Preview formatted invoice documents inside an isolated viewer and print or save as PDF without leaving your active tab.
Fast Customer & Product Lookup: Search customers by name, phone, city, or GSTIN and products by name, SKU, or HSN code, then copy details or start a bill immediately.
Right-Click Quick Actions: Highlight a customer name or item description on any web page (email, WhatsApp Web, CRM, or spreadsheet) and right-click to jump straight to Customer Lookup or Quick Invoice.
Live Collections & Workspace Switcher: Record UPI, cash, card, bank transfer, or cheque payments against open invoices, switch across multiple businesses, and sync your 14 color themes and Light/Dark mode.
Overdue Bill Alerts: See pending overdue invoice counts directly on the extension icon badge without keeping the web dashboard open.

How to use it:
1. Click the Inaiya Kanakku icon in Chrome's toolbar to open the persistent side panel.
2. Sign in with your Inaiya Kanakku account email/password or Google Sign-In.
3. Create quick bills, look up customer balances, record payments, or preview invoice PDFs from any browser tab.

Privacy note:
This extension only communicates with your Inaiya Kanakku workspace servers when you are signed in. Highlighted text sent via right-click is used locally in your browser to pre-fill lookup or invoice search fields and is never shared with third parties.

Support:
Visit https://www.inaiyakanakku.com or contact support via your Inaiya Kanakku workspace settings.

**Category**
Productivity

**Single Purpose**
Provide quick GST invoicing, customer/product lookup, payment collection, and overdue alerts for Inaiya Kanakku workspaces from Chrome's side panel.

**Primary Language**
English

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|-------|-----------|--------|----------|
| Store Icon | 128×128 PNG | ✅ Ready | `icons/icon-128.png` |
| Screenshot 1 | 1280×800 or 640×400 | ⬜ Not created | `store-assets/screenshot-quick-bill.png` |
| Screenshot 2 | 1280×800 or 640×400 | ⬜ Not created | `store-assets/screenshot-lookup.png` |
| Screenshot 3 | 1280×800 or 640×400 | ⬜ Not created | `store-assets/screenshot-overview.png` |
| Small Promo Tile | 440×280 | ⬜ Not created | `store-assets/promo-440x280.png` |
| Marquee Promo Tile | 1400×560 | ⬜ Not created | `store-assets/marquee-1400x560.png` |

### Screenshot Notes
- Screenshot 1: Quick Bill side panel open beside a sample WhatsApp Web / email order showing instant GST invoice calculation.
- Screenshot 2: Customer & Product Lookup + Sandboxed Invoice Print Preview modal open.
- Screenshot 3: Business Snapshot KPIs + Workspace Switcher + Theme Picker in Dark and Light mode.

## Permissions Justification

| Permission | Type | Justification |
|------------|------|---------------|
| `sidePanel` | permissions | Displays the persistent Inaiya Kanakku billing workspace alongside any active Chrome tab so merchants can bill without switching tabs. |
| `storage` | permissions | Stores the user's authenticated session token, active company workspace ID, theme preference, and temporary right-click selection locally on the device (`chrome.storage.local`). |
| `alarms` | permissions | Polls `/api/v1/dashboard/metrics` every 15 minutes when signed in so the toolbar badge reflects current overdue invoice counts even while the side panel is closed. |
| `notifications` | permissions | Displays confirmation alerts when a quick invoice is issued or a customer payment is recorded from the side panel. |
| `contextMenus` | permissions | Adds right-click selection actions ("Create Quick Invoice with selection" and "Look up customer or product") so selected text can prefill billing forms on demand. |
| `identity` | permissions | Enables secure Google Sign-In via `chrome.identity.launchWebAuthFlow` returning a short-lived one-time `sso_code` exchanged over HTTPS. |
| `https://www.inaiyakanakku.com/*` | host_permissions | Connects the side panel and background badge sync strictly to the official Inaiya Kanakku REST API (`https://www.inaiyakanakku.com/api/v1/*`). |
| `http://localhost/*` | optional_host_permissions | Requested on demand only when a developer switches the extension environment toggle to Localhost (:3000) for local testing. |

## Privacy & Data Use

### Data Collection

**Does the extension collect user data?** Yes

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|-----------|-----------|------------------------|---------|---------------------------|
| Personally identifiable info | Yes | Yes (only to `inaiyakanakku.com`) | Customer contact, GSTIN, and user profile tied to the merchant's billing ledger | No |
| Health info | No | No | — | No |
| Financial info | Yes | Yes (only to `inaiyakanakku.com`) | Invoices, line items, GST tax amounts, and recorded customer payments | No |
| Authentication info | Yes | Yes (only to `inaiyakanakku.com`) | Bearer session token stored in `chrome.storage.local` to authenticate API requests | No |
| Personal communications | No | No | — | No |
| Location | No | No | — | No |
| Web history | No | No | — | No |
| User activity | No | No | Only explicit right-click selected text is read on user action; browsing history is never read | No |
| Website content | No | No | Only explicit right-click selected text (`selectionText`) when invoked by the user | No |

### Data Use Certification
- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

## Privacy Policy

**Privacy Policy URL**
https://www.inaiyakanakku.com/?legal=privacy

## Distribution

**Visibility**: Public
**Regions**: All regions

## Developer Info

**Publisher Name**
Inaiya Kanakku

**Contact Email**
support@inaiyakanakku.com

**Support URL / Email**
https://www.inaiyakanakku.com

**Homepage URL**
https://www.inaiyakanakku.com

## Version History

| Version | Date | Changes | Status |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-07 | Initial MV3 Side Panel companion release (Quick Bill, Lookup, Payment, Overview, 14 themes, Sandboxed Invoice Preview, Context Menus, Google Sign-In) | Draft |

## Packaging Checklist for Upload
Run `cd extension && npm run package` (or zip the contents of `extension/dist/`). Ensure the uploaded ZIP contains ONLY built assets (`manifest.json`, `icons/`, `background/`, `sidepanel/`, `sandbox/`, `assets/`) and NEVER `node_modules/`, `.git/`, `.env`, `CHROMEWEBSTORE.md`, or source `.ts/.tsx` files.
