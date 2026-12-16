# Workspace Instructions & Engineering Rules

## Git Remote Push Policy

> [!IMPORTANT]
> **Strict Local-First & Explicit Push Policy**:
> - All code modifications, bug fixes, UI enhancements, and local commits must remain strictly in the **local Git repository**.
> - **Commit Locally Upon Completion**: Whenever a change is completed and verified, stage and create a local commit immediately so work is cleanly saved locally.
> - **NEVER run `git push` automatically** upon completing a task or running tests.
> - Only push commits to the remote repository when the user explicitly commands to push (e.g., *"push the changes"*, *"push to repo"*, *"push it"*).
> - **Default Push Target**: Whenever the user explicitly commands to push, push `main` to `inaiyakanakku` (`https://github.com/inaiyakanakku/inaiyakanakku.git`).
> - **Daily Mirror to `kanakkupro` (`origin`)**: On the first push of a day (when the user explicitly commands to push and `origin/main` has not been pushed yet that calendar day), also push a copy of `main` to `origin` (`https://github.com/kanakkupro/kanakkupro.git`).
> - Always update `MD/DEVELOPER_KNOWLEDGE_BASE.md` alongside any functional or architectural changes.
> - Always update `MD/SYSTEM_DESIGN_CONCEPTS.md` whenever new system design concepts, scalability strategies, resilience patterns, or architectural learnings are introduced or refined.

## System Design & Scalability Standards

Apply the principles documented in `MD/SYSTEM_DESIGN_CONCEPTS.md` (and activate the `system-design-concepts` skill when making architectural decisions):
- **Stateless & Horizontal Scaling Ready**: Keep API handlers stateless so instances can scale horizontally behind a Load Balancer; store sessions, cache state, and shared locks externally rather than assuming single-process memory.
- **Caching & Edge Efficiency**: Use appropriate caching (cache-aside with clean invalidation and jittered TTLs to avoid stampede/avalanche) for hot read paths (templates, company profiles, config), and ensure static assets remain CDN-cacheable while authenticated tenant data is never leaked across tenants.
- **Data Isolation, Partitioning & Sharding Readiness**: Keep queries tenant-scoped (`company_id` / `org_record_id`) and index-friendly, preserve strict **ACID (`CP`)** guarantees for invoices, ledger postings, payment allocations, and sequential bill numbering, and design heavy append-only tables (`audit_logs`, `stock_movements`, dispatch logs) for clean time partitioning and read-replica routing.
- **Async Messaging, Event-Driven Decoupling & Idempotency**: Offload heavy or fan-out work (batch PDFs, emails, WhatsApp, analytics updates, webhooks) to asynchronous queues or event-driven workflows with idempotent consumers instead of blocking synchronous HTTP requests.
- **Resilience, Rate Limiting & Circuit Breaking**: Enforce strict timeouts, bounded retries with jitter, tenant/IP rate limiting on expensive or auth endpoints, bulkhead resource isolation, and circuit-breaker / fail-fast fallbacks around external dependencies (SMTP, OIDC, tax/GSTN, payment providers).

## Object & File Storage Standard (Cloudflare R2 First)

- **No File Blobs in PostgreSQL**: Whenever any feature involves file uploads, images, PDFs, email attachments, exports, barcodes, signatures, or large document/template payloads, store the file in **Cloudflare R2** using `server/services/objectStorage.js` (`resolveAssetUrlForStorage`, `uploadObjectToR2`) or `server/services/templateContentStorage.js` — never store raw Base64 blobs, binary data, or bulky document bodies in PostgreSQL columns.
- **Tenant-Scoped Keys & Clean Lifecycle**: Persist files under `tenants/<companyId>/<folder>/...` with explicit `Content-Type` and appropriate `Cache-Control`, keep only the resulting R2 URL + metadata in PostgreSQL, clean up replaced objects when applicable (`deleteManagedR2Asset`), and validate R2 URLs against `isAllowedR2PublicUrl` before server-side fetching to prevent SSRF.
- **Resilient Local/Test Fallback**: Keep existing inline fallback only when R2 env vars are unconfigured (e.g., offline local dev or isolated PGlite/Vitest tests where `.env` is skipped), and cover new file-backed endpoints with unit/integration tests mocking `fetch`.

## Frontend React Effect & Mount Stability Standard

- **Never Put Callback Props in Fetch/Sync Effect Dependencies**: Never include unstable callback props (`showToast`, `onChanged`, `onSynced`, `onModeChange`, `onDirtyChange`) or fetched state labels in `useEffect` / `useCallback` dependency arrays that trigger data loading or parent state updates. Store callback props in `useRef` (e.g. `const showToastRef = useRef(showToast); showToastRef.current = showToast;`), memoize shared handlers in `App.tsx` with `useCallback`, and verify new data-fetching components with jsdom mount tests (`tests/ui_mount_stability.test.tsx`) confirming bounded `fetch` counts across parent re-renders.

## UI Simplicity & Anti-Clutter Design Standard

- **Keep Screens Minimal, Calm, and Single-Focus**: Avoid multi-panel card clutter, decorative badge pills in headers, and wordy instructional paragraphs. Keep settings and utility pages in a clean single-column flow (`max-w-3xl`/`4xl`) whenever a 2-column split isn't strictly needed.
- **Never Duplicate Information on the Same Screen**: Show each metric, allowance, or status once (e.g., do not display quota bars at the top AND repeat the same numbers in summary cards below).
- **Use Progressive Disclosure**: Keep only primary inputs visible by default; tuck secondary/technical controls (SMTP host/port, webhooks, tracking toggles, add-on request drawers) behind clean toggles or collapsible `<details>` disclosures.
- **Compact Label / Generous Value Field Rows**: In horizontal key-value rows (detail cards, quick-edit fields, settings rows), allocate a compact fixed budget to the label (`w-28 sm:w-36 shrink-0` via `RecordFieldRow` / `TruncatedFieldLabel`) with `truncate` (`...` ellipsis) and a full-text custom `<Tooltip>` on hover when overflowing, giving the remaining `flex-1 min-w-0` width to the value/input component.
