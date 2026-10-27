# Billing & Business Management Platform
## PostgreSQL SQL and Database Implementation Plan — 10 Incremental Phases

**Document purpose:** A database-first implementation plan for building the platform incrementally with PostgreSQL, versioned SQL migrations, secure tenant isolation, and REST APIs for all supported operations.

**Database:** PostgreSQL 16+ is a reasonable baseline; confirm the version supported by the selected hosting provider before implementation.

**Design scope:** Schema organization, entities, relationships, constraints, indexes, migration sequence, SQL examples, financial integrity, GST data, tasks, communications, workflows, payment integrations, reporting, and database acceptance gates.

**Important:** This is a detailed SQL/database plan, not a single ready-to-run production migration. Example DDL is illustrative and must be reconciled with the selected backend framework, authentication design, data-retention requirements, and reviewed application contracts. Apply schema changes as versioned migrations and test them on staging before production.

---

# 1. Database objectives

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

## 1.1 Data integrity principles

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

# 2. Recommended database organization

## 2.1 Schema approach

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

## 2.2 Naming conventions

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

## 2.3 Common columns pattern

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

## 2.4 PostgreSQL extensions and assumptions

- `pgcrypto` may be used for `gen_random_uuid()` depending on the managed PostgreSQL version; verify availability and hosting restrictions.
- `citext` is optional for case-insensitive identifiers/emails; normalize and validate in the service layer regardless.
- `pg_trgm` or full-text search may be added after search workloads are measured.
- Do not introduce PostGIS, partitioning, or specialized extensions before a demonstrated requirement.
- Use a supported migration tool (for example, Flyway, Liquibase, Alembic, Prisma migrations, or the framework's migration system) and pick one authoritative mechanism.

---

# 3. Tenancy and authorization in SQL

## 3.1 Tenant ownership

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

## 3.2 Tenant-safe foreign keys

For example, if `customers` has `UNIQUE (company_id, id)`, an invoice can reference its customer through a composite foreign key:

```sql
-- In the customers table:
-- UNIQUE (company_id, id)

-- In invoices:
-- FOREIGN KEY (company_id, customer_id)
--   REFERENCES crm.customers (company_id, id)
```

Composite foreign keys add correctness but require consistent unique keys and careful ORM mapping. Where the ORM cannot model them cleanly, enforce tenant compatibility in a transaction and add automated cross-tenant relationship tests. Do not assume a normal `customer_id` foreign key alone proves tenant ownership.

## 3.3 Row Level Security (RLS)

RLS can be added as defense in depth. Before using it, define exactly how the authenticated tenant is put into the database session/transaction and how pooled connections are reset. Use transaction-local settings rather than leaving tenant context on a pooled connection. Do not treat a caller-controllable setting as the only security boundary; service authentication and authorization remain mandatory.

Required tests if RLS is enabled:
- Missing tenant context returns no tenant rows.
- A request cannot read/write a second tenant by changing a parameter.
- Pooled connections do not leak one tenant's context into the next request.
- The application role does not own tables or hold `BYPASSRLS` if RLS is intended to protect against that role.
- Administrative/batch jobs use tightly controlled credentials and are audited.

---

# 4. Data types and financial modeling rules

## 4.1 Money, currency and rounding

Use `numeric`; define the rounding method and scale per company/document policy. A monetary amount should normally be stored with its currency. The platform must distinguish:

- Price/rate precision.
- Line extension precision before rounding.
- Tax component precision.
- Document subtotal/tax/total precision.
- Cash/settlement rounding where applicable.
- Display formatting precision.

Do not round every intermediate calculation to the nearest whole currency unit. Round at the documented calculation boundary and preserve the unrounded/base values needed to explain the final total.

## 4.2 GST/tax calculation data

Tax data should capture the basis of calculation, not only one total tax percentage. Model tax definitions and the calculated tax breakdown separately. Depending on transaction type, retain seller and buyer GSTIN snapshots, place of supply, HSN/SAC, tax category, taxable amount, tax code, rate, and each applicable component (CGST, SGST/UTGST, IGST, cess or other configured components). Tax behavior varies by transaction and applicable law, so final calculations and GST outputs must be validated by a qualified GST adviser and the current official integration requirements before production.

## 4.3 Units and measured pricing

Keep quantities numeric and distinguish unit identity from the display label. For counter billing, support measurement type `WEIGHT`, `VOLUME`, and `QUANTITY`, with explicit options and prices. Weight-derived pricing and fixed pack pricing may coexist. Volume options must store their selected size and explicit price when that is the configured rule; do not infer every product's price from a per-ml rate. Invoice lines retain the selected size/quantity/rate snapshot.

## 4.4 Time and recurrence

Store timestamps as `timestamptz` and use the company's timezone to interpret a scheduled local wall-clock time. For recurring jobs, store recurrence definition and timezone explicitly; store each actual run's UTC timestamps. Daylight-saving transitions may affect non-India tenants and must be handled by the scheduler.

---

# 5. Ten-phase SQL implementation roadmap

## Phase 1 — PostgreSQL foundation, identity, tenancy and audit

### Objective

Create a clean PostgreSQL database from migrations, establish secure user/company membership, and provide a working authenticated API backed by real tables.

### Migration batches

1. `V001__enable_required_extensions_and_create_schemas.sql`
2. `V002__companies_users_and_memberships.sql`
3. `V003__roles_permissions_and_assignments.sql`
4. `V004__sessions_and_auth_events.sql` (only if sessions/tokens are persisted by the chosen auth model)
5. `V005__audit_events_and_file_metadata.sql`
6. `V006__module_registry_and_api_idempotency.sql`

The actual numbering is controlled by the selected migration tool. A migration must never be edited after it has been applied to a shared environment; add a new corrective migration instead.

### Tables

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

### Critical SQL constraints and indexes

- Unique normalized user email or external provider identity, consistent with identity architecture.
- `UNIQUE (company_id, user_id)` on membership.
- `UNIQUE (company_id, role_name)` for company-defined roles, with a separate concept for system role templates if necessary.
- `UNIQUE (permission_key)` in the permission catalog.
- Index `company_memberships(user_id, status)` and role assignments by company/user.
- Index `audit_events(company_id, occurred_at DESC)` and on target entity identifiers where query patterns justify it.
- Keep audit payload JSONB bounded; do not log secrets, passwords, access tokens or entire sensitive records.

### REST API/database boundary

Auth routes, company selection, `/me`, permission catalog and module registry endpoints use PostgreSQL-backed services. The frontend receives no database credentials. Tenant context is derived and validated by backend middleware, not trusted from body/query input alone.

### Phase exit gate

- Database can be created on an empty environment from migrations.
- Sign-in and company membership authorization work with persisted data.
- Tenant isolation test suite passes.
- Audit events are written in the same transaction for sensitive DB mutations when appropriate.
- Backup and restore procedure has been exercised in a non-production environment.

---

## Phase 2 — Company profiles, settings, GST profile, roles and dashboard configuration

### Migration batches

1. `company_profiles` or profile columns in `companies` (choose one canonical source of truth).
2. `company_settings` for structured/typed settings and `company_setting_versions` if version history is required.
3. `company_gst_profiles` / `company_tax_profiles` for seller registration details.
4. `document_sequences` configuration table; actual sequence allocation logic may be enabled in Phase 7.
5. `dashboard_widget_preferences`.
6. Optional `company_addresses` if multiple locations/branches are in scope.

### Proposed tables and fields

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

### Phase exit gate

Company settings are persisted and isolated. GST profile fields can be stored with a clearly differentiated verification status. Dashboard preferences are permission-aware. Numbering configuration exists before invoice issuing is implemented.

---

## Phase 3 — System modules, products/pricing, tax definitions, tasks and activities

### Migration batches

1. `customers`, `customer_addresses`, optional `customer_contacts`.
2. `vendors`, `vendor_addresses`.
3. `product_categories`, `units_of_measure`, `products`.
4. `tax_codes` / `tax_rates` / `tax_components` or a clearly documented equivalent.
5. `company_payment_accounts` and non-secret payment-method configuration.
6. `tasks`, `task_comments`, `activities`, `notes`, `record_attachments`.
7. Product pricing fields/tables for counter billing; do not wait until later if Phase 3 sells products to real users.

### Core tables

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

### Key indexes

- Customers: `(company_id, lower(display_name))` or a measured search strategy; `customer_code` unique per company when used.
- Products: `(company_id, sale_status)`, `(company_id, category_id, sale_status)`, SKU unique per company where business policy requires it.
- Tasks: `(company_id, status, due_at)`, `(company_id, assignee_id, status, due_at)`.
- Pricing: unique active option key for `(company_id, product_id, option_code)`; exact constraints depend on historical/versioned model.
- Tax: effective-date lookups indexed by company/jurisdiction/tax code/validity.

### Phase exit gate

All system-record CRUD APIs persist to PostgreSQL, tenant isolation works across related entities, tasks can be assigned safely, category/product delete rules protect history, and measured pricing is explicit rather than inferred.

---

## Phase 4 — Module builder metadata

### Migration batches

1. `custom_modules`
2. `custom_fields`
3. `custom_module_versions`, `custom_field_versions`
4. `custom_field_options` for picklists/multi-selects
5. `custom_module_permissions` or integrate with the central permission model
6. `metadata_migrations` for field-type changes and safe retirement

### Recommended hybrid storage strategy

Use metadata tables for definitions and a JSONB `data` object for custom record values initially. Keep identity, tenant ownership, lifecycle, owner, timestamps and important relationship fields as real columns. Add typed indexes for known high-volume field paths only when needed. For reports or filters that require generic typed comparisons, either:

- create a governed `custom_field_values` index table with typed columns, or
- create explicit JSONB expression/index strategies per field, or
- use a hybrid strategy with relational columns for high-value query fields.

Choose and document one approach before Phase 5 goes live. Do not create a completely dynamic PostgreSQL table per custom module unless there is a compelling, operationally reviewed reason.

### Definition metadata

`custom_modules`: company, stable module API name, label/singular/plural labels, description, lifecycle, owner policy, metadata version, timestamps.

`custom_fields`: company/module, stable API name, label, field type, required flag, default/validation schema, unique/search/filter/report flags, sensitivity class, relationship target, display order, lifecycle and metadata version.

`custom_field_options`: field, stable option value, label, display order, active dates/status.

`custom_module_versions` and `custom_field_versions`: immutable metadata snapshots for restoring/auditing how records were interpreted at a prior version.

### SQL constraints

- Unique `(company_id, api_name)` on custom modules.
- Unique `(company_id, module_id, api_name)` on fields.
- API names must match a conservative identifier pattern and must not conflict with reserved/system names.
- Field types are validated against an allowlist.
- Deactivate/retire modules and fields rather than cascade-deleting data.

### Phase exit gate

Module/field definitions can be created, updated and versioned through authorized REST APIs; invalid metadata, reserved identifiers and unsafe field type changes are rejected with a migration/repair preview.

---

## Phase 5 — Custom records, relationships and common data operations

### Migration batches

1. `custom_records`
2. `custom_record_relationships` (or a governed typed relation table)
3. Optional `custom_field_values` for efficient typed filtering/reporting.
4. `record_sequences` if custom-module auto-number fields are supported.
5. `record_import_jobs`, `record_import_rows`, `record_export_jobs`.
6. Search/index tables only if measured requirements justify them.

### `custom_records`

Recommended fields:
- `id uuid`, `company_id`, `module_id`.
- `record_number`/auto-number if enabled.
- `owner_user_id` if module ownership is enabled.
- `data jsonb NOT NULL DEFAULT '{}'::jsonb`.
- `metadata_version integer NOT NULL` or reference to an immutable metadata version.
- `status`, archive fields, created/updated metadata.
- `UNIQUE (company_id, module_id, id)` and unique record number within the relevant module/sequence scope.

### Relationships

Store important references in explicit relationship columns/tables rather than free-text labels. A relationship row should carry company, source module/record, relationship type and target module/record. Validate that both records belong to the same permitted company and that the relationship definition permits the target type. Consider a `custom_record_relationships` table with composite tenant-safe uniqueness and indexing by both source and target.

### Common operations

- List/search/filter/sort/pagination with a constrained query builder based on metadata.
- Create/update/archive/restore through shared service/API contracts.
- Bulk import/export as asynchronous jobs with per-row errors and idempotency.
- On field rename, preserve API identity and update display metadata only.
- On field type change, validate all current records and report invalid values before applying a migration.

### Phase exit gate

A newly created custom module accepts records through its REST API, validates every value using metadata, preserves relationships and can be exported/re-read. Tenant and field permissions are enforced in all query paths.

---

## Phase 6 — Templates, PDF documents, file metadata and signatures

### Migration batches

1. `templates`
2. `template_versions`
3. `generated_documents` and `document_snapshots`
4. `stored_files`/`document_file_links` improvements as required
5. `signature_requests`, `signature_events`, `signature_evidence`
6. Optional `document_render_jobs` for asynchronous rendering

### Templates

`templates` should identify company, applicable module/document type, name, active/default status and current version. `template_versions` should store immutable content/configuration snapshots, version number, allowed merge-field inventory, page settings and publication metadata. A published document should reference the version used to generate it.

Merge fields are allowlisted identifiers such as `${invoices.invoice_number}` or `${customers.customer_name}`. Never execute arbitrary SQL or user-provided code embedded in templates. Persist resolved values for issued documents when the historical output must remain reproducible.

### Generated documents

`generated_documents`: company, document type, source module/record, template version, render status, generated file reference, snapshot JSON/reference, hash/checksum, generated-by, generated-at and errors. Large PDFs belong in object storage; PostgreSQL stores metadata and link/reference. Ensure the file is authorized on read/download and does not expose public unguessable-but-unprotected URLs.

### Signature model

Distinguish:
- Uploaded/typed/drawn signature image used as a document mark.
- Internal acknowledgement/sign-off captured with actor and timestamp.
- Third-party electronic-signature transaction with provider reference and provider evidence.

Tables: `signature_requests`, `signature_events`, and `signature_evidence`. Store signatory identity/name/contact snapshot, status, signing timestamps, provider IDs, consent/audit evidence and a hash/reference to the exact signed document. Do not equate a pasted signature image with a legally compliant electronic signature. Legal enforceability and provider suitability must be reviewed for the target jurisdictions.

### Phase exit gate

A template version can generate a reproducible PDF from persisted data; the output file has access controls and a stored reference; signature actions are auditable; changing a template does not alter an already issued document.

---

## Phase 7 — Sales documents, invoice snapshots, GST and counter billing

### Migration batches

1. `quotations` and `quotation_lines`
2. `sales_orders` and `sales_order_lines` if order workflows are enabled
3. `invoices` and `invoice_lines`
4. `invoice_tax_breakdowns` (component-level snapshots)
5. `invoice_status_events`
6. `document_sequences` allocation enforcement and invoice idempotency
7. `credit_notes`, `credit_note_lines`, `debit_notes` if applicable
8. `einvoice_submissions` and `eway_bill_submissions` provider transaction metadata, if in scope

### Invoice header (`invoices`)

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

### Invoice line (`invoice_lines`)

At minimum plan for:
- `id`, `company_id`, `invoice_id`, line number, product ID nullable when historical/service/manual lines are permitted.
- Product name/description/SKU/HSN-SAC snapshots.
- Measurement type and unit snapshots, selected option (pack/size), quantity/weight/volume numeric values, unit/rate, discount rate/amount, taxable amount, tax code/rate and line total.
- Pricing version and relevant pricing context.
- Unique `(invoice_id, line_number)` and tenant-safe FK to invoice/product where possible.

### GST/tax breakdown snapshot

Use separate child rows for component breakdowns rather than a single anonymous tax number. Each component row should retain the tax code/name, tax type/component, rate, taxable base, amount, jurisdiction/state context and whether it was calculated or manually overridden under a permitted audited procedure. Keep original invoice tax results immutable after issue; corrections go through lawful credit/debit/cancellation flows.

GST readiness data should include seller/buyer GSTIN snapshots, HSN/SAC, place of supply, supply type, document type, taxable value and tax-component breakdown. E-invoice/e-way-bill provider response data belongs in separate submission/attempt/event rows; never make a provider-generated IRN or QR the only copy of the invoice's core financial data. Confirm applicability, schemas, limits and current regulatory requirements before enabling submissions.

### Invoice number allocation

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

### Counter billing tables

Include the measurement-aware tables from Phase 3 and extend invoice snapshots with selected option, actual measured quantity, rate, line pricing and QR/payment context. A company profile decides whether counter billing, QR/manual confirmation, rounding and allowed page sizes are enabled. Do not globally force QR-only or A5-only behavior on every company.

Required integrity rules:
- Product must be sale-available at checkout.
- If product price changes after cart selection, require the caller to review/reconfirm the price version.
- Store all invoice calculations and line/tax snapshots on the server.
- Invoice creation is idempotent and atomic.
- A cancelled invoice retains identity, number and historical details.
- Paid invoices are not silently changed back to pending; use explicit reversals/refunds/credit notes.
- Update of current company QR image must not mutate historical invoice QR snapshot/file references.

### Phase exit gate

An authorized user can issue a correctly calculated invoice with a unique number and a reproducible PDF. Tax/discount/rounding regression tests pass. Historical invoice values do not change after editing customers, products, prices, company settings or templates.

---

## Phase 8 — Payments, allocation, refunds, purchases, expenses and stock foundations

### Migration batches

1. `payment_methods` and `company_payment_accounts`
2. `payments`
3. `payment_allocations`
4. `refunds` / `payment_reversals`
5. `payment_gateway_transactions` and `payment_provider_events`
6. `receipts` / `receipt_documents`
7. `reconciliation_runs`, `reconciliation_items`, `reconciliation_exceptions`
8. `expenses`, vendor bills and vendor payments where enabled
9. `inventory_locations`, `stock_movements`, `stock_adjustments` if stock tracking is in scope

### Payment methods

Support configuration for cash, UPI/manual QR, bank transfer, card, cheque if required, wallet, payment gateway and other company-defined methods. A method definition is not a payment transaction. Keep sensitive gateway credentials in a secret store and store only a secret reference plus non-sensitive settings in PostgreSQL.

### Payments ledger

`payments` should store the company, customer/vendor where applicable, amount and currency, received/settled time, method, status, reference/transaction ID, source channel, idempotency key, creator and immutable provider facts. Do not treat `invoices.amount_paid` as the only financial record.

`payment_allocations` connects one payment to one or more invoices or receivables. A payment can be partial or split across invoices; an invoice can have multiple payment allocations. The sum of successful allocations must obey the payment's available amount/currency and the product's reversal policy.

`refunds`/`payment_reversals` should reference the original payment and include amount, currency, reason, lifecycle status, provider reference and timestamps. Prefer append-only records for refund/reversal history instead of deleting/changing the original payment.

### Webhook/provider events

Store provider event ID, event type, received timestamp, verified status, relevant transaction reference, bounded/redacted payload and processing outcome. Use a unique provider/event key so a repeated webhook is idempotent. Do not trust an incoming payment success notification until the provider signature/authenticity and amount/currency/reference are verified.

### Inventory and operations

If stock is enabled, use append-only stock movements (receipts, sale issues, returns, adjustments, transfers) rather than relying only on a mutable `quantity_on_hand` field. A balance table or materialized aggregate can accelerate reads, but the movement ledger remains the auditable source. Posting a sale and stock movement must follow an explicit transaction/outbox design so they cannot diverge silently.

### Phase exit gate

Partial/split payments, allocations, refund/reversal and reconciliation test cases balance correctly. Replayed provider events cannot double-credit a customer or invoice. Stock mutations are traceable when inventory is enabled.

---

## Phase 9 — Communications, task automation, event-driven and scheduled workflows

### Migration batches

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

### Communications tables

**`communication_channels`**: provider/channel identifier such as email or WhatsApp, supported capabilities and active state.

**`company_channel_settings`**: company, channel, sender/profile metadata, provider account reference, secret reference, connection/validation status, selected defaults. Never return raw credentials in REST responses.

**`communication_templates` / versions**: channel, purpose, locale, allowed merge-field schema, content snapshot, approval status and version. WhatsApp template approval/format rules are provider-specific and must be represented explicitly.

**`communication_dispatches`**: company, channel, template version or rendered body reference, recipient snapshot, related record, deduplication/idempotency key, scheduled/send time, status and safe failure summary.

**`communication_delivery_events`**: provider event/message ID, event time, status transition, delivery/read/failure state where supported and redacted provider metadata.

**`communication_consents`**: contact/channel, status, source, captured time, scope and opt-out time when applicable. Legal opt-in and message rules vary by channel, location and purpose; enforce the currently applicable provider/legal requirements.

### Workflow tables

- `workflow_definitions`: company, name, target module, enabled state and owner.
- `workflow_versions`: immutable trigger/condition/action configuration, version number, published status and publication actor/time.
- `workflow_triggers`: record-created, field-updated, record-updated, scheduled/time-based, incoming webhook or supported event.
- `workflow_conditions`: validated structured condition nodes; no arbitrary SQL or unsandboxed code.
- `workflow_actions`: allowed actions such as create task, update permitted field, send email, send WhatsApp, generate document, create follow-up record or call a configured webhook.
- `workflow_executions`: trigger event, source record, version, start/end/status and correlation/idempotency key.
- `workflow_action_runs`: per-action status, attempts, result reference, failure and retry information.
- `scheduled_jobs`: due time, next run time, timezone/recurrence definition, state, lease/claim info, idempotency key and last outcome.

### Scheduler correctness

- A recurring schedule stores an explicit timezone and recurrence rule. Convert each due occurrence to a timestamp and persist the scheduled occurrence key.
- Workers claim due jobs atomically (for example with row locking and `SKIP LOCKED`) and use leases or timeouts so crashed workers do not permanently strand a job.
- Use at-least-once delivery with idempotent actions rather than claiming exactly-once execution across the database and outside providers.
- Store retry count, next retry time, maximum attempts and terminal/dead-letter status.
- Never execute a user-provided SQL string as a workflow action.
- Limit recursion/cascading triggers and track correlation IDs so one workflow cannot repeatedly retrigger itself without bounds.

### Reliable event dispatch: transactional outbox

For an update that must produce an email/WhatsApp/webhook later, write the business mutation and an `outbox_events` row in the same database transaction. A worker reads the outbox, delivers the external side effect, and stores attempts/status. The provider call itself cannot be part of the PostgreSQL transaction; idempotency and reconciliation are needed.

### Task creation and reminders

Tasks remain in the core `tasks` table. Workflow execution creates a task using the same business service and validation as a manual REST request; do not create an alternate hidden task schema. Recurrence/reminders may use companion records but must retain owner, assignee, due time, priority, related record, source workflow and execution correlation.

### Phase exit gate

Email/WhatsApp dispatches have status and retry history; recurring jobs execute once per scheduled occurrence from the application's perspective; duplicate webhooks and retries do not duplicate tasks, messages or financial actions; workflow versions are auditable and publish/disable actions are permission checked.

---

## Phase 10 — Reporting, GST outputs, imports/exports, operations and production hardening

### Migration batches

1. `report_definitions`, `report_versions`, `report_runs`.
2. `import_jobs`, `import_job_rows`, `export_jobs` and data mapping metadata.
3. Summary tables/materialized views for measured expensive queries only.
4. `einvoice_submissions`, `eway_bill_submissions` and provider event tables if not already added in Phase 7.
5. `retention_policies`, `data_export_requests`, `deletion_requests` if applicable to product/legal policy.
6. Operational metrics and housekeeping tables only where persistence is justified.

### Reports

Prefer reports over normalized tables/views first. Add materialized views or summary tables only for demonstrated query latency/volume. Each report must define:
- Scope/permission behavior and company/timezone.
- Source tables and inclusion/exclusion statuses.
- Amount, tax and revenue definitions.
- Time bucket/date fields.
- Refresh/update strategy, data freshness label and reconciliation query.

Examples: invoiced sales vs collected payments (never conflate), outstanding balances, tax component totals, product sales by quantity/weight/volume, discounts, cancelled invoices, vendor bills, stock movement, communication failures, workflow execution results and task completion.

### GST outputs and external integration state

Store export/submission jobs, submitted document IDs, provider responses, status, attempt counts, response timestamps and error codes with redaction. Do not claim government acceptance based solely on a local invoice calculation. Validate current GST schema and provider rules before activating real submissions. Keep source invoices, invoice tax snapshot and external submission history separate.

### Production hardening

- Test/monitor connection pool exhaustion, slow queries, deadlocks and migration durations.
- Review indexes with representative `EXPLAIN (ANALYZE, BUFFERS)` on staging-like data. Do not run expensive analysis blindly on production during peak load.
- Exercise point-in-time recovery/restore in the selected hosting environment, with recovery time and data loss objectives documented.
- Establish retention/archival policies for audit, messages, PDFs, webhooks and workflow logs.
- Review sensitive data masking, encryption-at-rest/in-transit configuration, secret rotation and role privileges.
- Verify that API export, SQL backup, logs and replica copies follow access/retention rules.
- Define maintenance window and forward/rollback strategy for schema migrations.

### Phase exit gate

Reports reconcile to invoice/payment source records; GST/export outputs are validated; imports are recoverable and report row-level errors; backup restoration, access reviews, monitoring and deployment procedures are demonstrated.

---

# 6. Detailed entity inventory by domain

This inventory is intended as a working checklist. Some entities can be columns in an existing table; avoid duplicate sources of truth.

## 6.1 Platform, identity and access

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

## 6.2 Company configuration

- `company_settings`
- `company_gst_profiles` / `company_tax_profiles`
- `company_addresses` if multiple sites/branches are required
- `document_sequences`
- `dashboard_widget_preferences`
- `company_counter_profiles`
- `company_payment_accounts`

## 6.3 System data modules

- `customers`, `customer_addresses`, `customer_contacts`
- `vendors`, `vendor_addresses`
- `product_categories`, `products`, `units_of_measure`
- `product_pricing_profiles`, `product_sales_options`, `product_pricing_audit`
- `tax_codes`, `tax_rates`, `tax_components`, optional `tax_groups`
- `tasks`, `task_comments`, `task_reminders`, `task_recurrence_rules`
- `activities`, `notes`, `stored_files`, `record_attachments`

## 6.4 Custom modules

- `custom_modules`, `custom_fields`, `custom_field_options`
- `custom_module_versions`, `custom_field_versions`, `metadata_migrations`
- `custom_records`, `custom_record_relationships`
- Optional `custom_field_values` for typed filter/report indexes
- `record_import_jobs`, `record_import_rows`, `record_export_jobs`

## 6.5 Templates, documents and signatures

- `templates`, `template_versions`
- `generated_documents`, `document_snapshots`, `document_render_jobs`
- `signature_requests`, `signature_events`, `signature_evidence`
- `document_file_links`

## 6.6 Sales, invoicing and tax

- `quotations`, `quotation_lines`
- `sales_orders`, `sales_order_lines` if required
- `invoices`, `invoice_lines`, `invoice_tax_breakdowns`, `invoice_status_events`
- `credit_notes`, `credit_note_lines`, `debit_notes`, `debit_note_lines` as applicable
- `einvoice_submissions`, `eway_bill_submissions`, provider response/event records

## 6.7 Payments and operations

- `payment_methods`, `company_payment_accounts`
- `payments`, `payment_allocations`
- `refunds`, `payment_reversals`
- `payment_gateway_transactions`, `payment_provider_events`
- `receipts`, `reconciliation_runs`, `reconciliation_items`, `reconciliation_exceptions`
- `expenses`, `vendor_bills`, `vendor_bill_lines`, `vendor_payments` if in scope
- `inventory_locations`, `stock_movements`, `stock_adjustments` if inventory is enabled

## 6.8 Communication and workflow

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

## 6.9 Reporting and data operations

- `report_definitions`, `report_versions`, `report_runs`
- `import_jobs`, `import_job_rows`, `export_jobs`
- summary/materialized views created only after profiling
- operational/retention policy metadata as required

---

# 7. Illustrative SQL patterns

The following snippets demonstrate key patterns. They are not a complete schema and must be aligned to the final migration naming, schema names, and framework.

## 7.1 Company-scoped customer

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

## 7.2 Basic sales invoice and line pattern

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

## 7.3 Payments and allocations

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

## 7.4 Custom records using JSONB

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

## 7.5 Scheduler job claiming pattern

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

## 7.6 Reliable transactional outbox pattern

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

# 8. Indexing and query strategy

Do not add indexes mechanically to every column. Start with constraints and the queries the product actually runs.

## 8.1 Common index families

- Tenant list pages: `(company_id, created_at DESC)` or `(company_id, updated_at DESC)` where used.
- Status queues: `(company_id, status, due_at)` or `(status, next_run_at)` depending on scheduler access patterns.
- Relationship lookups: `(company_id, customer_id)`, `(company_id, invoice_id)`, `(company_id, product_id)`.
- Unique business IDs: unique `(company_id, normalized_code)` or `(company_id, document_number)` where policy requires.
- Event histories: `(company_id, occurred_at DESC)` and provider event IDs.
- Soft-deleted/archive lists: partial indexes only if the query patterns consistently filter active rows.
- JSONB: add GIN or expression indexes only for verified filters/sorts; JSONB indexing has write and storage cost.

## 8.2 Query testing

- Seed staging with realistic row counts and tenant skew, not just a handful of demo records.
- Use `EXPLAIN (ANALYZE, BUFFERS)` for representative search, dashboard, invoice list, payment reconciliation and scheduled-work queue queries on staging-like data.
- Monitor slow queries and index usage. Remove genuinely redundant indexes only after checking uniqueness/constraint dependencies.
- Never make an API paginate with unbounded `SELECT *` on a large table.
- Use keyset/cursor pagination for deep lists where offset pagination becomes expensive.

## 8.3 Partitioning

Do not partition every table at launch. Consider partitioning high-volume append-only event/log tables only after measuring size, retention, and query patterns. Partitioning requires compatible unique constraints and careful FK design, so it must be an explicit architecture decision.

---

# 9. Data migrations and rollout strategy

## 9.1 Migration principles

1. Every database change has a numbered/versioned migration.
2. Do not edit an already-applied migration in a shared environment.
3. Test upgrade from an empty database and from the currently supported previous release.
4. For large tables, use expand-and-contract migrations: add nullable columns/tables, deploy code that writes compatible data, backfill in batches, validate, then add constraints or remove old paths in a later release.
5. Avoid long blocking table rewrites on production without a tested operational plan.
6. Add indexes using an approach suitable for the deployment, including `CREATE INDEX CONCURRENTLY` where appropriate and supported. Concurrent index creation has transaction restrictions; the migration runner must account for them.
7. Migration scripts must be repeatable in their intended one-time context and must fail clearly if preconditions are not met. Do not disguise a bad migration with broad exception swallowing.
8. Each migration has a verification query and a rollback/recovery plan. Some data migrations are not safely reversible; document forward-repair where rollback is not credible.

## 9.2 Data backfill process

- Identify source of truth, row count, null/invalid cases and duplicate rules.
- Preview how many rows will be changed and export a recovery artifact if required.
- Backfill in controlled batches with a checkpoint/resume mechanism for large tables.
- Record rejected rows and reasons rather than silently dropping them.
- Compare source and target counts/financial totals.
- Add constraints only after invalid data is repaired or explicitly quarantined.
- Keep mapping logs for product/category measurement modes, tax fields, invoice status and customer identity migrations.

## 9.3 Existing counter-billing SQL extension

The accompanying file `billing_platform_ak_millet_schema_extension.sql` is an **additive counter-billing extension**, not the complete initial platform schema. It assumes core tables including products, product categories, companies, stored files, invoices, invoice lines and users already exist in the `billing_app` schema. Therefore:

- Create and verify the foundation and core tables first.
- Review the extension against the finalized names/types/constraints before applying it as a versioned migration.
- Test it on a disposable/staging database with realistic prior records.
- Migrate existing category/product measurement data explicitly; do not infer weight/volume/quantity blindly.
- Leave unconfigured pricing profiles in `NEEDS_RECONFIGURATION` until validated.
- Keep historic price, product and QR/file snapshots stable.

The table names and schema prefix in that existing extension may need adaptation if this plan chooses a multi-schema layout.

---

# 10. Financial transaction and concurrency rules

## 10.1 Invoice creation

Within one database transaction:
1. Validate company access, customer relationship and product sale eligibility.
2. Validate product/pricing versions and requested quantities.
3. Calculate line amounts, discounts, taxable values, applicable GST components, overall charges and rounding in the server-side domain service.
4. Allocate the number atomically; insert invoice header and line/tax snapshot rows.
5. Insert status/audit/outbox events as required.
6. Commit only when all required rows are consistent.

A unique `idempotency_key` should ensure retrying the same API request returns the same created invoice/result rather than creating a duplicate invoice.

## 10.2 Payment recording/allocation

Within a transaction:
- Verify payment status and currency.
- Lock or otherwise safely serialize the payment and invoice balance(s) being allocated.
- Validate that allocation does not exceed eligible outstanding balance unless an explicit overpayment policy exists.
- Insert payment allocation rows and audit/status events.
- Derive displayed `amount_paid`/`balance_due` from the ledger or update a cached aggregate transactionally. If totals are cached, define a reconciliation job/query that compares cache to allocation source rows.
- Commit once the payment/allocation is consistent.

## 10.3 Refund and reversal

- Never delete the original payment to make it appear that it did not occur.
- Create a refund/reversal record linked to the original payment and, where relevant, the gateway transaction.
- Handle partial refund, failed refund, retry and final confirmation states.
- Update invoice financial state only according to documented allocation/refund rules.
- A provider webhook must be signature-verified and idempotently processed.

## 10.4 Stock and document consistency

Where invoice issue creates stock movements, decide on a single transaction boundary or a transactional outbox/compensating process. Do not permit an invoice to be issued while the stock movement silently fails without a visible recoverable state.

---

# 11. Database-to-REST API coverage matrix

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

# 12. Required database test plan

## 12.1 Migration tests

- Empty database bootstrap.
- Upgrade from the last supported schema version.
- Seed and fixture reproducibility.
- Constraint validation after backfills.
- Migration failure simulation and documented recovery.

## 12.2 Tenant/security tests

- Cross-company IDs are rejected for customers, products, custom modules, invoices, payments, files, tasks, reports and messages.
- A child cannot reference a parent from another company.
- Restricted fields and secrets do not leak through list/get/search/export APIs.
- If RLS is used, verify both RLS policy and connection-pool context handling.

## 12.3 Financial integrity tests

- Concurrent invoice numbering has no duplicates.
- Retries with the same idempotency key do not duplicate invoices or payments.
- Discount, charge, decimal, tax component and rounding cases match the approved calculation specification.
- Invoice/customer/product/tax edits do not mutate issued snapshots.
- Allocation totals cannot exceed permitted payment/balance amounts.
- Partial refunds and failed payment/refund callbacks reconcile correctly.

## 12.4 Custom module tests

- API names/reserved words, missing required field and type mismatch are rejected.
- Field type migration reports incompatible rows.
- Dynamic filters cannot inject SQL or bypass tenant scope.
- Archived fields/modules do not erase historical data.
- Indexed field paths and reporting values match stored JSONB data.

## 12.5 Communications/workflow tests

- Duplicate inbound webhooks do not duplicate processing.
- A retried scheduled occurrence does not duplicate a task or financial action.
- Worker crash and lease-expiry recovery are tested.
- Disabled workflow versions do not run.
- Consent/opt-out state blocks prohibited dispatch according to channel policy.
- Provider secrets and sensitive message body content are redacted from logs.

## 12.6 Reporting/operations tests

- Invoice sales totals reconcile to issued/cancelled documents by documented inclusion rules.
- Collections reconcile to successful payment ledger amounts and allocations.
- GST output totals reconcile to invoice component rows.
- Backup restoration reproduces required records/documents and passes integrity checks.

---

# 13. Operational SQL practices

## 13.1 Database roles

Use separate roles for migration/admin work and normal application runtime. The runtime role should have only the privileges required for the application. Do not run the application as PostgreSQL superuser or table owner. Use a separate reporting role or carefully restricted views if reporting tools have access outside the API.

## 13.2 Backups and recovery

- Enable a supported backup and point-in-time recovery approach where available.
- Encrypt backup storage and restrict restore permissions.
- Define recovery point objective (RPO) and recovery time objective (RTO) with business owners.
- Test restore, not merely backup creation.
- Include database plus required object-store assets/metadata consistency in recovery procedures. A database backup alone does not restore stored PDFs/images if the objects have expired or been lost.

## 13.3 Audit and retention

Define retention for audit events, communication delivery events, workflow logs, uploaded files, generated documents, and provider payloads. Keep necessary traceability without storing unnecessary full payloads. Provide retention/deletion/export workflows that respect financial retention and applicable privacy obligations.

## 13.4 Monitoring

Monitor at least:
- Connections/connection pool saturation.
- Slow query volume and query latency percentiles.
- Database CPU/storage/IO, deadlocks and lock waits.
- Failed migrations, job backlog and outbox/scheduler backlog.
- Invoice-number allocation conflicts and payment reconciliation exceptions.
- Replication/backup status if applicable.

---

# 14. Phase-by-phase migration checklist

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

# 15. Decisions to finalize before production schema is frozen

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

# 16. Definition of database done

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

## Recommended implementation order

**Do not attempt a giant all-at-once schema.** Build and release one phase at a time. Begin with Phase 1 identity/tenancy/migrations, then add the next domain when its API and acceptance tests are ready. The product should remain deployable at every milestone, and every financial function should be introduced only with its integrity tests.
