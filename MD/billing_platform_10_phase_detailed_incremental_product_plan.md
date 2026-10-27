# Billing & Business Management Platform
## Detailed 10-Phase Incremental Product Development Plan

**Document type:** Product and engineering implementation roadmap  
**Scope:** Functional requirements, data model, APIs, dependencies, acceptance criteria, tests, and release gates  
**Out of scope:** Visual styling, visual-design decisions, and pixel-level UX specifications  
**Database:** PostgreSQL as the primary system of record  
**API strategy:** Documented, versioned REST APIs for every supported read, write, and business operation  
**Product approach:** Deliver a working, testable increment at the end of each phase; avoid building all database tables first and postponing end-to-end functionality until the end.

---

# 1. Product objective

Build a multi-company billing and business-management platform that starts with reliable core records and invoices, then expands into configurable modules, document generation, payments, communications, tasks, workflows, GST-related functionality, reporting, and production operations.

The platform should be usable by a small business such as AK Millet Snacks, while its architecture must also support companies with multiple users, roles, permissions, standard modules, custom modules, multiple document templates, different payment methods, and automated business processes.

The AK Millet Snacks counter-billing behavior is a **configurable business profile**, not a set of global restrictions. For example, QR-only/manual settlement, A5 invoices, 150 g pack prices, and India-specific 10-digit phone validation must not prevent another company from using a broader payment ledger, different units, other page sizes, or different country rules.

## Product delivery principle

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

# 2. Product architecture and non-negotiable principles

## 2.1 Recommended logical architecture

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

## 2.2 PostgreSQL rules

- PostgreSQL is the authoritative source for users, companies, modules, records, invoices, tax calculations, payments, tasks, workflows, audit events, and integration status.
- Browser code must never connect directly to PostgreSQL or contain database credentials. All application data access goes through the backend/API.
- Use versioned migrations. Test migrations on a clean database and a staging copy of realistic data before production.
- Use foreign keys, unique constraints, check constraints, appropriate indexes, transactions, connection pooling and explicit locking where concurrent financial operations require it.
- Every tenant-owned business record must have reliable company/tenant scope. Enforce tenant scope in service authorization and test it for every module and API. PostgreSQL Row Level Security may be added as defense in depth if compatible with the selected connection model; it does not replace server authorization.
- Use exact decimal/numeric arithmetic for money and rates. Do not use binary floating-point arithmetic for financial calculations.
- Record UTC timestamps and apply each company's configured timezone when displaying dates or executing schedules.
- Preserve issued invoice, payment, tax, signature, and document snapshots. A later change to a customer, product, tax setting, QR image, or template must not silently rewrite a historical transaction.
- Prefer archive/soft-delete for business records with financial, audit, or relationship history. Use explicit reversal/correction workflows instead of silently altering completed financial actions.

## 2.3 REST API rules for the entire platform

- Use a versioned base path such as `/api/v1`.
- Document all APIs in OpenAPI and keep the documentation aligned with actual implementation.
- Support consistent validation errors, authentication, authorization, pagination, filtering, sorting, search, request IDs, rate limits, and correlation IDs.
- Cover the full supported operation set, not just list/create: retrieve, update, permitted delete/archive/restore, bulk action, export/import, status transitions, calculation/preview, document rendering, communication sending, payment allocation, refunds, scheduling, execution history, retry and webhook receipt where relevant.
- Use idempotency keys for operations that can create duplicate financial effects or external side effects, including invoice issue, payment initiation, webhook processing, public form submission, message dispatch, scheduled run and workflow action.
- Verify authorization at the record and action level. A hidden frontend button is not security.
- Return stable machine-readable errors. Do not leak SQL details, secrets, authentication tokens, provider credentials, or unnecessary personal data.
- Include contract tests for API schemas, integration tests for database behavior, and authorization/tenant-isolation tests for every module.
- Use pagination for lists and bulk job endpoints for large exports/imports; do not return unbounded datasets.

## 2.4 Shared concepts that must remain consistent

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

# 3. Roadmap overview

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

# 4. Phase 1 — Platform Skeleton, PostgreSQL and REST API Foundation

## 4.1 Objective

Build the secure platform base that every later feature will reuse. Replace demo-only authentication and browser-local persistence with a real backend and a shared PostgreSQL database.

## 4.2 Increment delivered

An administrator or invited user can sign in, receive access to an authorized company, call authenticated APIs, and see data loaded from PostgreSQL. A clean environment can be created from version-controlled configuration and migrations.

## 4.3 Functional scope

### Application and environments
- Establish repository structure, backend entry point, domain/service layer, data-access layer, API routing, configuration validation, migrations and automated test setup.
- Separate local development, automated-test, staging and production configuration.
- Set up CI checks for formatting/linting, static analysis where available, unit tests, API tests and migration validation.
- Provide deploy/release versioning, health/readiness endpoints and a documented rollback/recovery procedure for application releases.
- Keep secrets in environment/secret management rather than source control or frontend bundles.

### PostgreSQL foundation
- Define initial schemas and naming conventions for identity, tenant/company, users/memberships, module registry, roles/permissions, audit events and integration/job metadata.
- Set IDs, tenant foreign keys, uniqueness and lookup indexes intentionally.
- Add migration versioning, a seed strategy for required system metadata, migration test fixtures and staging data refresh procedure.
- Configure database connection pooling, transaction boundaries, query timeout policy and backup policy appropriate to the hosting provider.
- Establish money, date, timestamp, phone, country and API-name conventions in code and database.
- Decide data-retention, archive and deletion behavior for account data before production data is accumulated.

### Identity, session and tenant context
- Real sign-in and sign-out; invitation/registration approach; password reset and account recovery; session/token rotation and revocation.
- Store password hashes using a current, industry-standard password hashing method if passwords are managed by the application. Never store plaintext passwords.
- Model company membership and roles separately from global user identity.
- Validate company context on every request and prevent horizontal access to other companies' records.
- Add account activation/deactivation and a path to invalidate all active sessions for a disabled user.

### Common REST API foundation
- Versioned routes, request/response schema conventions, standardized error structure and HTTP status conventions.
- Authentication middleware, authorization hooks, validation layer, request correlation ID, structured error logging and rate limiting baseline.
- List endpoint conventions for pagination, sort keys and filters.
- OpenAPI specification generated or maintained from implemented routes; document authentication and sample errors.
- API contract test harness and an endpoint inventory that tracks implementation, permissions, tests and documentation state.

