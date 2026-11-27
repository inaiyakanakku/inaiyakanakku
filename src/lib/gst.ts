/**
 * India GSTIN Validation & State Code Utility
 */

export const GST_STATE_CODES: Record<string, string> = {
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
};

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function validateGSTIN(gstinRaw: string | undefined | null) {
  if (!gstinRaw || typeof gstinRaw !== 'string') {
    return { valid: false, error: 'GSTIN is required.' };
  }

  const gstin = gstinRaw.trim().toUpperCase();

  if (gstin.length !== 15) {
    return { valid: false, error: `GSTIN must be exactly 15 characters (received ${gstin.length}).` };
  }

  if (!GSTIN_REGEX.test(gstin)) {
    return {
      valid: false,
      error: 'Invalid GSTIN format. Expected 2 digits state code, 10 characters PAN, 1 entity digit, Z, and check character.'
    };
  }

  const stateCode = gstin.substring(0, 2);
  const stateName = GST_STATE_CODES[stateCode] || 'Unknown Territory';

  return {
    valid: true,
    gstin,
    stateCode,
    stateName,
    pan: gstin.substring(2, 12)
  };
}

export interface GstComplianceConfig {
  enabled: boolean;
  filingFrequency: 'MONTHLY' | 'QUARTERLY';
  defaultExportFormat: 'GSTN_JSON' | 'CSV';
  includeB2B: boolean;
  includeB2C: boolean;
  includeCreditNotes: boolean;
  includeHsnSummary: boolean;
  includeEInvoiceJson: boolean;
  includeEWaybillJson: boolean;
  caEmail: string;
}

export const DEFAULT_GST_COMPLIANCE_CONFIG: GstComplianceConfig = {
  enabled: true,
  filingFrequency: 'MONTHLY',
  defaultExportFormat: 'GSTN_JSON',
  includeB2B: true,
  includeB2C: true,
  includeCreditNotes: true,
  includeHsnSummary: true,
  includeEInvoiceJson: true,
  includeEWaybillJson: true,
  caEmail: '',
};
