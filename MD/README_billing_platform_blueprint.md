# Billing & Business Management Platform — README

## 1. What is this project?

This documentation package is the engineering blueprint for an incremental billing and business-management platform. It describes what to build, the recommended order, how PostgreSQL stores the data, which REST APIs must exist, and how to validate each phase.

It is a **planning/specification package**, not a finished application or a production-ready database dump. The existing AK Millet Snacks demo is a static prototype with local browser storage; this plan describes the steps required to evolve the product into a server-backed multi-company application.

## 2. Start with these files

| File | Purpose | How to use it |
|---|---|---|
| `billing_platform_master_blueprint.md` | Consolidated specification with the detailed 10-phase product plan, database plan and counter-billing addendum | Start here; this is the primary reference |
| `billing_platform_10_phase_detailed_incremental_product_plan.md` | Detailed product capabilities, REST API requirements, acceptance criteria and phase exit gates | Use when planning stories and development sprints |
| `billing_platform_postgresql_sql_database_plan.md` | PostgreSQL architecture, entity inventory, SQL patterns, migration sequence and database tests | Use when designing migrations and reviewing persistence logic |
| `billing_platform_functional_addendum_from_ak_millet.md` | Counter billing, measurement pricing, availability, invoice snapshots, QR behavior and regression cases | Use for the optional counter-billing configuration and regression suite |
| `billing_platform_ak_millet_schema_extension.sql` | Additive SQL extension for selected counter-billing additions | Review prerequisites and run in a disposable/staging database only after base tables exist |
| `README_billing_platform_blueprint.md` | This guide | Use to orient developers, reviewers and product owners |

## 3. Product scope at a glance

The platform includes the foundation (PostgreSQL, REST API, login, tenant isolation), company settings and roles, dashboard, standard modules, custom module/field builder, record relationships, template and PDF generation, signatures, quotes/orders/invoices, GST calculations, payments and allocation, purchases/expenses/inventory foundations, tasks, email/WhatsApp, event-based and scheduled workflows, public forms, reporting, import/export, monitoring, backups and production-readiness work.

Counter billing is an optional capability. Its weight/volume/quantity measurement rules, QR/manual settlement behavior and print defaults must not be imposed on every company.

## 4. Recommended incremental development process

For every phase:

1. **Refine scope:** convert phase requirements into tickets with a clear actor, preconditions, behavior, errors, permissions and acceptance criteria.
2. **Design first:** agree schema changes, API contract, state transitions, audit effects, provider dependencies and failure handling.
3. **Migrate safely:** create versioned migrations; test both fresh database installation and upgrade from the previous phase.
4. **Implement a vertical slice:** database → service/business rules → REST API → background jobs/integrations (if needed) → contract and integration tests.
5. **Prove security and integrity:** test tenant isolation, role/field permissions, duplicate requests, race conditions and negative cases.
6. **Release:** deploy to staging, apply migrations, run smoke tests and verify rollback/forward-fix and backup procedures.
7. **Sign off:** meet the phase's exit criteria before building dependent work.

Do not treat a UI screen, a table, an endpoint returning mock data, or a green happy-path test as a completed feature.

## 5. The 10 phases

1. **Platform foundation:** PostgreSQL, migrations, authentication, tenant isolation, API conventions, audit logging and deployment skeleton.
2. **Settings and identity administration:** company profile, settings, users, roles/permissions, GST profile foundation and dashboard shell.
3. **System modules and tasks:** customers, vendors, products/services, categories, taxes, units, bank/payment accounts, tasks and activities.
4. **Module builder:** custom module/field definitions and metadata lifecycle.
5. **Custom records and relationships:** CRUD/search/filter/sort, lookup and relationship handling, permissions, import/export foundations.
6. **Templates/documents/signatures:** safe merge fields, versioned templates, PDF rendering, file records and signature evidence/provider integration.
7. **Sales, invoicing and GST:** quotations/orders as scoped, invoice numbering and states, tax snapshots, discounts/charges, counter billing and PDF output.
8. **Payments and business operations:** methods, payments, allocations, split/partial settlements, gateway state, refunds/reversals, receipts, purchases, expenses and inventory foundations.
9. **Communications and automation:** email/WhatsApp adapters, tasks/reminders, event-driven workflows, scheduled workflows, public forms and integration retries.
10. **Reports and production release:** dashboards and reports, GST-related exports/integration readiness, import/export, observability, backups/recovery, performance and security sign-off.