### Shared platform services
- Audit event service for sign-in/security events, configuration changes and sensitive data updates.
- File-storage interface for future logos, QR assets, invoice PDFs, attachments and signature assets. File metadata belongs in PostgreSQL; file bytes normally live in protected object storage.
- Background-job interface for later scheduled work, without building business workflows yet.
- Health checks for backend, database connectivity and storage connectivity where appropriate.
- Logging and basic metrics for error rate, request latency and database failures.

## 4.4 Initial APIs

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

## 4.5 Candidate core entities

`users`, `companies`, `company_memberships`, `roles`, `permissions`, `role_permissions`, `user_role_assignments`, `sessions` or equivalent session records, `audit_events`, `file_objects`/`stored_files`, `job_runs`, `schema_migrations` managed by the migration tool, and `module_registry`.

These are conceptual entity names, not a final SQL schema. Confirm the schema after the selected authentication and deployment approach is known.

## 4.6 Acceptance criteria
- A user cannot access a company unless membership/authorization permits it.
- A test user cannot read or mutate another company's record by changing IDs, query parameters, URLs or request bodies.
- A clean PostgreSQL database can be constructed from migrations without manual SQL edits.
- Invalid inputs consistently return documented validation errors.
- Secrets and database credentials do not appear in browser bundles, responses or logs.
- API routes, authentication, error handling and tenant isolation have automated tests.
- Existing localStorage-only demo data is not treated as production data. If migrated, it uses an explicit import process with validation and reconciliation.

## 4.7 Test gate
- Migration from empty database; migration failure/recovery rehearsal in staging.
- Authentication success/failure, revoked access, expired session and password recovery.
- Tenant isolation tests on every initial tenant-owned entity and API path.
- API schema/contract tests; malformed request tests; rate-limit tests.
- Concurrent database request test; health-check and backup/restore smoke test.

## 4.8 Not in this phase
- All business modules, invoice calculations, GST logic, payment gateways, email/WhatsApp sending and workflow rule building. Their supporting platform hooks are created now; business behavior comes later.

**Phase 1 release gate:** The platform is secure enough to begin storing shared company data, and the REST/PostgreSQL conventions are approved and enforced.

---

# 5. Phase 2 — Company Settings, Users, Roles and Dashboard v1

## 5.1 Objective

Make the platform administrable by a company owner. Company configuration and access controls must be real persisted data, not hard-coded defaults.

## 5.2 Functional scope

### Company profile and preferences
- Legal name and trading/display name; logo; address and contact data; country, state/region and postal details.
- Default currency, timezone, date and number formats, locale and financial-year settings.
- Company status and lifecycle (active, suspended, archived if supported); separate platform administrator actions from company administrator actions.
- Configurable default document prefixes/numbering policy, to be used by document sequence services in later phases.
- File upload, replacement, validation and removal for company logo or other company assets while preserving files referenced by historic documents.

### Users and access administration
- Invite/add users, assign company membership and roles, activate/deactivate users, remove access and review user activity.
- Define permission actions such as view, create, edit, archive, restore, export, import, administer, approve, issue invoice, cancel invoice, record payment, refund and manage integrations.
- Support roles such as Owner, Administrator, Billing, Accountant, Sales, Operations and Read-only as starting presets; allow the company to change assignments within safe limits.
- Protect critical owner/security actions against accidental lockout. Keep platform support access separate and audited.

### Settings scope and precedence
- Define platform defaults, company-level settings, module-level settings and user-level preferences.
- Explicitly document precedence. A user preference must not override a mandatory security, tax or financial policy.
- Store provider configuration as references to secrets in secure storage; never expose provider passwords, access tokens or private keys in settings APIs.
- Add country/currency/tax profile extension points without forcing every tenant into India-only rules.

### GST profile foundation
- Store seller GST registration status, legal name, GSTIN where applicable, state/place-of-business data and default tax preferences.
- Store the validation status and last validation information where an authoritative verification service is later configured.
- Do not mark GST registration as government-verified merely because its format passed validation.

### Dashboard v1
- Setup checklist: company profile, users, tax configuration and basic module setup status.
- Recent activity feed based on audit/events.
- Initial dashboard widget registry and server-side, permission-aware configuration.
- Tasks-due widget may appear after Phase 3 task endpoints are available; until then, show setup/activity widgets only.
- Dashboard data must be retrieved through APIs and must not be derived solely from incomplete client-side state.

## 5.3 APIs
- `GET/PATCH /api/v1/companies/{companyId}`
- `GET/PATCH /api/v1/companies/{companyId}/settings`
- `GET/POST /api/v1/companies/{companyId}/users` and lifecycle actions such as invite/disable/revoke
- `GET/POST/PATCH /api/v1/roles` and role-assignment routes
- `GET /api/v1/permissions/catalog`
- `GET /api/v1/audit-events`
- `GET/PATCH /api/v1/dashboard/configuration`
- `GET /api/v1/dashboard/setup-status`

## 5.4 Candidate entities

`company_profiles`, `company_settings`, `company_gst_profiles`, `company_memberships`, `roles`, `permissions`, `role_permissions`, `user_role_assignments`, `document_sequences` configuration, `dashboard_widget_preferences` and `audit_events`.

## 5.5 Acceptance criteria
- A company administrator can update company data and user access through REST APIs.
- Two roles receive different results when requesting the same restricted resource/action.
- A disabled user cannot continue to perform new authorized operations using a stale session.
- Settings are scoped to the correct company; changing one company does not alter another.
- GST identity information can be stored and distinguished from authoritative verification status.
- Dashboard values are clearly labeled, permission-aware and backed by persisted source data.

## 5.6 Test gate
Role/action matrix tests; company settings isolation; owner lockout prevention; logo upload access; secrets redaction; audit-event coverage; dashboard permission tests.

**Phase 2 release gate:** A company can configure its profile and users without developer/database intervention.

---

# 6. Phase 3 — System Modules and Task Management

## 6.1 Objective

Deliver the first shared business data set and a reusable record service. The standard modules and tasks become examples for later custom modules.

## 6.2 System modules

### Customers and contacts
- Create, view, edit, search, filter, archive and restore customer records.
- Fields: display/legal name, contact person where applicable, phone, email, billing address, shipping address, customer type, GST registration status/GSTIN if applicable, notes, tags, owner and timestamps.
- Normalize/validate phone and email using country-aware rules. Do not accept clearly invalid values such as all-zero phone numbers as valid merely because they have the expected digit count.
- Duplicate detection should warn or prevent based on company policy; do not silently merge records.

