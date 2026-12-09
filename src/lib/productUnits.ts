export type ProductMeasurementType = 'QUANTITY' | 'WEIGHT' | 'VOLUME';

export interface ProductUnitOption {
  value: string;
  label: string;
  measurementType: ProductMeasurementType;
}

/**
 * Commonly used retail, wholesale, grocery/FMCG, and GST billing units (UQC-friendly).
 */
export const PRODUCT_UNIT_OPTIONS: ProductUnitOption[] = [
  // Count & Packaging
  { value: 'PCS', label: 'PCS (Pieces)', measurementType: 'QUANTITY' },
  { value: 'NOS', label: 'NOS (Numbers)', measurementType: 'QUANTITY' },
  { value: 'BOX', label: 'BOX (Box of items)', measurementType: 'QUANTITY' },
  { value: 'PAC', label: 'PAC (Packs / Pouches)', measurementType: 'QUANTITY' },
  { value: 'SET', label: 'SET (Sets)', measurementType: 'QUANTITY' },
  { value: 'DOZ', label: 'DOZ (Dozens)', measurementType: 'QUANTITY' },
  { value: 'PRS', label: 'PRS (Pairs)', measurementType: 'QUANTITY' },
  { value: 'BAG', label: 'BAG (Bags)', measurementType: 'QUANTITY' },
  { value: 'CTN', label: 'CTN (Cartons)', measurementType: 'QUANTITY' },
  { value: 'BND', label: 'BND (Bundles)', measurementType: 'QUANTITY' },
  { value: 'ROL', label: 'ROL (Rolls)', measurementType: 'QUANTITY' },
  { value: 'STR', label: 'STR (Strips)', measurementType: 'QUANTITY' },
  { value: 'TAB', label: 'TAB (Tablets)', measurementType: 'QUANTITY' },
  { value: 'UNT', label: 'UNT (Units)', measurementType: 'QUANTITY' },

  // Weight
  { value: 'KG', label: 'KG (Kilograms)', measurementType: 'WEIGHT' },
  { value: 'G', label: 'G (Grams)', measurementType: 'WEIGHT' },
  { value: 'MG', label: 'MG (Milligrams)', measurementType: 'WEIGHT' },
  { value: 'QTL', label: 'QTL (Quintal)', measurementType: 'WEIGHT' },
  { value: 'TON', label: 'TON (Metric Ton)', measurementType: 'WEIGHT' },

  // Volume & Containers
  { value: 'LTR', label: 'LTR (Litres)', measurementType: 'VOLUME' },
  { value: 'ML', label: 'ML (Millilitres)', measurementType: 'VOLUME' },
  { value: 'BTL', label: 'BTL (Bottles)', measurementType: 'VOLUME' },
  { value: 'CAN', label: 'CAN (Cans)', measurementType: 'VOLUME' },
  { value: 'JAR', label: 'JAR (Jars)', measurementType: 'VOLUME' },
  { value: 'TIN', label: 'TIN (Tins)', measurementType: 'VOLUME' },

  // Length, Area & Time / Service
  { value: 'MTR', label: 'MTR (Metres)', measurementType: 'QUANTITY' },
  { value: 'FT', label: 'FT (Feet)', measurementType: 'QUANTITY' },
  { value: 'SQF', label: 'SQF (Square Feet)', measurementType: 'QUANTITY' },
  { value: 'SQM', label: 'SQM (Square Metres)', measurementType: 'QUANTITY' },
  { value: 'HRS', label: 'HRS (Hours / Service)', measurementType: 'QUANTITY' },
];

const WEIGHT_UNIT_SET = new Set([
  'KG', 'KGS', 'KILOGRAM', 'KILOGRAMS',
  'G', 'GM', 'GMS', 'GRAM', 'GRAMS',
  'MG', 'QTL', 'QUINTAL', 'TON', 'TONS', 'MT',
]);

const VOLUME_UNIT_SET = new Set([
  'L', 'LTR', 'LTRS', 'LITRE', 'LITRES', 'LITER', 'LITERS',
  'ML', 'MILLILITRE', 'MILLILITRES', 'KL',
  'BTL', 'BOTTLE', 'CAN', 'JAR', 'TIN',
]);

/**
 * Maps a unit code (e.g. PCS, G, SET, LTR, MTR) onto the DB-supported measurement_type enum.
 */
export function resolveMeasurementTypeFromUnit(unit?: string | null): ProductMeasurementType {
  const normalized = String(unit || '').trim().toUpperCase();
  if (WEIGHT_UNIT_SET.has(normalized)) return 'WEIGHT';
  if (VOLUME_UNIT_SET.has(normalized)) return 'VOLUME';
  return 'QUANTITY';
}

/**
 * Returns standard unit options, appending any custom/legacy currentUnit if not already listed.
 */
export function buildSelectUnitOptions(currentUnit?: string | null): ProductUnitOption[] {
  const clean = String(currentUnit || '').trim();
  if (!clean || PRODUCT_UNIT_OPTIONS.some((u) => u.value === clean)) {
    return PRODUCT_UNIT_OPTIONS;
  }
  return [
    ...PRODUCT_UNIT_OPTIONS,
    {
      value: clean,
      label: clean,
      measurementType: resolveMeasurementTypeFromUnit(clean),
    },
  ];
}
