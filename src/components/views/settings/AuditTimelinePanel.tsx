import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Cpu,
  RefreshCw,
  Search,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { notifyError } from '@/lib/notify';
import {
  formatAppDate,
  formatAppTime,
  useUserDateTimePreferences,
  type UserDateFormat,
} from '@/lib/dateTimeFormat';
import type { CustomModuleSummary } from '@/lib/modulesConfig';

export interface AuditEventRow {
  id: string;
  actor_user_id?: string | null;
  actor_name?: string | null;
  actor_email?: string | null;
  action: string;
  target_type: string;
  target_id?: string | null;
  target_label?: string | null;
  target_route_id?: string | null;
  details?: Record<string, any> | string | null;
  ip_address?: string | null;
  occurred_at: string;
}

interface AuditActorFacet {
  id: string;
  name: string;
  email?: string;
}

interface AuditTimelinePanelProps {
  token: string;
  activeCompany: any;
  customModules?: CustomModuleSummary[];
  initialEvents?: AuditEventRow[];
  externalRefreshSignal?: number;
  showToast?: (msg: string, isError?: boolean) => void;
}

type DatePreset = 'ALL' | 'TODAY' | 'YESTERDAY' | 'LAST_7' | 'LAST_30' | 'DATE' | 'RANGE';

const STANDARD_MODULE_OPTIONS = [
  { value: 'INVOICES', label: 'Invoices' },
  { value: 'CUSTOMERS', label: 'Customers' },
  { value: 'PRODUCTS', label: 'Products' },
  { value: 'PAYMENTS', label: 'Payments' },
  { value: 'ORDERS', label: 'Orders' },
  { value: 'QUOTATIONS', label: 'Quotations' },
  { value: 'CREDIT_NOTES', label: 'Credit Notes' },
  { value: 'EXPENSES', label: 'Expenses' },
  { value: 'VENDORS', label: 'Vendors' },
  { value: 'ACCOUNTS', label: 'Accounts' },
  { value: 'TASKS', label: 'Tasks' },
  { value: 'COMMUNICATIONS', label: 'Email & WhatsApp' },
  { value: 'WORKFLOWS', label: 'Workflows & Scheduler' },
  { value: 'SETTINGS', label: 'Settings & Templates' },
  { value: 'SECURITY', label: 'Login & Security' },
  { value: 'BILLING', label: 'Subscription & Billing' },
  { value: 'DATA_ADMIN', label: 'Import / Export / Backup' },
];

const OPERATION_OPTIONS = [
  { value: 'ALL', label: 'All Operations' },
  { value: 'CREATED', label: 'Created / Issued' },
  { value: 'UPDATED', label: 'Updated / Changed' },
  { value: 'DELETED', label: 'Deleted / Archived' },
  { value: 'RESTORED', label: 'Restored' },
  { value: 'SENT', label: 'Sent / Dispatched' },
  { value: 'EXECUTED', label: 'Executed / Run' },
  { value: 'IMPORT_EXPORT', label: 'Imported / Exported' },
  { value: 'SECURITY', label: 'Login / Auth' },
];

const TARGET_LABEL_MAP: Record<string, string> = {
  invoice: 'Invoice',
  invoices: 'Invoice',
  customer: 'Customer',
  customers: 'Customer',
  product: 'Product',
  products: 'Product',
  payment: 'Payment',
  payments: 'Payment',
  order: 'Order',
  orders: 'Order',
  quotation: 'Quotation',
  quotations: 'Quotation',
  credit_note: 'Credit Note',
  credit_notes: 'Credit Note',
  expense: 'Expense',
  expenses: 'Expense',
  vendor: 'Vendor',
  vendors: 'Vendor',
  account: 'Account',
  accounts: 'Account',
  task: 'Task',
  tasks: 'Task',
  message: 'Message',
  communication: 'Message',
  communications: 'Message',
  workflow: 'Workflow',
  workflows: 'Workflow',
  scheduler: 'Scheduled Job',
  record_reminder: 'Reminder',
  company: 'Company',
  company_settings: 'Company Settings',
  template: 'Template',
  templates: 'Template',
  module: 'Module',
  custom_module: 'Custom Module',
  layout: 'Page Layout',
  user: 'User Account',
  session: 'Session',
  saas_coupon: 'Coupon',
  company_subscription: 'Subscription',
  subscription: 'Subscription',
};