### Vendors/suppliers
- Contact and billing details, tax identifiers where applicable, payment terms, default payment account, notes, active status and ownership.
- Keep vendor-specific financial records linked, not copied without provenance.

### Products and services
- Name, description, image, category, active/sale status, unit, rates, optional SKU/legacy SKU, HSN/SAC, tax category, default sales/purchase behavior and timestamps.
- Product states: `AVAILABLE`, `UNAVAILABLE`, `ARCHIVED` (or equivalent documented enum). Archived or unavailable products must not be newly selected for a sale; past invoices remain intact.
- Category may define a measurement type: `WEIGHT`, `VOLUME` or `QUANTITY`. For categories not configured for counter billing, measurement type may remain unconfigured instead of being inferred automatically.
- Support pricing profile setup status and pricing version so a pricing change can be detected after a product has been placed in a cart.
- Weight selling modes: fixed-size pack and per-weight (`PACK_AND_WEIGHT`), pack only (`PACK_ONLY`), or weight only (`WEIGHT_ONLY`). A fixed 150 g pack price may intentionally differ from a per-kg-derived price.
- Weight pricing uses exact decimal arithmetic. Custom weight should be bounded by company/product configuration; the AK counter profile reference is 1 g to 25 kg per line, with whole-gram entry.
- Volume options (such as 250 ml, 500 ml, 1 L) store a specific price for each available size. Do not infer price by multiplying a per-ml rate unless another product explicitly uses that pricing model.
- Quantity products use a configurable label and unit rate (piece, glass, bottle, cup, box, packet or a custom unit).
- Changing a category's measurement type must not reinterpret the existing product price. Products that need review should be marked `NEEDS_RECONFIGURATION` until a valid pricing setup is saved.

### Categories, units, taxes and accounts
- Categories have active/in-billing flags, display order and safe delete rules. Do not delete a category containing products unless those products are reassigned or the policy explicitly allows safe migration.
- Shared units and tax definitions with company-scoped behavior, effective dates if required and an auditable change history.
- Bank/payment account definitions needed for later allocation and reconciliation; creating an account is not the same as recording a payment.

## 6.3 Tasks and activities
- Task CRUD and lifecycle: open, in progress, completed, cancelled; priority; title/subject; description; creator; owner/assignee; start/due/reminder dates; completion date; comments/notes; attachments; optional related module/record; recurrence deferred to Phase 9 unless a simple local recurrence is deliberately included.
- Assign a task to a permitted company user. Validate that assignee and related record belong to an accessible company.
- Add an activity timeline and record notes/attachments where applicable. Keep audit events separate from user-authored comments.
- Task create/update/complete/assign actions must be available via REST APIs and permission checked.
- Manual reminder delivery can use a basic in-app notification if available; full email/WhatsApp delivery and workflow-based task creation are Phase 9.

## 6.4 Common record operations
- List/get/create/update/archive/restore, search, filters, sorting, pagination, export permissions and audit history.
- Bulk actions only for explicitly supported operations, with per-row result/errors; do not make a partially successful bulk operation look fully successful.
- Protect records referenced by invoices/payments/audit history from destructive deletion.
- Make API field names stable and independent of user-facing labels.

## 6.5 APIs
- `/api/v1/customers`, `/api/v1/vendors`, `/api/v1/products`, `/api/v1/product-categories`, `/api/v1/tax-rates`, `/api/v1/payment-accounts`, `/api/v1/tasks`, `/api/v1/activities`, `/api/v1/notes`, and `/api/v1/files`.
- Include standard GET/list, POST/create, GET/id, PATCH/id, and permitted archive/restore endpoints; add explicit business-action endpoints for task completion/reassignment and product availability/archival.
- Add bulk API operations for product availability/archive/restore and other validated operations, with audit event per changed row.

## 6.6 Candidate entities

`customers`, `vendors`, `products`, `product_categories`, `product_pricing_profiles`, `product_sales_options`, `tax_rates`/`tax_profiles`, `units_of_measure`, `company_payment_accounts`, `tasks`, `task_comments`, `activities`, `notes`, `attachments`/`stored_files`, `product_pricing_audit`, and `audit_events`.

## 6.7 Acceptance criteria
- Company users can maintain customer, vendor, product, category and task records through APIs.
- A user cannot assign a task to a user or attach it to a record outside their company/permission scope.
- Product availability and archive rules protect historical invoice use.
- Weight, volume and quantity options are stored without ambiguous pricing assumptions.
- Search/filter/list endpoints are paginated and tested.
- Bulk operations return a success/failure result per affected record and audit each mutation.

## 6.8 Test gate
CRUD/API contract; tenant isolation; role matrix; phone/email validation; category delete constraints; pricing setup; measurement-type changes; unavailable/archived product behavior; task assignment; safe restore; bulk partial failure.

**Phase 3 release gate:** Staff can maintain core business records and create/assign tasks manually.

---

# 7. Phase 4 — Module Builder v1

## 7.1 Objective

Let authorized administrators define custom modules and fields through metadata, without custom database changes or code deployment for every new module.

## 7.2 Module definition
- Create, edit, deactivate, rename and version custom module definitions.
- Stable internal/API name separate from display label; enforce naming rules, reserved words and uniqueness per company.
- Configure singular/plural labels, description, icon identifier if needed, ownership behavior, search fields, default sort, module permissions and archive behavior.
- Define whether records use an owner, auto-number, created/updated timestamps, comments/attachments and activity timeline.
- Module deletion must be a controlled lifecycle: prevent deletion where records or historical dependencies exist; prefer deactivate/archive and an explicit data-export/retention procedure.

## 7.3 Field builder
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

## 7.4 Metadata and schema strategy
- Choose and document a safe storage design for custom records: a generic record/field-value model, JSONB-backed model, or controlled hybrid. Evaluate queryability, validation, reporting, indexing and migration costs before final selection.
- Do not dynamically concatenate untrusted identifiers into SQL. Any metadata-driven query must use validated identifiers and parameterized values.
- Version module/field metadata; define safe behavior when a field is renamed, type changed or retired.
- Field type changes must run a compatibility validation/migration, preview affected rows and report rejected conversions. Never silently convert incompatible values to null.
- Reserve internal namespaces for system fields and prevent custom fields from overriding authorization or financial fields.

