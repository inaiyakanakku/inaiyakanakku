# 18 System Design Concepts — Deep Engineering Reference & Living Guide

> **Living Architectural Document**: Keep this guide updated whenever new scalability strategies, resilience patterns, caching/DB architectures, messaging topologies, or production system design learnings are introduced into the platform.

---

## High-Level Scalable Request & Event Architecture

```mermaid
flowchart LR
  Users["Clients (Web / Mobile)"] --> CDN["3. CDN Edge PoPs"]
  Users --> GW["4. API Gateway + 11. Rate Limiter"]
  GW --> LB["1. Load Balancer (L4 / L7)"]
  LB --> API["14. Stateless App Nodes (Horizontal Scale)"]
  API --> Cache["2. Cache Cluster + 12. Consistent Hashing"]
  API --> CB["17. Circuit Breaker"]
  CB --> Ext["External APIs (GSTN / Payment / SMTP)"]
  API --> Bus["10. Message Queues & 18. Event Bus"]
  API --> DBPrimary["8. Primary DB (9. Partitioned / 7. Sharded)"]
  DBPrimary --> DBReplica["8. Read Replicas"]
  Bus --> Workers["Email / Stock / Stats / PDF Workers"]
```

---

## Quick Architectural Decision Matrix

| Layer | Pattern / Concept | When to Use | Key Failure Mode / Trade-off |
| :--- | :--- | :--- | :--- |
| **Edge & Routing** | **1. Load Balancing**, **3. CDN**, **4. API Gateway**, **11. Rate Limiting** | Public scale, static asset offload, auth/quota centralization | Sticky sessions break failover; CDN misconfig leaks private cache; gateway bloat |
| **App Topology** | **5. Microservices**, **6. Monolithic Architecture**, **14. Horizontal**, **15. Vertical** | Start Modular Monolith; extract CPU/team bottlenecks later | Network latency & distributed transactions (`Sagas`) vs team coupling |
| **Data & Consistency** | **2. Caching**, **7. Sharding**, **8. Replication**, **9. Partitioning**, **12. Consistent Hashing**, **13. CAP Theorem** | Sub-ms reads, read-heavy analytics, >100M row write/storage limits | Cache stampede, replication lag, cross-shard JOINs, CP vs AP tradeoffs |
| **Resilience & Async** | **10. Message Queues**, **16. Fault Tolerance**, **17. Circuit Breaker**, **18. Event-Driven Architecture** | Async PDF/email, burst absorption, preventing cascading timeouts | Duplicate delivery (need idempotency), eventual consistency, outbox atomicity |

---

## Detailed Concepts, Examples & Pitfalls

### 1. Load Balancing
**Core Mechanism:** Sits between clients and server pools (`L4 Transport` TCP/UDP routing by IP+port, or `L7 Application` HTTP/gRPC routing by path/header/cookie), runs active/passive health checks, and removes unhealthy instances automatically.
- **Algorithms:** Round Robin (identical nodes), Weighted Round Robin (mixed capacities), Least Connections (variable execution times such as heavy PDF generation vs quick JSON), IP Hash.
- **Billing / Production Example:** Nginx or AWS ALB terminating TLS at L7 and routing `/api/v1/invoices` to fast API pods while routing `/pdf` rendering requests to dedicated Chromium pods using Least Connections.
- **Pitfalls:** Sticky sessions skew traffic and break seamless autoscaling/failover; store session tokens externally in Redis/JWT instead. Single Load Balancer is an SPOF unless deployed Active-Active / Active-Passive.

### 2. Caching
**Core Mechanism:** Sub-millisecond in-memory lookup (`Redis`, `Memcached`, in-process LRU) reducing database CPU, disk I/O, and p99 latency (`10–100x` speedup).
- **Patterns:**
  - *Cache-Aside (Lazy Loading)*: Read cache -> miss -> query DB -> write cache + TTL. Resilient if cache drops.
  - *Write-Through*: Write cache and DB synchronously. Fresh reads, slightly slower writes.
  - *Write-Back (Write-Behind)*: Write cache immediately, batch-flush async to DB. Ultra-fast writes, risk of data loss if cache crashes before flush.
- **Classic Cache Pitfalls & Mitigations:**
  - *Cache Stampede (Thundering Herd)*: Hot key expires and 1,000 concurrent requests hammer DB -> use single-flight mutex locks or probabilistic early refresh.
  - *Cache Penetration*: Repeated lookups for missing IDs bypass cache -> cache `null`/empty sentinels with short TTL or check a Bloom filter.
  - *Cache Avalanche*: Bulk keys share the same TTL and expire together -> randomize TTLs with jitter (`base + rand(0, 300s)`).
