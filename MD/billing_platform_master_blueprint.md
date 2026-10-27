# Billing & Business Management Platform — Master Blueprint

**Purpose:** One consolidated planning reference for incrementally building the platform across 10 phases, including product functionality, PostgreSQL design, REST API requirements, counter-billing behavior, communications, workflow automation, payments, signatures, GST, reporting, testing, security and release practices.

**Document status:** Planning/engineering specification. It is not the application's implementation and does not itself prove that any database migration or API has been deployed.

## How to use this blueprint

1. Use **Part I** as the functional product scope and phase acceptance plan.
2. Use **Part II** to translate each phase into versioned PostgreSQL migrations, indexes, constraints, transactions and database tests.
3. Use **Part III** as the source-specific addendum for AK Millet Snacks-style counter billing and measurement-based pricing. Keep these capabilities configurable; do not force counter-billing rules on all companies.
4. Implement one phase as a tested vertical slice, review its exit criteria, and only then start dependent capabilities.
5. Treat architecture and unresolved policy decisions as proposals until reviewed and approved by the product owner and engineering team.

## Contents

- [Executive blueprint and 10-phase map](#executive-blueprint-and-10-phase-map)
- [Part I — Detailed incremental product plan](#part-i--detailed-incremental-product-plan)
- [Part II — PostgreSQL SQL and database implementation plan](#part-ii--postgresql-sql-and-database-implementation-plan)
- [Part III — Counter billing and measurement-pricing addendum](#part-iii--counter-billing-and-measurement-pricing-addendum)
- [Master cross-phase release gates](#master-cross-phase-release-gates)
- [Important implementation caveats](#important-implementation-caveats)

## Executive blueprint and 10-phase map

| Phase | Increment | Main outcome |
|---|---|---|
| 1 | Platform skeleton, PostgreSQL, identity, tenancy and REST API baseline | Secure application foundation and common API patterns |
| 2 | Company settings, users, roles, permissions, GST profile and dashboard foundation | Administrable company workspace |
| 3 | System modules and task management | Customers, vendors, products, categories, taxes, accounts and tasks |
| 4 | Module builder v1 | Custom module and field metadata |
| 5 | Custom records and relationships | Runtime operations for custom modules, records and relationships |
| 6 | Template builder, PDF engine, files and signatures | Reusable document generation |
| 7 | Sales, invoices, GST and counter billing | End-to-end invoice creation and issue flow |
| 8 | Payments, ledger and business operations | Payments, allocations, refunds/reversals, purchase/expense and inventory foundations |
| 9 | Communications, tasks and automation | Email, WhatsApp, event-driven workflows, scheduled workflows and public forms |
| 10 | Reporting, GST outputs and production readiness | Operational insights, exports, monitoring, backups and release controls |

### Cross-cutting platform contract

- PostgreSQL is the source of truth for durable business data.
- All supported module and business operations expose secured, documented REST APIs; the browser must not bypass server-side authorization or write directly to PostgreSQL.
- Every tenant-owned row and related query is scoped to the authenticated company/tenant. Enforce authorization in the service layer and, where appropriate, PostgreSQL Row Level Security (RLS).
- Monetary values use exact numeric/decimal representations and explicit rounding policies; never use binary floating point for ledger values.
- Invoice numbers are centrally allocated atomically; retries must not create duplicate invoices or payments.
- Financial records, issued documents and historical invoice line details retain snapshots and audit trails. Corrections use controlled cancel/reversal/credit-note flows rather than silent mutation of history.
- Email, WhatsApp, gateways, Drive, e-signature and tax portal integrations require provider configuration, credentials management, retries, status tracking and observability.
- Scheduled workflows must use persisted schedules, idempotency, locking/claiming and execution logs so retries or multiple workers do not execute the same business action unexpectedly.
- Product-specific counter-billing behavior is optional/configurable at company level.

---

## Part I — Detailed incremental product plan

## Billing & Business Management Platform
### Detailed 10-Phase Incremental Product Development Plan

**Document type:** Product and engineering implementation roadmap  
**Scope:** Functional requirements, data model, APIs, dependencies, acceptance criteria, tests, and release gates  
**Out of scope:** Visual styling, visual-design decisions, and pixel-level UX specifications  
**Database:** PostgreSQL as the primary system of record  
**API strategy:** Documented, versioned REST APIs for every supported read, write, and business operation  
**Product approach:** Deliver a working, testable increment at the end of each phase; avoid building all database tables first and postponing end-to-end functionality until the end.

---

## 1. Product objective

Build a multi-company billing and business-management platform that starts with reliable core records and invoices, then expands into configurable modules, document generation, payments, communications, tasks, workflows, GST-related functionality, reporting, and production operations.

The platform should be usable by a small business such as AK Millet Snacks, while its architecture must also support companies with multiple users, roles, permissions, standard modules, custom modules, multiple document templates, different payment methods, and automated business processes.

The AK Millet Snacks counter-billing behavior is a **configurable business profile**, not a set of global restrictions. For example, QR-only/manual settlement, A5 invoices, 150 g pack prices, and India-specific 10-digit phone validation must not prevent another company from using a broader payment ledger, different units, other page sizes, or different country rules.

### Product delivery principle

Each phase must deliver a complete vertical slice:

1. A user can perform a real business action.
2. The server validates permissions and business rules.
3. The PostgreSQL transaction saves reliable data.
4. A documented REST API exposes the operation.
5. Audit history is created for sensitive changes.
6. Automated tests prove the behavior.
7. The phase can be deployed to a staging environment and demonstrated without manually editing the database.

A screen, API stub, database table, or mock integration by itself is not a completed feature.

---

## 2. Product architecture and non-negotiable principles

### 2.1 Recommended logical architecture

```text
Web application / tablet / phone / future external clients
                         |
                         v
               Versioned REST API
                         |
          Authentication + authorization
                         |
             Application/service layer
                         |
       +-----------------+------------------+
       |                 |                  |
       v                 v                  v
  PostgreSQL       Background jobs      File/object storage
  system of record  and schedules       PDFs, logos, QR images,
                                        attachments, signatures
       |                 |
       +-----------------+------------------------------+
                         |
                         v
             Integration/provider adapters
       Email | WhatsApp | Payment gateway | GST services
```

The diagram describes logical responsibilities, not a requirement to deploy every component as a separate microservice. Start with a well-separated modular backend and extract services only when justified by scale or independent operational needs.

### 2.2 PostgreSQL rules

- PostgreSQL is the authoritative source for users, companies, modules, records, invoices, tax calculations, payments, tasks, workflows, audit events, and integration status.
- Browser code must never connect directly to PostgreSQL or contain database credentials. All application data access goes through the backend/API.
- Use versioned migrations. Test migrations on a clean database and a staging copy of realistic data before production.
- Use foreign keys, unique constraints, check constraints, appropriate indexes, transactions, connection pooling and explicit locking where concurrent financial operations require it.
- Every tenant-owned business record must have reliable company/tenant scope. Enforce tenant scope in service authorization and test it for every module and API. PostgreSQL Row Level Security may be added as defense in depth if compatible with the selected connection model; it does not replace server authorization.
- Use exact decimal/numeric arithmetic for money and rates. Do not use binary floating-point arithmetic for financial calculations.
- Record UTC timestamps and apply each company's configured timezone when displaying dates or executing schedules.
- Preserve issued invoice, payment, tax, signature, and document snapshots. A later change to a customer, product, tax setting, QR image, or template must not silently rewrite a historical transaction.
- Prefer archive/soft-delete for business records with financial, audit, or relationship history. Use explicit reversal/correction workflows instead of silently altering completed financial actions.

### 2.3 REST API rules for the entire platform

- Use a versioned base path such as `/api/v1`.
- Document all APIs in OpenAPI and keep the documentation aligned with actual implementation.
- Support consistent validation errors, authentication, authorization, pagination, filtering, sorting, search, request IDs, rate limits, and correlation IDs.
- Cover the full supported operation set, not just list/create: retrieve, update, permitted delete/archive/restore, bulk action, export/import, status transitions, calculation/preview, document rendering, communication sending, payment allocation, refunds, scheduling, execution history, retry and webhook receipt where relevant.
- Use idempotency keys for operations that can create duplicate financial effects or external side effects, including invoice issue, payment initiation, webhook processing, public form submission, message dispatch, scheduled run and workflow action.
- Verify authorization at the record and action level. A hidden frontend button is not security.
- Return stable machine-readable errors. Do not leak SQL details, secrets, authentication tokens, provider credentials, or unnecessary personal data.
- Include contract tests for API schemas, integration tests for database behavior, and authorization/tenant-isolation tests for every module.
- Use pagination for lists and bulk job endpoints for large exports/imports; do not return unbounded datasets.

### 2.4 Shared concepts that must remain consistent

| Concept | Platform-wide rule |
|---|---|
| Company / tenant | Every company-owned row and file is scoped to the correct tenant. |
| User identity | A user may have access to one or more companies only through explicit membership/authorization. |
| Module | System modules and custom modules use a consistent metadata and permission contract. |
| Field | Has stable API name, type, validation rules, visibility/security rules and lifecycle. |
| Record | Has identity, ownership, created/updated metadata and audit history where applicable. |
| Money | Has currency, scale/precision and centrally defined rounding rules. |
| Invoice | Uses a controlled state machine, atomic numbering, server-side totals and immutable issue snapshots. |
| Payment | Is a money movement/collection record; it is not merely a boolean on an invoice. |
| Task | Has status, owner/assignee, due date, priority and optional relationship to another record. |
| Workflow | Has versioned trigger, criteria, actions, execution history, retries and idempotency. |
| Template | Uses allowlisted merge fields and a stored version/snapshot; no arbitrary executable expressions. |
| Integration | Uses provider adapters, credential protection, delivery state, retries and reconciliation. |

---

## 3. Roadmap overview

| Phase | Increment | Primary deliverable | Depends on |
|---:|---|---|---|
| 1 | Platform Skeleton, PostgreSQL and REST API Foundation | Secure deployable base with authentication, tenant isolation, migrations, API standards and operational baseline | None |
| 2 | Company Settings, Users, Roles and Dashboard v1 | Configurable company and controlled access | 1 |
| 3 | System Modules and Task Management | Usable customer, vendor, product, tax/account records and manual tasks | 1–2 |
| 4 | Module Builder v1 | Custom module/field metadata that can be safely created and managed | 1–3 |
| 5 | Custom Records, Relationships and Shared Operations | Custom records operate through the same record/API/permission services | 4 |
| 6 | Template, PDF, File and Signature Engine | Reusable document creation, preview, download and signature evidence | 3–5 |
| 7 | Sales, Invoices, GST and Counter Billing | End-to-end quotation/order/invoice flows with tax and billing rules | 3, 6 |
| 8 | Payment Ledger, Payment Methods and Business Operations | Partial/split payments, allocations, receipts, corrections and operating records | 3, 7 |
| 9 | Communications, Tasks Automation, Event and Scheduled Workflows | Email/WhatsApp, reminders, automation and integration orchestration | 4–8 |
| 10 | Reporting, Compliance Outputs and Production Rollout | Reconciled reports/dashboards, controlled migration, operational readiness and launch | 1–9 |

A phase may be delivered through several short sprints, but the phase gate should be based on working outcomes and tests rather than an assumed number of days. Do not promise time estimates until the team, hosting, integration providers and detailed implementation choices are known.

---

## 4. Phase 1 — Platform Skeleton, PostgreSQL and REST API Foundation

### 4.1 Objective

Build the secure platform base that every later feature will reuse. Replace demo-only authentication and browser-local persistence with a real backend and a shared PostgreSQL database.

### 4.2 Increment delivered

An administrator or invited user can sign in, receive access to an authorized company, call authenticated APIs, and see data loaded from PostgreSQL. A clean environment can be created from version-controlled configuration and migrations.

### 4.3 Functional scope

#### Application and environments
- Establish repository structure, backend entry point, domain/service layer, data-access layer, API routing, configuration validation, migrations and automated test setup.
- Separate local development, automated-test, staging and production configuration.
- Set up CI checks for formatting/linting, static analysis where available, unit tests, API tests and migration validation.
- Provide deploy/release versioning, health/readiness endpoints and a documented rollback/recovery procedure for application releases.
- Keep secrets in environment/secret management rather than source control or frontend bundles.

#### PostgreSQL foundation
- Define initial schemas and naming conventions for identity, tenant/company, users/memberships, module registry, roles/permissions, audit events and integration/job metadata.
- Set IDs, tenant foreign keys, uniqueness and lookup indexes intentionally.
- Add migration versioning, a seed strategy for required system metadata, migration test fixtures and staging data refresh procedure.
- Configure database connection pooling, transaction boundaries, query timeout policy and backup policy appropriate to the hosting provider.
- Establish money, date, timestamp, phone, country and API-name conventions in code and database.
- Decide data-retention, archive and deletion behavior for account data before production data is accumulated.

#### Identity, session and tenant context
- Real sign-in and sign-out; invitation/registration approach; password reset and account recovery; session/token rotation and revocation.
- Store password hashes using a current, industry-standard password hashing method if passwords are managed by the application. Never store plaintext passwords.
- Model company membership and roles separately from global user identity.
- Validate company context on every request and prevent horizontal access to other companies' records.
- Add account activation/deactivation and a path to invalidate all active sessions for a disabled user.

#### Common REST API foundation
- Versioned routes, request/response schema conventions, standardized error structure and HTTP status conventions.
- Authentication middleware, authorization hooks, validation layer, request correlation ID, structured error logging and rate limiting baseline.
- List endpoint conventions for pagination, sort keys and filters.
- OpenAPI specification generated or maintained from implemented routes; document authentication and sample errors.
- API contract test harness and an endpoint inventory that tracks implementation, permissions, tests and documentation state.

#### Shared platform services
- Audit event service for sign-in/security events, configuration changes and sensitive data updates.
- File-storage interface for future logos, QR assets, invoice PDFs, attachments and signature assets. File metadata belongs in PostgreSQL; file bytes normally live in protected object storage.
- Background-job interface for later scheduled work, without building business workflows yet.
- Health checks for backend, database connectivity and storage connectivity where appropriate.
- Logging and basic metrics for error rate, request latency and database failures.

### 4.4 Initial APIs

Illustrative routes; the final OpenAPI contract is authoritative.

- `GET /api/v1/health`
- `GET /api/v1/version`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/refresh` (if token refresh is used)
- `POST /api/v1/auth/password/forgot`
- `POST /api/v1/auth/password/reset`
- `GET /api/v1/me`
- `GET /api/v1/me/companies`
- `GET /api/v1/companies/{companyId}/permissions`
- `GET /api/v1/modules` (permission-filtered registry)

All later phases must extend this contract for their full feature set.

### 4.5 Candidate core entities

`users`, `companies`, `company_memberships`, `roles`, `permissions`, `role_permissions`, `user_role_assignments`, `sessions` or equivalent session records, `audit_events`, `file_objects`/`stored_files`, `job_runs`, `schema_migrations` managed by the migration tool, and `module_registry`.

These are conceptual entity names, not a final SQL schema. Confirm the schema after the selected authentication and deployment approach is known.

### 4.6 Acceptance criteria
- A user cannot access a company unless membership/authorization permits it.
- A test user cannot read or mutate another company's record by changing IDs, query parameters, URLs or request bodies.
- A clean PostgreSQL database can be constructed from migrations without manual SQL edits.
- Invalid inputs consistently return documented validation errors.
- Secrets and database credentials do not appear in browser bundles, responses or logs.
- API routes, authentication, error handling and tenant isolation have automated tests.
- Existing localStorage-only demo data is not treated as production data. If migrated, it uses an explicit import process with validation and reconciliation.

### 4.7 Test gate
- Migration from empty database; migration failure/recovery rehearsal in staging.
- Authentication success/failure, revoked access, expired session and password recovery.
- Tenant isolation tests on every initial tenant-owned entity and API path.
- API schema/contract tests; malformed request tests; rate-limit tests.
- Concurrent database request test; health-check and backup/restore smoke test.

### 4.8 Not in this phase
- All business modules, invoice calculations, GST logic, payment gateways, email/WhatsApp sending and workflow rule building. Their supporting platform hooks are created now; business behavior comes later.

**Phase 1 release gate:** The platform is secure enough to begin storing shared company data, and the REST/PostgreSQL conventions are approved and enforced.

---

## 5. Phase 2 — Company Settings, Users, Roles and Dashboard v1

### 5.1 Objective

Make the platform administrable by a company owner. Company configuration and access controls must be real persisted data, not hard-coded defaults.

### 5.2 Functional scope

#### Company profile and preferences
- Legal name and trading/display name; logo; address and contact data; country, state/region and postal details.
- Default currency, timezone, date and number formats, locale and financial-year settings.
- Company status and lifecycle (active, suspended, archived if supported); separate platform administrator actions from company administrator actions.
- Configurable default document prefixes/numbering policy, to be used by document sequence services in later phases.
- File upload, replacement, validation and removal for company logo or other company assets while preserving files referenced by historic documents.

#### Users and access administration
- Invite/add users, assign company membership and roles, activate/deactivate users, remove access and review user activity.
- Define permission actions such as view, create, edit, archive, restore, export, import, administer, approve, issue invoice, cancel invoice, record payment, refund and manage integrations.
- Support roles such as Owner, Administrator, Billing, Accountant, Sales, Operations and Read-only as starting presets; allow the company to change assignments within safe limits.
- Protect critical owner/security actions against accidental lockout. Keep platform support access separate and audited.

#### Settings scope and precedence
- Define platform defaults, company-level settings, module-level settings and user-level preferences.
- Explicitly document precedence. A user preference must not override a mandatory security, tax or financial policy.
- Store provider configuration as references to secrets in secure storage; never expose provider passwords, access tokens or private keys in settings APIs.
- Add country/currency/tax profile extension points without forcing every tenant into India-only rules.

#### GST profile foundation
- Store seller GST registration status, legal name, GSTIN where applicable, state/place-of-business data and default tax preferences.
- Store the validation status and last validation information where an authoritative verification service is later configured.
- Do not mark GST registration as government-verified merely because its format passed validation.

#### Dashboard v1
- Setup checklist: company profile, users, tax configuration and basic module setup status.
- Recent activity feed based on audit/events.
- Initial dashboard widget registry and server-side, permission-aware configuration.
- Tasks-due widget may appear after Phase 3 task endpoints are available; until then, show setup/activity widgets only.
- Dashboard data must be retrieved through APIs and must not be derived solely from incomplete client-side state.

### 5.3 APIs
- `GET/PATCH /api/v1/companies/{companyId}`
- `GET/PATCH /api/v1/companies/{companyId}/settings`
- `GET/POST /api/v1/companies/{companyId}/users` and lifecycle actions such as invite/disable/revoke
- `GET/POST/PATCH /api/v1/roles` and role-assignment routes
- `GET /api/v1/permissions/catalog`
- `GET /api/v1/audit-events`
- `GET/PATCH /api/v1/dashboard/configuration`
- `GET /api/v1/dashboard/setup-status`

### 5.4 Candidate entities

`company_profiles`, `company_settings`, `company_gst_profiles`, `company_memberships`, `roles`, `permissions`, `role_permissions`, `user_role_assignments`, `document_sequences` configuration, `dashboard_widget_preferences` and `audit_events`.

### 5.5 Acceptance criteria
- A company administrator can update company data and user access through REST APIs.
- Two roles receive different results when requesting the same restricted resource/action.
- A disabled user cannot continue to perform new authorized operations using a stale session.
- Settings are scoped to the correct company; changing one company does not alter another.
- GST identity information can be stored and distinguished from authoritative verification status.
- Dashboard values are clearly labeled, permission-aware and backed by persisted source data.

### 5.6 Test gate
Role/action matrix tests; company settings isolation; owner lockout prevention; logo upload access; secrets redaction; audit-event coverage; dashboard permission tests.

**Phase 2 release gate:** A company can configure its profile and users without developer/database intervention.

---

## 6. Phase 3 — System Modules and Task Management

### 6.1 Objective

Deliver the first shared business data set and a reusable record service. The standard modules and tasks become examples for later custom modules.

### 6.2 System modules

#### Customers and contacts
- Create, view, edit, search, filter, archive and restore customer records.
- Fields: display/legal name, contact person where applicable, phone, email, billing address, shipping address, customer type, GST registration status/GSTIN if applicable, notes, tags, owner and timestamps.
- Normalize/validate phone and email using country-aware rules. Do not accept clearly invalid values such as all-zero phone numbers as valid merely because they have the expected digit count.
- Duplicate detection should warn or prevent based on company policy; do not silently merge records.

#### Vendors/suppliers
- Contact and billing details, tax identifiers where applicable, payment terms, default payment account, notes, active status and ownership.
- Keep vendor-specific financial records linked, not copied without provenance.

#### Products and services
- Name, description, image, category, active/sale status, unit, rates, optional SKU/legacy SKU, HSN/SAC, tax category, default sales/purchase behavior and timestamps.
- Product states: `AVAILABLE`, `UNAVAILABLE`, `ARCHIVED` (or equivalent documented enum). Archived or unavailable products must not be newly selected for a sale; past invoices remain intact.
- Category may define a measurement type: `WEIGHT`, `VOLUME` or `QUANTITY`. For categories not configured for counter billing, measurement type may remain unconfigured instead of being inferred automatically.
- Support pricing profile setup status and pricing version so a pricing change can be detected after a product has been placed in a cart.
- Weight selling modes: fixed-size pack and per-weight (`PACK_AND_WEIGHT`), pack only (`PACK_ONLY`), or weight only (`WEIGHT_ONLY`). A fixed 150 g pack price may intentionally differ from a per-kg-derived price.
- Weight pricing uses exact decimal arithmetic. Custom weight should be bounded by company/product configuration; the AK counter profile reference is 1 g to 25 kg per line, with whole-gram entry.
- Volume options (such as 250 ml, 500 ml, 1 L) store a specific price for each available size. Do not infer price by multiplying a per-ml rate unless another product explicitly uses that pricing model.
- Quantity products use a configurable label and unit rate (piece, glass, bottle, cup, box, packet or a custom unit).
- Changing a category's measurement type must not reinterpret the existing product price. Products that need review should be marked `NEEDS_RECONFIGURATION` until a valid pricing setup is saved.

#### Categories, units, taxes and accounts
- Categories have active/in-billing flags, display order and safe delete rules. Do not delete a category containing products unless those products are reassigned or the policy explicitly allows safe migration.
- Shared units and tax definitions with company-scoped behavior, effective dates if required and an auditable change history.
- Bank/payment account definitions needed for later allocation and reconciliation; creating an account is not the same as recording a payment.

### 6.3 Tasks and activities
- Task CRUD and lifecycle: open, in progress, completed, cancelled; priority; title/subject; description; creator; owner/assignee; start/due/reminder dates; completion date; comments/notes; attachments; optional related module/record; recurrence deferred to Phase 9 unless a simple local recurrence is deliberately included.
- Assign a task to a permitted company user. Validate that assignee and related record belong to an accessible company.
- Add an activity timeline and record notes/attachments where applicable. Keep audit events separate from user-authored comments.
- Task create/update/complete/assign actions must be available via REST APIs and permission checked.
- Manual reminder delivery can use a basic in-app notification if available; full email/WhatsApp delivery and workflow-based task creation are Phase 9.

### 6.4 Common record operations
- List/get/create/update/archive/restore, search, filters, sorting, pagination, export permissions and audit history.
- Bulk actions only for explicitly supported operations, with per-row result/errors; do not make a partially successful bulk operation look fully successful.
- Protect records referenced by invoices/payments/audit history from destructive deletion.
- Make API field names stable and independent of user-facing labels.

### 6.5 APIs
- `/api/v1/customers`, `/api/v1/vendors`, `/api/v1/products`, `/api/v1/product-categories`, `/api/v1/tax-rates`, `/api/v1/payment-accounts`, `/api/v1/tasks`, `/api/v1/activities`, `/api/v1/notes`, and `/api/v1/files`.
- Include standard GET/list, POST/create, GET/id, PATCH/id, and permitted archive/restore endpoints; add explicit business-action endpoints for task completion/reassignment and product availability/archival.
- Add bulk API operations for product availability/archive/restore and other validated operations, with audit event per changed row.

### 6.6 Candidate entities

`customers`, `vendors`, `products`, `product_categories`, `product_pricing_profiles`, `product_sales_options`, `tax_rates`/`tax_profiles`, `units_of_measure`, `company_payment_accounts`, `tasks`, `task_comments`, `activities`, `notes`, `attachments`/`stored_files`, `product_pricing_audit`, and `audit_events`.

### 6.7 Acceptance criteria
- Company users can maintain customer, vendor, product, category and task records through APIs.
- A user cannot assign a task to a user or attach it to a record outside their company/permission scope.
- Product availability and archive rules protect historical invoice use.
- Weight, volume and quantity options are stored without ambiguous pricing assumptions.
- Search/filter/list endpoints are paginated and tested.
- Bulk operations return a success/failure result per affected record and audit each mutation.

### 6.8 Test gate
CRUD/API contract; tenant isolation; role matrix; phone/email validation; category delete constraints; pricing setup; measurement-type changes; unavailable/archived product behavior; task assignment; safe restore; bulk partial failure.

**Phase 3 release gate:** Staff can maintain core business records and create/assign tasks manually.

---

## 7. Phase 4 — Module Builder v1

### 7.1 Objective

Let authorized administrators define custom modules and fields through metadata, without custom database changes or code deployment for every new module.

### 7.2 Module definition
- Create, edit, deactivate, rename and version custom module definitions.
- Stable internal/API name separate from display label; enforce naming rules, reserved words and uniqueness per company.
- Configure singular/plural labels, description, icon identifier if needed, ownership behavior, search fields, default sort, module permissions and archive behavior.
- Define whether records use an owner, auto-number, created/updated timestamps, comments/attachments and activity timeline.
- Module deletion must be a controlled lifecycle: prevent deletion where records or historical dependencies exist; prefer deactivate/archive and an explicit data-export/retention procedure.

### 7.3 Field builder
Support a defined field type set, introduced incrementally:
- Text and long text.
- Integer/decimal/number and currency/money.
- Date and datetime.
- Boolean/checkbox.
- Picklist/dropdown and multi-select if filtering/reporting rules are documented.
- Email and phone.
- URL.
- Auto-number.
- Lookup/relationship field (full behavior completed in Phase 5).
- File/image where permitted.
- Formula/calculated field only if a safe declarative expression engine is designed; never execute arbitrary user-supplied code. Advanced formulas may be deferred.

Each field can have a required flag, default value, length/range constraints, unique constraint where technically safe, help/description text, display/order metadata, read/write permissions, search/filter/report eligibility and optional sensitivity classification.

### 7.4 Metadata and schema strategy
- Choose and document a safe storage design for custom records: a generic record/field-value model, JSONB-backed model, or controlled hybrid. Evaluate queryability, validation, reporting, indexing and migration costs before final selection.
- Do not dynamically concatenate untrusted identifiers into SQL. Any metadata-driven query must use validated identifiers and parameterized values.
- Version module/field metadata; define safe behavior when a field is renamed, type changed or retired.
- Field type changes must run a compatibility validation/migration, preview affected rows and report rejected conversions. Never silently convert incompatible values to null.
- Reserve internal namespaces for system fields and prevent custom fields from overriding authorization or financial fields.

### 7.5 APIs
- Create/list/get/update/deactivate module definitions.
- Create/list/get/update/deprecate field definitions.
- `GET /api/v1/modules/{moduleApiName}/metadata` for allowed field metadata.
- `GET /api/v1/modules/{moduleApiName}/fields` and field-validation/compatibility preview endpoints.
- API-name discovery/validation and metadata version endpoints.

### 7.6 Candidate entities

`custom_modules`, `custom_fields`, `custom_module_versions`, `custom_field_versions`, `field_options`, `metadata_migrations`, `module_permissions` and audit records.

### 7.7 Acceptance criteria
- An authorized administrator can create a custom module and add supported fields using APIs.
- Module and field API names remain stable even if display labels change.
- Required/default/range/unique validations are server-side and covered by tests.
- An invalid field-type migration is rejected or requires a documented data repair plan.
- Deactivating a module does not erase its records or break historical links.
- Unsafe field names, SQL injection input and arbitrary executable formulas are rejected.

### 7.8 Test gate
Metadata permission tests; field validation tests; name collision/reserved-name tests; type-change simulation; concurrent metadata update tests; injection tests; data export/readback after deactivation.

**Phase 4 release gate:** Custom module and field definitions can be safely created and versioned. Full custom-record CRUD follows in Phase 5.

---

## 8. Phase 5 — Custom Records, Relationships and Shared Operations

### 8.1 Objective

Turn metadata from Phase 4 into functioning business modules that behave consistently with system modules.

### 8.2 Custom record operations
- Create, retrieve, update, search, filter, sort, paginate, archive and restore custom records using a generic record API.
- Validate submitted values against the current metadata version, permission rules and field types.
- Apply unique-value checking safely, including concurrency protection.
- Support owner, created/updated metadata and audit history. System-maintained fields must not be writable by ordinary callers.
- Apply field-level read/write policies in API responses and updates. Removing a restricted field from the frontend does not protect it from a direct API call.
- Support bulk create/update/import through asynchronous jobs when records are numerous; return a job status and row-level errors.

### 8.3 Relationships and lookups
- Lookup fields from custom to system modules and between custom modules where approved.
- Define relationship cardinality and deletion behavior: restrict, detach or cascade only where safe and explicit. No cascade may erase financial/audit records unexpectedly.
- Validate target record existence and tenant/permission visibility.
- Provide related-record APIs and relationship filters for search/report/template work.
- Prevent recursive relationship expansion from creating unbounded responses.

### 8.4 Shared capabilities
- Saved filter/view definitions if in scope, record comments/notes/attachments and related-record sections.
- Safe record import/export with dry-run, validation, duplicate report and row-level failure results.
- Optional custom fields on standard modules through the same metadata and validation mechanism, without duplicating custom field logic.
- Search/index strategy for common fields; add indexes based on measured query patterns rather than indexing every arbitrary field.

### 8.5 APIs
- `GET/POST /api/v1/modules/{moduleApiName}/records`
- `GET/PATCH /api/v1/modules/{moduleApiName}/records/{recordId}`
- `POST /api/v1/modules/{moduleApiName}/records/{recordId}/archive`
- `POST /api/v1/modules/{moduleApiName}/records/{recordId}/restore`
- `GET /api/v1/modules/{moduleApiName}/records/{recordId}/related/{relationshipApiName}`
- `POST /api/v1/modules/{moduleApiName}/import-jobs`
- `GET /api/v1/import-jobs/{jobId}` and permission-controlled export-job routes.

### 8.6 Acceptance criteria
- New custom module records can be created/edited/read through the same documented generic API and authorized by module/record/field rules.
- Lookups cannot cross tenant boundaries or reveal inaccessible record details.
- Module/field version changes do not make historical values unreadable.
- Import/export jobs are observable and report every invalid row.
- Record links remain intact when related modules/records are archived.

### 8.7 Test gate
Generic CRUD matrix across field types; lookup visibility; relationship delete behavior; record-level/field-level permissions; pagination and filtering; large imports; duplicate race conditions; archive/restore and metadata-version compatibility.

**Phase 5 release gate:** Customers can create and operate their own custom business modules without a code deployment per module.

---

## 9. Phase 6 — Template Builder, PDF Engine, File Management and Signatures

### 9.1 Objective

Deliver one reusable document-generation engine that can produce invoice and non-invoice documents from any permitted system or custom module.

### 9.2 Template management
- Create, edit, duplicate, version, test, activate, deactivate and archive templates.
- Associate a template with a module, document purpose, output format, locale and applicable page size.
- Define static content, headings, tables, repeating line-item/related-record rows, totals blocks, terms, company profile, recipient data, images, QR assets, page numbering and signature areas.
- Support PDF page sizes such as A4 and A5 and thermal receipt sizes such as 58 mm/80 mm where the rendering engine supports them.
- Separate reusable templates from issued document files. Keep the selected template version with each generated/issued document.

### 9.3 Merge fields and safe rendering
- In the editor, typing `#` can show allowed merge fields grouped by current module, related/global modules, company, current user and line-item context.
- Use a consistent token format such as `${Module_api_name.field_api_name}`. Examples: `${invoices.invoice_number}`, `${customers.customer_name}`, `${company.brand_name}`, `${current_user.display_name}`, `${invoice_lines.quantity}`.
- Resolve tokens from a server allowlist generated from module metadata and record permissions. Reject unknown or unauthorized fields.
- Provide render-time HTML/text escaping and safe URL/file access. Do not evaluate arbitrary JavaScript, SQL, shell commands or arbitrary executable template expressions.
- Store the template version, allowed token list and generation context needed for audit/reproduction. Respect field-level permission rules during generation.

### 9.4 PDF and document file behavior
- Preview a document before issuing or sending it where the business process permits.
- Generate PDF server-side so previews/downloads are consistent across devices.
- Store document metadata in PostgreSQL and document bytes in protected object storage.
- Provide authorized view/download links, expiration or controlled access for externally shared documents, and audit document downloads where appropriate.
- Support regeneration policies: a draft may be rendered again; an issued document must be reproducible from its stored snapshot and should not change when live source fields or templates change.
- Use asynchronous jobs for large or batch document generation.

### 9.5 Signature capabilities
Distinguish three different concepts:
1. **Signature image:** an uploaded/drawn signature image used on permitted documents.
2. **Internal sign-off/evidence:** user, timestamp, document hash/version, consent or approval context and audit trail.
3. **Electronic-signature provider integration:** a separate provider workflow for identity verification, signing requests, signer sequence, status callbacks and completed signed documents.

A pasted/uploaded signature image must not be represented as a legally verified e-signature. E-signature legal effect depends on the service, jurisdiction and transaction; validate the selected provider and use case before claiming compliance.

### 9.6 APIs
- Template CRUD/version/activate/duplicate APIs.
- `GET /api/v1/modules/{moduleApiName}/merge-fields`
- `POST /api/v1/templates/{templateId}/preview`
- `POST /api/v1/documents/render-jobs`
- `GET /api/v1/documents/{documentId}` and authorized download endpoint.
- Signature asset, signature-event, sign-off and e-sign request/status endpoints as applicable.

### 9.7 Candidate entities

`document_templates`, `document_template_versions`, `document_generation_jobs`, `generated_documents`, `document_snapshots`, `signature_assets`, `document_signoffs`, `signature_events`, and later `esign_requests` / `esign_provider_events`.

### 9.8 Acceptance criteria
- A template can be used for both a system module and an authorized custom module.
- Unknown or unauthorized merge fields fail closed; no arbitrary code is executed.
- Generated PDFs reproduce the intended data snapshot, and source/template edits do not rewrite issued documents.
- Signature image, internal approval and external e-signature statuses are clearly distinguished.
- File access is authorized and tenant scoped.

### 9.9 Test gate
Merge-field availability/permission; escaping/injection; page sizes; repeating row totals; long text/pagination; template version immutability; file access; signature evidence; e-sign provider webhook authenticity where connected.

**Phase 6 release gate:** Reusable templates and a controlled PDF/document engine are ready for invoices and other documents.

---

## 10. Phase 7 — Sales, Invoices, GST and Counter Billing

### 10.1 Objective

Deliver the first complete customer-facing billing flow with server-side financial calculations, controlled invoice lifecycle, configurable GST handling and the AK Millet Snacks counter-billing options.

### 10.2 Sales documents and states
- Quotations/estimates with draft, sent, accepted, rejected, expired and converted states as needed.
- Sales orders where enabled, with a documented relationship to quotation and invoice records.
- Invoices with draft, issued, sent, partially paid, paid, overdue and cancelled states; don't permit arbitrary status editing.
- Cancellation requires a reason and permitted role; a paid invoice is not silently returned to pending. Use credit note/refund/reversal correction flows as appropriate.
- Issue/number allocation must be company scoped, transactional and safe under concurrent invoice creation. Do not use `MAX(invoice_number) + 1`.
- Define document numbering prefix, padding, sequence scope and optional financial-year reset policy. The AK example `AKM-0001` is a company configuration, not a universal constant.

### 10.3 Invoice composition
- Customer details and optional shipping/billing addresses; related sales order/quotation if present.
- Product/service line items with description and item snapshots, unit/size/weight, quantity, unit rate, line discount, tax code, taxable value, tax components and line total.
- Overall percentage/fixed discount if configured, additional charges, additional discount, terms, notes, attachments, payment instructions and signature sections.
- Item-level and invoice-level calculations must follow a centrally defined and tested order. Display each material adjustment as a separate line.
- Allow draft price edits based on permission; freeze relevant values when issued.
- Generate PDF using the Phase 6 template engine and retain the issued data/template snapshot.

### 10.4 GST-capable calculation and document fields
Support a configurable India GST profile and transaction model, including as applicable:
- Seller GST registration information and customer registration/GSTIN information.
- HSN/SAC, tax rate, taxable value, discount treatment, supply classification and place of supply.
- Intra-state tax components such as CGST and SGST/UTGST and inter-state IGST according to configured/validated transaction facts.
- Tax-inclusive and tax-exclusive pricing modes; taxable, exempt, nil-rated or non-taxable classifications when applicable.
- Reverse-charge indicator and required document fields where applicable.
- Separate tax-component lines and totals; rounding rules; credit/debit notes tied to the source invoice; cancellation/correction trail.
- GST tax summary and source data needed for reports in Phase 10.
- Validations for GSTIN format and address/state facts, while distinguishing format validation from authoritative verification.
- Configurable effective dates/rules and tax mapping where needed; do not hard-code assumptions that apply to every taxpayer or every transaction.

GST rules, invoice particulars, e-invoicing and e-way bill obligations can vary with taxpayer status, transaction type and current law. Have a qualified GST professional validate the intended use cases and current requirements before describing outputs as compliant for production. Phase 7 is the calculation/document foundation; integration with an authorized e-invoice/e-way-bill provider is planned in Phase 9/10 after eligibility and provider choice are confirmed.

### 10.5 Counter Billing and pricing profiles
- Product sale types: weight (`g`/`kg`), volume (`ml`/`L`) and quantity (piece, glass, bottle, cup, box, packet or custom unit).
- Weight modes: pack plus weight, pack only, weight only. A fixed pack price (such as a 150 g pack) may intentionally differ from the per-kg rate.
- Volume price options have explicit price per size; do not assume linear price per ml.
- Quantity price is configured per item/unit.
- Configurable product/weight presets and custom-weight boundaries; source reference uses whole grams between 1 g and 25 kg per line.
- Customer validation rules are company scoped. AK counter profile default: name required (at least two characters), phone required with India-specific 10-digit validation, address optional. Broader platform phone validation should be country-aware and reject obvious invalid patterns.
- Cart draft may persist on refresh, but invoice creation must be server-side and idempotent.
- Before issue, recheck product sale status and pricing version. If product becomes unavailable, block issue until the line is resolved. If pricing changes after the item enters a cart, require review instead of silently altering the bill.
- Counter profile may configure payment QR/UPI display, tax-on/off default, discount cap, round-off policy and page size. Do not impose QR-only behavior on companies that use payment methods in Phase 8.

### 10.6 Invoice snapshots and immutability
At issue time, preserve the data needed to reproduce the issued document, including:
- Seller/company identity and relevant tax registration snapshot.
- Customer identity/address/tax identifier snapshot.
- Line description, selected option/size/measurement, rate, quantity, discount, tax classification and tax rate/components.
- Currency, totals, rounding policy/result, numbering, issue date/time and template version.
- Relevant QR/UPI/payment instruction reference, document page size and signature/evidence reference.
- Any applicable place-of-supply/reverse-charge data and external registration/reference once available.

Do not rely on current product/customer/company/template values to reconstruct a previously issued invoice.

### 10.7 APIs
- Quotations: list/get/create/update/send/accept/reject/convert.
- Orders: list/get/create/update/confirm/cancel when enabled.
- Invoices: list/get/create/update-draft/calculate/validate/issue/send/cancel and PDF/document endpoints.
- Tax calculation/validation endpoint that returns line-level taxable base, components and rounding explanation.
- Credit/debit-note create/get/issue endpoints linked to the original invoice.
- Bulk invoice actions only for safe explicitly supported actions; bulk mark-paid is implemented with the Phase 8 payment/state rules, not as an unaudited arbitrary status change.

### 10.8 Acceptance criteria
- Invoice totals are calculated on the server; a client cannot submit a lower grand total and have it accepted.
- Numbering is unique and reliable under concurrent requests.
- GST component totals reconcile with taxable values and grand total for supported scenarios.
- Issued documents preserve historical snapshots and PDF rendering is repeatable.
- Credit/debit notes and cancellations retain links and history.
- Counter price safeguards and measurement modes are enforced server-side.

### 10.9 Source-derived regression cases
- 2 × Ragi Laddu 150 g at ₹95 each plus 1 × Varagu Ribbon Pakoda 150 g at ₹100 = ₹290 subtotal.
- Thinai Adhirasam at ₹650/kg, 250 g = ₹162.50 before any invoice-level adjustment.
- Ragi Laddu at ₹700/kg, 300 g × 2 = ₹420.
- 10% discount on ₹290, no tax and nearest-rupee round-off = ₹261 due.
- 12.5% discount on ₹290, no tax and nearest-rupee rounding = ₹254 due after rounding ₹253.75.
- A 500 ml drink priced at ₹50 plus two cookies at ₹15 = ₹80 subtotal; the volume size uses its explicit configured price.
- With the counter profile, 5% tax after discount is calculated on the intended discounted taxable base, subject to the company's configured tax rules.

### 10.10 Test gate
Tax-inclusive/exclusive calculations; intra-/inter-state examples; multiple rates; exempt/nil-rated handling; rounding; discounts and charges; GST snapshots; invoice number concurrency; issue idempotency; price version changes; unavailable product; PDF reproduction; credit/debit note and cancellation state transitions.

**Phase 7 release gate:** A real customer invoice can be created, issued, rendered and audited with supported GST/tax calculations.

---

## 11. Phase 8 — Payment Ledger, Payment Methods and Business Operations

### 11.1 Objective

Represent collections and payments as first-class records with reconciliation rather than setting only `invoice.is_paid = true`.

### 11.2 Payment methods and configuration
Provide company-configurable methods as appropriate:
- Cash.
- UPI/manual QR payment.
- Bank transfer (such as IMPS/NEFT/RTGS where relevant).
- Debit/credit card through an approved provider.
- Cheque, where applicable.
- Payment link/payment gateway.
- Wallet or other configured methods if the business requires them.
- Manual/offline record of receipt, clearly distinguished from gateway-confirmed transactions.

A **payment method** describes how the customer pays. A **payment provider** processes/communicates a transaction. A **payment account** is the company account where funds are received. Keep these concepts distinct.

### 11.3 Payment ledger and allocations
- Payment entry: amount, currency, method, received/initiation time, reference/transaction ID, receiving account, payer, related invoice(s), status, entered-by user, notes and source/provider metadata.
- Support partial payment, multiple payment methods for one invoice, one payment allocated to several invoices, advance/on-account balances and overpayment policy.
- Track pending, initiated, succeeded/received, failed, reversed and refunded states according to method/provider. Avoid conflating a payment's provider state with an invoice's balance status.
- Compute invoice paid amount and balance due from allocations and allowed adjustments; guard against over-allocation with transaction-level checks.
- Issue customer payment receipts using Phase 6 templates.
- Bulk mark-paid is permitted only for eligible invoices and must create a payment record or an auditable manual settlement event according to the configured collection mode. Each invoice receives an audit/state event.
- Keep raw card data and CVV out of the platform; rely on a compliant payment provider's tokenized/hosted checkout flow.

### 11.4 Refunds, reversals and credit notes
- Record refund/reversal as its own linked event/transaction; do not delete the original payment or silently set an issued invoice back to unpaid.
- Link refunds to the original payment and invoice(s), capture reason, amount, date, approval where required and provider reference.
- Apply credit notes through explicit allocation/correction paths.
- Reconciliation status should highlight amount mismatches, duplicate references and payments with no invoice allocation.

### 11.5 Payment gateway integration
- Provider adapter interface for create/initiate payment, retrieve status, accept signed webhooks, handle timeout/retry and reconcile final results.
- Verify webhook signatures or provider authenticity mechanism, use idempotency, and prevent duplicate payment records on repeated callbacks.
- Never consider the frontend return page alone proof of payment.
- Keep provider credentials in secure storage and provider sandbox/test environments separate from production.

### 11.6 Purchases, expenses and inventory foundations
- Expense records with categories, amount, tax fields where relevant, payment/account, receipt attachment, date, vendor and audit history.
- Purchase/vendor bills and vendor payment records where needed for business operations.
- Inventory foundations: stock movement ledger, opening stock, purchase receipt, sales issue, adjustment, returns and low-stock thresholds. Do not merely decrement a product's number without a traceable movement.
- Scope accounting complexity carefully. This phase is not automatically a full general ledger/accounting system unless explicitly added to the product requirements.

### 11.7 APIs
- Payment-method and payment-account settings APIs.
- `POST /api/v1/payments`, `GET /api/v1/payments`, `GET /api/v1/payments/{id}` and permitted update/void/correct endpoints.
- Allocation create/remove endpoints; receipt generation; refund/reversal endpoints; gateway initiation and status endpoints.
- Provider webhook endpoints with signature verification.
- Expenses, vendor bills, vendor payments and stock movement endpoints.
- Reconciliation/reporting endpoints for payment status and allocations.

### 11.8 Candidate entities

`payment_methods`, `payment_providers`, `payments`, `payment_allocations`, `payment_events`, `refunds`/`payment_reversals`, `payment_provider_events`, `expenses`, `expense_categories`, `vendor_bills`, `vendor_payments`, `stock_movements` and relevant account tables.

### 11.9 Acceptance criteria
- Partial and split payments update invoice balance correctly.
- A single payment can be allocated across invoices only within allowed amount rules.
- Repeated payment API calls/webhooks with the same idempotency key do not create duplicate financial effects.
- Refunds/reversals preserve the original payment and audit trail.
- Manual receipt recording and provider-confirmed payments are distinguishable.
- No raw card details are stored.
- Stock changes are traceable through movement history if inventory is enabled.

### 11.10 Test gate
Partial/split/advance payments; allocation limits; concurrent allocation; duplicate gateway callback; signature verification; failed/timeout payment; refund/reversal; credit-note allocation; invoice balance reconciliation; permission/approval rules.

**Phase 8 release gate:** Users can record and reconcile supported payments and produce receipts with a clear audit history.

---

## 12. Phase 9 — Communications, Advanced Tasks, Event and Scheduled Workflows

### 12.1 Objective

Automate business processes across system and custom modules, with reliable email/WhatsApp communication, manual and workflow-generated tasks, scheduled triggers and visible execution history.

### 12.2 Communications channel framework
Create provider adapters behind a shared message service. Business rules should request a channel/action without depending directly on a provider-specific API.

#### Email
- Configure provider/SMTP, sender identity and verified-from requirements.
- Support recipients, CC/BCC where permitted, subject, text/HTML body, attachments and template merge fields.
- Track queued, sent/accepted by provider, delivered where confirmed, bounced, failed and retried statuses as available.
- Suppress duplicate sends on retries; capture provider message ID and safe failure reason.

#### WhatsApp
- Integrate through an approved/selected WhatsApp Business provider/API.
- Store phone consent/opt-in evidence and relevant communication preferences.
- Support approved templates and variable mapping where required by provider policy; validate recipient number and allowed message types.
- Track submitted/accepted/delivered/read/failed statuses only to the extent the provider supports them.
- Receive callbacks/webhooks with authenticity verification, de-duplication and processing history.
- Do not assume an ordinary personal WhatsApp account can be automated as a production business channel.

#### Extensible channels
- In-app notifications as a foundation; SMS/push or other channels may be added through the same adapter contract if required.
- Central communication preferences, unsubscribe/opt-out handling, quiet-hour policies if desired, delivery logs and permission-controlled history.

#### Templates and common message use cases
- Send invoice, quotation, order confirmation, payment receipt, payment reminder, overdue reminder, task notification and arbitrary supported module templates.
- Reuse the Phase 6 merge-field/permission service; do not create a separate unsafe merge engine for messages.
- Validate that a recipient and source record are within the caller's permissions before dispatch.
- For large message batches, use a background job and report row-level outcome rather than blocking the request.

### 12.3 Workflow builder concepts

#### Triggers
- Record created.
- A field is updated.
- A record is updated, subject to duplicate-trigger rules.
- A condition changes from false to true.
- A date/due date is reached or a relative date is approaching.
- A payment/invoice/task state changes.
- A scheduled time or recurring schedule occurs.
- A public form is submitted.
- A verified integration/webhook event arrives.
- Record-deleted events should prefer explicit archive/delete lifecycle events and must have clearly documented retention/authorization behavior.

#### Conditions
- Field comparison operators based on field type.
- All/any condition groups.
- Conditions over approved related fields where permissions and query cost permit.
- Trigger mode such as “whenever the criteria match” and “only when the value transitions from false to true”.
- Guard against recursive updates, repeated execution and conditions that can never be evaluated.

#### Actions
- Create a task and assign an owner/assignee.
- Update allowed fields on an allowed record.
- Create a related record in an authorized system/custom module.
- Send email or WhatsApp via configured providers.
- Generate a document or attach an authorized document reference.
- Create an in-app notification/reminder.
- Initiate a permitted payment link or other approved connector action only where business/security policies allow.
- Call a configured outbound webhook through a restricted adapter, with signing, timeout and retry policy.

#### Scheduled workflows
- One-time and recurring schedules with company timezone and daylight-saving behavior where relevant.
- Date-relative actions, for example create a follow-up task three days before invoice due date or send a reminder after an overdue threshold.
- Next-run preview, enable/pause/resume, missed-run policy, maximum concurrency, deduplication and safe behavior after schedule edits.
- Use a persisted scheduler/job queue. Do not rely on a browser tab, frontend timer or in-memory process timer to run important tasks.
- Execution logs include workflow/version, trigger, source record, action outcome, timestamps, retry count, correlation ID and safe error detail.
- Support restricted manual retry/replay and an execution history view; replay must be idempotent and audited.

### 12.4 Task creation and reminders
- Manual tasks are already available from Phase 3.
- Phase 9 adds task creation by workflow, recurring task generation if required, task due-date reminders, email/WhatsApp/in-app notifications and assignment rules.
- A workflow-created task has a deterministic deduplication key so a retried workflow does not create duplicate tasks.
- Support overdue task schedules, reassignment, completion transitions and links to the triggering record.

### 12.5 Public forms and integration points
- Form builder for an allowed target module/record creation flow, with only explicitly exposed fields.
- Public form submissions validate server-side, have rate limits/spam protection, safe file uploads, duplicate submission protection and a clear consent/privacy notice where relevant.
- A configured form can create a customer/order or another permitted record; validate customer identity and relationships, and do not let public submissions set protected internal fields such as paid status or approval state.
- Integration adapters for Google Drive file export where configured, payment providers, and an authorized GST e-invoice/e-way-bill provider if the customer is eligible and has provider credentials.
- Webhook subscriptions define allowed event types, secret/signature, retry policy, delivery history and disablement on repeated failure if required.

### 12.6 Workflow security and governance
- Version workflows; publishing a changed definition creates a new version. Past execution history must refer to the version used at runtime.
- Validate permissions for the workflow owner and service identity. A workflow must not gain broader access by being authored by a user without those permissions.
- Restrict available actions/modules/fields based on company policy and role.
- Prevent arbitrary code execution. Workflow formulas, if introduced, must be a safe allowlisted expression language.
- Use rate limits and cost limits for loops, large searches and nested trigger chains.
- Separate workflow author permissions from permission to configure provider credentials or initiate sensitive financial actions.

### 12.7 APIs
- Provider settings/test endpoints; send-message endpoint; message history and delivery status; webhook event receipt.
- Workflow CRUD, version, validate, dry-run/test, enable/pause/disable, execution history, retry and replay endpoints.
- Scheduled workflow management, next-run preview, run history and failed-job queue APIs.
- Task reminder/recurrence settings and workflow-generated task actions.
- Public form schema/public submission endpoints with restricted security model.
- Outbound webhook subscription/delivery history APIs.

### 12.8 Candidate entities

`communication_channels`, `communication_provider_configs`, secret references, `message_templates`, `message_dispatches`, `message_events`, `communication_preferences`, `contact_consents`, `workflow_definitions`, `workflow_versions`, `workflow_triggers`, `workflow_conditions`, `workflow_actions`, `workflow_executions`, `workflow_action_runs`, `scheduled_jobs`, `webhook_subscriptions`, `webhook_deliveries`, `public_forms` and `form_submissions`.

### 12.9 Acceptance criteria
- A user can trigger a tested email and WhatsApp template send using configured test/production providers.
- Messages are auditable and delivery/failure status is visible without exposing credentials.
- A record-event workflow can create a task or update an allowed field exactly once for a given event/idempotency key.
- A scheduled workflow executes without an active browser session and respects company timezone and configured recurrence.
- Retries do not create duplicate tasks, invoices, or messages when the target provider supports safe idempotency/deduplication.
- Unauthorized users cannot publish workflows that exceed their access or retrieve other users' execution details.
- External webhook authenticity and duplicate event handling are tested.

### 12.10 Test gate
Email/WhatsApp provider sandbox tests; callback authentication; provider downtime/retry; opt-out; scheduled timezone and missed-run behavior; duplicate trigger prevention; recursive-update prevention; workflow versioning; task deduplication; public-form abuse/security; webhook retry/idempotency.

**Phase 9 release gate:** One event-driven workflow and one scheduled workflow operate reliably end to end, with safe email/WhatsApp delivery and traceable execution history.

---

## 13. Phase 10 — Reporting, GST Outputs, Full Dashboard and Production Rollout

### 13.1 Objective

Provide reconciled business visibility and prepare the platform for production operation, maintenance, recovery and controlled integration release.

### 13.2 Dashboard and reports

#### Core dashboard KPIs
- Invoiced today versus yesterday (label as invoiced value, not collected revenue).
- Number of invoices/bills today; average invoice value.
- Collections received today, outstanding receivables and overdue invoice balances.
- Expenses/purchases where those modules are enabled.
- Tasks due/overdue, workflow failures and message-delivery failures.
- Product availability and low-stock indicators when counter/inventory features are enabled.

#### Sales and counter reports
- Sales by day/date range, product, category and customer.
- Top products by revenue and measured amount.
- Count and measured quantity expressed with appropriate units: pack count plus g/kg, volume plus ml/L, or configured quantity units.
- Discounts, additional charges, cancelled invoices/count/value and average bill.
- Exclude cancelled invoices from sales totals by default and report them separately; use consistent definitions across dashboard and exports.

#### Collection/finance reports
- Payments received by date/method/account/provider.
- Invoice aging and outstanding balances.
- Partial payments, advances/unallocated cash, refunds, reversals and discrepancies.
- Expenses, vendor bills/payments and stock movement reports where enabled.
- Separate invoice value from collected cash. Reconcile report totals against source records and allocation entries.

#### GST-related reports and output readiness
- Sales register and tax summary, separated by configured tax components.
- HSN/SAC summary and credit/debit note reporting when applicable.
- Reconciliation exports needed for the selected filing process and exception report for missing/invalid tax fields.
- Keep the report format tied to a reviewed specification and applicable filing workflow. Do not label an export as an official return filing or submission unless an actual, tested integration and acceptance response exist.
- Prepare provider integration fields/status history for e-invoice/e-way-bill only if the company/transaction is in scope and current eligibility/provider setup is validated. Store external reference numbers and responses with protected sensitive values and audit history.

#### Custom reports
- Use a permission-aware report definition service for supported system/custom fields.
- Include filters, grouping, aggregate definitions, date ranges and scheduled export where enabled.
- Avoid arbitrary SQL authored by end users. Apply query cost/time limits and field-level permission checks.
- Large exports run asynchronously with an expiration-controlled download file and audit log.

### 13.3 Data migration and import/export
- Import customers, products, categories and other permitted records with a preview/dry-run, column mapping, validation, duplicate policy and row-level result file.
- Migrate the AK static/localStorage data only through a dedicated extraction/import procedure. Do not treat browser storage on one machine as a centralized authoritative database.
- Reconcile source/target counts, invoice totals, product pricing, payment status and historical invoice snapshots before cutover.
- Support exports by permission and apply sensitive data restrictions to files/downloads.
- Maintain migration logs and a rollback/cutover plan; financial records require extra reconciliation and sign-off.

### 13.4 Production operations
- PostgreSQL backups and a tested restore procedure; configure point-in-time recovery if supported by the chosen managed database/provider and needed by business requirements.
- Monitoring and alerts for API error rate/latency, database connection saturation, job queue depth, failed schedules, provider outage, message failure and webhook backlog.
- Structured logs and trace/correlation IDs; redact secrets, authentication tokens and unnecessary personal information.
- Staging environment with production-like data shape and provider test credentials.
- Security assessment covering tenant isolation, role/field permissions, API enumeration, file access, import/export, public forms, webhook authentication and sensitive financial actions.
- Load/concurrency tests for invoice numbering, invoice issue, payment allocation, inventory movements, scheduled jobs and report queries.
- Runbooks for provider outages, failed migrations, rollback, restore, duplicate messages/payments and suspected data leakage.
- Define incident process, support responsibilities, data retention, user offboarding and API deprecation/version policy.

### 13.5 APIs
- Dashboard aggregate endpoints; standard/custom report definition and run/export APIs.
- GST report/exception endpoints and export jobs.
- Import preview/start/status/results/cancel where safe; export-job start/status/download endpoints.
- Operations/health endpoints protected as appropriate; background job queue status and audit access limited to administrators.
- Provider reconciliation endpoints where the selected integration supports them.

### 13.6 Acceptance criteria
- Dashboard and reports reconcile to invoices, payment allocations, refunds, credit notes and expenses for the same date/tenant filters.
- Invoiced amount and collection amount are not conflated.
- Cancelled records are excluded/included consistently according to documented report definitions.
- Import can be dry-run and reports errors without partially corrupting the production dataset.
- A backup can be restored and validated in a separate environment within the business-approved recovery target.
- Security, concurrency, tax calculation, payment reconciliation and critical end-to-end tests pass.
- Release and rollback procedures are documented and rehearsed in staging.

### 13.7 Test gate
Financial report reconciliation; GST output fixture tests; data-import dry run/rollback; large exports; load/concurrency test; tenant/role security review; backup restore; migration rehearsal; failover/retry for external adapters; end-to-end sales-to-payment-to-report reconciliation.

**Phase 10 release gate:** The platform can be deployed, monitored, recovered and operated with reconciled reporting and agreed production controls.

---

## 14. API coverage checklist — all operations, all modules

Maintain a live API coverage matrix in the repository with one row for each module/operation. Every applicable row must include route, method, role/permission, validation schema, response/errors, audit behavior, idempotency requirement, OpenAPI reference and test coverage.

### 14.1 Standard record operations
For each system module and custom module, implement where appropriate:
- List with pagination, filters, sorting and search.
- Retrieve a single record.
- Create.
- Update/partial update.
- Archive and restore.
- Delete only when explicitly permitted and safe.
- Bulk operation with per-record outcomes.
- Import/export jobs.
- Related-record/lookup operations.
- Change/audit history where appropriate.

### 14.2 Business action operations
These are distinct from generic CRUD and need explicit validation:
- Issue/send/cancel invoice.
- Calculate tax and invoice totals.
- Generate/preview/download a document.
- Allocate payment, record refund/reversal and reconcile.
- Create/assign/complete task and create reminders.
- Send message and inspect provider delivery state.
- Test/enable/pause/execute/retry workflow.
- Schedule/reschedule/pause/resume a job.
- Accept/reject/convert quotations or orders.
- Record signature evidence or initiate external e-signature.
- Submit/inspect/reconcile external GST/e-invoice/e-way-bill requests when in scope.

### 14.3 Completion rule
A feature is not done until its API and underlying behavior are implemented. A frontend-only action, hard-coded success response, localStorage-only write, or untested API stub does not meet the definition of done.

---

## 15. Data model planning inventory

The following inventory is a planning aid. It is not a final executable SQL schema; normalize/revise it during implementation and architecture review.

| Domain | Example entity groups |
|---|---|
| Platform/security | users, companies, company memberships, roles, permissions, sessions, audit events |
| Configuration | company profiles, company settings, numbering sequences, tax profiles, payment methods, provider references |
| Standard records | customers, vendors, products, categories, units, tasks, notes, activities, files |
| Custom modules | custom modules, field metadata, metadata versions, custom records, field values/JSONB, relationships, import jobs |
| Templates/documents | templates, template versions, generated documents, document snapshots, file metadata, signature evidence/events |
| Sales | quotations, orders, invoices, invoice lines, credit/debit notes, status events, pricing/tax snapshots |
| Payments | payments, allocations, provider events, refunds/reversals, receipts, reconciliation exceptions |
| Operations | expenses, vendor bills/payments, stock movements |
| Communications | channel configs, message templates, dispatches, status events, consents/preferences |
| Workflows | definitions, versions, triggers, conditions, actions, executions, action runs, scheduled jobs, webhooks |
| Reporting/operations | report definitions/runs, export jobs, import jobs, migration logs, integration request/response metadata |

Before adding tables, identify the source of truth for each field, who may mutate it, retention rules, foreign-key behavior, historical snapshot needs and indexes required by known queries.

---

## 16. Incremental release discipline

### 16.1 Phase delivery sequence
For each phase, use the following sequence unless a documented dependency requires otherwise:

1. Confirm user stories, scope boundaries, business rules and acceptance tests.
2. Review architecture/data changes and update the migration plan.
3. Define API contract and authorization matrix before frontend integration.
4. Implement database migrations and server-side domain/service logic.
5. Implement APIs and OpenAPI documentation.
6. Implement the required functional workflows in the application.
7. Add unit, database, API contract, authorization and end-to-end tests.
8. Test migration from both an empty database and a staging copy.
9. Run a working demonstration using persisted data and real API calls.
10. Deploy to staging, inspect logs/metrics, resolve blockers, and sign the phase gate.
11. Update release notes, known limitations, API coverage matrix and operational notes.

### 16.2 Definition of Ready
A work item is ready when:
- The problem and expected result are stated.
- Business rules and permission requirements are defined.
- Required fields and data ownership are defined.
- API contract and error cases are clear.
- Dependencies and integration credentials are known or a mock/test adapter is planned.
- Acceptance and negative/security test cases are documented.

### 16.3 Definition of Done
A work item is done only when:
- It works end to end against PostgreSQL.
- Server-side validation and business rules are implemented.
- Every supported operation is available through a documented REST API.
- Authorization and tenant isolation are tested.
- Migrations and rollback/recovery approach are reviewed.
- Audit events exist for sensitive changes.
- Automated tests pass, including edge cases and error paths.
- Logs/metrics and operational failure behavior are adequate for the feature.
- The staging demo uses persisted records and does not rely on hard-coded success states.
- Documentation and the API coverage matrix are updated.

### 16.4 Release numbering
Use semantic or equivalent release numbering with a clear record of database migration version and API version. Keep API compatibility intentional. Breaking changes need a version/deprecation plan rather than silently changing a field/type used by clients.

---

## 17. Cross-phase security, reliability and data rules

1. **Tenant isolation:** Test every endpoint and job against cross-company access, including exports, files, schedules, webhooks and message history.
2. **Permissions:** Enforce permissions on the server for modules, actions, records and sensitive fields. Workflows and scheduled jobs must not bypass access policy.
3. **Financial integrity:** Use transactions and exact decimal arithmetic. Invoice numbering, invoice issue, allocations, stock movement and refunds require atomicity and concurrency tests.
4. **Idempotency:** Retry-safe actions must not duplicate invoices, payments, tasks, messages or scheduled executions.
5. **Auditability:** Preserve who/what/when for financial status changes, configuration changes, permissions, tax changes and integration operations.
6. **Historical documents:** Keep snapshots of the data and template version needed to reproduce issued documents. Never update history by joining only to current master records.
7. **Secrets:** Keep database, email, WhatsApp, payment and GST provider credentials out of frontend code, logs and API responses.
8. **External providers:** Verify callbacks/webhooks and distinguish accepted, delivered, settled and failed states according to each provider's actual contract.
9. **Privacy and consent:** Follow applicable rules for communication consent, personal-data retention, exports and access/deletion requests.
10. **Tax/legal validation:** Keep jurisdiction-specific rules configurable, maintain test fixtures and obtain qualified review before claiming statutory compliance.
11. **Retention and archive:** Deactivate/archive records when history exists; use explicit correction/reversal flows for financial changes.
12. **Observability:** Every background job, workflow and integration event has a traceable outcome and failure reason.
13. **Configurable Counter Billing:** Measurement types, QR/manual settlement, page size, discount limits, phone rules and default tax must be scoped to the relevant company profile.
14. **No silent inference:** Existing products with incomplete pricing, tax or measurement setup must be flagged for review instead of receiving inferred values.
15. **No silent partial success:** Bulk operations/imports/webhooks must report exactly which records/actions succeeded and which failed.

---

## 18. Key decisions to confirm during implementation

These are explicit design decisions, not assumed universal business rules:

- **Authentication approach:** application-managed sessions, a trusted identity provider, or a managed backend-auth service. Regardless, PostgreSQL access remains server-side.
- **Custom record storage:** normalized field-value tables, JSONB, or a hybrid, selected after query/reporting requirements are tested.
- **Payment gateway:** provider(s), geographic availability, settlement/reconciliation capabilities, refunds and webhooks.
- **WhatsApp:** approved Business API/provider, message templates, opt-in capture and callback availability.
- **Email:** SMTP or transactional provider and sender-domain verification.
- **Electronic signature:** whether image/sign-off evidence is sufficient or an approved external signing provider is needed for target transactions.
- **GST provider integration:** eligibility, GSP/authorized service arrangement, environments, required document payloads and acceptance handling for e-invoice/e-way bill.
- **Discount cap:** use a company-configurable limit. The source Counter Billing notes propose 20% as a possible default, but identify it as pending confirmation—not a universally confirmed policy.
- **Tax rules and invoice requirements:** have a qualified Indian GST professional validate intended scenarios and the current requirements before production release.
- **Inventory scope:** decide whether the first release needs simple stock movement or full multi-location/lot/batch inventory.
- **Accounting scope:** decide whether to stop at billing/payments/reports or eventually add a complete accounting/general-ledger system.
- **Import migration:** determine the trusted source and quality of existing data; browser localStorage data on one device cannot be assumed complete or centrally authoritative.

---

## 19. Recommended milestone sign-offs

### Milestone A — Platform base (Phases 1–3)
Sign off when the production-directed PostgreSQL/API/security foundation exists, a company can manage users/settings, and users can maintain core records and tasks.

### Milestone B — Extensible platform (Phases 4–6)
Sign off when an administrator can define a custom module, create related records, enforce field/module permissions and generate a versioned PDF from system or custom data.

### Milestone C — Billing release (Phases 7–8)
Sign off when a company can create an invoice with validated tax calculations, issue a reproducible document, record partial/split/manual or provider-backed payments, issue receipts and reconcile balances.

### Milestone D — Automation and production release (Phases 9–10)
Sign off when email/WhatsApp channels, event and scheduled workflows, task automation, reports, data migration and production recovery procedures pass acceptance tests.

---

## 20. Final build recommendation

Build the product as an **incremental modular platform**, not ten disconnected projects:

- Use one PostgreSQL system of record with version-controlled migrations.
- Define all supported operations as REST APIs, even when the first client is the web application.
- Establish company isolation, authorization, audit logging and idempotency before financial operations are added.
- Build standard records first so the module builder can reuse proven patterns.
- Build templates/PDF before invoices so documents are generated by one engine.
- Build invoices before the payment ledger, then use the ledger to update balances and receipts.
- Build communication adapters before making workflows send messages.
- Build event and scheduler infrastructure before enabling recurring workflows.
- Build reports from reconciled source data, not from guessed dashboard counters.
- Keep provider-specific and jurisdiction-specific capabilities behind adapters and configuration, with separate eligibility/compliance gates.

**The next practical step is Phase 1 design and implementation planning:** finalize the deployment/authentication choices, approve the initial PostgreSQL schema/migration conventions, define the first OpenAPI contract, and implement a minimal authenticated company-scoped end-to-end slice. This creates the foundation for the subsequent nine releases.

---

## Part II — PostgreSQL SQL and database implementation plan

## Billing & Business Management Platform
### PostgreSQL SQL and Database Implementation Plan — 10 Incremental Phases

**Document purpose:** A database-first implementation plan for building the platform incrementally with PostgreSQL, versioned SQL migrations, secure tenant isolation, and REST APIs for all supported operations.

**Database:** PostgreSQL 16+ is a reasonable baseline; confirm the version supported by the selected hosting provider before implementation.

**Design scope:** Schema organization, entities, relationships, constraints, indexes, migration sequence, SQL examples, financial integrity, GST data, tasks, communications, workflows, payment integrations, reporting, and database acceptance gates.

**Important:** This is a detailed SQL/database plan, not a single ready-to-run production migration. Example DDL is illustrative and must be reconciled with the selected backend framework, authentication design, data-retention requirements, and reviewed application contracts. Apply schema changes as versioned migrations and test them on staging before production.

---

## 1. Database objectives

The database must support a multi-company billing and business-management platform with:

- Real PostgreSQL persistence; browser `localStorage` is not the system of record.
- Secure company/tenant separation and multiple users per company.
- System modules and administrator-defined custom modules and fields.
- Customers, vendors, products, categories, units, taxes, accounts, tasks, notes, activities, and attachments.
- Reusable templates, generated PDFs, signatures, and immutable historical document snapshots.
- Quotations, orders, invoices, GST tax breakdowns, counter billing, price modes for weight/volume/quantity, and controlled document numbering.
- Cash, UPI, bank transfer, card and payment gateway methods; partial/split payments, allocations, refunds, reversals, receipts, and reconciliation.
- Email and WhatsApp communication delivery, consent/preference records, delivery events and retry tracking.
- Event-driven and scheduled workflows, task creation, recurrence, reminders, integration webhooks and execution history.
- Standard/custom reports, imports/exports, audit logs, backups and production operations.
- Documented, versioned REST APIs that perform database reads, updates, and business actions through the backend. Application clients must not connect directly to PostgreSQL.

### 1.1 Data integrity principles

1. PostgreSQL is authoritative for committed business records and financial state.
2. Every company-owned record must be tenant-scoped and every relationship must be checked for tenant compatibility.
3. Monetary values use `numeric`, never `real` or `double precision`.
4. A posted/issued invoice, payment, credit note, refund, tax snapshot, generated document snapshot or signature event must not be silently overwritten.
5. Prefer status transitions, archival and reversals over deleting financial history.
6. Use foreign keys and unique/check constraints for database-enforceable invariants; also validate business rules in the service layer.
7. Use transactions for operations that write multiple related rows.
8. Use idempotency keys for retries that could create duplicate invoices, payments, messages, webhook effects, workflow actions or public-form submissions.
9. Store provider secrets outside normal application tables; persist secret references and non-sensitive configuration only.
10. Do not create every possible table before a working product exists. Each phase adds the tables and APIs needed for a complete, testable increment.

---

## 2. Recommended database organization

### 2.1 Schema approach

Start with one PostgreSQL database and a modular backend. Use schemas to separate responsibilities if the deployment and migration tool support it cleanly. A simple deployment may use one schema such as `billing_app`; a larger deployment could split these logical areas:

| Logical schema | Responsibility |
|---|---|
| `platform` | Companies, memberships, auth references, roles, permissions, API keys if enabled |
| `core` | Company settings, files metadata, audit, tasks, activity and shared entities |
| `crm` | Customers, contacts, vendors, products and categories |
| `custom_data` | Custom module/field metadata, custom records and relationships |
| `documents` | Templates, versions, generated documents and signature evidence |
| `sales` | Quotations, orders, invoices, invoice lines, taxes and document events |
| `finance` | Payment methods, payments, allocations, refunds, expenses and reconciliation |
| `automation` | Workflow definitions, versions, scheduled jobs and execution history |
| `communications` | Channel configuration references, messages, delivery events and consent |
| `reporting` | Report definitions, export jobs, materialized views and summary tables |

**Practical recommendation:** Do not force multiple PostgreSQL schemas if they make ORM relationships and migrations harder. Logical modules and table ownership matter more than the number of physical schemas. If using a single schema, prefix names consistently or group migrations by domain.

### 2.2 Naming conventions

- Tables: plural `snake_case`, for example `company_memberships`, `invoice_lines`.
- Columns: `snake_case`, for example `company_id`, `created_at`.
- Primary keys: UUID `id` for most application tables.
- Tenant ownership: `company_id UUID NOT NULL` on every company-owned table where practical.
- Foreign keys: `<referenced_entity>_id`, for example `customer_id`.
- Timestamps: `created_at`, `updated_at` as `timestamptz`; store in UTC.
- Soft deletion/archive: use `archived_at`, `archived_by` or a documented status/lifecycle. Avoid a universal `deleted` boolean that loses lifecycle meaning.
- Status: use `text` with `CHECK` constraints or lookup tables for statuses that may evolve. Use PostgreSQL enums only for genuinely stable domains whose enum changes are understood by the migration process.
- Money: `numeric(19,4)` as a reasonable general amount precision; confirm maximums/scale for the business. Use explicit currency columns. Calculated unit rates/weights may need `numeric(19,6)` or more precision.
- Quantities and measured units: `numeric(19,6)` or an explicitly selected precision. Never store weight/volume values as strings.
- Currency code: `char(3)` or `varchar(3)` with a currency validation catalog/policy.
- Arbitrary user-supplied values: never concatenate untrusted identifiers into SQL. Use bound parameters and a strict allowlist for metadata-driven identifiers.

### 2.3 Common columns pattern

Not every table needs every common field; add only what makes sense.

```sql
id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
company_id   uuid NOT NULL,
created_at   timestamptz NOT NULL DEFAULT now(),
created_by   uuid NULL,
updated_at   timestamptz NOT NULL DEFAULT now(),
updated_by   uuid NULL
```

For user-owned lifecycle records, consider `status`, `archived_at`, `archived_by`, and/or `version` for optimistic concurrency. `updated_at` should be maintained by the application or a consistent trigger strategy. Do not apply a trigger everywhere without documenting its behavior.

### 2.4 PostgreSQL extensions and assumptions

- `pgcrypto` may be used for `gen_random_uuid()` depending on the managed PostgreSQL version; verify availability and hosting restrictions.
- `citext` is optional for case-insensitive identifiers/emails; normalize and validate in the service layer regardless.
- `pg_trgm` or full-text search may be added after search workloads are measured.
- Do not introduce PostGIS, partitioning, or specialized extensions before a demonstrated requirement.
- Use a supported migration tool (for example, Flyway, Liquibase, Alembic, Prisma migrations, or the framework's migration system) and pick one authoritative mechanism.

---

## 3. Tenancy and authorization in SQL

### 3.1 Tenant ownership

Every company-owned business row should carry `company_id`. This provides simple scoping and enables composite uniqueness/foreign keys where needed. Global identity (`users`) may be shared, while access is controlled through `company_memberships` and role assignments.

For cross-table references, prefer tenant-safe foreign keys when feasible. For example, a customer and an invoice must belong to the same company. This can be reinforced with a unique constraint on `(company_id, id)` in the parent and a composite FK from the child.

Illustrative pattern:

```sql
CREATE TABLE core.companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name text NOT NULL,
  display_name text,
  country_code char(2) NOT NULL DEFAULT 'IN',
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  base_currency char(3) NOT NULL DEFAULT 'INR',
  status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'SUSPENDED', 'ARCHIVED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id)
);

CREATE TABLE platform.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email_normalized text NOT NULL UNIQUE,
  display_name text NOT NULL,
  password_hash text,
  identity_provider text NOT NULL DEFAULT 'LOCAL',
  status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('INVITED', 'ACTIVE', 'DISABLED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE platform.company_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES core.companies(id),
  user_id uuid NOT NULL REFERENCES platform.users(id),
  status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED')),
  joined_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, user_id),
  UNIQUE (company_id, id)
);

CREATE INDEX company_memberships_user_status_idx
  ON platform.company_memberships (user_id, status);
```

The schema names above are illustrative. Create schemas before tables if that organization is selected.

### 3.2 Tenant-safe foreign keys

For example, if `customers` has `UNIQUE (company_id, id)`, an invoice can reference its customer through a composite foreign key:

```sql
-- In the customers table:
-- UNIQUE (company_id, id)

-- In invoices:
-- FOREIGN KEY (company_id, customer_id)
--   REFERENCES crm.customers (company_id, id)
```

Composite foreign keys add correctness but require consistent unique keys and careful ORM mapping. Where the ORM cannot model them cleanly, enforce tenant compatibility in a transaction and add automated cross-tenant relationship tests. Do not assume a normal `customer_id` foreign key alone proves tenant ownership.

### 3.3 Row Level Security (RLS)

RLS can be added as defense in depth. Before using it, define exactly how the authenticated tenant is put into the database session/transaction and how pooled connections are reset. Use transaction-local settings rather than leaving tenant context on a pooled connection. Do not treat a caller-controllable setting as the only security boundary; service authentication and authorization remain mandatory.

Required tests if RLS is enabled:
- Missing tenant context returns no tenant rows.
- A request cannot read/write a second tenant by changing a parameter.
- Pooled connections do not leak one tenant's context into the next request.
- The application role does not own tables or hold `BYPASSRLS` if RLS is intended to protect against that role.
- Administrative/batch jobs use tightly controlled credentials and are audited.

---

## 4. Data types and financial modeling rules

### 4.1 Money, currency and rounding

Use `numeric`; define the rounding method and scale per company/document policy. A monetary amount should normally be stored with its currency. The platform must distinguish:

- Price/rate precision.
- Line extension precision before rounding.
- Tax component precision.
- Document subtotal/tax/total precision.
- Cash/settlement rounding where applicable.
- Display formatting precision.

Do not round every intermediate calculation to the nearest whole currency unit. Round at the documented calculation boundary and preserve the unrounded/base values needed to explain the final total.

### 4.2 GST/tax calculation data

Tax data should capture the basis of calculation, not only one total tax percentage. Model tax definitions and the calculated tax breakdown separately. Depending on transaction type, retain seller and buyer GSTIN snapshots, place of supply, HSN/SAC, tax category, taxable amount, tax code, rate, and each applicable component (CGST, SGST/UTGST, IGST, cess or other configured components). Tax behavior varies by transaction and applicable law, so final calculations and GST outputs must be validated by a qualified GST adviser and the current official integration requirements before production.

### 4.3 Units and measured pricing

Keep quantities numeric and distinguish unit identity from the display label. For counter billing, support measurement type `WEIGHT`, `VOLUME`, and `QUANTITY`, with explicit options and prices. Weight-derived pricing and fixed pack pricing may coexist. Volume options must store their selected size and explicit price when that is the configured rule; do not infer every product's price from a per-ml rate. Invoice lines retain the selected size/quantity/rate snapshot.

### 4.4 Time and recurrence

Store timestamps as `timestamptz` and use the company's timezone to interpret a scheduled local wall-clock time. For recurring jobs, store recurrence definition and timezone explicitly; store each actual run's UTC timestamps. Daylight-saving transitions may affect non-India tenants and must be handled by the scheduler.

---

## 5. Ten-phase SQL implementation roadmap

### Phase 1 — PostgreSQL foundation, identity, tenancy and audit

#### Objective

Create a clean PostgreSQL database from migrations, establish secure user/company membership, and provide a working authenticated API backed by real tables.

#### Migration batches

1. `V001__enable_required_extensions_and_create_schemas.sql`
2. `V002__companies_users_and_memberships.sql`
3. `V003__roles_permissions_and_assignments.sql`
4. `V004__sessions_and_auth_events.sql` (only if sessions/tokens are persisted by the chosen auth model)
5. `V005__audit_events_and_file_metadata.sql`
6. `V006__module_registry_and_api_idempotency.sql`

The actual numbering is controlled by the selected migration tool. A migration must never be edited after it has been applied to a shared environment; add a new corrective migration instead.

#### Tables

- `companies`
- `users` (or user references if an external identity provider owns identity)
- `company_memberships`
- `roles`
- `permissions`
- `role_permissions`
- `user_role_assignments`
- `sessions` / `refresh_tokens` if needed by the chosen auth design
- `audit_events`
- `stored_files` / `file_objects` metadata
- `module_registry`
- `idempotency_keys` (or a domain-specific idempotency model)
- migration tool's own schema history table

#### Critical SQL constraints and indexes

- Unique normalized user email or external provider identity, consistent with identity architecture.
- `UNIQUE (company_id, user_id)` on membership.
- `UNIQUE (company_id, role_name)` for company-defined roles, with a separate concept for system role templates if necessary.
- `UNIQUE (permission_key)` in the permission catalog.
- Index `company_memberships(user_id, status)` and role assignments by company/user.
- Index `audit_events(company_id, occurred_at DESC)` and on target entity identifiers where query patterns justify it.
- Keep audit payload JSONB bounded; do not log secrets, passwords, access tokens or entire sensitive records.

#### REST API/database boundary

Auth routes, company selection, `/me`, permission catalog and module registry endpoints use PostgreSQL-backed services. The frontend receives no database credentials. Tenant context is derived and validated by backend middleware, not trusted from body/query input alone.

#### Phase exit gate

- Database can be created on an empty environment from migrations.
- Sign-in and company membership authorization work with persisted data.
- Tenant isolation test suite passes.
- Audit events are written in the same transaction for sensitive DB mutations when appropriate.
- Backup and restore procedure has been exercised in a non-production environment.

---

### Phase 2 — Company profiles, settings, GST profile, roles and dashboard configuration

#### Migration batches

1. `company_profiles` or profile columns in `companies` (choose one canonical source of truth).
2. `company_settings` for structured/typed settings and `company_setting_versions` if version history is required.
3. `company_gst_profiles` / `company_tax_profiles` for seller registration details.
4. `document_sequences` configuration table; actual sequence allocation logic may be enabled in Phase 7.
5. `dashboard_widget_preferences`.
6. Optional `company_addresses` if multiple locations/branches are in scope.

#### Proposed tables and fields

**`company_profiles`**
- `company_id` PK/FK, legal/display name, logo file ID, email, phone, website.
- Registered address and default billing address fields, country, state/region and postal code.
- Financial year start, base currency, timezone and locale.

**`company_settings`**
- `id`, `company_id`, `setting_key`, validated `setting_value` (JSONB only for structured values), `value_type`, updated metadata.
- Unique `(company_id, setting_key)`.
- Secrets must be referenced through a secret store; never store provider secrets directly in `setting_value`.

**`company_gst_profiles`**
- `id`, `company_id`, legal name, GSTIN, registration status/type, state code, effective dates, verification status/source/timestamp and address reference.
- Keep syntactic validation status separate from authoritative verification.
- Restrict GSTIN access according to role and audit changes.

**`document_sequences`**
- `id`, `company_id`, `document_type`, prefix, next number or sequence reference, padding width, reset policy, reset period, timezone and active dates.
- Unique `(company_id, document_type, reset_period_key)` or an equivalent policy-aware uniqueness rule.
- Do not allocate document numbers using `MAX(document_number) + 1`.

**`dashboard_widget_preferences`**
- `company_id`, `user_id` or role scope, widget key, enabled flag, position/order, parameters.
- Enforce that preferences only alter eligible widgets, not permissions or confidential data visibility.

#### Phase exit gate

Company settings are persisted and isolated. GST profile fields can be stored with a clearly differentiated verification status. Dashboard preferences are permission-aware. Numbering configuration exists before invoice issuing is implemented.

---

### Phase 3 — System modules, products/pricing, tax definitions, tasks and activities

#### Migration batches

1. `customers`, `customer_addresses`, optional `customer_contacts`.
2. `vendors`, `vendor_addresses`.
3. `product_categories`, `units_of_measure`, `products`.
4. `tax_codes` / `tax_rates` / `tax_components` or a clearly documented equivalent.
5. `company_payment_accounts` and non-secret payment-method configuration.
6. `tasks`, `task_comments`, `activities`, `notes`, `record_attachments`.
7. Product pricing fields/tables for counter billing; do not wait until later if Phase 3 sells products to real users.

#### Core tables

**`customers`**: `id`, `company_id`, `customer_code`, display/legal name, phone/email, GSTIN/status where applicable, billing/shipping address references, notes, owner, active/archive state, audit columns.

**`vendors`**: `id`, `company_id`, vendor code, display/legal name, contact information, GST/tax references, payment terms, active/archive state, audit columns.

**`product_categories`**: `id`, `company_id`, name, API key if needed, `measurement_type` nullable until configured, active/in-billing flags, display order, timestamps.

**`products`**: `id`, `company_id`, `category_id`, name, SKU, description, product type, sale status, HSN/SAC, tax profile reference, price/pricing setup status and pricing version, unit, image file reference, timestamps.

**`units_of_measure`**: company/global scope as selected, stable unit code, dimension (`WEIGHT`, `VOLUME`, `QUANTITY`), base unit conversion if required, display label and active flag.

**Pricing tables for counter sales**
- `product_pricing_profiles`: selling mode and validated measurement/price setup.
- `product_sales_options`: fixed pack or size choices and explicit amount per option.
- `product_pricing_audit`: old/new price context, actor, effective timestamp and reason.
- `company_counter_profiles`: company-level enablement and defaults for counter billing.

**Taxes**
- `tax_codes`: stable tax identity, legal label, jurisdiction, active dates.
- `tax_rates`: effective-dated rates tied to tax codes and tax treatment.
- `tax_components`: component definition such as CGST/SGST/IGST/cess where required.
- If a simpler first implementation uses `tax_rates` alone, ensure it can be extended to component-level tax without rewriting posted invoice history.

**Tasks and activities**
- `tasks`: title, description, priority, status, created-by, assigned-to, start/due/reminder time, completion/cancellation metadata and optional related record.
- `task_comments`: separate user-authored comments.
- `activities`: typed activity timeline entry and associated entity reference; avoid using activities as a replacement for auditable financial rows.
- `notes` and `record_attachments` with controlled file metadata and relationships.

#### Key indexes

- Customers: `(company_id, lower(display_name))` or a measured search strategy; `customer_code` unique per company when used.
- Products: `(company_id, sale_status)`, `(company_id, category_id, sale_status)`, SKU unique per company where business policy requires it.
- Tasks: `(company_id, status, due_at)`, `(company_id, assignee_id, status, due_at)`.
- Pricing: unique active option key for `(company_id, product_id, option_code)`; exact constraints depend on historical/versioned model.
- Tax: effective-date lookups indexed by company/jurisdiction/tax code/validity.

#### Phase exit gate

All system-record CRUD APIs persist to PostgreSQL, tenant isolation works across related entities, tasks can be assigned safely, category/product delete rules protect history, and measured pricing is explicit rather than inferred.

---

### Phase 4 — Module builder metadata

#### Migration batches

1. `custom_modules`
2. `custom_fields`
3. `custom_module_versions`, `custom_field_versions`
4. `custom_field_options` for picklists/multi-selects
5. `custom_module_permissions` or integrate with the central permission model
6. `metadata_migrations` for field-type changes and safe retirement

#### Recommended hybrid storage strategy

Use metadata tables for definitions and a JSONB `data` object for custom record values initially. Keep identity, tenant ownership, lifecycle, owner, timestamps and important relationship fields as real columns. Add typed indexes for known high-volume field paths only when needed. For reports or filters that require generic typed comparisons, either:

- create a governed `custom_field_values` index table with typed columns, or
- create explicit JSONB expression/index strategies per field, or
- use a hybrid strategy with relational columns for high-value query fields.

Choose and document one approach before Phase 5 goes live. Do not create a completely dynamic PostgreSQL table per custom module unless there is a compelling, operationally reviewed reason.

#### Definition metadata

`custom_modules`: company, stable module API name, label/singular/plural labels, description, lifecycle, owner policy, metadata version, timestamps.

`custom_fields`: company/module, stable API name, label, field type, required flag, default/validation schema, unique/search/filter/report flags, sensitivity class, relationship target, display order, lifecycle and metadata version.

`custom_field_options`: field, stable option value, label, display order, active dates/status.

`custom_module_versions` and `custom_field_versions`: immutable metadata snapshots for restoring/auditing how records were interpreted at a prior version.

#### SQL constraints

- Unique `(company_id, api_name)` on custom modules.
- Unique `(company_id, module_id, api_name)` on fields.
- API names must match a conservative identifier pattern and must not conflict with reserved/system names.
- Field types are validated against an allowlist.
- Deactivate/retire modules and fields rather than cascade-deleting data.

#### Phase exit gate

Module/field definitions can be created, updated and versioned through authorized REST APIs; invalid metadata, reserved identifiers and unsafe field type changes are rejected with a migration/repair preview.

---

### Phase 5 — Custom records, relationships and common data operations

#### Migration batches

1. `custom_records`
2. `custom_record_relationships` (or a governed typed relation table)
3. Optional `custom_field_values` for efficient typed filtering/reporting.
4. `record_sequences` if custom-module auto-number fields are supported.
5. `record_import_jobs`, `record_import_rows`, `record_export_jobs`.
6. Search/index tables only if measured requirements justify them.

#### `custom_records`

Recommended fields:
- `id uuid`, `company_id`, `module_id`.
- `record_number`/auto-number if enabled.
- `owner_user_id` if module ownership is enabled.
- `data jsonb NOT NULL DEFAULT '{}'::jsonb`.
- `metadata_version integer NOT NULL` or reference to an immutable metadata version.
- `status`, archive fields, created/updated metadata.
- `UNIQUE (company_id, module_id, id)` and unique record number within the relevant module/sequence scope.

#### Relationships

Store important references in explicit relationship columns/tables rather than free-text labels. A relationship row should carry company, source module/record, relationship type and target module/record. Validate that both records belong to the same permitted company and that the relationship definition permits the target type. Consider a `custom_record_relationships` table with composite tenant-safe uniqueness and indexing by both source and target.

#### Common operations

- List/search/filter/sort/pagination with a constrained query builder based on metadata.
- Create/update/archive/restore through shared service/API contracts.
- Bulk import/export as asynchronous jobs with per-row errors and idempotency.
- On field rename, preserve API identity and update display metadata only.
- On field type change, validate all current records and report invalid values before applying a migration.

#### Phase exit gate

A newly created custom module accepts records through its REST API, validates every value using metadata, preserves relationships and can be exported/re-read. Tenant and field permissions are enforced in all query paths.

---

### Phase 6 — Templates, PDF documents, file metadata and signatures

#### Migration batches

1. `templates`
2. `template_versions`
3. `generated_documents` and `document_snapshots`
4. `stored_files`/`document_file_links` improvements as required
5. `signature_requests`, `signature_events`, `signature_evidence`
6. Optional `document_render_jobs` for asynchronous rendering

#### Templates

`templates` should identify company, applicable module/document type, name, active/default status and current version. `template_versions` should store immutable content/configuration snapshots, version number, allowed merge-field inventory, page settings and publication metadata. A published document should reference the version used to generate it.

Merge fields are allowlisted identifiers such as `${invoices.invoice_number}` or `${customers.customer_name}`. Never execute arbitrary SQL or user-provided code embedded in templates. Persist resolved values for issued documents when the historical output must remain reproducible.

#### Generated documents

`generated_documents`: company, document type, source module/record, template version, render status, generated file reference, snapshot JSON/reference, hash/checksum, generated-by, generated-at and errors. Large PDFs belong in object storage; PostgreSQL stores metadata and link/reference. Ensure the file is authorized on read/download and does not expose public unguessable-but-unprotected URLs.

#### Signature model

Distinguish:
- Uploaded/typed/drawn signature image used as a document mark.
- Internal acknowledgement/sign-off captured with actor and timestamp.
- Third-party electronic-signature transaction with provider reference and provider evidence.

Tables: `signature_requests`, `signature_events`, and `signature_evidence`. Store signatory identity/name/contact snapshot, status, signing timestamps, provider IDs, consent/audit evidence and a hash/reference to the exact signed document. Do not equate a pasted signature image with a legally compliant electronic signature. Legal enforceability and provider suitability must be reviewed for the target jurisdictions.

#### Phase exit gate

A template version can generate a reproducible PDF from persisted data; the output file has access controls and a stored reference; signature actions are auditable; changing a template does not alter an already issued document.

---

### Phase 7 — Sales documents, invoice snapshots, GST and counter billing

#### Migration batches

1. `quotations` and `quotation_lines`
2. `sales_orders` and `sales_order_lines` if order workflows are enabled
3. `invoices` and `invoice_lines`
4. `invoice_tax_breakdowns` (component-level snapshots)
5. `invoice_status_events`
6. `document_sequences` allocation enforcement and invoice idempotency
7. `credit_notes`, `credit_note_lines`, `debit_notes` if applicable
8. `einvoice_submissions` and `eway_bill_submissions` provider transaction metadata, if in scope

#### Invoice header (`invoices`)

At minimum plan for:
- `id`, `company_id`, unique internal/public invoice ID, `invoice_number`, document type, customer ID.
- Invoice issue date/time, due date, currency, status and status timestamps.
- Customer legal/display name, address, GSTIN and relevant contact snapshots.
- Seller legal/display name, address, GSTIN, state and other required company snapshots.
- Place of supply, supply classification, reverse charge flag and tax treatment fields where applicable.
- Subtotal, line discounts, overall discount, additional charges, taxable total, CGST, SGST/UTGST, IGST, cess/other tax, round-off, grand total, amount paid and balance due as appropriate.
- Payment terms, notes, terms text, template version, generated document reference and issue snapshot.
- Counter-billing/QR/UPI snapshot fields where that flow is used, page size/template snapshot and idempotency key.
- `created_at`, `created_by`, `issued_at`, `cancelled_at`, `cancellation_reason`, `updated_at` only for permitted mutable metadata.

#### Invoice line (`invoice_lines`)

At minimum plan for:
- `id`, `company_id`, `invoice_id`, line number, product ID nullable when historical/service/manual lines are permitted.
- Product name/description/SKU/HSN-SAC snapshots.
- Measurement type and unit snapshots, selected option (pack/size), quantity/weight/volume numeric values, unit/rate, discount rate/amount, taxable amount, tax code/rate and line total.
- Pricing version and relevant pricing context.
- Unique `(invoice_id, line_number)` and tenant-safe FK to invoice/product where possible.

#### GST/tax breakdown snapshot

Use separate child rows for component breakdowns rather than a single anonymous tax number. Each component row should retain the tax code/name, tax type/component, rate, taxable base, amount, jurisdiction/state context and whether it was calculated or manually overridden under a permitted audited procedure. Keep original invoice tax results immutable after issue; corrections go through lawful credit/debit/cancellation flows.

GST readiness data should include seller/buyer GSTIN snapshots, HSN/SAC, place of supply, supply type, document type, taxable value and tax-component breakdown. E-invoice/e-way-bill provider response data belongs in separate submission/attempt/event rows; never make a provider-generated IRN or QR the only copy of the invoice's core financial data. Confirm applicability, schemas, limits and current regulatory requirements before enabling submissions.

#### Invoice number allocation

Do not use `SELECT MAX(invoice_number) + 1`. Use a row lock, atomic counter update or PostgreSQL sequence strategy. The document-number unique constraint is the final safety guard. Define reset/fiscal-year/prefix behavior explicitly. Do not promise gapless numbering by default: failed transactions, retries and legally required cancellations can have numbering implications; confirm the statutory policy before implementation.

An illustrative allocation table can look like:

```sql
CREATE TABLE core.document_sequences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES core.companies(id),
  document_type text NOT NULL,
  prefix text NOT NULL,
  next_number bigint NOT NULL DEFAULT 1 CHECK (next_number > 0),
  padding_width smallint NOT NULL DEFAULT 4 CHECK (padding_width BETWEEN 1 AND 18),
  period_key text NOT NULL DEFAULT 'ALL_TIME',
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, document_type, period_key)
);
```

The application should allocate a number atomically in the same business operation and enforce a unique constraint on `(company_id, document_type, invoice_number)` or the selected document key. Implement and test how transaction rollback affects the number under the chosen policy.

#### Counter billing tables

Include the measurement-aware tables from Phase 3 and extend invoice snapshots with selected option, actual measured quantity, rate, line pricing and QR/payment context. A company profile decides whether counter billing, QR/manual confirmation, rounding and allowed page sizes are enabled. Do not globally force QR-only or A5-only behavior on every company.

Required integrity rules:
- Product must be sale-available at checkout.
- If product price changes after cart selection, require the caller to review/reconfirm the price version.
- Store all invoice calculations and line/tax snapshots on the server.
- Invoice creation is idempotent and atomic.
- A cancelled invoice retains identity, number and historical details.
- Paid invoices are not silently changed back to pending; use explicit reversals/refunds/credit notes.
- Update of current company QR image must not mutate historical invoice QR snapshot/file references.

#### Phase exit gate

An authorized user can issue a correctly calculated invoice with a unique number and a reproducible PDF. Tax/discount/rounding regression tests pass. Historical invoice values do not change after editing customers, products, prices, company settings or templates.

---

### Phase 8 — Payments, allocation, refunds, purchases, expenses and stock foundations

#### Migration batches

1. `payment_methods` and `company_payment_accounts`
2. `payments`
3. `payment_allocations`
4. `refunds` / `payment_reversals`
5. `payment_gateway_transactions` and `payment_provider_events`
6. `receipts` / `receipt_documents`
7. `reconciliation_runs`, `reconciliation_items`, `reconciliation_exceptions`
8. `expenses`, vendor bills and vendor payments where enabled
9. `inventory_locations`, `stock_movements`, `stock_adjustments` if stock tracking is in scope

#### Payment methods

Support configuration for cash, UPI/manual QR, bank transfer, card, cheque if required, wallet, payment gateway and other company-defined methods. A method definition is not a payment transaction. Keep sensitive gateway credentials in a secret store and store only a secret reference plus non-sensitive settings in PostgreSQL.

#### Payments ledger

`payments` should store the company, customer/vendor where applicable, amount and currency, received/settled time, method, status, reference/transaction ID, source channel, idempotency key, creator and immutable provider facts. Do not treat `invoices.amount_paid` as the only financial record.

`payment_allocations` connects one payment to one or more invoices or receivables. A payment can be partial or split across invoices; an invoice can have multiple payment allocations. The sum of successful allocations must obey the payment's available amount/currency and the product's reversal policy.

`refunds`/`payment_reversals` should reference the original payment and include amount, currency, reason, lifecycle status, provider reference and timestamps. Prefer append-only records for refund/reversal history instead of deleting/changing the original payment.

#### Webhook/provider events

Store provider event ID, event type, received timestamp, verified status, relevant transaction reference, bounded/redacted payload and processing outcome. Use a unique provider/event key so a repeated webhook is idempotent. Do not trust an incoming payment success notification until the provider signature/authenticity and amount/currency/reference are verified.

#### Inventory and operations

If stock is enabled, use append-only stock movements (receipts, sale issues, returns, adjustments, transfers) rather than relying only on a mutable `quantity_on_hand` field. A balance table or materialized aggregate can accelerate reads, but the movement ledger remains the auditable source. Posting a sale and stock movement must follow an explicit transaction/outbox design so they cannot diverge silently.

#### Phase exit gate

Partial/split payments, allocations, refund/reversal and reconciliation test cases balance correctly. Replayed provider events cannot double-credit a customer or invoice. Stock mutations are traceable when inventory is enabled.

---

### Phase 9 — Communications, task automation, event-driven and scheduled workflows

#### Migration batches

1. `communication_channels` and `company_channel_settings` (with secret-store references, not raw credentials)
2. `communication_templates` and immutable template versions
3. `communication_dispatches` and `communication_delivery_events`
4. `communication_consents` / `contact_channel_preferences` and opt-out events where legally/contractually required
5. `workflow_definitions`, `workflow_versions`, `workflow_triggers`, `workflow_conditions`, `workflow_actions`
6. `workflow_executions`, `workflow_action_runs`, `workflow_execution_events`
7. `scheduled_jobs` and `scheduler_leases`/locking data if needed
8. `outbox_events` / `inbox_events` for reliable asynchronous integrations
9. `task_recurrence_rules`, `task_reminders`, `notifications`
10. `public_forms`, `public_form_versions`, `form_submissions` and processing status

#### Communications tables

**`communication_channels`**: provider/channel identifier such as email or WhatsApp, supported capabilities and active state.

**`company_channel_settings`**: company, channel, sender/profile metadata, provider account reference, secret reference, connection/validation status, selected defaults. Never return raw credentials in REST responses.

**`communication_templates` / versions**: channel, purpose, locale, allowed merge-field schema, content snapshot, approval status and version. WhatsApp template approval/format rules are provider-specific and must be represented explicitly.

**`communication_dispatches`**: company, channel, template version or rendered body reference, recipient snapshot, related record, deduplication/idempotency key, scheduled/send time, status and safe failure summary.

**`communication_delivery_events`**: provider event/message ID, event time, status transition, delivery/read/failure state where supported and redacted provider metadata.

**`communication_consents`**: contact/channel, status, source, captured time, scope and opt-out time when applicable. Legal opt-in and message rules vary by channel, location and purpose; enforce the currently applicable provider/legal requirements.

#### Workflow tables

- `workflow_definitions`: company, name, target module, enabled state and owner.
- `workflow_versions`: immutable trigger/condition/action configuration, version number, published status and publication actor/time.
- `workflow_triggers`: record-created, field-updated, record-updated, scheduled/time-based, incoming webhook or supported event.
- `workflow_conditions`: validated structured condition nodes; no arbitrary SQL or unsandboxed code.
- `workflow_actions`: allowed actions such as create task, update permitted field, send email, send WhatsApp, generate document, create follow-up record or call a configured webhook.
- `workflow_executions`: trigger event, source record, version, start/end/status and correlation/idempotency key.
- `workflow_action_runs`: per-action status, attempts, result reference, failure and retry information.
- `scheduled_jobs`: due time, next run time, timezone/recurrence definition, state, lease/claim info, idempotency key and last outcome.

#### Scheduler correctness

- A recurring schedule stores an explicit timezone and recurrence rule. Convert each due occurrence to a timestamp and persist the scheduled occurrence key.
- Workers claim due jobs atomically (for example with row locking and `SKIP LOCKED`) and use leases or timeouts so crashed workers do not permanently strand a job.
- Use at-least-once delivery with idempotent actions rather than claiming exactly-once execution across the database and outside providers.
- Store retry count, next retry time, maximum attempts and terminal/dead-letter status.
- Never execute a user-provided SQL string as a workflow action.
- Limit recursion/cascading triggers and track correlation IDs so one workflow cannot repeatedly retrigger itself without bounds.

#### Reliable event dispatch: transactional outbox

For an update that must produce an email/WhatsApp/webhook later, write the business mutation and an `outbox_events` row in the same database transaction. A worker reads the outbox, delivers the external side effect, and stores attempts/status. The provider call itself cannot be part of the PostgreSQL transaction; idempotency and reconciliation are needed.

#### Task creation and reminders

Tasks remain in the core `tasks` table. Workflow execution creates a task using the same business service and validation as a manual REST request; do not create an alternate hidden task schema. Recurrence/reminders may use companion records but must retain owner, assignee, due time, priority, related record, source workflow and execution correlation.

#### Phase exit gate

Email/WhatsApp dispatches have status and retry history; recurring jobs execute once per scheduled occurrence from the application's perspective; duplicate webhooks and retries do not duplicate tasks, messages or financial actions; workflow versions are auditable and publish/disable actions are permission checked.

---

### Phase 10 — Reporting, GST outputs, imports/exports, operations and production hardening

#### Migration batches

1. `report_definitions`, `report_versions`, `report_runs`.
2. `import_jobs`, `import_job_rows`, `export_jobs` and data mapping metadata.
3. Summary tables/materialized views for measured expensive queries only.
4. `einvoice_submissions`, `eway_bill_submissions` and provider event tables if not already added in Phase 7.
5. `retention_policies`, `data_export_requests`, `deletion_requests` if applicable to product/legal policy.
6. Operational metrics and housekeeping tables only where persistence is justified.

#### Reports

Prefer reports over normalized tables/views first. Add materialized views or summary tables only for demonstrated query latency/volume. Each report must define:
- Scope/permission behavior and company/timezone.
- Source tables and inclusion/exclusion statuses.
- Amount, tax and revenue definitions.
- Time bucket/date fields.
- Refresh/update strategy, data freshness label and reconciliation query.

Examples: invoiced sales vs collected payments (never conflate), outstanding balances, tax component totals, product sales by quantity/weight/volume, discounts, cancelled invoices, vendor bills, stock movement, communication failures, workflow execution results and task completion.

#### GST outputs and external integration state

Store export/submission jobs, submitted document IDs, provider responses, status, attempt counts, response timestamps and error codes with redaction. Do not claim government acceptance based solely on a local invoice calculation. Validate current GST schema and provider rules before activating real submissions. Keep source invoices, invoice tax snapshot and external submission history separate.

#### Production hardening

- Test/monitor connection pool exhaustion, slow queries, deadlocks and migration durations.
- Review indexes with representative `EXPLAIN (ANALYZE, BUFFERS)` on staging-like data. Do not run expensive analysis blindly on production during peak load.
- Exercise point-in-time recovery/restore in the selected hosting environment, with recovery time and data loss objectives documented.
- Establish retention/archival policies for audit, messages, PDFs, webhooks and workflow logs.
- Review sensitive data masking, encryption-at-rest/in-transit configuration, secret rotation and role privileges.
- Verify that API export, SQL backup, logs and replica copies follow access/retention rules.
- Define maintenance window and forward/rollback strategy for schema migrations.

#### Phase exit gate

Reports reconcile to invoice/payment source records; GST/export outputs are validated; imports are recoverable and report row-level errors; backup restoration, access reviews, monitoring and deployment procedures are demonstrated.

---

## 6. Detailed entity inventory by domain

This inventory is intended as a working checklist. Some entities can be columns in an existing table; avoid duplicate sources of truth.

### 6.1 Platform, identity and access

- `companies`
- `company_profiles` (or profile attributes embedded in `companies`)
- `company_memberships`
- `users` or external identity references
- `roles`, `permissions`, `role_permissions`, `user_role_assignments`
- `sessions` / `refresh_tokens` if required by auth architecture
- `audit_events`
- `api_keys` if machine-to-machine API keys are supported; hash keys and reveal only once
- `idempotency_keys` or operation-specific idempotency rows
- `module_registry`

### 6.2 Company configuration

- `company_settings`
- `company_gst_profiles` / `company_tax_profiles`
- `company_addresses` if multiple sites/branches are required
- `document_sequences`
- `dashboard_widget_preferences`
- `company_counter_profiles`
- `company_payment_accounts`

### 6.3 System data modules

- `customers`, `customer_addresses`, `customer_contacts`
- `vendors`, `vendor_addresses`
- `product_categories`, `products`, `units_of_measure`
- `product_pricing_profiles`, `product_sales_options`, `product_pricing_audit`
- `tax_codes`, `tax_rates`, `tax_components`, optional `tax_groups`
- `tasks`, `task_comments`, `task_reminders`, `task_recurrence_rules`
- `activities`, `notes`, `stored_files`, `record_attachments`

### 6.4 Custom modules

- `custom_modules`, `custom_fields`, `custom_field_options`
- `custom_module_versions`, `custom_field_versions`, `metadata_migrations`
- `custom_records`, `custom_record_relationships`
- Optional `custom_field_values` for typed filter/report indexes
- `record_import_jobs`, `record_import_rows`, `record_export_jobs`

### 6.5 Templates, documents and signatures

- `templates`, `template_versions`
- `generated_documents`, `document_snapshots`, `document_render_jobs`
- `signature_requests`, `signature_events`, `signature_evidence`
- `document_file_links`

### 6.6 Sales, invoicing and tax

- `quotations`, `quotation_lines`
- `sales_orders`, `sales_order_lines` if required
- `invoices`, `invoice_lines`, `invoice_tax_breakdowns`, `invoice_status_events`
- `credit_notes`, `credit_note_lines`, `debit_notes`, `debit_note_lines` as applicable
- `einvoice_submissions`, `eway_bill_submissions`, provider response/event records

### 6.7 Payments and operations

- `payment_methods`, `company_payment_accounts`
- `payments`, `payment_allocations`
- `refunds`, `payment_reversals`
- `payment_gateway_transactions`, `payment_provider_events`
- `receipts`, `reconciliation_runs`, `reconciliation_items`, `reconciliation_exceptions`
- `expenses`, `vendor_bills`, `vendor_bill_lines`, `vendor_payments` if in scope
- `inventory_locations`, `stock_movements`, `stock_adjustments` if inventory is enabled

### 6.8 Communication and workflow

- `communication_channels`, `company_channel_settings`
- `communication_templates`, `communication_template_versions`
- `communication_dispatches`, `communication_delivery_events`
- `communication_consents`, `contact_channel_preferences`
- `workflow_definitions`, `workflow_versions`, `workflow_triggers`, `workflow_conditions`, `workflow_actions`
- `workflow_executions`, `workflow_action_runs`, `workflow_execution_events`
- `scheduled_jobs`, optional `scheduler_leases`
- `outbox_events`, `inbox_events`, `webhook_endpoints`, `webhook_deliveries`
- `public_forms`, `public_form_versions`, `form_submissions`
- `notifications`

### 6.9 Reporting and data operations

- `report_definitions`, `report_versions`, `report_runs`
- `import_jobs`, `import_job_rows`, `export_jobs`
- summary/materialized views created only after profiling
- operational/retention policy metadata as required

---

## 7. Illustrative SQL patterns

The following snippets demonstrate key patterns. They are not a complete schema and must be aligned to the final migration naming, schema names, and framework.

### 7.1 Company-scoped customer

```sql
CREATE TABLE crm.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES core.companies(id),
  customer_code text,
  display_name text NOT NULL CHECK (length(btrim(display_name)) >= 2),
  legal_name text,
  email text,
  phone_e164 text,
  gstin text,
  gst_registration_status text NOT NULL DEFAULT 'UNKNOWN'
    CHECK (gst_registration_status IN ('UNKNOWN', 'REGISTERED', 'UNREGISTERED', 'COMPOSITION', 'OTHER')),
  status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'INACTIVE', 'ARCHIVED')),
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  archived_at timestamptz,
  UNIQUE (company_id, id),
  UNIQUE (company_id, customer_code)
);

CREATE INDEX customers_company_name_idx
  ON crm.customers (company_id, lower(display_name));
```

If `customer_code` is optional, PostgreSQL allows multiple nulls in a regular unique constraint. Decide how empty strings are normalized; do not treat `''` and `NULL` as equivalent unintentionally.

### 7.2 Basic sales invoice and line pattern

```sql
CREATE TABLE sales.invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES core.companies(id),
  customer_id uuid,
  invoice_number text NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED')),
  issue_date date,
  due_date date,
  currency char(3) NOT NULL DEFAULT 'INR',
  customer_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  company_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  subtotal numeric(19,4) NOT NULL DEFAULT 0,
  discount_total numeric(19,4) NOT NULL DEFAULT 0,
  additional_charges numeric(19,4) NOT NULL DEFAULT 0,
  taxable_total numeric(19,4) NOT NULL DEFAULT 0,
  cgst_total numeric(19,4) NOT NULL DEFAULT 0,
  sgst_total numeric(19,4) NOT NULL DEFAULT 0,
  igst_total numeric(19,4) NOT NULL DEFAULT 0,
  other_tax_total numeric(19,4) NOT NULL DEFAULT 0,
  round_off numeric(19,4) NOT NULL DEFAULT 0,
  grand_total numeric(19,4) NOT NULL DEFAULT 0,
  issued_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text,
  idempotency_key text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, invoice_number),
  UNIQUE (company_id, idempotency_key),
  CHECK (subtotal >= 0),
  CHECK (discount_total >= 0),
  CHECK (additional_charges >= 0),
  CHECK (grand_total >= 0 OR status = 'CANCELLED')
);

CREATE INDEX invoices_company_issue_date_idx
  ON sales.invoices (company_id, issue_date DESC);
CREATE INDEX invoices_company_status_due_idx
  ON sales.invoices (company_id, status, due_date);

CREATE TABLE sales.invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number > 0),
  product_id uuid,
  product_name_snapshot text NOT NULL,
  description_snapshot text,
  sku_snapshot text,
  hsn_sac_snapshot text,
  measurement_type text NOT NULL DEFAULT 'QUANTITY'
    CHECK (measurement_type IN ('WEIGHT', 'VOLUME', 'QUANTITY')),
  quantity numeric(19,6) NOT NULL CHECK (quantity > 0),
  unit_label_snapshot text,
  unit_price numeric(19,6) NOT NULL CHECK (unit_price >= 0),
  gross_amount numeric(19,4) NOT NULL,
  discount_amount numeric(19,4) NOT NULL DEFAULT 0,
  taxable_amount numeric(19,4) NOT NULL,
  tax_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  line_total numeric(19,4) NOT NULL,
  pricing_version integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (invoice_id, line_number),
  FOREIGN KEY (company_id, invoice_id)
    REFERENCES sales.invoices (company_id, id)
);

CREATE INDEX invoice_lines_company_invoice_idx
  ON sales.invoice_lines (company_id, invoice_id);
```

A production design should decide whether line-level tax breakdown belongs in JSONB, relational child rows, or both. For GST outputs and tax audit, relational component rows are usually easier to aggregate and validate; a compact snapshot may still be stored for faithful document reproduction.

### 7.3 Payments and allocations

```sql
CREATE TABLE finance.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES core.companies(id),
  customer_id uuid,
  payment_reference text,
  payment_method text NOT NULL,
  currency char(3) NOT NULL,
  amount numeric(19,4) NOT NULL CHECK (amount > 0),
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'AUTHORIZED', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'PARTIALLY_REFUNDED', 'REFUNDED')),
  received_at timestamptz,
  external_transaction_id text,
  idempotency_key text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, id),
  UNIQUE (company_id, idempotency_key)
);

CREATE TABLE finance.payment_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES core.companies(id),
  payment_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  allocated_amount numeric(19,4) NOT NULL CHECK (allocated_amount > 0),
  allocated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  FOREIGN KEY (company_id, payment_id)
    REFERENCES finance.payments (company_id, id),
  FOREIGN KEY (company_id, invoice_id)
    REFERENCES sales.invoices (company_id, id)
);

CREATE INDEX payment_allocations_invoice_idx
  ON finance.payment_allocations (company_id, invoice_id);
CREATE INDEX payment_allocations_payment_idx
  ON finance.payment_allocations (company_id, payment_id);
```

The example does not by itself enforce that allocations do not exceed a payment's successful amount; that requires a locked transaction/service invariant or a carefully designed ledger/trigger. Do not rely on a simple `CHECK` because it cannot safely aggregate other rows.

### 7.4 Custom records using JSONB

```sql
CREATE TABLE custom_data.custom_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES core.companies(id),
  module_id uuid NOT NULL,
  record_number text,
  owner_user_id uuid,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  metadata_version integer NOT NULL DEFAULT 1 CHECK (metadata_version > 0),
  status text NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'ARCHIVED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  archived_at timestamptz,
  UNIQUE (company_id, id)
);

CREATE INDEX custom_records_module_recent_idx
  ON custom_data.custom_records (company_id, module_id, created_at DESC)
  WHERE status = 'ACTIVE';
```

Add a foreign key to `custom_modules` after that table is defined and align `company_id` with the parent through composite FK/validation. Do not create an unrestricted GIN index on all JSONB fields without measuring index size/write cost and query needs. Create selective expression indexes for frequently filtered fields.

### 7.5 Scheduler job claiming pattern

The worker design must be transaction-safe and idempotent. This sketch is one possible approach, not a complete scheduler implementation:

```sql
-- Within a short transaction, select due, unlocked jobs.
SELECT id
FROM automation.scheduled_jobs
WHERE status = 'SCHEDULED'
  AND next_run_at <= now()
ORDER BY next_run_at
FOR UPDATE SKIP LOCKED
LIMIT 50;

-- Claim them by setting status/lease fields in the same transaction,
-- then commit. Execute external actions outside the claim transaction.
-- Persist the scheduled occurrence key and result for deduplication.
```

Do not hold database locks while waiting for email/WhatsApp/payment-provider HTTP calls. If a worker crashes after sending but before recording success, provider-side idempotency or reconciliation is needed to reduce duplicate external effects.

### 7.6 Reliable transactional outbox pattern

```sql
CREATE TABLE automation.outbox_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES core.companies(id),
  event_type text NOT NULL,
  aggregate_type text NOT NULL,
  aggregate_id uuid NOT NULL,
  payload jsonb NOT NULL,
  idempotency_key text NOT NULL,
  status text NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'PROCESSING', 'SENT', 'RETRY', 'DEAD')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  last_error_code text,
  UNIQUE (company_id, idempotency_key)
);

CREATE INDEX outbox_ready_idx
  ON automation.outbox_events (next_attempt_at, created_at)
  WHERE status IN ('PENDING', 'RETRY');
```

Insert an outbox event in the same transaction as the business change it represents. Store only the minimum payload needed for the consumer, and avoid secrets/extra personal data.

---

## 8. Indexing and query strategy

Do not add indexes mechanically to every column. Start with constraints and the queries the product actually runs.

### 8.1 Common index families

- Tenant list pages: `(company_id, created_at DESC)` or `(company_id, updated_at DESC)` where used.
- Status queues: `(company_id, status, due_at)` or `(status, next_run_at)` depending on scheduler access patterns.
- Relationship lookups: `(company_id, customer_id)`, `(company_id, invoice_id)`, `(company_id, product_id)`.
- Unique business IDs: unique `(company_id, normalized_code)` or `(company_id, document_number)` where policy requires.
- Event histories: `(company_id, occurred_at DESC)` and provider event IDs.
- Soft-deleted/archive lists: partial indexes only if the query patterns consistently filter active rows.
- JSONB: add GIN or expression indexes only for verified filters/sorts; JSONB indexing has write and storage cost.

### 8.2 Query testing

- Seed staging with realistic row counts and tenant skew, not just a handful of demo records.
- Use `EXPLAIN (ANALYZE, BUFFERS)` for representative search, dashboard, invoice list, payment reconciliation and scheduled-work queue queries on staging-like data.
- Monitor slow queries and index usage. Remove genuinely redundant indexes only after checking uniqueness/constraint dependencies.
- Never make an API paginate with unbounded `SELECT *` on a large table.
- Use keyset/cursor pagination for deep lists where offset pagination becomes expensive.

### 8.3 Partitioning

Do not partition every table at launch. Consider partitioning high-volume append-only event/log tables only after measuring size, retention, and query patterns. Partitioning requires compatible unique constraints and careful FK design, so it must be an explicit architecture decision.

---

## 9. Data migrations and rollout strategy

### 9.1 Migration principles

1. Every database change has a numbered/versioned migration.
2. Do not edit an already-applied migration in a shared environment.
3. Test upgrade from an empty database and from the currently supported previous release.
4. For large tables, use expand-and-contract migrations: add nullable columns/tables, deploy code that writes compatible data, backfill in batches, validate, then add constraints or remove old paths in a later release.
5. Avoid long blocking table rewrites on production without a tested operational plan.
6. Add indexes using an approach suitable for the deployment, including `CREATE INDEX CONCURRENTLY` where appropriate and supported. Concurrent index creation has transaction restrictions; the migration runner must account for them.
7. Migration scripts must be repeatable in their intended one-time context and must fail clearly if preconditions are not met. Do not disguise a bad migration with broad exception swallowing.
8. Each migration has a verification query and a rollback/recovery plan. Some data migrations are not safely reversible; document forward-repair where rollback is not credible.

### 9.2 Data backfill process

- Identify source of truth, row count, null/invalid cases and duplicate rules.
- Preview how many rows will be changed and export a recovery artifact if required.
- Backfill in controlled batches with a checkpoint/resume mechanism for large tables.
- Record rejected rows and reasons rather than silently dropping them.
- Compare source and target counts/financial totals.
- Add constraints only after invalid data is repaired or explicitly quarantined.
- Keep mapping logs for product/category measurement modes, tax fields, invoice status and customer identity migrations.

### 9.3 Existing counter-billing SQL extension

The accompanying file `billing_platform_ak_millet_schema_extension.sql` is an **additive counter-billing extension**, not the complete initial platform schema. It assumes core tables including products, product categories, companies, stored files, invoices, invoice lines and users already exist in the `billing_app` schema. Therefore:

- Create and verify the foundation and core tables first.
- Review the extension against the finalized names/types/constraints before applying it as a versioned migration.
- Test it on a disposable/staging database with realistic prior records.
- Migrate existing category/product measurement data explicitly; do not infer weight/volume/quantity blindly.
- Leave unconfigured pricing profiles in `NEEDS_RECONFIGURATION` until validated.
- Keep historic price, product and QR/file snapshots stable.

The table names and schema prefix in that existing extension may need adaptation if this plan chooses a multi-schema layout.

---

## 10. Financial transaction and concurrency rules

### 10.1 Invoice creation

Within one database transaction:
1. Validate company access, customer relationship and product sale eligibility.
2. Validate product/pricing versions and requested quantities.
3. Calculate line amounts, discounts, taxable values, applicable GST components, overall charges and rounding in the server-side domain service.
4. Allocate the number atomically; insert invoice header and line/tax snapshot rows.
5. Insert status/audit/outbox events as required.
6. Commit only when all required rows are consistent.

A unique `idempotency_key` should ensure retrying the same API request returns the same created invoice/result rather than creating a duplicate invoice.

### 10.2 Payment recording/allocation

Within a transaction:
- Verify payment status and currency.
- Lock or otherwise safely serialize the payment and invoice balance(s) being allocated.
- Validate that allocation does not exceed eligible outstanding balance unless an explicit overpayment policy exists.
- Insert payment allocation rows and audit/status events.
- Derive displayed `amount_paid`/`balance_due` from the ledger or update a cached aggregate transactionally. If totals are cached, define a reconciliation job/query that compares cache to allocation source rows.
- Commit once the payment/allocation is consistent.

### 10.3 Refund and reversal

- Never delete the original payment to make it appear that it did not occur.
- Create a refund/reversal record linked to the original payment and, where relevant, the gateway transaction.
- Handle partial refund, failed refund, retry and final confirmation states.
- Update invoice financial state only according to documented allocation/refund rules.
- A provider webhook must be signature-verified and idempotently processed.

### 10.4 Stock and document consistency

Where invoice issue creates stock movements, decide on a single transaction boundary or a transactional outbox/compensating process. Do not permit an invoice to be issued while the stock movement silently fails without a visible recoverable state.

---

## 11. Database-to-REST API coverage matrix

The database is not the API by itself. Each table group must be accessed through a secured service layer with documented endpoints and permissions.

| Domain | Typical API operations | SQL requirements |
|---|---|---|
| Identity/company | login, logout, invite, disable, company selection | Membership/role relationships, session expiry/revocation, audit |
| Settings | get/update settings, GST profile, sequences | Tenant-scoped unique keys, secret references, history for important changes |
| Standard modules | list/get/create/update/archive/restore/import/export | FKs, tenant keys, constraints, query indexes, audit |
| Module builder | create/update/deactivate module/field, publish metadata | Stable API names, versions, field validations, metadata migration log |
| Custom records | CRUD, relationship lookup, filter/sort, bulk import/export | JSONB/typed search plan, metadata references, tenant-safe relationships |
| Templates/docs | template versioning, render, preview/download | Immutable versions, file metadata, snapshot/hash, access checks |
| Invoice/GST | preview totals, issue, cancel, credit/debit note, tax export | Atomic number allocation, financial snapshots, tax component rows, status events |
| Payments | initiate/record/allocate/settle/refund/reconcile | Ledger, unique provider refs, locks, idempotency, reversal history |
| Communications | test connection, dispatch, status callback, retry | Dispatch/event tables, consent/prefs, deduplication, redacted errors |
| Tasks/workflows | create/assign/complete, schedule/publish/run/retry | Job leases, execution history, action-run idempotency, audit |
| Reports | run report, export, query dashboard KPI | Permission-safe queries, date/company scope, reconciled summaries |

For every route, record in the API inventory: HTTP method, authorization permission, company scope, request/response schema, transaction behavior, idempotency requirement, audit event, rate limit, failure mode, and API contract test.

---

## 12. Required database test plan

### 12.1 Migration tests

- Empty database bootstrap.
- Upgrade from the last supported schema version.
- Seed and fixture reproducibility.
- Constraint validation after backfills.
- Migration failure simulation and documented recovery.

### 12.2 Tenant/security tests

- Cross-company IDs are rejected for customers, products, custom modules, invoices, payments, files, tasks, reports and messages.
- A child cannot reference a parent from another company.
- Restricted fields and secrets do not leak through list/get/search/export APIs.
- If RLS is used, verify both RLS policy and connection-pool context handling.

### 12.3 Financial integrity tests

- Concurrent invoice numbering has no duplicates.
- Retries with the same idempotency key do not duplicate invoices or payments.
- Discount, charge, decimal, tax component and rounding cases match the approved calculation specification.
- Invoice/customer/product/tax edits do not mutate issued snapshots.
- Allocation totals cannot exceed permitted payment/balance amounts.
- Partial refunds and failed payment/refund callbacks reconcile correctly.

### 12.4 Custom module tests

- API names/reserved words, missing required field and type mismatch are rejected.
- Field type migration reports incompatible rows.
- Dynamic filters cannot inject SQL or bypass tenant scope.
- Archived fields/modules do not erase historical data.
- Indexed field paths and reporting values match stored JSONB data.

### 12.5 Communications/workflow tests

- Duplicate inbound webhooks do not duplicate processing.
- A retried scheduled occurrence does not duplicate a task or financial action.
- Worker crash and lease-expiry recovery are tested.
- Disabled workflow versions do not run.
- Consent/opt-out state blocks prohibited dispatch according to channel policy.
- Provider secrets and sensitive message body content are redacted from logs.

### 12.6 Reporting/operations tests

- Invoice sales totals reconcile to issued/cancelled documents by documented inclusion rules.
- Collections reconcile to successful payment ledger amounts and allocations.
- GST output totals reconcile to invoice component rows.
- Backup restoration reproduces required records/documents and passes integrity checks.

---

## 13. Operational SQL practices

### 13.1 Database roles

Use separate roles for migration/admin work and normal application runtime. The runtime role should have only the privileges required for the application. Do not run the application as PostgreSQL superuser or table owner. Use a separate reporting role or carefully restricted views if reporting tools have access outside the API.

### 13.2 Backups and recovery

- Enable a supported backup and point-in-time recovery approach where available.
- Encrypt backup storage and restrict restore permissions.
- Define recovery point objective (RPO) and recovery time objective (RTO) with business owners.
- Test restore, not merely backup creation.
- Include database plus required object-store assets/metadata consistency in recovery procedures. A database backup alone does not restore stored PDFs/images if the objects have expired or been lost.

### 13.3 Audit and retention

Define retention for audit events, communication delivery events, workflow logs, uploaded files, generated documents, and provider payloads. Keep necessary traceability without storing unnecessary full payloads. Provide retention/deletion/export workflows that respect financial retention and applicable privacy obligations.

### 13.4 Monitoring

Monitor at least:
- Connections/connection pool saturation.
- Slow query volume and query latency percentiles.
- Database CPU/storage/IO, deadlocks and lock waits.
- Failed migrations, job backlog and outbox/scheduler backlog.
- Invoice-number allocation conflicts and payment reconciliation exceptions.
- Replication/backup status if applicable.

---

## 14. Phase-by-phase migration checklist

| Phase | Main migration group | Required proof before proceeding |
|---:|---|---|
| 1 | Identity, tenant, permissions, audit, module registry, files metadata | Clean bootstrap, auth, tenant isolation, tested backup/restore |
| 2 | Company profile/settings/GST profile/document sequence config/dashboard preferences | Config saved by API and isolated by company |
| 3 | Customers/vendors/products/categories/units/tax definitions/tasks/activities/pricing | CRUD, constraints, measured pricing and task security tests |
| 4 | Custom module/field metadata and versions | Metadata validation/version tests |
| 5 | Custom records/relationships/import/export | Custom CRUD and cross-tenant relationship tests |
| 6 | Templates/versions/generated docs/signatures | Reproducible PDF and immutable version tests |
| 7 | Quotations/orders/invoices/lines/tax breakdown/status events | Invoice numbering, tax calculation, snapshot and idempotency tests |
| 8 | Payments/allocations/refunds/gateway events/receipts/reconciliation/operations | Ledger balance and replay tests |
| 9 | Channel settings/messages/workflows/scheduler/outbox/forms | Retry, schedule, webhook, consent and idempotency tests |
| 10 | Reports/import-export jobs/summary tables/GST output tracking/retention | Reconciliation, restore, performance and production-readiness review |

---

## 15. Decisions to finalize before production schema is frozen

1. **Backend and migration tool:** choose the framework and one source of truth for migrations.
2. **Schema organization:** single schema vs logical PostgreSQL schemas.
3. **Identity:** application-managed password/session model vs external identity provider.
4. **Tenant strategy:** tenant-scoped queries with composite keys, RLS as defense in depth, or a rigorously reviewed hybrid.
5. **Custom field storage:** JSONB-first hybrid vs typed field-value table; decide before custom records launch.
6. **Document numbering:** prefix, fiscal-year/reset policy, concurrency behavior, cancelled invoice numbering and jurisdictional requirements.
7. **GST policy:** legal/tax treatment and required document fields; validate against current official requirements and a qualified GST adviser.
8. **Payment scope:** manual payments, gateways, reconciliation provider and whether overpayments/customer credit balance are supported.
9. **Signature scope:** uploaded image, internal acknowledgement, or third-party e-signature service.
10. **Email/WhatsApp providers:** message approval, consent, delivery-status callbacks, rate limits and retention.
11. **Inventory:** whether inventory ledger and multiple locations are part of the first release or a later increment.
12. **Retention/deletion:** financial record retention, privacy requests, audit retention, message retention and file lifecycle.
13. **Scales/performance:** expected tenants, records per tenant, invoice volume, message/workflow volume and reporting concurrency.

Do not freeze table constraints based on unresolved behavior. Create explicit decision records and update migrations through forward-only changes as the decisions are confirmed.

---

## 16. Definition of database done

A phase's database work is complete only when:

- The migration is committed, reviewed and tested from a clean database.
- Upgrade from the previous supported version is tested.
- All required primary keys, foreign keys, unique/check constraints and justified indexes exist.
- Tenant ownership and cross-tenant relationship integrity are tested.
- API operations use bound parameters and validated metadata; no dynamic SQL injection path is introduced.
- Data mutation and audit/outbox writes have appropriate transaction boundaries.
- Financial/status changes preserve an auditable history.
- Backfill and recovery plans exist for any existing data.
- API contract tests and domain integration tests pass.
- Operational notes document lock, index, backup, retention and monitoring implications.

### Recommended implementation order

**Do not attempt a giant all-at-once schema.** Build and release one phase at a time. Begin with Phase 1 identity/tenancy/migrations, then add the next domain when its API and acceptance tests are ready. The product should remain deployable at every milestone, and every financial function should be introduced only with its integrity tests.

---

## Part III — Counter billing and measurement-pricing addendum

## Functional Scope Addendum: Counter Billing, Measurement Pricing, and Invoice Controls

**Basis:** `2026-10-18_AK-Millet-Snacks-Billing_Product-Summary.md` and the supplied `ak-millet-billing.zip` static app.  
**Scope:** Business functionality and data rules only. This addendum deliberately excludes visual styling, layout, navigation, interaction polish, and general usability changes.

### 1. How to incorporate this into the wider platform

Add a configurable **Counter Billing** capability to the larger billing and business-management platform. It should reuse the existing customer, product, tax, invoice, payment, company settings, file storage, reporting and audit services. It must not force every customer into the source app's single-owner account or QR-only payment model.

Support two configurable settlement modes:

- **QR-only/manual settlement:** the invoice includes the configured payment QR and optional UPI ID. The customer pays outside the application; an authorized operator records a paid confirmation. No gateway verification or payment-method selection is implied by this mode.
- **Full payment tracking:** use the platform's Payments module, payment allocations, bank/payment accounts, and any configured gateway integrations.

The source project currently runs as a static app with browser-local storage and demo login. The production target described in its summary is a real login, shared database, server-side totals and numbering, and object storage for images. This fits a Supabase/PostgreSQL implementation.

### 2. Product measurement and pricing engine

#### 2.1 Category and product measurement types

Support three measurement types on product categories and products:

- `WEIGHT`: grams and kilograms.
- `VOLUME`: millilitres and litres.
- `QUANTITY`: pieces, glasses, bottles, cups, boxes, packets, or a custom unit.

The product editor should derive the initial measurement type from its category. A product must retain its own measurement/pricing configuration so a category type change cannot silently reinterpret existing prices. If a category's type changes, keep the products and mark incompatible product pricing profiles as requiring reconfiguration.

Categories also require active/inactive state, whether they are available in counter billing, and an explicit display order. A category can only be deleted when no products depend on it.

#### 2.2 Weight pricing

Support three selling modes:

- `PACK_AND_WEIGHT`: a fixed-price pack and weight-based prices.
- `PACK_ONLY`: only configured fixed packs can be sold.
- `WEIGHT_ONLY`: price from a per-kilogram rate.

For the source app's default pack example, 150 g has its own configured fixed price. That price is not derived from the per-kg rate. Other weights are calculated from the per-kg rate. Keep pack quantity separate from measured amount: two 150 g packs means quantity `2`, measured amount `150 g` per pack, not a single 300 g line.

Provide configurable standard weight presets, product-specific preset weights, and an optional custom-grams entry. The source range is 1 g to 25 kg per line. Make the limits configurable by company/product profile.

#### 2.3 Volume pricing

Each configured size has its own explicit price: for example, 250 ml, 500 ml and 1 L. Do **not** infer the price per ml and calculate other sizes from it. The set of offered sizes and their prices is product-specific; default company presets can seed a new product form, but a price must still be set for each offered size.

#### 2.4 Quantity pricing

A quantity-sold product has a unit label and price per unit. Include common units such as Piece, Glass, Bottle, Cup, Box and Packet, while allowing a custom label.

#### 2.5 Price calculation contract

One server-side pricing service must be the source of truth for both preview and invoice creation:

1. Resolve the selected selling option and unit price.
2. Multiply by the count of that option.
3. Calculate subtotal.
4. Apply the configured bill-level percentage discount.
5. Apply tax to the discounted taxable base when enabled.
6. Apply configured round-off.
7. Persist the final calculation and line-level pricing snapshots.

For the source Counter Billing profile, the default tax is off; when enabled it starts at 5% and is added on top. Round-off is on to the nearest whole rupee, displayed as its own line. The wider platform can retain its richer tax engine and tax-inclusive/exclusive modes; these simpler defaults must be scoped to the counter profile.

The source currently accepts percentage discounts up to 100%, which can produce a zero-value invoice. The source summary recommends fixing known issues and suggests a default 20% discount cap, but this was listed as an open question. Therefore, implement a configurable discount cap and use 20% as a proposed rollout default pending confirmation. Always validate on the server.

### 3. Catalog availability and pricing-change safeguards

Use distinct product sale states:

- `AVAILABLE`: selectable for new bills.
- `UNAVAILABLE`: retained in the catalog but cannot be added to a new bill.
- `ARCHIVED`: hidden from new sales but retained for reports and historical invoices; can be restored.

Never hard-delete a product used on a historical transaction. Preserve the product name, selected size/weight/unit, rate, discount, tax and amount on each invoice line.

Before issuing an invoice, re-check that all selected products remain available and that their price/pricing version is still valid. If a product became unavailable, block issue until that line is removed. If the selected product's pricing changed after it was added, require the bill to be reviewed/repriced before issue; don't silently change the customer's total.

Support bulk operations for changing product availability, archiving, restoring and marking eligible invoices paid. Bulk paid actions must select only invoices that are currently payment-pending and must produce an audit event for each invoice.

### 4. Customer capture and bill state

The Counter Billing profile should allow company-level rules for required customer information. Source defaults are:

- Customer name required, at least two characters.
- Phone required, 10 digits for the source India-specific workflow.
- Address optional and printed when supplied.

Make phone validation country-configurable for the wider platform. Reject clearly invalid values such as all-zero numbers rather than accepting any 10 digits. Normalize phone input on the server and preserve the entered value only where needed for audit.

Persist the open counter bill/draft cart so a page refresh does not erase it. This does not replace server-side invoice persistence. Prevent duplicate invoices on double-click or request retry by using an idempotency key.

### 5. Invoice lifecycle, numbering and QR snapshot

#### 5.1 Counter invoice states

For the simple counter workflow, support `PAYMENT_PENDING`, `PAID`, and `CANCELLED` (map them to the platform's canonical status model as appropriate). Record paid time and cancelled time/reason. A cancellation requires a reason. Do not silently turn a paid invoice back to pending; use an audited correction/reversal flow if the broader platform permits it.

The broader invoice lifecycle may still use Draft, Issued, Sent, Partially Paid, Paid, Overdue and Cancelled. Counter states should map into that canonical state machine rather than create a conflicting second financial ledger.

#### 5.2 QR payment profile

Allow the company to upload, preview, replace and remove its payment QR; store an optional UPI ID. Snapshot the QR file reference, UPI ID, payment mode, company information and relevant bill-to details on each issued invoice. Retain the old file asset as long as an invoice references it. Updating the current company QR must not change previously issued invoice PDFs or re-rendered historical invoices.

When the invoice is pending in QR-only/manual mode, its generated output includes the payment QR, amount due and configured UPI ID. For a paid invoice, show amount paid and paid date and omit the QR. A cancelled invoice retains its historical data, displays its cancellation reason and a cancellation state/watermark in the generated document.

#### 5.3 Numbering and document formats

Support company-scoped invoice prefix and next-number settings using an atomic sequence/counter. The source example is `AKM-0001`; prevent an empty prefix when the configured policy requires one. Do not use `MAX(invoice_number) + 1`. Make PDF/print page size configurable; the source counter uses A5. The broader template service can support A4, A5 and thermal sizes such as 58 mm and 80 mm.

### 6. Counter settings

Add company-scoped counter billing settings for:

- Weight presets and custom-weight limits.
- Default volume presets (as suggestions; each product still needs explicit prices per size).
- Default quantity unit.
- Discount enablement and maximum percentage.
- Counter tax enabled/label/rate, scoped separately from the general tax engine.
- Round-off mode (`NONE` or `NEAREST_INTEGER`).
- Customer name/phone/address requirements and local phone validation.
- Invoice paper size.
- Payment collection mode, payment QR asset and optional UPI ID.
- Invoice number prefix/next number, backed by the central document sequence service.

### 7. Functional dashboard and report metrics

Add these counter-related metrics to the existing dashboard and report engine:

- Invoiced today versus yesterday (do not call this collected revenue).
- Number of bills today.
- Average bill amount.
- Active/available products and unavailable products.
- Sales trend for 7 or 30 days and a custom date range.
- Top products by revenue and by measured amount.
- Product sales quantities expressed correctly as pack counts, kilograms/grams, litres/millilitres or quantity units.
- Category sales split and sales by day.
- Cancelled invoice count and discount value given.
- List of currently unavailable products and eligible one-click status change.

All reports should exclude cancelled invoices from sales totals by default while still reporting cancelled count/value separately. The metric definition and date basis must be shared between dashboard cards and report results.

### 8. Data-model extension

The attached SQL migration extends the existing platform schema with these entities/fields:

- `product_categories.measurement_type`, active/in-billing flags, and display order.
- `product_pricing_profiles` for measurement type, pricing mode, per-kg rate, standard size presets, custom measurement bounds, and quantity unit configuration.
- `product_sales_options` for fixed-price packs and explicitly priced volume sizes. Historical invoices store snapshots rather than relying on the current option row.
- `products.sales_status`, `pricing_version` and `pricing_setup_status` for availability/archive lifecycle and price-review checks. Existing product records begin in `NEEDS_RECONFIGURATION` until a valid measurement/pricing profile is migrated.
- `company_counter_profiles` for counter settings and QR-only/manual settlement configuration.
- `invoice_lines` measurement, selected option, price mode/rate and quantity-unit snapshots.
- `invoices` customer/company/payment-QR/page-size snapshots, paid/cancelled timestamps, cancellation reason and an idempotency key.
- `invoice_status_events` for audited state transitions, including individual and bulk mark-as-paid actions.
- `product_pricing_audit` for changes to configured pricing profiles.

### 9. Acceptance tests from the source project

The following examples are source-derived regression cases. Keep them as automated pricing tests in the platform's Counter Billing profile:

| Test | Expected result |
|---|---:|
| 2 × Ragi Laddu 150 g at ₹95 each + 1 × Varagu Ribbon Pakoda 150 g at ₹100 | ₹290.00 subtotal |
| Thinai Adhirasam at 650/kg, 250 g | ₹162.50 |
| Ragi Laddu at 700/kg, 300 g × 2 | ₹420.00 |
| 10% bill discount on ₹290, no tax, round-off enabled | ₹29.00 discount; ₹261.00 due |
| 12.5% discount on ₹290, no tax, round-off to nearest rupee | ₹36.25 discount; ₹254.00 due after round-off |
| 500 ml drink priced at ₹50 + 2 cookies at ₹15 each | ₹80.00 subtotal; volume price remains the configured size price |
| 5% tax and a bill discount applied together | Tax is calculated from the discounted taxable amount under the Counter Billing profile |

Use exact decimal arithmetic on the server and make the rounding policy explicit. Include tests for zero/negative prices, zero/over-limit weight, duplicate size options, missing volume-size prices, category-type changes, unavailable products in a bill, price changes after cart selection, duplicate invoice submissions, cancellation reason, QR replacement with historical invoices, and bulk mark-paid eligibility.

### 10. Source-specific choices not to impose globally

These are confirmed choices in the source project but should be scoped to an optional counter profile rather than hard-coded across the larger platform:

- Single owner user, no employee screen/report.
- QR-only payment with no payment-method choice or automatic payment check.
- India-specific 10-digit phone validation.
- Default 150 g fixed-price pack with per-kg pricing for other weights.
- A5 counter invoice and nearest-rupee round-off.

The wider platform should keep its planned multi-user roles, payment ledger, broader tax support, custom modules and reusable template engine.


---

## Master cross-phase release gates

A phase is not complete merely because its screens or tables exist. Confirm all of the following before marking a phase done:

1. **Functional behavior:** documented acceptance criteria pass for normal, invalid, boundary, and failure paths.
2. **REST API coverage:** every supported operation has defined request/response schemas, status codes, authorization checks, pagination/filtering conventions where relevant, and API tests.
3. **Data integrity:** migrations are reversible or have a documented forward-fix strategy; constraints and foreign keys prevent invalid states; indexes support expected query paths.
4. **Tenant and permission isolation:** negative tests prove one company cannot read or mutate another company's records, including via search, exports, files, reports, scheduled jobs and related-record lookups.
5. **Consistency and concurrency:** duplicate/retry tests cover numbering, invoice issue, payment allocation, webhook handling, workflow execution and scheduled jobs.
6. **Auditability:** important changes and financial transitions create actor/time/action history, without recording passwords, secrets or unnecessary personal data in logs.
7. **Operational readiness:** logs, metrics, failure alerts, configuration validation, backup and recovery implications are documented.
8. **Documentation:** API docs, schema/migration notes, known limitations, setup instructions and support guidance are updated.

## Important implementation caveats

- **This is a blueprint, not a ready-to-run application.** Implement the design, write migrations and service code, and run tests in development/staging before production use.
- The database plan includes illustrative SQL patterns. Review and adapt them to the chosen PostgreSQL version, framework, hosting platform, load profile and security model.
- The additive `billing_platform_ak_millet_schema_extension.sql` is **not a standalone initial schema**. It assumes its documented base tables and schema already exist. Apply only after checking those prerequisites and testing it against a disposable/staging database.
- GST tax treatment, invoice document requirements, e-invoicing/e-way-bill applicability, signature validity, retention and privacy obligations must be verified for the business's situation and current rules before production. Keep tax policy configurable, preserve calculation snapshots and record provider/portal responses where applicable.
- Payment gateways, WhatsApp, email, cloud storage, e-signature providers and external tax systems require actual credentials, signed webhook verification, provider-specific handling and commercial/legal review. A database table or API placeholder alone does not mean an integration is working.
- Final decisions such as runtime language/framework, migration tooling, multi-tenancy model, e-signature provider, payment providers, GST integration approach, supported countries/currencies and retention policy must be approved before implementation is frozen.