## 7.5 APIs
- Create/list/get/update/deactivate module definitions.
- Create/list/get/update/deprecate field definitions.
- `GET /api/v1/modules/{moduleApiName}/metadata` for allowed field metadata.
- `GET /api/v1/modules/{moduleApiName}/fields` and field-validation/compatibility preview endpoints.
- API-name discovery/validation and metadata version endpoints.

## 7.6 Candidate entities

`custom_modules`, `custom_fields`, `custom_module_versions`, `custom_field_versions`, `field_options`, `metadata_migrations`, `module_permissions` and audit records.

## 7.7 Acceptance criteria
- An authorized administrator can create a custom module and add supported fields using APIs.
- Module and field API names remain stable even if display labels change.
- Required/default/range/unique validations are server-side and covered by tests.
- An invalid field-type migration is rejected or requires a documented data repair plan.
- Deactivating a module does not erase its records or break historical links.
- Unsafe field names, SQL injection input and arbitrary executable formulas are rejected.

## 7.8 Test gate
Metadata permission tests; field validation tests; name collision/reserved-name tests; type-change simulation; concurrent metadata update tests; injection tests; data export/readback after deactivation.

**Phase 4 release gate:** Custom module and field definitions can be safely created and versioned. Full custom-record CRUD follows in Phase 5.

---

# 8. Phase 5 — Custom Records, Relationships and Shared Operations

## 8.1 Objective

Turn metadata from Phase 4 into functioning business modules that behave consistently with system modules.

## 8.2 Custom record operations
- Create, retrieve, update, search, filter, sort, paginate, archive and restore custom records using a generic record API.
- Validate submitted values against the current metadata version, permission rules and field types.
- Apply unique-value checking safely, including concurrency protection.
- Support owner, created/updated metadata and audit history. System-maintained fields must not be writable by ordinary callers.
- Apply field-level read/write policies in API responses and updates. Removing a restricted field from the frontend does not protect it from a direct API call.
- Support bulk create/update/import through asynchronous jobs when records are numerous; return a job status and row-level errors.

## 8.3 Relationships and lookups
- Lookup fields from custom to system modules and between custom modules where approved.
- Define relationship cardinality and deletion behavior: restrict, detach or cascade only where safe and explicit. No cascade may erase financial/audit records unexpectedly.
- Validate target record existence and tenant/permission visibility.
- Provide related-record APIs and relationship filters for search/report/template work.
- Prevent recursive relationship expansion from creating unbounded responses.

## 8.4 Shared capabilities
- Saved filter/view definitions if in scope, record comments/notes/attachments and related-record sections.
- Safe record import/export with dry-run, validation, duplicate report and row-level failure results.
- Optional custom fields on standard modules through the same metadata and validation mechanism, without duplicating custom field logic.
- Search/index strategy for common fields; add indexes based on measured query patterns rather than indexing every arbitrary field.

## 8.5 APIs
- `GET/POST /api/v1/modules/{moduleApiName}/records`
- `GET/PATCH /api/v1/modules/{moduleApiName}/records/{recordId}`
- `POST /api/v1/modules/{moduleApiName}/records/{recordId}/archive`
- `POST /api/v1/modules/{moduleApiName}/records/{recordId}/restore`
- `GET /api/v1/modules/{moduleApiName}/records/{recordId}/related/{relationshipApiName}`
- `POST /api/v1/modules/{moduleApiName}/import-jobs`
- `GET /api/v1/import-jobs/{jobId}` and permission-controlled export-job routes.

## 8.6 Acceptance criteria
- New custom module records can be created/edited/read through the same documented generic API and authorized by module/record/field rules.
- Lookups cannot cross tenant boundaries or reveal inaccessible record details.
- Module/field version changes do not make historical values unreadable.
- Import/export jobs are observable and report every invalid row.
- Record links remain intact when related modules/records are archived.

## 8.7 Test gate
Generic CRUD matrix across field types; lookup visibility; relationship delete behavior; record-level/field-level permissions; pagination and filtering; large imports; duplicate race conditions; archive/restore and metadata-version compatibility.

**Phase 5 release gate:** Customers can create and operate their own custom business modules without a code deployment per module.

---

# 9. Phase 6 — Template Builder, PDF Engine, File Management and Signatures

## 9.1 Objective

Deliver one reusable document-generation engine that can produce invoice and non-invoice documents from any permitted system or custom module.

## 9.2 Template management
- Create, edit, duplicate, version, test, activate, deactivate and archive templates.
- Associate a template with a module, document purpose, output format, locale and applicable page size.
- Define static content, headings, tables, repeating line-item/related-record rows, totals blocks, terms, company profile, recipient data, images, QR assets, page numbering and signature areas.
- Support PDF page sizes such as A4 and A5 and thermal receipt sizes such as 58 mm/80 mm where the rendering engine supports them.
- Separate reusable templates from issued document files. Keep the selected template version with each generated/issued document.

## 9.3 Merge fields and safe rendering
- In the editor, typing `#` can show allowed merge fields grouped by current module, related/global modules, company, current user and line-item context.
- Use a consistent token format such as `${Module_api_name.field_api_name}`. Examples: `${invoices.invoice_number}`, `${customers.customer_name}`, `${company.brand_name}`, `${current_user.display_name}`, `${invoice_lines.quantity}`.
- Resolve tokens from a server allowlist generated from module metadata and record permissions. Reject unknown or unauthorized fields.
- Provide render-time HTML/text escaping and safe URL/file access. Do not evaluate arbitrary JavaScript, SQL, shell commands or arbitrary executable template expressions.
- Store the template version, allowed token list and generation context needed for audit/reproduction. Respect field-level permission rules during generation.

## 9.4 PDF and document file behavior
- Preview a document before issuing or sending it where the business process permits.
- Generate PDF server-side so previews/downloads are consistent across devices.
- Store document metadata in PostgreSQL and document bytes in protected object storage.
- Provide authorized view/download links, expiration or controlled access for externally shared documents, and audit document downloads where appropriate.
- Support regeneration policies: a draft may be rendered again; an issued document must be reproducible from its stored snapshot and should not change when live source fields or templates change.
- Use asynchronous jobs for large or batch document generation.

## 9.5 Signature capabilities
Distinguish three different concepts:
1. **Signature image:** an uploaded/drawn signature image used on permitted documents.
2. **Internal sign-off/evidence:** user, timestamp, document hash/version, consent or approval context and audit trail.
3. **Electronic-signature provider integration:** a separate provider workflow for identity verification, signing requests, signer sequence, status callbacks and completed signed documents.