- **Billing / Production Example:** Cache company print templates, GST profile settings, and product search indices per tenant (`company:{id}:templates`) and invalidate immediately on `PATCH /api/v1/templates/:id`.

### 3. CDN (Content Delivery Network)
**Core Mechanism:** Geographically distributed Edge PoPs caching static files and cacheable responses near end users to cut RTT, origin CPU, and egress bandwidth.
- **Pull vs Push:** Pull fetches from origin on first miss respecting `Cache-Control` / `ETag`; Push pre-uploads huge rare assets.
- **Billing / Production Example:** Serving hashed Vite assets (`assets/index-*.js` with `Cache-Control: public, max-age=31536000, immutable`), customer logos, and product images from nearby Mumbai/Chennai PoPs in `<20ms`.
- **Pitfalls:** Omitting content hashes in filenames serves stale JS after deploys; never CDN-cache private tenant API payloads (`Cache-Control: private, no-store`).

### 4. API Gateway
**Core Mechanism:** Unified external entry point handling cross-cutting concerns once across services: TLS termination, JWT/OIDC verification, rate limiting, routing, payload transformation, CORS, and access logs.
- **Billing / Production Example:** Gateway validates bearer JWTs, injects trusted `X-Company-Id` / `X-User-Id` headers, enforces per-tenant quotas, and proxies clean requests downstream.
- **Pitfalls:** Turning the gateway into a monolithic business-logic layer creates tight coupling and a performance bottleneck.

### 5. Microservices Architecture
**Core Mechanism:** Splits an app into independently deployable services aligned to bounded business domains, each owning its private datastore and communicating via HTTP/gRPC or events.
- **Pros:** Independent scaling (scale headless Chromium PDF rendering independently of Auth/CRM), fault isolation, clear team ownership.
- **Pitfalls:** In-memory function calls become unreliable network calls; cross-service ACID transactions must be replaced by **Sagas + compensating transactions**; requires distributed tracing (`traceId`), service discovery, and deployment automation.

### 6. Monolithic Architecture
**Core Mechanism:** Single deployable application where API routing, business domain modules, and DB access share one process and database.
- **Modular Monolith:** Best default starting architecture — clear domain module boundaries inside one deployment unit, preserving **native PostgreSQL ACID transactions** (`BEGIN ... COMMIT` spanning invoice creation + ledger posting + stock deduction) with zero RPC serialization overhead.
- **When to Split:** When one subsystem has vastly different resource profiles (e.g., Chromium PDF workers eating API RAM), regulatory isolation requirements, or massive independent engineering teams.

### 7. Database Sharding
**Core Mechanism:** Splits rows horizontally **across multiple independent database servers (shards)** so both write IOPS and storage scale beyond a single machine.
- **Shard Strategies:** Range-based (easy range queries, risks hot spots on newest shard), Hash-based (`hash(company_id) % N` or consistent hashing — uniform write balance, no cross-shard range scans), Lookup Directory (flexible, extra lookup hop).
- **Billing / Production Example:** Sharding a multi-tenant SaaS DB by `company_id`: every invoice, customer, and line-item query includes `company_id` so the router targets a single shard cleanly with local JOINs preserved.
- **Pitfalls:** Cross-shard JOINs and distributed 2PC transactions are slow; **hot keys** (one massive enterprise customer saturating its shard); resharding requires consistent hashing / virtual buckets.

### 8. Replication
**Core Mechanism:** Copies data in real time or near-real time across multiple DB nodes for **high availability, disaster recovery, and read throughput scaling**.
- **Primary-Replica:** All writes hit Primary; Replicas serve heavy analytical reads (`GSTR-1`, Sales Register, P&L dashboards).
  - *Asynchronous replication* avoids write latency penalties but introduces **replication lag** ("read-your-own-writes" race right after creating an invoice -> route recent-writer reads to Primary for ~2s).
- **Multi-Primary:** Multi-region writes; lower regional write latency, demands conflict resolution (`LWW`, `CRDTs`, or domain merge).

### 9. Partitioning
**Core Mechanism:** Splits large tables into smaller logical segments inside the database engine (enabling fast **partition pruning** and instant retention drops) or splits wide rows vertically.
- **Horizontal Partitioning:** Partitioning `audit_logs` or `stock_movements` monthly by `created_at` (`audit_logs_2026_12`) so queries scan only active months and archival is an instant `DROP TABLE`.
- **Vertical Partitioning:** Separating small hot metadata columns (`id, invoice_number, grand_total, status`) from large cold blobs (`template_html`, uploaded attachments).