const PLAN_LABEL_MAP: Record<string, string> = {
  starter: 'Free Plan',
  growth: 'Growth Plan',
  enterprise: 'Enterprise Plan',
};

const OPAQUE_UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TARGET_HASH_ROUTE_MAP: Record<string, string> = {
  invoice: 'invoices',
  invoices: 'invoices',
  customer: 'customers',
  customers: 'customers',
  product: 'products',
  products: 'products',
  payment: 'payments',
  payments: 'payments',
  order: 'orders',
  orders: 'orders',
  quotation: 'quotations',
  quotations: 'quotations',
  expense: 'expenses',
  expenses: 'expenses',
  vendor: 'vendors',
  vendors: 'vendors',
  task: 'tasks',
  tasks: 'tasks',
};

function parseDetailsObj(raw: AuditEventRow['details']): Record<string, any> {
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof raw === 'object' ? raw : {};
}

function getVerbMeta(actionRaw: string): { verb: string; preposition: string } {
  const act = String(actionRaw || '').toUpperCase();
  if (act === 'AUTH_LOGIN' || act === 'AUTH_OIDC_LOGIN') {
    return { verb: 'Logged in to', preposition: '' };
  }
  if (act === 'AUTH_LOGOUT') {
    return { verb: 'Signed out of', preposition: '' };
  }
  if (act === 'AUTH_REGISTER') {
    return { verb: 'Registered', preposition: '' };
  }
  if (act.includes('RESTORE')) {
    return { verb: 'Restored', preposition: 'named' };
  }
  if (act.includes('DELETE') || act.includes('ARCHIVE') || act.includes('CANCEL') || act.includes('PURGE')) {
    return { verb: act.includes('ARCHIVE') ? 'Archived' : 'Deleted', preposition: 'named' };
  }
  if (act.includes('SENT') || act.includes('SEND') || act.includes('DISPATCH')) {
    return { verb: 'Dispatched', preposition: 'for' };
  }
  if (act.includes('EXECUTE') || act.includes('RUN') || act.includes('COMPLETE') || act.includes('PROCESS')) {
    return { verb: act.includes('COMPLETE') ? 'Completed' : 'Executed', preposition: 'named' };
  }
  if (act.includes('CREATE') || act.includes('ISSUE') || act.includes('ADDED') || act.includes('GENERATE')) {
    return { verb: 'Created', preposition: 'named' };
  }
  if (act.includes('EXPORT')) {
    return { verb: 'Exported', preposition: 'from' };
  }
  if (act.includes('IMPORT')) {
    return { verb: 'Imported', preposition: 'into' };
  }
  if (act.includes('UPDATE') || act.includes('EDIT') || act.includes('CHANGE') || act.includes('SWITCH') || act.includes('STATUS')) {
    return { verb: 'Updated', preposition: 'named' };
  }
  const readable = act.replace(/_/g, ' ').toLowerCase();
  return {
    verb: readable.charAt(0).toUpperCase() + readable.slice(1),
    preposition: 'on',
  };
}

function extractRecordName(evt: AuditEventRow, details: Record<string, any>): string {
  if (evt.target_label && String(evt.target_label).trim() !== '') {
    return String(evt.target_label).trim();
  }
  const rawPlan = String(details.planId || details.plan_id || '').trim().toLowerCase();
  if (details.planName && String(details.planName).trim() !== '') {
    return String(details.planName).trim();
  }
  if (rawPlan) {
    return PLAN_LABEL_MAP[rawPlan] || `${rawPlan.charAt(0).toUpperCase()}${rawPlan.slice(1)} Plan`;
  }
  const candidates = [
    details.invoiceNumber,
    details.invoice_number,
    details.displayName,
    details.display_name,
    details.customerName,
    details.customer_name,
    details.productName,
    details.product_name,
    details.paymentNumber,
    details.payment_number,
    details.orderNumber,
    details.order_number,
    details.quotationNumber,
    details.quotation_number,
    details.creditNoteNumber,
    details.dispatchNumber,
    details.templateName,
    details.template_name,
    details.workflowName,
    details.title,
    details.name,
    details.recipient,
    details.email,
    details.couponCode,
    details.code,
  ];
  for (const val of candidates) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  if (evt.target_id) {
    const idStr = String(evt.target_id).trim();
    if (!OPAQUE_UUID_REGEX.test(idStr)) {
      return idStr;
    }
  }
  return '';
}