A pasted/uploaded signature image must not be represented as a legally verified e-signature. E-signature legal effect depends on the service, jurisdiction and transaction; validate the selected provider and use case before claiming compliance.

## 9.6 APIs
- Template CRUD/version/activate/duplicate APIs.
- `GET /api/v1/modules/{moduleApiName}/merge-fields`
- `POST /api/v1/templates/{templateId}/preview`
- `POST /api/v1/documents/render-jobs`
- `GET /api/v1/documents/{documentId}` and authorized download endpoint.
- Signature asset, signature-event, sign-off and e-sign request/status endpoints as applicable.

## 9.7 Candidate entities

`document_templates`, `document_template_versions`, `document_generation_jobs`, `generated_documents`, `document_snapshots`, `signature_assets`, `document_signoffs`, `signature_events`, and later `esign_requests` / `esign_provider_events`.

## 9.8 Acceptance criteria
- A template can be used for both a system module and an authorized custom module.
- Unknown or unauthorized merge fields fail closed; no arbitrary code is executed.
- Generated PDFs reproduce the intended data snapshot, and source/template edits do not rewrite issued documents.
- Signature image, internal approval and external e-signature statuses are clearly distinguished.
- File access is authorized and tenant scoped.

## 9.9 Test gate
Merge-field availability/permission; escaping/injection; page sizes; repeating row totals; long text/pagination; template version immutability; file access; signature evidence; e-sign provider webhook authenticity where connected.

**Phase 6 release gate:** Reusable templates and a controlled PDF/document engine are ready for invoices and other documents.

---

# 10. Phase 7 — Sales, Invoices, GST and Counter Billing

## 10.1 Objective

Deliver the first complete customer-facing billing flow with server-side financial calculations, controlled invoice lifecycle, configurable GST handling and the AK Millet Snacks counter-billing options.

## 10.2 Sales documents and states
- Quotations/estimates with draft, sent, accepted, rejected, expired and converted states as needed.
- Sales orders where enabled, with a documented relationship to quotation and invoice records.
- Invoices with draft, issued, sent, partially paid, paid, overdue and cancelled states; don't permit arbitrary status editing.
- Cancellation requires a reason and permitted role; a paid invoice is not silently returned to pending. Use credit note/refund/reversal correction flows as appropriate.
- Issue/number allocation must be company scoped, transactional and safe under concurrent invoice creation. Do not use `MAX(invoice_number) + 1`.
- Define document numbering prefix, padding, sequence scope and optional financial-year reset policy. The AK example `AKM-0001` is a company configuration, not a universal constant.

## 10.3 Invoice composition
- Customer details and optional shipping/billing addresses; related sales order/quotation if present.
- Product/service line items with description and item snapshots, unit/size/weight, quantity, unit rate, line discount, tax code, taxable value, tax components and line total.
- Overall percentage/fixed discount if configured, additional charges, additional discount, terms, notes, attachments, payment instructions and signature sections.
- Item-level and invoice-level calculations must follow a centrally defined and tested order. Display each material adjustment as a separate line.
- Allow draft price edits based on permission; freeze relevant values when issued.
- Generate PDF using the Phase 6 template engine and retain the issued data/template snapshot.

## 10.4 GST-capable calculation and document fields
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

## 10.5 Counter Billing and pricing profiles
- Product sale types: weight (`g`/`kg`), volume (`ml`/`L`) and quantity (piece, glass, bottle, cup, box, packet or custom unit).
- Weight modes: pack plus weight, pack only, weight only. A fixed pack price (such as a 150 g pack) may intentionally differ from the per-kg rate.
- Volume price options have explicit price per size; do not assume linear price per ml.
- Quantity price is configured per item/unit.
- Configurable product/weight presets and custom-weight boundaries; source reference uses whole grams between 1 g and 25 kg per line.
- Customer validation rules are company scoped. AK counter profile default: name required (at least two characters), phone required with India-specific 10-digit validation, address optional. Broader platform phone validation should be country-aware and reject obvious invalid patterns.
- Cart draft may persist on refresh, but invoice creation must be server-side and idempotent.
- Before issue, recheck product sale status and pricing version. If product becomes unavailable, block issue until the line is resolved. If pricing changes after the item enters a cart, require review instead of silently altering the bill.
- Counter profile may configure payment QR/UPI display, tax-on/off default, discount cap, round-off policy and page size. Do not impose QR-only behavior on companies that use payment methods in Phase 8.

## 10.6 Invoice snapshots and immutability
At issue time, preserve the data needed to reproduce the issued document, including:
- Seller/company identity and relevant tax registration snapshot.
- Customer identity/address/tax identifier snapshot.
- Line description, selected option/size/measurement, rate, quantity, discount, tax classification and tax rate/components.
- Currency, totals, rounding policy/result, numbering, issue date/time and template version.
- Relevant QR/UPI/payment instruction reference, document page size and signature/evidence reference.
- Any applicable place-of-supply/reverse-charge data and external registration/reference once available.

Do not rely on current product/customer/company/template values to reconstruct a previously issued invoice.

## 10.7 APIs
- Quotations: list/get/create/update/send/accept/reject/convert.
- Orders: list/get/create/update/confirm/cancel when enabled.
- Invoices: list/get/create/update-draft/calculate/validate/issue/send/cancel and PDF/document endpoints.
- Tax calculation/validation endpoint that returns line-level taxable base, components and rounding explanation.
- Credit/debit-note create/get/issue endpoints linked to the original invoice.
- Bulk invoice actions only for safe explicitly supported actions; bulk mark-paid is implemented with the Phase 8 payment/state rules, not as an unaudited arbitrary status change.

## 10.8 Acceptance criteria
- Invoice totals are calculated on the server; a client cannot submit a lower grand total and have it accepted.
- Numbering is unique and reliable under concurrent requests.
- GST component totals reconcile with taxable values and grand total for supported scenarios.
- Issued documents preserve historical snapshots and PDF rendering is repeatable.
- Credit/debit notes and cancellations retain links and history.
- Counter price safeguards and measurement modes are enforced server-side.

