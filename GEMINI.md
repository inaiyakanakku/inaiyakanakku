# Workspace Instructions & Engineering Rules

## Git Remote Push Policy

> [!IMPORTANT]
> **Strict Local-First & Explicit Push Policy**:
> - All code modifications, bug fixes, UI enhancements, and local commits must remain strictly in the **local Git repository**.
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