function formatDateGroupHeader(dateObj: Date, dateFormat: UserDateFormat): string {
  const now = new Date();
  const todayKey = now.toDateString();
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  const yestKey = yest.toDateString();
  const formatted = formatAppDate(dateObj, dateFormat);
  if (dateObj.toDateString() === todayKey) return `Today · ${formatted}`;
  if (dateObj.toDateString() === yestKey) return `Yesterday · ${formatted}`;
  return formatted;
}

function localDayBoundsIso(dateStr: string): { startAt?: string; endAt?: string } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return {};
  const [y, m, d] = dateStr.split('-').map(Number);
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const end = new Date(y, m - 1, d, 23, 59, 59, 999);
  return { startAt: start.toISOString(), endAt: end.toISOString() };
}

function computePresetBounds(preset: DatePreset, specificDate: string, rangeStart: string, rangeEnd: string) {
  const now = new Date();
  const toYmd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  if (preset === 'TODAY') {
    return localDayBoundsIso(toYmd(now));
  }
  if (preset === 'YESTERDAY') {
    const y = new Date(now);
    y.setDate(now.getDate() - 1);
    return localDayBoundsIso(toYmd(y));
  }
  if (preset === 'LAST_7') {
    const start = new Date(now);
    start.setDate(now.getDate() - 6);
    const s = localDayBoundsIso(toYmd(start)).startAt;
    const e = localDayBoundsIso(toYmd(now)).endAt;
    return { startAt: s, endAt: e };
  }
  if (preset === 'LAST_30') {
    const start = new Date(now);
    start.setDate(now.getDate() - 29);
    const s = localDayBoundsIso(toYmd(start)).startAt;
    const e = localDayBoundsIso(toYmd(now)).endAt;
    return { startAt: s, endAt: e };
  }
  if (preset === 'DATE' && specificDate) {
    return localDayBoundsIso(specificDate);
  }
  if (preset === 'RANGE') {
    return {
      startAt: rangeStart ? localDayBoundsIso(rangeStart).startAt : undefined,
      endAt: rangeEnd ? localDayBoundsIso(rangeEnd).endAt : undefined,
    };
  }
  return {};
}