## 10.9 Source-derived regression cases
- 2 × Ragi Laddu 150 g at ₹95 each plus 1 × Varagu Ribbon Pakoda 150 g at ₹100 = ₹290 subtotal.
- Thinai Adhirasam at ₹650/kg, 250 g = ₹162.50 before any invoice-level adjustment.
- Ragi Laddu at ₹700/kg, 300 g × 2 = ₹420.
- 10% discount on ₹290, no tax and nearest-rupee round-off = ₹261 due.
- 12.5% discount on ₹290, no tax and nearest-rupee rounding = ₹254 due after rounding ₹253.75.
- A 500 ml drink priced at ₹50 plus two cookies at ₹15 = ₹80 subtotal; the volume size uses its explicit configured price.
- With the counter profile, 5% tax after discount is calculated on the intended discounted taxable base, subject to the company's configured tax rules.

## 10.10 Test gate
Tax-inclusive/exclusive calculations; intra-/inter-state examples; multiple rates; exempt/nil-rated handling; rounding; discounts and charges; GST snapshots; invoice number concurrency; issue idempotency; price version changes; unavailable product; PDF reproduction; credit/debit note and cancellation state transitions.

**Phase 7 release gate:** A real customer invoice can be created, issued, rendered and audited with supported GST/tax calculations.

---

# 11. Phase 8 — Payment Ledger, Payment Methods and Business Operations

## 11.1 Objective

Represent collections and payments as first-class records with reconciliation rather than setting only `invoice.is_paid = true`.

## 11.2 Payment methods and configuration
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

## 11.3 Payment ledger and allocations
- Payment entry: amount, currency, method, received/initiation time, reference/transaction ID, receiving account, payer, related invoice(s), status, entered-by user, notes and source/provider metadata.
- Support partial payment, multiple payment methods for one invoice, one payment allocated to several invoices, advance/on-account balances and overpayment policy.
- Track pending, initiated, succeeded/received, failed, reversed and refunded states according to method/provider. Avoid conflating a payment's provider state with an invoice's balance status.
- Compute invoice paid amount and balance due from allocations and allowed adjustments; guard against over-allocation with transaction-level checks.
- Issue customer payment receipts using Phase 6 templates.
- Bulk mark-paid is permitted only for eligible invoices and must create a payment record or an auditable manual settlement event according to the configured collection mode. Each invoice receives an audit/state event.
- Keep raw card data and CVV out of the platform; rely on a compliant payment provider's tokenized/hosted checkout flow.

## 11.4 Refunds, reversals and credit notes
- Record refund/reversal as its own linked event/transaction; do not delete the original payment or silently set an issued invoice back to unpaid.
- Link refunds to the original payment and invoice(s), capture reason, amount, date, approval where required and provider reference.
- Apply credit notes through explicit allocation/correction paths.
- Reconciliation status should highlight amount mismatches, duplicate references and payments with no invoice allocation.

## 11.5 Payment gateway integration
- Provider adapter interface for create/initiate payment, retrieve status, accept signed webhooks, handle timeout/retry and reconcile final results.
- Verify webhook signatures or provider authenticity mechanism, use idempotency, and prevent duplicate payment records on repeated callbacks.
- Never consider the frontend return page alone proof of payment.
- Keep provider credentials in secure storage and provider sandbox/test environments separate from production.

## 11.6 Purchases, expenses and inventory foundations
- Expense records with categories, amount, tax fields where relevant, payment/account, receipt attachment, date, vendor and audit history.
- Purchase/vendor bills and vendor payment records where needed for business operations.
- Inventory foundations: stock movement ledger, opening stock, purchase receipt, sales issue, adjustment, returns and low-stock thresholds. Do not merely decrement a product's number without a traceable movement.
- Scope accounting complexity carefully. This phase is not automatically a full general ledger/accounting system unless explicitly added to the product requirements.

## 11.7 APIs
- Payment-method and payment-account settings APIs.
- `POST /api/v1/payments`, `GET /api/v1/payments`, `GET /api/v1/payments/{id}` and permitted update/void/correct endpoints.
- Allocation create/remove endpoints; receipt generation; refund/reversal endpoints; gateway initiation and status endpoints.
- Provider webhook endpoints with signature verification.
- Expenses, vendor bills, vendor payments and stock movement endpoints.
- Reconciliation/reporting endpoints for payment status and allocations.

## 11.8 Candidate entities

`payment_methods`, `payment_providers`, `payments`, `payment_allocations`, `payment_events`, `refunds`/`payment_reversals`, `payment_provider_events`, `expenses`, `expense_categories`, `vendor_bills`, `vendor_payments`, `stock_movements` and relevant account tables.

## 11.9 Acceptance criteria
- Partial and split payments update invoice balance correctly.
- A single payment can be allocated across invoices only within allowed amount rules.
- Repeated payment API calls/webhooks with the same idempotency key do not create duplicate financial effects.
- Refunds/reversals preserve the original payment and audit trail.
- Manual receipt recording and provider-confirmed payments are distinguishable.
- No raw card details are stored.
- Stock changes are traceable through movement history if inventory is enabled.

## 11.10 Test gate
Partial/split/advance payments; allocation limits; concurrent allocation; duplicate gateway callback; signature verification; failed/timeout payment; refund/reversal; credit-note allocation; invoice balance reconciliation; permission/approval rules.

**Phase 8 release gate:** Users can record and reconcile supported payments and produce receipts with a clear audit history.

---

# 12. Phase 9 — Communications, Advanced Tasks, Event and Scheduled Workflows

## 12.1 Objective

Automate business processes across system and custom modules, with reliable email/WhatsApp communication, manual and workflow-generated tasks, scheduled triggers and visible execution history.

## 12.2 Communications channel framework
Create provider adapters behind a shared message service. Business rules should request a channel/action without depending directly on a provider-specific API.

### Email
- Configure provider/SMTP, sender identity and verified-from requirements.
- Support recipients, CC/BCC where permitted, subject, text/HTML body, attachments and template merge fields.
- Track queued, sent/accepted by provider, delivered where confirmed, bounced, failed and retried statuses as available.
- Suppress duplicate sends on retries; capture provider message ID and safe failure reason.

### WhatsApp
- Integrate through an approved/selected WhatsApp Business provider/API.
- Store phone consent/opt-in evidence and relevant communication preferences.
- Support approved templates and variable mapping where required by provider policy; validate recipient number and allowed message types.
- Track submitted/accepted/delivered/read/failed statuses only to the extent the provider supports them.
- Receive callbacks/webhooks with authenticity verification, de-duplication and processing history.
- Do not assume an ordinary personal WhatsApp account can be automated as a production business channel.

### Extensible channels
- In-app notifications as a foundation; SMS/push or other channels may be added through the same adapter contract if required.
- Central communication preferences, unsubscribe/opt-out handling, quiet-hour policies if desired, delivery logs and permission-controlled history.

