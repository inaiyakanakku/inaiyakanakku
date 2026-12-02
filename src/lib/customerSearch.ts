export interface SearchableCustomerFields {
  display_name?: string | null;
  name?: string | null;
  customer_name?: string | null;
  phone?: string | null;
  customer_phone?: string | null;
  mobile?: string | null;
  legal_name?: string | null;
  company_name?: string | null;
  customer_legal_name?: string | null;
  gstin?: string | null;
  customer_gstin?: string | null;
  customer_code?: string | null;
}

/**
 * Matches a customer or invoice-customer record against a search query using
 * customer name, mobile number (raw and digits-normalized), company/legal name, GSTIN, or customer code.
 */
export function matchesCustomerQuery(
  record: SearchableCustomerFields | null | undefined,
  rawQuery: string
): boolean {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return true;
  if (!record) return false;

  const q = trimmed.toLowerCase();
  const qDigits = trimmed.replace(/\D/g, '');

  const textCandidates = [
    record.display_name,
    record.name,
    record.customer_name,
    record.legal_name,
    record.company_name,
    record.customer_legal_name,
    record.phone,
    record.customer_phone,
    record.mobile,
    record.gstin,
    record.customer_gstin,
    record.customer_code,
  ];

  for (const val of textCandidates) {
    if (val && String(val).toLowerCase().includes(q)) {
      return true;
    }
  }

  if (qDigits.length >= 2) {
    const phoneCandidates = [record.phone, record.customer_phone, record.mobile];
    for (const phone of phoneCandidates) {
      if (phone && String(phone).replace(/\D/g, '').includes(qDigits)) {
        return true;
      }
    }
  }

  return false;
}