export const AuditTimelinePanel: React.FC<AuditTimelinePanelProps> = ({
  token,
  activeCompany,
  customModules = [],
  initialEvents = [],
  externalRefreshSignal = 0,
  showToast,
}) => {
  const [events, setEvents] = useState<AuditEventRow[]>(initialEvents);
  const [total, setTotal] = useState<number>(initialEvents.length);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [actorFacets, setActorFacets] = useState<AuditActorFacet[]>([]);
  const [hasSystemEvents, setHasSystemEvents] = useState<boolean>(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Filters
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');
  const [operationFilter, setOperationFilter] = useState<string>('ALL');
  const [actorFilter, setActorFilter] = useState<string>('ALL');
  const [datePreset, setDatePreset] = useState<DatePreset>('ALL');
  const [specificDate, setSpecificDate] = useState<string>('');
  const [rangeStart, setRangeStart] = useState<string>('');
  const [rangeEnd, setRangeEnd] = useState<string>('');
  const [searchInput, setSearchInput] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const { dateFormat, timeFormat } = useUserDateTimePreferences();

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const moduleOptions = useMemo(() => {
    const custom = customModules
      .filter((m) => !m.status || String(m.status).toUpperCase() === 'ACTIVE')
      .map((m) => ({
        value: m.api_name,
        label: m.label_plural || m.label_singular || m.api_name,
      }));
    return [...STANDARD_MODULE_OPTIONS, ...custom];
  }, [customModules]);

  const customModuleLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of customModules) {
      map[String(m.api_name || '').toLowerCase()] = m.label_singular || m.label_plural || m.api_name;
    }
    return map;
  }, [customModules]);

  const fetchTimeline = useCallback(
    async (offsetVal = 0, append = false) => {
      if (!token) return;
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams();
        params.set('limit', '50');
        params.set('offset', String(offsetVal));
        params.set('includeFacets', '1');
        if (moduleFilter !== 'ALL') params.set('module', moduleFilter);
        if (operationFilter !== 'ALL') params.set('operation', operationFilter);
        if (actorFilter !== 'ALL') params.set('actor', actorFilter);
        if (debouncedSearch) params.set('search', debouncedSearch);

        const bounds = computePresetBounds(datePreset, specificDate, rangeStart, rangeEnd);
        if (bounds.startAt) params.set('startAt', bounds.startAt);
        if (bounds.endAt) params.set('endAt', bounds.endAt);

        const res = await fetch(`/api/v1/audit-events?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json?.error?.message || 'Failed to load audit timeline.');
        }

        const rows: AuditEventRow[] = Array.isArray(json.data) ? json.data : [];
        setEvents((prev) => (append ? [...prev, ...rows] : rows));
        setTotal(Number(json.pagination?.total ?? rows.length));
        setHasMore(Boolean(json.pagination?.hasMore));
        if (json.facets) {
          setActorFacets(Array.isArray(json.facets.actors) ? json.facets.actors : []);
          if (typeof json.facets.hasSystemEvents === 'boolean') {
            setHasSystemEvents(json.facets.hasSystemEvents);
          }
        }
      } catch (err: any) {
        const msg = err?.message || 'Failed to load audit timeline.';
        if (showToastRef.current) showToastRef.current(msg, true);
        else notifyError(msg);
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [
      token,
      moduleFilter,
      operationFilter,
      actorFilter,
      datePreset,
      specificDate,
      rangeStart,
      rangeEnd,
      debouncedSearch,
    ]
  );

  useEffect(() => {
    fetchTimeline(0, false);
  }, [fetchTimeline, activeCompany?.id, externalRefreshSignal]);

  const hasActiveFilters = Boolean(
    moduleFilter !== 'ALL' ||
      operationFilter !== 'ALL' ||
      actorFilter !== 'ALL' ||
      datePreset !== 'ALL' ||
      debouncedSearch
  );

  const resetFilters = () => {
    setModuleFilter('ALL');
    setOperationFilter('ALL');
    setActorFilter('ALL');
    setDatePreset('ALL');
    setSpecificDate('');
    setRangeStart('');
    setRangeEnd('');
    setSearchInput('');
    setDebouncedSearch('');
  };

  const groupedTimeline = useMemo(() => {
    const groups: Array<{ dateKey: string; header: string; items: AuditEventRow[] }> = [];
    const byKey = new Map<string, { dateKey: string; header: string; items: AuditEventRow[] }>();

    for (const evt of events) {
      const d = new Date(evt.occurred_at || Date.now());
      const dateKey = d.toDateString();
      let grp = byKey.get(dateKey);
      if (!grp) {
        grp = { dateKey, header: formatDateGroupHeader(d, dateFormat), items: [] };
        byKey.set(dateKey, grp);
        groups.push(grp);
      }
      grp.items.push(evt);
    }
    return groups;
  }, [events, dateFormat]);

  return (
    <div className="space-y-4">
      {/* Compact Single-Row Filter Bar */}
      <div className="bg-card border border-border rounded-xl p-3.5 shadow-2xs space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search record, action, or user..."
              className="w-full h-8 pl-9 pr-8 text-xs bg-background border border-border rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear audit search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by module"
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value)}
            className="h-8 px-2.5 text-xs bg-background border border-border rounded-lg text-foreground cursor-pointer"
          >
            <option value="ALL">All Modules</option>
            {moduleOptions.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by operation"
            value={operationFilter}
            onChange={(e) => setOperationFilter(e.target.value)}
            className="h-8 px-2.5 text-xs bg-background border border-border rounded-lg text-foreground cursor-pointer"
          >
            {OPERATION_OPTIONS.map((op) => (
              <option key={op.value} value={op.value}>
                {op.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by user or system"
            value={actorFilter}
            onChange={(e) => setActorFilter(e.target.value)}
            className="h-8 px-2.5 text-xs bg-background border border-border rounded-lg text-foreground cursor-pointer max-w-[190px]"
          >
            <option value="ALL">Performed By: Anyone</option>
            {hasSystemEvents && <option value="SYSTEM">System / Automation</option>}
            {actorFacets.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by date or date range"
            value={datePreset}
            onChange={(e) => setDatePreset(e.target.value as DatePreset)}
            className="h-8 px-2.5 text-xs bg-background border border-border rounded-lg text-foreground cursor-pointer"
          >
            <option value="ALL">Any Date</option>
            <option value="TODAY">Today</option>
            <option value="YESTERDAY">Yesterday</option>
            <option value="LAST_7">Last 7 Days</option>
            <option value="LAST_30">Last 30 Days</option>
            <option value="DATE">Specific Date</option>
            <option value="RANGE">Date Range</option>
          </select>

          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={resetFilters} className="h-8 text-xs px-2.5">
              Reset
            </Button>
          )}

          <div className="ml-auto flex items-center gap-2">
            <span className="text-[11px] font-mono text-muted-foreground">
              {events.length} / {total}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fetchTimeline(0, false)}
              disabled={loading}
              className="h-8 gap-1.5 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </Button>
          </div>
        </div>

        {(datePreset === 'DATE' || datePreset === 'RANGE') && (
          <div className="flex flex-wrap items-end gap-3 pt-2.5 border-t border-border/60 text-xs">
            {datePreset === 'DATE' ? (
              <div className="w-44">
                <label className="block text-[11px] text-muted-foreground mb-1">Date</label>
                <DatePicker value={specificDate} onChange={setSpecificDate} size="sm" placeholder="Select date" />
              </div>
            ) : (
              <>
                <div className="w-44">
                  <label className="block text-[11px] text-muted-foreground mb-1">From Date</label>
                  <DatePicker value={rangeStart} onChange={setRangeStart} size="sm" placeholder="From date" />
                </div>
                <div className="w-44">
                  <label className="block text-[11px] text-muted-foreground mb-1">To Date</label>
                  <DatePicker value={rangeEnd} onChange={setRangeEnd} size="sm" placeholder="To date" />
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Zoho-Style Chronological Activity Timeline */}
      <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
        {loading && events.length === 0 ? (
          <div className="py-12 text-center text-xs text-muted-foreground">
            Loading audit timeline...
          </div>
        ) : groupedTimeline.length === 0 ? (
          <div className="py-14 text-center space-y-2 text-muted-foreground">
            <ShieldCheck className="h-8 w-8 mx-auto opacity-30" />
            <p className="text-sm font-semibold text-foreground">No activity recorded</p>
            <p className="text-xs">Try adjusting the module, operation, actor, or date filter.</p>
          </div>
        ) : (
          <div className="divide-y divide-border/70">
            {groupedTimeline.map((group) => (
              <div key={group.dateKey}>
                <div className="px-4 py-2.5 bg-muted/40 border-b border-border/60 text-[13px] font-semibold text-foreground">
                  {group.header}
                </div>

                <div className="divide-y divide-border/40">
                  {group.items.map((evt) => {
                    const details = parseDetailsObj(evt.details);
                    const occurredDate = new Date(evt.occurred_at || Date.now());
                    const timeStr = formatAppTime(occurredDate, { timeFormat });
                    const isSystem = !evt.actor_user_id;
                    const actorLabel = isSystem
                      ? 'System'
                      : evt.actor_name || evt.actor_email || 'Team Member';
                    const targetKey = String(evt.target_type || '').toLowerCase();
                    const moduleLabel =
                      TARGET_LABEL_MAP[targetKey] ||
                      customModuleLabelMap[targetKey] ||
                      String(evt.target_type || 'Record').replace(/_/g, ' ');
                    const { verb, preposition } = getVerbMeta(evt.action);
                    const recordName = extractRecordName(evt, details);
                    const hashRoute = TARGET_HASH_ROUTE_MAP[targetKey];
                    const routeTargetId = evt.target_route_id || evt.target_id;
                    const canLink = Boolean(hashRoute && routeTargetId);
                    const isExpanded = expandedId === evt.id;

                    const summaryEntries = Object.entries(details).filter(
                      ([, v]) => v !== null && v !== undefined && v !== '' && typeof v !== 'object'
                    );

                    return (
                      <div key={evt.id} className="hover:bg-muted/25 transition-colors">
                        <div className="w-full px-4 py-3 flex items-start gap-3 text-sm">
                          <span className="w-20 shrink-0 font-mono text-xs text-muted-foreground pt-0.5 whitespace-nowrap">
                            {timeStr}
                          </span>

                          <div
                            onClick={() => setExpandedId(isExpanded ? null : evt.id)}
                            className="flex-1 min-w-0 leading-relaxed text-foreground cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                              {isSystem ? (
                                <Cpu className="h-3.5 w-3.5 text-muted-foreground inline shrink-0" />
                              ) : (
                                <UserIcon className="h-3.5 w-3.5 text-muted-foreground inline shrink-0" />
                              )}
                              <span>{actorLabel}</span>
                            </span>{' '}
                            <span className="text-muted-foreground">{verb}</span>{' '}
                            <span className="text-foreground">{moduleLabel}</span>
                            {recordName && (
                              <>
                                {preposition ? (
                                  <span className="text-muted-foreground"> {preposition} </span>
                                ) : (
                                  ' '
                                )}
                                {canLink ? (
                                  <a
                                    href={`#/${hashRoute}/${encodeURIComponent(String(routeTargetId))}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="font-semibold text-primary hover:underline"
                                  >
                                    {recordName}
                                  </a>
                                ) : (
                                  <span className="font-semibold text-foreground">{recordName}</span>
                                )}
                              </>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => setExpandedId(isExpanded ? null : evt.id)}
                            aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
                            className="shrink-0 text-muted-foreground hover:text-foreground pt-0.5 cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronDown className="h-4 w-4" />
                            ) : (
                              <ChevronRight className="h-4 w-4" />
                            )}
                          </button>
                        </div>

                        {isExpanded && (
                          <div className="px-4 pb-3 pl-[6.75rem] text-xs">
                            <div className="rounded-lg bg-muted/40 border border-border/70 p-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-4 gap-y-1.5">
                              <div>
                                <span className="text-muted-foreground">Operation:</span>{' '}
                                <span className="font-mono font-semibold text-foreground">{evt.action}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">Module:</span>{' '}
                                <span className="font-medium text-foreground">{moduleLabel}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">Target ID:</span>{' '}
                                <span className="font-mono text-foreground">{evt.target_id || 'company'}</span>
                              </div>
                              {evt.actor_email && (
                                <div>
                                  <span className="text-muted-foreground">Actor Email:</span>{' '}
                                  <span className="text-foreground">{evt.actor_email}</span>
                                </div>
                              )}
                              {evt.ip_address && (
                                <div>
                                  <span className="text-muted-foreground">IP Address:</span>{' '}
                                  <span className="font-mono text-foreground">{evt.ip_address}</span>
                                </div>
                              )}
                              {summaryEntries.slice(0, 8).map(([k, v]) => (
                                <div key={k} className="truncate" title={String(v)}>
                                  <span className="text-muted-foreground">{k.replace(/_/g, ' ')}:</span>{' '}
                                  <span className="text-foreground">{String(v)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {hasMore && (
          <div className="p-3 border-t border-border bg-muted/20 text-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={loadingMore}
              onClick={() => fetchTimeline(events.length, true)}
              className="h-8 text-xs"
            >
              {loadingMore ? 'Loading older events...' : 'Load Older Events'}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
