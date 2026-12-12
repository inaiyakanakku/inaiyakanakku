import React, { useState } from 'react';
import {
  FileText,
  CreditCard,
  Clock,
  BarChart2,
  AlertTriangle,
  CheckSquare,
  MessageSquare,
  ArrowRight,
  ChevronRight,
  UserPlus,
  MoreVertical,
  Activity,
  Mail,
  Check,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  KpiCard,
  ChartCard,
  AreaTrend,
  BarCompare,
  DonutBreakdown,
  type DonutSlice,
} from '@/components/ui/chart';
import { formatAppDate, useUserDateTimePreferences } from '@/lib/dateTimeFormat';

export interface DashboardMetricsData {
  invoicesSummary?: {
    totalCount: number;
    invoicedTotal: number;
    collectedTotal: number;
    outstandingTotal: number;
    overdueCount: number;
    overdueAmount: number;
    followUpCount: number;
    followUpAmount: number;
  };
  paymentsSummary?: {
    pendingCount: number;
  };
  quotationsSummary?: {
    awaitingCount: number;
    openDealsCount: number;
    wonDealsCount: number;
    openPipelineTotal: number;
    wonPipelineTotal: number;
    pipelineTotal: number;
    stages: DonutSlice[];
  };
  tasksSummary?: {
    dueTodayCount: number;
    highPriorityDueCount: number;
  };
  upcomingTasks?: Array<{
    id: string;
    title: string;
    dueDate: string | null;
    priority: string;
    status: string;
  }>;
  recentInvoices?: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    issueDate: string;
    dueDate: string | null;
    grandTotal: number;
    status: string;
  }>;
  monthlySeries?: Array<{
    month: string;
    invoiced: number;
    collected: number;
    outstanding: number;
  }>;
  recentActivity?: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    occurredAt: string;
  }>;
}

interface OverviewDashboardProps {
  userName?: string;
  companyName?: string;
  currency?: string;
  metrics?: DashboardMetricsData | null;
  onNavigateTab: (tab: string, subTab?: string) => void;
  onNewInvoice?: () => void;
  onAddCustomer?: () => void;
  onCreateTask?: () => void;
  onRecordPayment?: () => void;
}

function formatMoney(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = currency === '₹' ? 'en-IN' : 'en-US';
  return `${currency}${safe.toLocaleString(locale, { maximumFractionDigits: 0 })}`;
}

function formatShortDate(raw?: string | null): string {
  if (!raw) return '—';
  const formatted = formatAppDate(raw);
  return formatted || String(raw);
}