### 10. Message Queues
**Core Mechanism:** Reliable asynchronous buffer (`Producer -> Queue -> Consumer`) implementing point-to-point task delivery with acknowledgements (`ACK`), retries + backoff, and **Dead-Letter Queues (DLQ)**. Smooths traffic spikes (**load leveling**) and keeps HTTP responses fast.
- **Billing / Production Example (`BullMQ` / `SQS` / `RabbitMQ`):** Clicking "Send 200 Monthly Invoices" enqueues background jobs and returns `202 Accepted` immediately; workers render PDFs and send emails at controlled concurrency without starving live checkout APIs.
- **Pitfalls:** At-least-once delivery means **consumers must be idempotent** (`idempotency_key` deduplication so retries never double-email or double-charge).

### 11. Rate Limiting
**Core Mechanism:** Enforces request ceilings per IP, API key, or tenant (`HTTP 429 Too Many Requests` + `Retry-After`) to defend against brute force, scraping, DDoS, and noisy tenants.
- **Algorithms:** Token Bucket (allows short bursts + steady refill; industry standard), Leaky Bucket (strict constant outflow), Fixed Window Counter (2x boundary burst quirk), Sliding Window Counter (accurate + low memory via Redis Lua).
- **Billing / Production Example:** `5 req/min per IP` on `/api/v1/auth/login` and `120 req/min per company_id` on general REST endpoints.

### 12. Consistent Hashing
**Core Mechanism:** Places both nodes and keys on a `0..2^32-1` ring with **virtual nodes (vnodes)** to balance distribution, mapping each key clockwise to the next node.
- **Why it wins:** Modulo hashing (`hash(key) % N`) invalidates almost **100%** of cache entries when adding/removing 1 node. Consistent hashing moves only `K / N` keys!
- **Example:** Scaling a distributed Redis cache or shard fleet from 4 nodes to 5 migrates only ~20% of cached invoice previews instead of triggering a database-crushing stampede.

### 13. CAP Theorem
**Core Mechanism:** In any distributed data store experiencing a **Network Partition (`P`)**, you must choose either:
- **`CP` (Consistency over Availability):** Reject operations on the isolated minority side so no stale or conflicting state is ever committed. *Use for:* Ledger postings, payment allocations, sequential bill numbers (`AKMS-201`), stock reservations (`PostgreSQL`, `etcd`, `Zookeeper`).
- **`AP` (Availability over Consistency):** Keep accepting reads/writes on reachable nodes and merge asynchronously later (`eventual consistency`). *Use for:* Analytics dashboards, activity streams, read-heavy catalogs (`Cassandra`, `DynamoDB`).

### 14. Horizontal Scaling (Scale-Out)
**Core Mechanism:** Adding more stateless servers/containers behind a Load Balancer. Gives near-linear compute capacity and zero-downtime rolling deploys, provided all state (sessions, temp files, locks) lives in Redis/PostgreSQL/Object Storage.

### 15. Vertical Scaling (Scale-Up)
**Core Mechanism:** Upgrading CPU, RAM, or NVMe IOPS on an existing machine. Zero code changes and keeps single-node ACID transactions intact — bounded by hardware cost ceilings, potential downtime on resize, and single-machine failure risk without replicas.

### 16. Fault Tolerance
**Core Mechanism:** Designing systems to stay healthy through node crashes, Availability Zone outages, and slow dependencies — removing Single Points of Failure (SPOFs):
- Multi-AZ redundancy + automated health-checked failover
- Strict timeouts on every external network call
- Bounded exponential backoff **+ jitter** on retries
- **Bulkhead isolation** (separate DB/worker connection pools so slow email SMTP never starves critical invoice saves)
- Graceful degradation & idempotent APIs (`Idempotency-Key` headers)

### 17. Circuit Breaker
**Core Mechanism:** Prevents cascading thread/connection exhaustion when a downstream dependency degrades, failing fast via a 3-state machine:

```mermaid
stateDiagram-v2
  [*] --> Closed
  Closed --> Open: Failure threshold exceeded
  Open --> HalfOpen: Cooldown timer elapsed
  HalfOpen --> Closed: Probe succeeds
  HalfOpen --> Open: Probe fails
```

- **Billing / Production Example:** Wrap calls to external GST E-Invoice APIs or Email/WhatsApp providers in a circuit breaker: when an external gateway hangs, stop blocking request threads cleanly and queue dispatches for automatic retry instead of timing out the entire billing dashboard.

### 18. Event-Driven Architecture (EDA)
**Core Mechanism:** Producers emit immutable domain facts (**events**) onto an **Event Bus / Broker** (`Kafka`, `EventBridge`, `SNS+SQS`) without coupling to downstream subscribers:

```mermaid
flowchart LR
  Order["Order Service"] -- "\"OrderPlaced\"" --> Bus(["Event Bus"])
  Bus --> Email["Email Service"]
  Bus --> Stock["Stock Service"]
  Bus --> Stats["Stats Service"]
```

