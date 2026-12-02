import { useEffect, useMemo, useState } from 'react';

export interface ListLayoutField {
  key: string;
  label?: string;
  visible?: boolean;
  order?: number;
  required?: boolean;
}

export interface SavedListLayoutPayload {
  id?: string | number;
  entity_type?: string;
  layout_type?: string;
  name?: string;
  is_saved?: boolean;
  fields?: ListLayoutField[];
}

export const LIST_VIEW_LAYOUT_UPDATED_EVENT = 'list-view-layout-updated';

export const INVOICE_FIELD_TO_VIEW_KEY: Record<string, string> = {
  invoice_number: 'bill_no',
  customer_name: 'customer',
  issue_date: 'date',
  total_amount: 'amount',
  balance_due: 'balance',
};

export const INVOICE_VIEW_KEY_TO_FIELD: Record<string, string> = {
  bill_no: 'invoice_number',
  customer: 'customer_name',
  date: 'issue_date',
  amount: 'total_amount',
  balance: 'balance_due',
};

export const ENTITY_FIELD_TO_VIEW_ALIASES: Record<string, Record<string, string>> = {
  INVOICES: INVOICE_FIELD_TO_VIEW_KEY,
  QUOTATIONS: { validity_date: 'expiry_date' },
  ORDERS: { fulfillment_status: 'status' },
  EXPENSES: { category: 'category_name', payment_mode: 'payment_method' },
};

/**
 * Normalizes saved Page Layout LIST_VIEW fields into `{ columnOrder, visibleColumns }`
 * for a list view while mapping aliases (e.g., `invoice_number` -> `bill_no`) and preserving
 * saved ordering.
 */
export function normalizeListLayoutToViewColumns(
  fields: ListLayoutField[] | undefined | null,
  allColumnKeys: string[],
  defaultVisibleKeys: string[],
  aliasMap: Record<string, string> = {}
): { columnOrder: string[]; visibleColumns: string[] } {
  const validSet = new Set(allColumnKeys);
  const sorted = Array.isArray(fields)
    ? [...fields].sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999))
    : [];

  const columnOrder: string[] = [];
  const visibleColumns: string[] = [];
  const seen = new Set<string>();

  for (const field of sorted) {
    if (!field || !field.key) continue;
    const mappedKey = validSet.has(field.key)
      ? field.key
      : aliasMap[field.key] && validSet.has(aliasMap[field.key])
        ? aliasMap[field.key]
        : null;
    if (!mappedKey || seen.has(mappedKey)) continue;
    seen.add(mappedKey);
    columnOrder.push(mappedKey);
    if (field.visible !== false) {
      visibleColumns.push(mappedKey);
    }
  }

  const defaultVisibleSet = new Set(defaultVisibleKeys);
  for (const key of allColumnKeys) {
    if (!seen.has(key)) {
      columnOrder.push(key);
      if (defaultVisibleSet.has(key)) {
        visibleColumns.push(key);
      }
    }
  }

  return {
    columnOrder,
    visibleColumns: visibleColumns.length > 0 ? visibleColumns : [...defaultVisibleKeys],
  };
}