### Templates and common message use cases
- Send invoice, quotation, order confirmation, payment receipt, payment reminder, overdue reminder, task notification and arbitrary supported module templates.
- Reuse the Phase 6 merge-field/permission service; do not create a separate unsafe merge engine for messages.
- Validate that a recipient and source record are within the caller's permissions before dispatch.
- For large message batches, use a background job and report row-level outcome rather than blocking the request.

## 12.3 Workflow builder concepts

### Triggers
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

### Conditions
- Field comparison operators based on field type.
- All/any condition groups.
- Conditions over approved related fields where permissions and query cost permit.
- Trigger mode such as “whenever the criteria match” and “only when the value transitions from false to true”.
- Guard against recursive updates, repeated execution and conditions that can never be evaluated.

### Actions
- Create a task and assign an owner/assignee.
- Update allowed fields on an allowed record.
- Create a related record in an authorized system/custom module.
- Send email or WhatsApp via configured providers.
- Generate a document or attach an authorized document reference.
- Create an in-app notification/reminder.
- Initiate a permitted payment link or other approved connector action only where business/security policies allow.
- Call a configured outbound webhook through a restricted adapter, with signing, timeout and retry policy.

### Scheduled workflows
- One-time and recurring schedules with company timezone and daylight-saving behavior where relevant.
- Date-relative actions, for example create a follow-up task three days before invoice due date or send a reminder after an overdue threshold.
- Next-run preview, enable/pause/resume, missed-run policy, maximum concurrency, deduplication and safe behavior after schedule edits.
- Use a persisted scheduler/job queue. Do not rely on a browser tab, frontend timer or in-memory process timer to run important tasks.
- Execution logs include workflow/version, trigger, source record, action outcome, timestamps, retry count, correlation ID and safe error detail.
- Support restricted manual retry/replay and an execution history view; replay must be idempotent and audited.

## 12.4 Task creation and reminders
- Manual tasks are already available from Phase 3.
- Phase 9 adds task creation by workflow, recurring task generation if required, task due-date reminders, email/WhatsApp/in-app notifications and assignment rules.
- A workflow-created task has a deterministic deduplication key so a retried workflow does not create duplicate tasks.
- Support overdue task schedules, reassignment, completion transitions and links to the triggering record.

## 12.5 Public forms and integration points
- Form builder for an allowed target module/record creation flow, with only explicitly exposed fields.
- Public form submissions validate server-side, have rate limits/spam protection, safe file uploads, duplicate submission protection and a clear consent/privacy notice where relevant.
- A configured form can create a customer/order or another permitted record; validate customer identity and relationships, and do not let public submissions set protected internal fields such as paid status or approval state.
- Integration adapters for Google Drive file export where configured, payment providers, and an authorized GST e-invoice/e-way-bill provider if the customer is eligible and has provider credentials.
- Webhook subscriptions define allowed event types, secret/signature, retry policy, delivery history and disablement on repeated failure if required.

## 12.6 Workflow security and governance
- Version workflows; publishing a changed definition creates a new version. Past execution history must refer to the version used at runtime.
- Validate permissions for the workflow owner and service identity. A workflow must not gain broader access by being authored by a user without those permissions.
- Restrict available actions/modules/fields based on company policy and role.
- Prevent arbitrary code execution. Workflow formulas, if introduced, must be a safe allowlisted expression language.
- Use rate limits and cost limits for loops, large searches and nested trigger chains.
- Separate workflow author permissions from permission to configure provider credentials or initiate sensitive financial actions.

## 12.7 APIs
- Provider settings/test endpoints; send-message endpoint; message history and delivery status; webhook event receipt.
- Workflow CRUD, version, validate, dry-run/test, enable/pause/disable, execution history, retry and replay endpoints.
- Scheduled workflow management, next-run preview, run history and failed-job queue APIs.
- Task reminder/recurrence settings and workflow-generated task actions.
- Public form schema/public submission endpoints with restricted security model.
- Outbound webhook subscription/delivery history APIs.

## 12.8 Candidate entities

`communication_channels`, `communication_provider_configs`, secret references, `message_templates`, `message_dispatches`, `message_events`, `communication_preferences`, `contact_consents`, `workflow_definitions`, `workflow_versions`, `workflow_triggers`, `workflow_conditions`, `workflow_actions`, `workflow_executions`, `workflow_action_runs`, `scheduled_jobs`, `webhook_subscriptions`, `webhook_deliveries`, `public_forms` and `form_submissions`.

## 12.9 Acceptance criteria
- A user can trigger a tested email and WhatsApp template send using configured test/production providers.
- Messages are auditable and delivery/failure status is visible without exposing credentials.
- A record-event workflow can create a task or update an allowed field exactly once for a given event/idempotency key.
- A scheduled workflow executes without an active browser session and respects company timezone and configured recurrence.
- Retries do not create duplicate tasks, invoices, or messages when the target provider supports safe idempotency/deduplication.
- Unauthorized users cannot publish workflows that exceed their access or retrieve other users' execution details.
- External webhook authenticity and duplicate event handling are tested.

## 12.10 Test gate
Email/WhatsApp provider sandbox tests; callback authentication; provider downtime/retry; opt-out; scheduled timezone and missed-run behavior; duplicate trigger prevention; recursive-update prevention; workflow versioning; task deduplication; public-form abuse/security; webhook retry/idempotency.

**Phase 9 release gate:** One event-driven workflow and one scheduled workflow operate reliably end to end, with safe email/WhatsApp delivery and traceable execution history.

---

# 13. Phase 10 — Reporting, GST Outputs, Full Dashboard and Production Rollout

## 13.1 Objective

Provide reconciled business visibility and prepare the platform for production operation, maintenance, recovery and controlled integration release.

## 13.2 Dashboard and reports

### Core dashboard KPIs
- Invoiced today versus yesterday (label as invoiced value, not collected revenue).
- Number of invoices/bills today; average invoice value.
- Collections received today, outstanding receivables and overdue invoice balances.
- Expenses/purchases where those modules are enabled.
- Tasks due/overdue, workflow failures and message-delivery failures.
- Product availability and low-stock indicators when counter/inventory features are enabled.