- **Benefits:** Clean 1-to-many fan-out (`Email`, `Stock`, `Stats`, `AuditLog` evolve and scale independently), replayable audit streams, and high resilience.
- **Production Safeguards:** Use the **Transactional Outbox Pattern** (commit domain write + outbox row in the same SQL transaction, then publish asynchronously) so DB state and emitted events never diverge; propagate `correlationId` across every consumer for end-to-end tracing.


---

## 19. Codebase Architectural Mapping (Production Implementation Index)

The table below maps the system design pillars to concrete modules implemented in this repository:

| Pillar / Concept | Repository Modules | Key Guarantees & Env Controls |
| --- | --- | --- |
| **Isolated PDF Worker Pool & Bulkhead** | `server/services/pdfWorkerPool.js`, `server/workers/pdfRenderThread.js`, `server/services/documentEngine.js` | Warm singleton Puppeteer browser with idle sweep, `Semaphore` bulkhead (`PDF_MAX_CONCURRENT`, `PDF_MAX_QUEUE`), `CircuitBreaker`, and optional OS `worker_threads` (`ENABLE_PDF_WORKER_THREADS=true`) |
| **Transactional Ledger & `CP` Guarantees** | `server/db/connection.js` (`withTransaction`), `server/routes/{invoices,payments,credit_notes,billing}.js`, `server/services/subscriptionService.js` | Atomic `BEGIN ... COMMIT` / `ROLLBACK` across sequential numbering, ledger rows, payment allocations, and `FOR UPDATE` single-use promo coupon redemption & expiry (`saas_coupons`) |
| **Timeouts, Jitter Retries & Circuit Breakers** | `server/lib/resilience.js`, `server/services/emailService.js`, `server/services/oidcService.js` | Strict `AbortSignal.timeout` (`fetchWithTimeout`), exponential backoff + full jitter (`retryWithJitter`), 3-state `CircuitBreaker` (`CLOSED -> OPEN -> HALF_OPEN`) |
| **Cache-Aside Redis + Consistent Hashing** | `server/lib/cache.js`, `server/middleware/auth.js`, `server/routes/companies.js`, `server/routes/layouts.js`, `server/routes/templates.js`, `server/routes/documents.js` | Zero-dep RESP2 TCP/TLS client (`REDIS_URLS`/`REDIS_URL`), `ConsistentHashRing`, in-memory LRU fallback, `getScopedCache(db)` test isolation, single-flight anti-stampede lock, jittered TTLs |
| **Transactional Outbox & Async Workers** | `V045__outbox_events_and_pdf_jobs.sql`, `server/services/outboxService.js`, `server/routes/documents.js`, `server/routes/communications.js` | `outbox_events` + `pdf_render_jobs`, `FOR UPDATE SKIP LOCKED` polling (`OUTBOX_POLL_INTERVAL_MS`), DLQ on max retries, `POST /api/v1/documents/generate-async` (`202 Accepted`) |
| **DB Pool Tuning & Read-Replica Routing** | `server/db/connection.js` (`buildPoolConfig`, `queryRead`), `server/routes/reports.js`, `server/routes/dashboard.js` | Bounded `pg.Pool` (`DB_POOL_MAX`, `DB_POOL_MIN`, `DB_STATEMENT_TIMEOUT_MS`), optional `READ_REPLICA_DATABASE_URL`, transaction primary affinity |
| **Declarative Table Partitioning & BRIN** | `V046__partition_append_only_tables.sql`, `server/services/partitionManager.js`, `server/index.js` | Monthly `RANGE` partitions on `audit_events`, `stock_movements`, `workflow_executions` + auto-provisioning (`ensureMonthlyPartitions`); BRIN/composite indexes on `message_dispatches` & `in_app_notifications` |
| **Tenant-Scoped Object Storage Offloading** | `server/services/objectStorage.js`, `server/services/templateContentStorage.js`, `server/routes/{companies,products,customers,accounts,signatures,templates,auth,me}.js`, `server/services/documentEngine.js` | Zero-dep AWS SigV4 uploads to Cloudflare R2 (`tenants/<companyId>/<folder>/...`) keeping Base64 blobs and versioned template JSON bundles (`v<ver>_<hash8>.json`) out of OLTP Postgres, immutable edge `Cache-Control`, cache-aside template hydration (`3600s` TTL), SSRF-allowlisted asset fetches, and graceful DB fallback |
| **API Gateway, Edge Cache & Graceful Shutdown** | `server/app.js`, `server/middleware/security.js`, `server/index.js` | `/api/v1/ready` & `/readyz` (`503` while draining), `Vary` & `Cache-Control: private, no-store` on API responses, tenant-scoped rate limiting, 10s drain window (`stopOutboxWorker`, `closePdfWorkerPool`, `closeDb`) |