export async function fetchSavedListViewLayout(
  entityType: string,
  token: string | null | undefined
): Promise<SavedListLayoutPayload | null> {
  if (!token) return null;
  try {
    const res = await fetch(
      `/api/v1/layouts?entityType=${encodeURIComponent(entityType)}&layoutType=LIST_VIEW`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (!res.ok) return null;
    const json = await res.json();
    const data: SavedListLayoutPayload | undefined = json?.data;
    if (!data || !Array.isArray(data.fields)) return null;
    // Ignore factory defaults so local customizations aren't wiped before user ever saves LIST_VIEW
    if (data.is_saved === false && !data.id) return null;
    return data;
  } catch {
    return null;
  }
}

export function writeLocalListViewCache(
  viewKey: string,
  columnOrder: string[],
  visibleColumns: string[],
  extraKeys?: { orderKey?: string; visibilityKey?: string }
) {
  try {
    localStorage.setItem(`view_col_order_${viewKey}`, JSON.stringify(columnOrder));
    localStorage.setItem(`view_cols_${viewKey}`, JSON.stringify(visibleColumns));
    if (extraKeys?.orderKey) {
      localStorage.setItem(extraKeys.orderKey, JSON.stringify(columnOrder));
    }
    if (extraKeys?.visibilityKey) {
      localStorage.setItem(extraKeys.visibilityKey, JSON.stringify(visibleColumns));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function buildOrderedFieldsPayload(
  columns: { key: string; label: string }[],
  columnOrder: string[],
  visibleColumns: string[],
  aliasToCanonical: Record<string, string> = {}
): ListLayoutField[] {
  const byKey = new Map(columns.map((c) => [c.key, c]));
  const visibleSet = new Set(visibleColumns);
  const orderedKeys = [
    ...columnOrder.filter((k) => byKey.has(k)),
    ...columns.map((c) => c.key).filter((k) => !columnOrder.includes(k)),
  ];

  const seenCanonical = new Set<string>();
  const fields: ListLayoutField[] = [];
  for (const key of orderedKeys) {
    if (key === 'actions') continue;
    const canonicalKey = aliasToCanonical[key] || key;
    if (seenCanonical.has(canonicalKey)) continue;
    seenCanonical.add(canonicalKey);
    const col = byKey.get(key);
    fields.push({
      key: canonicalKey,
      label: col?.label || key,
      visible: visibleSet.has(key),
      order: fields.length,
    });
  }
  return fields;
}

export async function saveListViewLayout(params: {
  entityType: string;
  viewKey: string;
  name?: string;
  columns: { key: string; label: string }[];
  columnOrder: string[];
  visibleColumns: string[];
  token: string | null | undefined;
  aliasToCanonical?: Record<string, string>;
  extraLocalKeys?: { orderKey?: string; visibilityKey?: string };
}): Promise<boolean> {
  const {
    entityType,
    viewKey,
    name,
    columns,
    columnOrder,
    visibleColumns,
    token,
    aliasToCanonical = {},
    extraLocalKeys,
  } = params;

  writeLocalListViewCache(viewKey, columnOrder, visibleColumns, extraLocalKeys);

  const fields = buildOrderedFieldsPayload(columns, columnOrder, visibleColumns, aliasToCanonical);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(LIST_VIEW_LAYOUT_UPDATED_EVENT, {
        detail: { entityType: entityType.toUpperCase(), viewKey, columnOrder, visibleColumns, fields },
      })
    );
  }

  if (!token) return false;
  try {
    const res = await fetch('/api/v1/layouts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        entityType: entityType.toUpperCase(),
        layoutType: 'LIST_VIEW',
        name: name || `${entityType} List View`,
        fields,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function useListViewColumns(params: {
  viewKey: string;
  columns: { key: string; label: string; defaultVisible?: boolean; required?: boolean }[];
  entityType?: string;
  token?: string | null;
}) {
  const { viewKey, columns, entityType, token } = params;
  const allKeys = useMemo(() => columns.map((c) => c.key), [columns]);
  const defaultVisibleKeys = useMemo(
    () => columns.filter((c) => c.defaultVisible !== false).map((c) => c.key),
    [columns]
  );
  const aliasMap = entityType ? ENTITY_FIELD_TO_VIEW_ALIASES[entityType.toUpperCase()] || {} : {};

  const [columnOrder, setColumnOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`view_col_order_${viewKey}`);
      if (saved) {
        const parsed: string[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const valid = parsed.filter((k) => allKeys.includes(k));
          const missing = allKeys.filter((k) => !valid.includes(k));
          return [...valid, ...missing];
        }
      }
    } catch {}
    return allKeys;
  });

  const [visibleColumns, setVisibleColumns] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`view_cols_${viewKey}`);
      if (saved) {
        const parsed: string[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return defaultVisibleKeys;
  });

  useEffect(() => {
    let cancelled = false;
    if (entityType && token) {
      fetchSavedListViewLayout(entityType, token).then((saved) => {
        if (cancelled || !saved?.fields) return;
        const normalized = normalizeListLayoutToViewColumns(
          saved.fields,
          allKeys,
          defaultVisibleKeys,
          aliasMap
        );
        setColumnOrder(normalized.columnOrder);
        setVisibleColumns(normalized.visibleColumns);
        writeLocalListViewCache(viewKey, normalized.columnOrder, normalized.visibleColumns);
      });
    }

    const onLayoutUpdated = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (!detail) return;
      const matchesEntity = entityType && detail.entityType === entityType.toUpperCase();
      if (detail.viewKey !== viewKey && !matchesEntity) return;
      if (Array.isArray(detail.fields)) {
        const normalized = normalizeListLayoutToViewColumns(
          detail.fields,
          allKeys,
          defaultVisibleKeys,
          aliasMap
        );
        setColumnOrder(normalized.columnOrder);
        setVisibleColumns(normalized.visibleColumns);
      } else {
        if (Array.isArray(detail.columnOrder)) setColumnOrder(detail.columnOrder);
        if (Array.isArray(detail.visibleColumns)) setVisibleColumns(detail.visibleColumns);
      }
    };

    window.addEventListener(LIST_VIEW_LAYOUT_UPDATED_EVENT, onLayoutUpdated);
    return () => {
      cancelled = true;
      window.removeEventListener(LIST_VIEW_LAYOUT_UPDATED_EVENT, onLayoutUpdated);
    };
  }, [entityType, token, viewKey]);

  const orderedVisibleColumns = useMemo(() => {
    const visibleSet = new Set(visibleColumns);
    const ordered = columnOrder.filter((k) => visibleSet.has(k) && allKeys.includes(k));
    const orderedSet = new Set(ordered);
    for (const k of visibleColumns) {
      if (!orderedSet.has(k) && allKeys.includes(k)) {
        ordered.push(k);
      }
    }
    return ordered;
  }, [columnOrder, visibleColumns, allKeys]);

  return {
    columnOrder,
    setColumnOrder,
    visibleColumns,
    setVisibleColumns,
    orderedVisibleColumns,
  };
}