### Sales and counter reports
- Sales by day/date range, product, category and customer.
- Top products by revenue and measured amount.
- Count and measured quantity expressed with appropriate units: pack count plus g/kg, volume plus ml/L, or configured quantity units.
- Discounts, additional charges, cancelled invoices/count/value and average bill.
- Exclude cancelled invoices from sales totals by default and report them separately; use consistent definitions across dashboard and exports.

### Collection/finance reports
- Payments received by date/method/account/provider.
- Invoice aging and outstanding balances.
- Partial payments, advances/unallocated cash, refunds, reversals and discrepancies.
- Expenses, vendor bills/payments and stock movement reports where enabled.
- Separate invoice value from collected cash. Reconcile report totals against source records and allocation entries.

### GST-related reports and output readiness
- Sales register and tax summary, separated by configured tax components.
- HSN/SAC summary and credit/debit note reporting when applicable.
- Reconciliation exports needed for the selected filing process and exception report for missing/invalid tax fields.
- Keep the report format tied to a reviewed specification and applicable filing workflow. Do not label an export as an official return filing or submission unless an actual, tested integration and acceptance response exist.
- Prepare provider integration fields/status history for e-invoice/e-way-bill only if the company/transaction is in scope and current eligibility/provider setup is validated. Store external reference numbers and responses with protected sensitive values and audit history.

### Custom reports
- Use a permission-aware report definition service for supported system/custom fields.
- Include filters, grouping, aggregate definitions, date ranges and scheduled export where enabled.
- Avoid arbitrary SQL authored by end users. Apply query cost/time limits and field-level permission checks.
- Large exports run asynchronously with an expiration-controlled download file and audit log.

## 13.3 Data migration and import/export
- Import customers, products, categories and other permitted records with a preview/dry-run, column mapping, validation, duplicate policy and row-level result file.
- Migrate the AK static/localStorage data only through a dedicated extraction/import procedure. Do not treat browser storage on one machine as a centralized authoritative database.
- Reconcile source/target counts, invoice totals, product pricing, payment status and historical invoice snapshots before cutover.
- Support exports by permission and apply sensitive data restrictions to files/downloads.
- Maintain migration logs and a rollback/cutover plan; financial records require extra reconciliation and sign-off.

## 13.4 Production operations
- PostgreSQL backups and a tested restore procedure; configure point-in-time recovery if supported by the chosen managed database/provider and needed by business requirements.
- Monitoring and alerts for API error rate/latency, database connection saturation, job queue depth, failed schedules, provider outage, message failure and webhook backlog.
- Structured logs and trace/correlation IDs; redact secrets, authentication tokens and unnecessary personal information.
- Staging environment with production-like data shape and provider test credentials.
- Security assessment covering tenant isolation, role/field permissions, API enumeration, file access, import/export, public forms, webhook authentication and sensitive financial actions.
- Load/concurrency tests for invoice numbering, invoice issue, payment allocation, inventory movements, scheduled jobs and report queries.
- Runbooks for provider outages, failed migrations, rollback, restore, duplicate messages/payments and suspected data leakage.
- Define incident process, support responsibilities, data retention, user offboarding and API deprecation/version policy.

## 13.5 APIs
- Dashboard aggregate endpoints; standard/custom report definition and run/export APIs.
- GST report/exception endpoints and export jobs.
- Import preview/start/status/results/cancel where safe; export-job start/status/download endpoints.
- Operations/health endpoints protected as appropriate; background job queue status and audit access limited to administrators.
- Provider reconciliation endpoints where the selected integration supports them.

## 13.6 Acceptance criteria
- Dashboard and reports reconcile to invoices, payment allocations, refunds, credit notes and expenses for the same date/tenant filters.
- Invoiced amount and collection amount are not conflated.
- Cancelled records are excluded/included consistently according to documented report definitions.
- Import can be dry-run and reports errors without partially corrupting the production dataset.
- A backup can be restored and validated in a separate environment within the business-approved recovery target.
- Security, concurrency, tax calculation, payment reconciliation and critical end-to-end tests pass.
- Release and rollback procedures are documented and rehearsed in staging.

## 13.7 Test gate
Financial report reconciliation; GST output fixture tests; data-import dry run/rollback; large exports; load/concurrency test; tenant/role security review; backup restore; migration rehearsal; failover/retry for external adapters; end-to-end sales-to-payment-to-report reconciliation.

**Phase 10 release gate:** The platform can be deployed, monitored, recovered and operated with reconciled reporting and agreed production controls.

---

# 14. API coverage checklist — all operations, all modules

Maintain a live API coverage matrix in the repository with one row for each module/operation. Every applicable row must include route, method, role/permission, validation schema, response/errors, audit behavior, idempotency requirement, OpenAPI reference and test coverage.

## 14.1 Standard record operations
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

## 14.2 Business action operations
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

## 14.3 Completion rule
A feature is not done until its API and underlying behavior are implemented. A frontend-only action, hard-coded success response, localStorage-only write, or untested API stub does not meet the definition of done.

---

# 15. Data model planning inventory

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

# 16. Incremental release discipline

## 16.1 Phase delivery sequence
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

## 16.2 Definition of Ready
A work item is ready when:
- The problem and expected result are stated.
- Business rules and permission requirements are defined.
- Required fields and data ownership are defined.
- API contract and error cases are clear.
- Dependencies and integration credentials are known or a mock/test adapter is planned.
- Acceptance and negative/security test cases are documented.

## 16.3 Definition of Done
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

## 16.4 Release numbering
Use semantic or equivalent release numbering with a clear record of database migration version and API version. Keep API compatibility intentional. Breaking changes need a version/deprecation plan rather than silently changing a field/type used by clients.

---

# 17. Cross-phase security, reliability and data rules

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

# 18. Key decisions to confirm during implementation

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

# 19. Recommended milestone sign-offs

## Milestone A — Platform base (Phases 1–3)
Sign off when the production-directed PostgreSQL/API/security foundation exists, a company can manage users/settings, and users can maintain core records and tasks.

## Milestone B — Extensible platform (Phases 4–6)
Sign off when an administrator can define a custom module, create related records, enforce field/module permissions and generate a versioned PDF from system or custom data.

## Milestone C — Billing release (Phases 7–8)
Sign off when a company can create an invoice with validated tax calculations, issue a reproducible document, record partial/split/manual or provider-backed payments, issue receipts and reconcile balances.

## Milestone D — Automation and production release (Phases 9–10)
Sign off when email/WhatsApp channels, event and scheduled workflows, task automation, reports, data migration and production recovery procedures pass acceptance tests.

---

# 20. Final build recommendation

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
