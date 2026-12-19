import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getCurrencySymbol(currency?: string): string {
  if (!currency) return '₹';
  const c = currency.trim().toUpperCase();
  if (c === 'INR' || c === 'RS' || c === 'RS.' || c === 'RUPEE' || c === 'RUPEES') {
    return '₹';
  }
  if (c === 'USD') return '$';
  if (c === 'EUR') return '€';
  if (c === 'GBP') return '£';
  if (c === 'JPY') return '¥';
  if (c === 'AUD') return 'A$';
  if (c === 'CAD') return 'C$';
  if (c === 'SGD') return 'S$';
  return currency;
}

export function exportToCSV(
  filename: string,
  rows: Record<string, any>[],
  customHeaders?: (string | { key: string; label: string })[]
) {
  if (!rows || rows.length === 0) return;

  let headerKeys: string[] = [];
  let headerLabels: string[] = [];

  if (customHeaders && customHeaders.length > 0) {
    headerKeys = customHeaders.map((h) => (typeof h === 'string' ? h : h.key));
    headerLabels = customHeaders.map((h) => (typeof h === 'string' ? h : h.label));
  } else {
    const keySet = new Set<string>();
    rows.forEach((r) => Object.keys(r || {}).forEach((k) => keySet.add(k)));
    headerKeys = Array.from(keySet);
    headerLabels = headerKeys;
  }

  const csvContent = [
    headerLabels.map((l) => `"${String(l ?? '').replace(/"/g, '""')}"`).join(','),
    ...rows.map((row) =>
      headerKeys
        .map((h) => {
          const val = row[h] == null ? '' : String(row[h]);
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',')
    ),
  ].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Parse an RFC-4180 compliant CSV string into an array of objects.
 * Handles quoted fields with embedded commas, double quotes, and newlines.
 */
export function parseCSV(csvText: string): Record<string, string>[] {
  if (!csvText || !csvText.trim()) return [];
  // Strip UTF-8 BOM if present
  const cleanText = csvText.replace(/^\uFEFF/, '').trim();
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let insideQuotes = false;

  for (let i = 0; i < cleanText.length; i++) {
    const char = cleanText[i];
    const nextChar = cleanText[i + 1];

    if (char === '"') {
      if (insideQuotes && nextChar === '"') {
        currentField += '"';
        i++; // skip escaped quote
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === ',' && !insideQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if ((char === '\r' || char === '\n') && !insideQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((f) => f.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((f) => f.length > 0)) {
      rows.push(currentRow);
    }
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.trim());
  const dataRows = rows.slice(1);

  return dataRows.map((row) => {
    const obj: Record<string, string> = {};
    headers.forEach((header, idx) => {
      if (header) {
        obj[header] = row[idx] !== undefined ? row[idx] : '';
      }
    });
    return obj;
  });
}

