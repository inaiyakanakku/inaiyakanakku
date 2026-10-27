-- Migration V020: Update System Module Display Names
-- Updates 'Invoice' -> 'Invoices' and 'Payment' -> 'Payments' in module_registry

UPDATE module_registry
SET display_name = 'Invoices'
WHERE module_key = 'invoices';

UPDATE module_registry
SET display_name = 'Payments'
WHERE module_key = 'payments';