export function OverviewDashboardView({
  userName = 'User',
  companyName = 'Your Workspace',
  currency = '₹',
  metrics,
  onNavigateTab,
  onNewInvoice,
  onAddCustomer,
  onCreateTask,
  onRecordPayment,
}: OverviewDashboardProps) {
  useUserDateTimePreferences();
  const [dashboardMode, setDashboardMode] = useState<'business' | 'operations'>('business');
  const [dateRange, setDateRange] = useState('this-month');
  const [trendMetric, setTrendMetric] = useState<'6m' | '12m'>('6m');
  const [chartType, setChartType] = useState<'bars' | 'trend'>('bars');
  const [completedTaskIds, setCompletedTaskIds] = useState<Record<string, boolean>>({});

  const inv = metrics?.invoicesSummary;
  const pay = metrics?.paymentsSummary;
  const quo = metrics?.quotationsSummary;
  const tsk = metrics?.tasksSummary;

  const invoicedTotal = inv?.invoicedTotal ?? 0;
  const collectedTotal = inv?.collectedTotal ?? 0;
  const outstandingTotal = inv?.outstandingTotal ?? 0;
  const pipelineTotal = quo?.pipelineTotal ?? 0;

  const chartData6M = (metrics?.monthlySeries && metrics.monthlySeries.length > 0)
    ? metrics.monthlySeries
    : [
        { month: 'Jan', invoiced: 0, collected: 0, outstanding: 0 },
        { month: 'Feb', invoiced: 0, collected: 0, outstanding: 0 },
        { month: 'Mar', invoiced: 0, collected: 0, outstanding: 0 },
        { month: 'Apr', invoiced: 0, collected: 0, outstanding: 0 },
        { month: 'May', invoiced: 0, collected: 0, outstanding: 0 },
        { month: 'Jun', invoiced: 0, collected: 0, outstanding: 0 },
      ];

  const hasChartActivity = chartData6M.some((m) => m.invoiced > 0 || m.collected > 0);
  const pipelineSlices: DonutSlice[] = quo?.stages || [];
  const recentInvoices = metrics?.recentInvoices || [];
  const upcomingTasks = metrics?.upcomingTasks || [];
  const recentActivity = metrics?.recentActivity || [];

  const toggleTask = (id: string) => {
    setCompletedTaskIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-in fade-in duration-300">
      {/* =========================================================================
          PAGE HEADER: Greeting, Subtitle, Date Filters & Quick Actions
      ========================================================================= */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-1">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            Good morning, {userName} <span className="animate-wiggle">👋</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Here&apos;s your business overview across billing, collections, and pipeline for{' '}
            <strong className="text-foreground">{companyName}</strong>.
          </p>
        </div>

        {/* Action Controls & Date Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Layro Segmented Mode Switch */}
          <Tabs
            value={dashboardMode}
            onValueChange={(v) => setDashboardMode(v as 'business' | 'operations')}
          >
            <TabsList variant="segmented" className="h-8.5">
              <TabsTrigger value="business" className="text-xs px-2.5">
                Business
              </TabsTrigger>
              <TabsTrigger value="operations" className="text-xs px-2.5">
                Operations
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {/* Date Range Dropdown */}
          <div className="relative">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="h-8.5 text-xs font-medium bg-card border border-border rounded-lg pl-3 pr-7 py-1 text-foreground focus:ring-1 focus:ring-primary shadow-2xs cursor-pointer"
            >
              <option value="this-month">📅 This month</option>
              <option value="last-month">📅 Last month</option>
              <option value="last-30">📅 Last 30 days</option>
              <option value="this-quarter">📅 This quarter</option>
              <option value="custom">📅 01 Nov 2025 - 30 Nov 2025</option>
            </select>
          </div>

          {/* Quick Action Buttons */}
          <Button
            size="sm"
            variant="outline"
            onClick={onNewInvoice || (() => onNavigateTab('invoices'))}
            className="h-8.5 gap-1.5 text-xs font-medium shadow-2xs"
          >
            <FileText className="h-3.5 w-3.5 text-primary" />
            <span>New invoice</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={onAddCustomer || (() => onNavigateTab('customers'))}
            className="h-8.5 gap-1.5 text-xs font-medium shadow-2xs"
          >
            <UserPlus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Add customer</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={onCreateTask || (() => onNavigateTab('tasks'))}
            className="h-8.5 gap-1.5 text-xs font-medium shadow-2xs"
          >
            <CheckSquare className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
            <span>Create task</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            onClick={onRecordPayment || (() => onNavigateTab('payments'))}
            className="h-8.5 gap-1.5 text-xs font-medium shadow-2xs"
          >
            <CreditCard className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />
            <span>Record payment</span>
          </Button>
        </div>
      </div>

      {/* =========================================================================
          ROW 1: FOUR LAYRO PRO EXECUTIVE KPI CARDS
      ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Invoice value issued */}
        <KpiCard
          label="Invoice value issued"
          value={formatMoney(invoicedTotal, currency)}
          delta={0}
          period={`${inv?.totalCount ?? 0} total invoices`}
          good="up"
          trend={chartData6M.map((m) => m.invoiced)}
          className="cursor-pointer hover:border-primary/50 hover:shadow-xs transition-all"
          onClick={() => onNavigateTab('invoices')}
        />

        {/* KPI 2: Payments collected */}
        <KpiCard
          label="Payments collected"
          value={formatMoney(collectedTotal, currency)}
          delta={0}
          period="received to date"
          good="up"
          trend={chartData6M.map((m) => m.collected)}
          className="cursor-pointer hover:border-primary/50 hover:shadow-xs transition-all"
          onClick={() => onNavigateTab('payments')}
        />

        {/* KPI 3: Outstanding balance */}
        <KpiCard
          label="Outstanding balance"
          value={formatMoney(outstandingTotal, currency)}
          delta={0}
          period={`${inv?.overdueCount ?? 0} overdue`}
          good="down"
          trend={chartData6M.map((m) => m.outstanding)}
          className="cursor-pointer hover:border-primary/50 hover:shadow-xs transition-all"
          onClick={() => onNavigateTab('invoices')}
        />

        {/* KPI 4: Open quotations / pipeline */}
        <KpiCard
          label="Open quotations"
          value={formatMoney(quo?.openPipelineTotal ?? 0, currency)}
          delta={0}
          period={`${quo?.openDealsCount ?? 0} active quotes`}
          good="up"
          trend={[0, 0, 0, 0, 0, quo?.openPipelineTotal ?? 0]}
          className="cursor-pointer hover:border-primary/50 hover:shadow-xs transition-all"
          onClick={() => onNavigateTab('quotations')}
        />
      </div>

      {/* =========================================================================
          ROW 2: LAYRO PRO CHARTS, SALES PIPELINE & NEEDS ATTENTION
      ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Layro Pro Invoiced vs Collected ChartCard (5 Cols) */}
        <div className="lg:col-span-5 flex flex-col">
          <ChartCard
            title="Invoiced vs Collected"
            subtitle="Revenue progression comparison"
            className="flex-1"
            actions={
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-border p-0.5 bg-muted/60 text-xs">
                  <button
                    type="button"
                    onClick={() => setChartType('bars')}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all cursor-pointer ${
                      chartType === 'bars'
                        ? 'pill-active-theme shadow-xs font-bold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Bars
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartType('trend')}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all cursor-pointer ${
                      chartType === 'trend'
                        ? 'pill-active-theme shadow-xs font-bold'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    Trend
                  </button>
                </div>
                <select
                  value={trendMetric}
                  onChange={(e) => setTrendMetric(e.target.value as any)}
                  className="h-7 text-xs bg-muted/50 border border-border rounded px-2 text-foreground cursor-pointer"
                >
                  <option value="6m">6 Months</option>
                  <option value="12m">12 Months</option>
                </select>
              </div>
            }
          >
            {!hasChartActivity ? (
              <div className="h-[195px] flex flex-col items-center justify-center text-center px-4 gap-2">
                <BarChart2 className="h-7 w-7 text-muted-foreground/50" />
                <div className="text-xs font-medium text-foreground">No invoice or payment activity yet</div>
                <p className="text-[11px] text-muted-foreground max-w-xs">
                  Create your first invoice or record a payment to see monthly revenue comparisons here.
                </p>
                {onNewInvoice && (
                  <Button type="button" size="sm" variant="outline" onClick={onNewInvoice} className="h-7 text-xs mt-1">
                    Create First Invoice
                  </Button>
                )}
              </div>
            ) : chartType === 'bars' ? (
              <BarCompare
                data={chartData6M}
                xKey="month"
                series={[
                  { key: 'invoiced', label: 'Invoiced', slot: 1 },
                  { key: 'collected', label: 'Collected', slot: 2 },
                ]}
                format={(v) => formatMoney(v, currency)}
                height={195}
                description="Comparison of invoiced revenue and collected payments over the last 6 months."
              />
            ) : (
              <AreaTrend
                data={chartData6M}
                xKey="month"
                series={[
                  { key: 'invoiced', label: 'Invoiced', slot: 1 },
                  { key: 'collected', label: 'Collected', slot: 2 },
                ]}
                format={(v) => formatMoney(v, currency)}
                height={195}
                description="Trend line progression of invoiced revenue and collected payments."
              />
            )}
          </ChartCard>
        </div>

        {/* Center: Quotations & Sales Pipeline with DonutBreakdown (4 Cols) */}
        <div className="lg:col-span-4 flex flex-col">
          <ChartCard
            title="Quotations Pipeline"
            subtitle="Quote distribution across stages"
            className="flex-1"
            actions={
              <Badge tone="outline" className="text-[10px] font-mono">
                {formatMoney(pipelineTotal, currency)} Total
              </Badge>
            }
          >
            {pipelineSlices.length === 0 ? (
              <div className="h-[220px] flex flex-col items-center justify-center text-center px-4 gap-2">
                <FileText className="h-7 w-7 text-muted-foreground/50" />
                <div className="text-xs font-medium text-foreground">No quotations yet</div>
                <p className="text-[11px] text-muted-foreground max-w-xs">
                  Send quotes and estimates to track your pipeline stages here.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => onNavigateTab('quotations')}
                  className="h-7 text-xs mt-1"
                >
                  Go to Quotations
                </Button>
              </div>
            ) : (
              <div className="py-1 flex flex-col items-center">
                <DonutBreakdown
                  data={pipelineSlices}
                  format={(v) => formatMoney(v, currency)}
                  centerLabel="Pipeline"
                  size={165}
                  description="Distribution of quotation values across stages."
                />
                <div className="w-full grid grid-cols-2 gap-1.5 mt-3 pt-3 border-t border-border/60 text-xs">
                  <div
                    onClick={() => onNavigateTab('quotations')}
                    className="p-1.5 rounded hover:bg-muted/40 cursor-pointer transition-colors"
                  >
                    <span className="text-[11px] text-muted-foreground block">Draft &amp; Sent</span>
                    <strong className="text-foreground font-semibold">
                      {quo?.openDealsCount ?? 0} Quotes • {formatMoney(quo?.openPipelineTotal ?? 0, currency)}
                    </strong>
                  </div>
                  <div
                    onClick={() => onNavigateTab('quotations')}
                    className="p-1.5 rounded hover:bg-muted/40 cursor-pointer transition-colors text-right"
                  >
                    <span className="text-[11px] text-muted-foreground block">Accepted &amp; Converted</span>
                    <strong className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      {quo?.wonDealsCount ?? 0} Quotes • {formatMoney(quo?.wonPipelineTotal ?? 0, currency)}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </ChartCard>
        </div>

        {/* Right: Needs Attention & Action Alerts (3 Cols) */}
        <div className="lg:col-span-3 bg-card border border-border rounded-xl p-4.5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-border/60">
            <div>
              <h3 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-500" /> Needs Attention
              </h3>
              <p className="text-[11px] text-muted-foreground">Actionable exceptions</p>
            </div>
            <button
              onClick={() => onNavigateTab('invoices')}
              className="text-xs text-primary hover:underline font-semibold"
            >
              View all
            </button>
          </div>

          {(() => {
            const alerts = [
              (inv?.overdueCount ?? 0) > 0 && {
                icon: <AlertTriangle className="h-4 w-4 text-rose-500" />,
                title: `${inv?.overdueCount} invoice${inv?.overdueCount === 1 ? '' : 's'} overdue`,
                sub: formatMoney(inv?.overdueAmount ?? 0, currency),
                badge: String(inv?.overdueCount ?? 0),
                tone: 'destructive' as const,
                tab: 'invoices',
              },
              (pay?.pendingCount ?? 0) > 0 && {
                icon: <Clock className="h-4 w-4 text-amber-500" />,
                title: 'Payments pending',
                sub: 'Awaiting confirmation',
                badge: String(pay?.pendingCount ?? 0),
                tone: 'warning' as const,
                tab: 'payments',
              },
              (quo?.awaitingCount ?? 0) > 0 && {
                icon: <FileText className="h-4 w-4 text-primary" />,
                title: 'Quotes awaiting response',
                sub: 'Follow up required',
                badge: String(quo?.awaitingCount ?? 0),
                tone: 'info' as const,
                tab: 'quotations',
              },
              (tsk?.dueTodayCount ?? 0) > 0 && {
                icon: <CheckSquare className="h-4 w-4 text-emerald-500" />,
                title: 'Tasks due today',
                sub: `${tsk?.highPriorityDueCount ?? 0} high priority`,
                badge: String(tsk?.dueTodayCount ?? 0),
                tone: 'success' as const,
                tab: 'tasks',
              },
            ].filter(Boolean) as Array<{
              icon: React.ReactNode;
              title: string;
              sub: string;
              badge: string;
              tone: 'destructive' | 'warning' | 'info' | 'success';
              tab: string;
            }>;

            if (alerts.length === 0 && (inv?.followUpCount ?? 0) === 0) {
              return (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-2 gap-2">
                  <div className="w-9 h-9 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Check className="h-4 w-4" />
                  </div>
                  <div className="text-xs font-semibold text-foreground">All caught up</div>
                  <p className="text-[11px] text-muted-foreground">
                    No overdue invoices, pending payments, or urgent tasks right now.
                  </p>
                </div>
              );
            }

            return (
              <div className="flex-1 flex flex-col justify-between">
                {(inv?.followUpCount ?? 0) > 0 && (
                  <div
                    onClick={() => onNavigateTab('invoices')}
                    className="my-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-between cursor-pointer hover:bg-amber-500/15 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 text-xs text-foreground">
                      <span className="text-base">🔔</span>
                      <div>
                        <strong className="block font-semibold">
                          {inv?.followUpCount} invoice{inv?.followUpCount === 1 ? '' : 's'} need follow-up
                        </strong>
                        <span className="text-[11px] text-muted-foreground">
                          Total unpaid balance {formatMoney(inv?.followUpAmount ?? 0, currency)}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  </div>
                )}

                <div className="space-y-1.5 mt-2">
                  {alerts.map((alert, idx) => (
                    <div
                      key={idx}
                      onClick={() => onNavigateTab(alert.tab)}
                      className="p-2 rounded-lg hover:bg-muted/50 flex items-center justify-between cursor-pointer transition-colors text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-md bg-muted flex items-center justify-center shrink-0">
                          {alert.icon}
                        </div>
                        <div>
                          <span className="font-semibold text-foreground">{alert.title}</span>
                          <span className="block text-[11px] text-muted-foreground">{alert.sub}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Badge tone={alert.tone} size="sm">
                          {alert.badge}
                        </Badge>
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* =========================================================================
          ROW 3: RECENT INVOICES TABLE & UPCOMING TASKS / RECENT ACTIVITY
      ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Recent Invoices Table (8 Cols) */}
        <div className="lg:col-span-8 bg-card border border-border rounded-xl p-5 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-border/60">
            <div>
              <h3 className="font-bold text-sm text-foreground">Recent invoices</h3>
              <p className="text-[11px] text-muted-foreground">
                Latest customer billing records
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('invoices')}
              className="text-xs text-primary hover:underline font-semibold flex items-center gap-1"
            >
              View all <ArrowRight className="h-3 w-3" />
            </button>
          </div>

          <div className="overflow-x-auto my-2">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border/60 text-muted-foreground font-medium">
                  <th className="py-2.5 px-3">Invoice #</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Issue Date</th>
                  <th className="py-2.5 px-3">Due Date</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/40">
                {recentInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-muted-foreground">
                      <div className="flex flex-col items-center gap-2">
                        <FileText className="h-6 w-6 text-muted-foreground/50" />
                        <span className="font-medium text-foreground">No invoices created yet</span>
                        <span>Create your first invoice to start tracking billing here.</span>
                        {onNewInvoice && (
                          <Button type="button" size="sm" variant="outline" onClick={onNewInvoice} className="h-7 text-xs mt-1">
                            Create Invoice
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  recentInvoices.map((row) => {
                    const st = String(row.status || 'ISSUED').toUpperCase();
                    const tone: 'success' | 'warning' | 'destructive' | 'info' =
                      st === 'PAID'
                        ? 'success'
                        : st === 'OVERDUE'
                        ? 'destructive'
                        : st === 'PARTIALLY_PAID'
                        ? 'info'
                        : 'warning';
                    return (
                      <tr
                        key={row.id}
                        className="hover:bg-muted/40 transition-colors group cursor-pointer"
                        onClick={() => onNavigateTab('invoices')}
                      >
                        <td className="py-3 px-3 font-semibold text-primary group-hover:underline">
                          {row.invoiceNumber}
                        </td>
                        <td className="py-3 px-3 font-medium text-foreground">{row.customerName}</td>
                        <td className="py-3 px-3 text-muted-foreground">{formatShortDate(row.issueDate)}</td>
                        <td className="py-3 px-3 text-muted-foreground">{formatShortDate(row.dueDate)}</td>
                        <td className="py-3 px-3 text-right font-bold text-foreground">
                          {formatMoney(row.grandTotal, currency)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <Badge tone={tone} size="sm">
                            {st.replace('_', ' ')}
                          </Badge>
                        </td>
                        <td className="py-3 px-2 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigateTab('invoices');
                            }}
                            className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground"
                            title="Options"
                          >
                            <MoreVertical className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Showing {recentInvoices.length} of {inv?.totalCount ?? 0} invoices
            </span>
            <span className="font-mono text-[11px]">Tenant Scoped</span>
          </div>
        </div>

        {/* Right: Layro Upcoming Tasks & Recent Activity (4 Cols) */}
        <div className="lg:col-span-4 space-y-5">
          {/* Upcoming Tasks Box */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                <CheckSquare className="h-4 w-4 text-primary" /> Upcoming tasks
              </h3>
              <button
                onClick={() => onNavigateTab('tasks')}
                className="text-xs text-primary hover:underline font-medium"
              >
                View all
              </button>
            </div>

            <div className="space-y-2.5">
              {upcomingTasks.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground space-y-2">
                  <div>No upcoming tasks yet.</div>
                  {onCreateTask && (
                    <Button type="button" size="sm" variant="outline" onClick={onCreateTask} className="h-7 text-xs">
                      Create Task
                    </Button>
                  )}
                </div>
              ) : (
                upcomingTasks.map((task) => {
                  const isDone = Boolean(completedTaskIds[task.id]) || task.status === 'COMPLETED';
                  const prio = String(task.priority || 'MEDIUM').toUpperCase();
                  return (
                    <div
                      key={task.id}
                      onClick={() => toggleTask(task.id)}
                      className="p-2.5 rounded-lg border border-border/60 hover:border-border hover:bg-muted/30 cursor-pointer transition-all flex items-start gap-2.5 text-xs"
                    >
                      <Checkbox
                        checked={isDone}
                        onCheckedChange={() => toggleTask(task.id)}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1">
                        <span
                          className={`font-semibold block ${
                            isDone
                              ? 'line-through text-muted-foreground'
                              : 'text-foreground'
                          }`}
                        >
                          {task.title}
                        </span>
                        <span className="text-[11px] text-muted-foreground block mt-0.5">
                          {task.dueDate ? formatShortDate(task.dueDate) : 'No due date'}
                        </span>
                      </div>

                      <Badge
                        tone={
                          prio === 'HIGH' || prio === 'URGENT'
                            ? 'destructive'
                            : prio === 'MEDIUM'
                            ? 'warning'
                            : 'outline'
                        }
                        size="sm"
                      >
                        {prio}
                      </Badge>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Recent Activity Feed */}
          <div className="bg-card border border-border rounded-xl p-5 shadow-2xs space-y-3">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-bold text-sm text-foreground flex items-center gap-1.5">
                <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" /> Recent activity
              </h3>
              <button
                onClick={() => onNavigateTab('audit')}
                className="text-xs text-primary hover:underline font-medium"
              >
                View all
              </button>
            </div>

            <div className="space-y-3 relative pl-1 text-xs">
              {recentActivity.length === 0 ? (
                <div className="py-4 text-center text-xs text-muted-foreground">
                  No recent activity recorded yet.
                </div>
              ) : (
                recentActivity.map((act) => (
                  <div key={act.id} className="flex items-start gap-2.5">
                    <div className="w-6 h-6 rounded-full bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
                      <Activity className="h-3.5 w-3.5 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="font-semibold text-foreground block">
                        {act.action}
                      </span>
                      <span className="text-[11px] text-muted-foreground block">
                        {act.entityType} • {formatShortDate(act.occurredAt)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