## 6. Architecture guardrails

- PostgreSQL is the durable source of truth; avoid browser-local storage as the production source for business records.
- Route all writes through secured backend services and documented REST APIs.
- Check authorization on every request and scope records to the authenticated company.
- Use database transactions and unique constraints for financial and state-changing operations.
- Use idempotency keys for invoice creation, payment recording and other retryable operations.
- Store audit events for important changes; do not silently rewrite historical financial documents.
- Use an outbox plus background workers for reliable communications and workflow triggers.
- Validate merge fields against approved metadata; templates must not execute arbitrary code or database queries.
- Store external credentials in a secret manager/environment configuration, not in source control or ordinary business tables in plaintext.
- Use signed/verified provider webhooks, replay protection and provider-event idempotency.

## 7. Database extension warning

`billing_platform_ak_millet_schema_extension.sql` adds counter-billing tables and columns onto a base `billing_app` schema. It expects core tables such as products, product categories, companies, stored files, invoices, invoice lines and app users to exist. It is **not** the full schema and must not be run against an empty database without the prerequisite migrations.

Before applying it, compare every `ALTER TABLE`, foreign key, enum/type and assumed column against the actual baseline schema. Apply it in a disposable database, run migration tests, and verify data backfill assumptions. Never test first on production data.

## 8. GST, payments and signature cautions

- GST support should capture place of supply, supplier/recipient GSTIN where applicable, intra/inter-state determination, CGST/SGST/IGST or other configured components, exemptions/reverse-charge flags where applicable, tax breakdowns and immutable invoice calculation snapshots.
- Legal applicability, exact invoice fields, e-invoice/e-way-bill thresholds and current compliance rules must be checked with qualified guidance/current official material before release. This document does not certify tax compliance.
- Payment status, provider status, invoice balance and payment allocation are different concepts; model them separately. Refunds/reversals should be appended and audited instead of erasing the original payment.
- An uploaded signature image is not automatically a legally valid electronic signature. E-signature integration needs provider identity, consent, signing session, document hash, timestamp, evidence, final signed artifact and verification status as required by the selected provider and jurisdiction.

## 9. Production readiness checklist

- [ ] Fresh database installation succeeds from migrations alone.
- [ ] Upgrade paths from all supported prior versions pass in CI/staging.
- [ ] Tenant isolation and role/field permissions pass negative tests.
- [ ] Invoice numbering and financial calculations pass boundary and concurrency tests.
- [ ] Duplicate API requests and repeated webhooks do not duplicate financial outcomes.
- [ ] Scheduled jobs recover safely after worker restarts and prevent unintended duplicate execution.
- [ ] Email/WhatsApp/gateway failures are retried or surfaced with execution history.
- [ ] Backups are configured and restore has been tested.
- [ ] API documentation, operational runbooks, monitoring and alerts are ready.
- [ ] GST/payment/signature integrations and legal applicability have been reviewed for intended launch markets.
- [ ] All phase acceptance criteria are signed off by product and engineering owners.

## 10. First implementation task

Start with Phase 1 as a small but complete vertical slice:

1. Create the backend application and local/staging configuration.
2. Create the PostgreSQL database and migration toolchain.
3. Add companies/tenants, users/identities, roles/permissions and audit-event foundations.
4. Implement login/session behavior and company-scoped authorization.
5. Expose initial REST APIs with OpenAPI documentation.
6. Add automated tests for migrations, access control, tenant isolation, validation and API error contracts.
7. Deploy to staging and verify a fresh database setup and recovery process.

Only after Phase 1 passes its exit gate should broader settings and system modules be layered on top.

## 11. Working agreement for the team

Maintain one reviewed ticket backlog for each phase. For every user story, record: requirement, API contract, schema impact, permission rules, migration impact, error cases, tests, telemetry, acceptance criteria and release notes. Keep decisions and open questions documented so engineers do not accidentally turn proposed defaults into fixed rules.
