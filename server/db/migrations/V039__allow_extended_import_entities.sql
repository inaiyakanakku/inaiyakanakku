-- Allow CSV import jobs for additional system modules (Expenses, Accounts, Quotations, Orders) and custom modules
ALTER TABLE import_jobs DROP CONSTRAINT IF EXISTS import_jobs_target_entity_check;
ALTER TABLE import_jobs ADD CONSTRAINT import_jobs_target_entity_check CHECK (length(btrim(target_entity)) > 0);
