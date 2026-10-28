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

interface OverviewDashboardProps {
  userName?: string;
  companyName?: string;
  currency?: string;
  onNavigateTab: (tab: string, subTab?: string) => void;
  onNewInvoice?: () => void;
  onAddCustomer?: () => void;
  onCreateTask?: () => void;
  onRecordPayment?: () => void;
}

export function OverviewDashboardView({
  userName = 'Sundharesan',
  companyName = 'AK Millet Snacks',
  currency = '₹',
  onNavigateTab,
  onNewInvoice,
  onAddCustomer,
  onCreateTask,
  onRecordPayment,
}: OverviewDashboardProps) {
  const [dashboardMode, setDashboardMode] = useState<'business' | 'operations'>('business');
  const [dateRange, setDateRange] = useState('this-month');
  const [trendMetric, setTrendMetric] = useState<'6m' | '12m'>('6m');
  const [chartType, setChartType] = useState<'bars' | 'trend'>('bars');

  // Interactive Task List State
  const [tasks, setTasks] = useState([
    {
      id: 1,
      title: 'Follow up with Acme Corp',
      due: 'Today, 11:00 AM',
      priority: 'High' as const,
      completed: false,
    },
    {
      id: 2,
      title: 'Send quotation to BrightTech',
      due: 'Today, 3:00 PM',
      priority: 'Medium' as const,
      completed: false,
    },
    {
      id: 3,
      title: 'Call Sigma Industries',
      due: 'Tomorrow, 10:00 AM',
      priority: 'Medium' as const,
      completed: false,
    },
    {
      id: 4,
      title: 'Prepare GST filing documents',
      due: '12 Nov 2025',
      priority: 'Low' as const,
      completed: true,
    },
  ]);

  const toggleTask = (id: number) => {
    setTasks(tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)));
  };

  // 6-Month Invoiced vs Collected Dataset for Layro Pro Charts
  const chartData6M = [
    { month: 'Jan', invoiced: 2.0, collected: 1.4, outstanding: 0.6 },
    { month: 'Feb', invoiced: 2.6, collected: 1.8, outstanding: 0.8 },
    { month: 'Mar', invoiced: 3.2, collected: 2.3, outstanding: 0.9 },
    { month: 'Apr', invoiced: 3.8, collected: 2.9, outstanding: 0.9 },
    { month: 'May', invoiced: 4.4, collected: 3.5, outstanding: 0.9 },
    { month: 'Jun', invoiced: 4.8, collected: 3.9, outstanding: 0.9 },
  ];

  // Pipeline Dataset for Layro Pro DonutBreakdown
  const pipelineSlices: DonutSlice[] = [
    { label: 'Leads', value: 12.5, slot: 1 },
    { label: 'Qualified', value: 18.4, slot: 2 },
    { label: 'Proposal', value: 16.2, slot: 3 },
    { label: 'Negotiation', value: 11.8, slot: 4 },
    { label: 'Won', value: 8.4, slot: 5 },
  ];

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
            onClick={onNewInvoice || (() => onNavigateTab('template-builder'))}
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
          value={`${currency}4,82,400`}
          delta={0.12}
          period="vs last month"
          good="up"
          trend={[2.0, 2.6, 3.2, 3.8, 4.4, 4.8]}
          className="cursor-pointer hover:border-primary/50 hover:shadow-xs transition-all"
          onClick={() => onNavigateTab('invoices')}
        />

        {/* KPI 2: Payments collected */}
        <KpiCard
          label="Payments collected"
          value={`${currency}3,64,800`}
          delta={0.18}
          period="vs last month"
          good="up"
          trend={[1.4, 1.8, 2.3, 2.9, 3.5, 3.9]}
          className="cursor-pointer hover:border-primary/50 hover:shadow-xs transition-all"
          onClick={() => onNavigateTab('payments')}
        />

        {/* KPI 3: Outstanding balance */}
        <KpiCard
          label="Outstanding balance"
          value={`${currency}1,17,600`}
          delta={-0.05}
          period="vs last month"
          good="down"
          trend={[0.6, 0.8, 0.9, 0.9, 0.9, 0.8]}
          className="cursor-pointer hover:border-primary/50 hover:shadow-xs transition-all"
          onClick={() => onNavigateTab('invoices')}
        />

        {/* KPI 4: Open opportunities */}
        <KpiCard
          label="Open opportunities"
          value={`${currency}8.4L`}
          delta={0.14}
          period="vs last month"
          good="up"
          trend={[4.2, 5.0, 6.1, 7.0, 7.6, 8.4]}
          className="cursor-pointer hover:border-primary/50 hover:shadow-xs transition-all"
          onClick={() => onNavigateTab('opportunities')}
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
            {chartType === 'bars' ? (
              <BarCompare
                data={chartData6M}
                xKey="month"
                series={[
                  { key: 'invoiced', label: 'Invoiced', slot: 1 },
                  { key: 'collected', label: 'Collected', slot: 2 },
                ]}
                format={(v) => `₹${v}L`}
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
                format={(v) => `₹${v}L`}
                height={195}
                description="Trend line progression of invoiced revenue and collected payments."
              />
            )}
          </ChartCard>
        </div>

        {/* Center: Layro Pro Sales Pipeline with DonutBreakdown (4 Cols) */}
        <div className="lg:col-span-4 flex flex-col">
          <ChartCard
            title="Sales Pipeline"
            subtitle="Deal distribution across funnel stages"
            className="flex-1"
            actions={
              <Badge tone="outline" className="text-[10px] font-mono">
                ₹67.3L Total
              </Badge>
            }
          >
            <div className="py-1 flex flex-col items-center">
              <DonutBreakdown
                data={pipelineSlices}
                format={(v) => `₹${v}L`}
                centerLabel="Pipeline"
                size={165}
                description="Distribution of deal values across active sales funnel stages."
              />
              <div className="w-full grid grid-cols-2 gap-1.5 mt-3 pt-3 border-t border-border/60 text-xs">
                <div
                  onClick={() => onNavigateTab('opportunities')}
                  className="p-1.5 rounded hover:bg-muted/40 cursor-pointer transition-colors"
                >
                  <span className="text-[11px] text-muted-foreground block">Leads &amp; Qualified</span>
                  <strong className="text-foreground font-semibold">20 Deals • ₹30.9L</strong>
                </div>
                <div
                  onClick={() => onNavigateTab('opportunities')}
                  className="p-1.5 rounded hover:bg-muted/40 cursor-pointer transition-colors text-right"
                >
                  <span className="text-[11px] text-muted-foreground block">Proposal &amp; Won</span>
                  <strong className="text-emerald-600 dark:text-emerald-400 font-semibold">
                    18 Deals • ₹36.4L
                  </strong>
                </div>
              </div>
            </div>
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

          {/* Highlight Notification Banner */}
          <div
            onClick={() => onNavigateTab('invoices')}
            className="my-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-between cursor-pointer hover:bg-amber-500/15 transition-colors"
          >
            <div className="flex items-center gap-2.5 text-xs text-foreground">
              <span className="text-base">🔔</span>
              <div>
                <strong className="block font-semibold">3 invoices need follow-up</strong>
                <span className="text-[11px] text-muted-foreground">
                  Total overdue amount ₹72,400
                </span>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>

          {/* Action List items with Layro Badges */}
          <div className="space-y-1.5">
            {[
              {
                icon: <AlertTriangle className="h-4 w-4 text-rose-500" />,
                title: '2 invoices overdue',
                sub: '₹42,400',
                badge: '12',
                tone: 'destructive' as const,
                tab: 'invoices',
              },
              {
                icon: <Clock className="h-4 w-4 text-amber-500" />,
                title: 'Payments pending',
                sub: 'Awaiting bank confirmation',
                badge: '8',
                tone: 'warning' as const,
                tab: 'payments',
              },
              {
                icon: <FileText className="h-4 w-4 text-primary" />,
                title: 'Quotes awaiting response',
                sub: 'Follow up required',
                badge: '5',
                tone: 'info' as const,
                tab: 'quotations',
              },
              {
                icon: <CheckSquare className="h-4 w-4 text-emerald-500" />,
                title: 'Tasks due today',
                sub: '3 high priority',
                badge: '5',
                tone: 'success' as const,
                tab: 'tasks',
              },
              {
                icon: <MessageSquare className="h-4 w-4 text-rose-500" />,
                title: 'Failed WhatsApp/Email',
                sub: 'Needs retry or review',
                badge: '3',
                tone: 'destructive' as const,
                tab: 'reports',
              },
            ].map((alert, idx) => (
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
              onClick={() => onNavigateTab('template-builder')}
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
                {[
                  {
                    num: 'INV-2025-0048',
                    cust: 'Acme Corp',
                    issue: '02 Jun 2025',
                    due: '02 Jul 2025',
                    amount: '₹52,400',
                    status: 'Paid',
                    tone: 'success' as const,
                  },
                  {
                    num: 'INV-2025-0047',
                    cust: 'BrightTech Solutions',
                    issue: '28 May 2025',
                    due: '27 Jun 2025',
                    amount: '₹68,000',
                    status: 'Pending',
                    tone: 'warning' as const,
                  },
                  {
                    num: 'INV-2025-0046',
                    cust: 'Sigma Industries',
                    issue: '25 May 2025',
                    due: '09 Jun 2025',
                    amount: '₹24,800',
                    status: 'Overdue',
                    tone: 'destructive' as const,
                  },
                  {
                    num: 'INV-2025-0045',
                    cust: 'Global Traders',
                    issue: '20 May 2025',
                    due: '20 Jun 2025',
                    amount: '₹91,200',
                    status: 'Partially Paid',
                    tone: 'info' as const,
                  },
                  {
                    num: 'INV-2025-0044',
                    cust: 'NextGen Systems',
                    issue: '15 May 2025',
                    due: '29 May 2025',
                    amount: '₹46,000',
                    status: 'Overdue',
                    tone: 'destructive' as const,
                  },
                ].map((inv) => (
                  <tr
                    key={inv.num}
                    className="hover:bg-muted/40 transition-colors group cursor-pointer"
                    onClick={() => onNavigateTab('template-builder')}
                  >
                    <td className="py-3 px-3 font-semibold text-primary group-hover:underline">
                      {inv.num}
                    </td>
                    <td className="py-3 px-3 font-medium text-foreground">{inv.cust}</td>
                    <td className="py-3 px-3 text-muted-foreground">{inv.issue}</td>
                    <td className="py-3 px-3 text-muted-foreground">{inv.due}</td>
                    <td className="py-3 px-3 text-right font-bold text-foreground">
                      {inv.amount}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <Badge tone={inv.tone} size="sm">
                        {inv.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-2 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigateTab('template-builder');
                        }}
                        className="p-1 hover:bg-muted rounded text-muted-foreground hover:text-foreground"
                        title="Options"
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-2 border-t border-border/60 flex items-center justify-between text-xs text-muted-foreground">
            <span>Showing 5 of 48 invoices</span>
            <span className="font-mono text-[11px]">Audit Verified • Scoped</span>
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
              {tasks.map((task) => (
                <div
                  key={task.id}
                  onClick={() => toggleTask(task.id)}
                  className="p-2.5 rounded-lg border border-border/60 hover:border-border hover:bg-muted/30 cursor-pointer transition-all flex items-start gap-2.5 text-xs"
                >
                  <Checkbox
                    checked={task.completed}
                    onCheckedChange={() => toggleTask(task.id)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0 flex-1">
                    <span
                      className={`font-semibold block ${
                        task.completed
                          ? 'line-through text-muted-foreground'
                          : 'text-foreground'
                      }`}
                    >
                      {task.title}
                    </span>
                    <span className="text-[11px] text-muted-foreground block mt-0.5">
                      {task.due}
                    </span>
                  </div>

                  <Badge
                    tone={
                      task.priority === 'High'
                        ? 'destructive'
                        : task.priority === 'Medium'
                        ? 'warning'
                        : 'outline'
                    }
                    size="sm"
                  >
                    {task.priority}
                  </Badge>
                </div>
              ))}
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
              {[
                {
                  icon: <CreditCard className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" />,
                  bg: 'bg-violet-100 dark:bg-violet-950/60',
                  text: 'Payment of ₹52,400 received',
                  sub: 'Acme Corp • 2 hours ago',
                },
                {
                  icon: <UserPlus className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />,
                  bg: 'bg-emerald-100 dark:bg-emerald-950/60',
                  text: 'New lead added',
                  sub: 'TechNova Solutions • 4 hours ago',
                },
                {
                  icon: <Mail className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />,
                  bg: 'bg-purple-100 dark:bg-purple-950/60',
                  text: 'Invoice INV-2025-0047 sent',
                  sub: 'BrightTech Solutions • 6 hours ago',
                },
                {
                  icon: <Check className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />,
                  bg: 'bg-amber-100 dark:bg-amber-950/60',
                  text: 'Task completed',
                  sub: 'Follow up with Global Traders • 8 hours ago',
                },
              ].map((act, i) => (
                <div key={i} className="flex items-start gap-2.5">
                  <div
                    className={`w-6 h-6 rounded-full ${act.bg} flex items-center justify-center shrink-0 mt-0.5`}
                  >
                    {act.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold text-foreground block">
                      {act.text}
                    </span>
                    <span className="text-[11px] text-muted-foreground block">
                      {act.sub}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
