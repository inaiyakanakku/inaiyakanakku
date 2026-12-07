import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Download,
  Mail,
  RefreshCw,
  Search,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DatePicker } from '@/components/ui/date-picker';
import { KpiCard, ChartCard, BarCompare, DonutBreakdown } from '@/components/ui/chart';
import { exportToCSV } from '@/lib/utils';
import {
  formatEmailStatusLabel,
  getEmailStatusBadgeClass,
} from '@/lib/emailStatus';

interface EmailReportsSectionProps {
  token: string;
  companyId: string;
}

export const EmailReportsSection: React.FC<EmailReportsSectionProps> = ({ token, companyId }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<any>(null);

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [directionFilter, setDirectionFilter] = useState('ALL');
  const [sourceTypeFilter, setSourceTypeFilter] = useState('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [rowEvents, setRowEvents] = useState<Record<string, any[]>>({});

  const fetchReport = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (directionFilter !== 'ALL') qs.set('direction', directionFilter);
      if (sourceTypeFilter !== 'ALL') qs.set('sourceType', sourceTypeFilter);
      if (searchTerm.trim()) qs.set('search', searchTerm.trim());

      const res = await fetch(`/api/v1/communications/reports?${qs.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Company-Id': companyId,
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to load email analytics report.');
      }
      setReport(json.data || null);
    } catch (err: any) {
      setError(err?.message || 'Failed to load email reports.');
    } finally {
      setLoading(false);
    }
  }, [token, companyId, startDate, endDate, statusFilter, directionFilter, sourceTypeFilter, searchTerm]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const toggleTimeline = async (dispatchId: string) => {
    if (expandedRowId === dispatchId) {
      setExpandedRowId(null);
      return;
    }
    setExpandedRowId(dispatchId);
    if (!rowEvents[dispatchId]) {
      try {
        const res = await fetch(`/api/v1/communications/dispatches/${dispatchId}/events`, {
          headers: {
            Authorization: `Bearer ${token}`,
            'X-Company-Id': companyId,
          },
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && Array.isArray(json.data)) {
          setRowEvents((prev) => ({ ...prev, [dispatchId]: json.data }));
        }
      } catch {
        // ignore event load failure
      }
    }
  };

  const summary = report?.summary || {
    totalEmails: 0,
    outboundSent: 0,
    inboundReceived: 0,
    queued: 0,
    sent: 0,
    delivered: 0,
    uniqueOpens: 0,
    totalOpens: 0,
    uniqueClicks: 0,
    totalClicks: 0,
    softBounced: 0,
    hardBounced: 0,
    failed: 0,
    notDelivered: 0,
    deliveryRate: 100,
    openRate: 0,
    clickRate: 0,
    bounceRate: 0,
  };

  const dispatches: any[] = report?.dispatches || [];
  const moduleBreakdown: any[] = report?.moduleBreakdown || [];
  const dailySeries: any[] = report?.dailySeries || [];

  const handleExportCsv = () => {
    if (dispatches.length === 0) return;
    exportToCSV(
      `email_delivery_report_${new Date().toISOString().slice(0, 10)}.csv`,
      dispatches.map((d) => ({
        DispatchNumber: d.dispatch_number,
        Direction: d.direction || 'OUTBOUND',
        Status: d.status,
        Subject: d.subject || '',
        RecipientOrSender:
          d.direction === 'INBOUND' ? d.sender_email || d.from_email || '' : d.recipient || '',
        Module: d.source_type || 'GENERAL',
        RecordId: d.source_id || '',
        Provider: d.provider || '',
        Opens: Number(d.open_count || 0),
        Clicks: Number(d.click_count || 0),
        BounceType: d.bounce_type || '',
        ErrorOrReason: d.bounce_reason || d.error_details || '',
        CreatedAt: d.created_at,
      }))
    );
  };

  const donutData = [
    { label: 'Delivered & Engaged', value: summary.delivered || 0, slot: 1 as const },
    { label: 'Sent (Pending Confirm)', value: summary.sent || 0, slot: 2 as const },
    { label: 'Received Replies', value: summary.inboundReceived || 0, slot: 3 as const },
    { label: 'Bounced / Failed', value: summary.notDelivered || 0, slot: 4 as const },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="bg-card border border-border rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
          <div className="relative w-56">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search subject, email, dispatch #..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 h-8 text-xs"
            />
          </div>

          <select
            value={directionFilter}
            onChange={(e) => setDirectionFilter(e.target.value)}
            className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs"
          >
            <option value="ALL">All Directions</option>
            <option value="OUTBOUND">Sent (Outbound)</option>
            <option value="INBOUND">Received (Inbound)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs"
          >
            <option value="ALL">All Statuses</option>
            <option value="DELIVERED">Delivered</option>
            <option value="OPENED">Opened</option>
            <option value="CLICKED">Clicked</option>
            <option value="SENT">Sent</option>
            <option value="RECEIVED">Received</option>
            <option value="QUEUED">Queued</option>
            <option value="SOFT_BOUNCED">Soft Bounced</option>
            <option value="HARD_BOUNCED">Hard Bounced</option>
            <option value="FAILED">Failed</option>
          </select>

          <select
            value={sourceTypeFilter}
            onChange={(e) => setSourceTypeFilter(e.target.value)}
            className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs"
          >
            <option value="ALL">All Modules</option>
            <option value="INVOICE">Invoices</option>
            <option value="CUSTOMER">Customers</option>
            <option value="QUOTATION">Quotations</option>
            <option value="ORDER">Orders</option>
            <option value="PAYMENT">Payments</option>
            <option value="VENDOR">Vendors</option>
            <option value="CUSTOM_RECORD">Custom Records</option>
            <option value="GENERAL">General</option>
          </select>

          <div className="w-32">
            <DatePicker value={startDate} onChange={setStartDate} size="sm" placeholder="From date" />
          </div>
          <div className="w-32">
            <DatePicker value={endDate} onChange={setEndDate} size="sm" placeholder="To date" />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchReport} disabled={loading} className="h-8 text-xs gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={dispatches.length === 0}
            className="h-8 text-xs gap-1.5"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <KpiCard
          label="Total Emails"
          value={String(summary.totalEmails)}
          period={`${summary.outboundSent} sent · ${summary.inboundReceived} received`}
          good="up"
        />
        <KpiCard
          label="Delivery Rate"
          value={`${summary.deliveryRate}%`}
          period={`${summary.delivered + summary.sent} accepted`}
          good="up"
        />
        <KpiCard
          label="Open Rate"
          value={`${summary.openRate}%`}
          period={`${summary.uniqueOpens} unique (${summary.totalOpens} total)`}
          good="up"
        />
        <KpiCard
          label="Click Rate"
          value={`${summary.clickRate}%`}
          period={`${summary.uniqueClicks} unique (${summary.totalClicks} clicks)`}
          good="up"
        />
        <KpiCard
          label="Bounces & Failed"
          value={String(summary.notDelivered)}
          period={`${summary.softBounced} soft · ${summary.hardBounced} hard · ${summary.failed} err`}
          good="down"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 flex flex-col">
          <ChartCard
            title="Daily Email Volume & Engagement"
            subtitle="Daily sent, delivered, opened, and received counts"
            className="flex-1"
          >
            {dailySeries.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No email activity matches the current filter window.
              </div>
            ) : (
              <BarCompare
                data={dailySeries.slice(-14).map((d) => ({
                  day: String(d.day).slice(5),
                  sent: Number(d.sent || 0),
                  delivered: Number(d.delivered || 0),
                  opened: Number(d.opened || 0),
                }))}
                xKey="day"
                series={[
                  { key: 'sent', label: 'Sent', slot: 1 },
                  { key: 'delivered', label: 'Delivered', slot: 2 },
                  { key: 'opened', label: 'Opened', slot: 3 },
                ]}
                format={(v) => String(v)}
                height={190}
                description="Daily email delivery and open activity."
              />
            )}
          </ChartCard>
        </div>

        <div className="lg:col-span-5 flex flex-col">
          <ChartCard
            title="Status Distribution"
            subtitle="Breakdown by delivery, engagement, inbound & bounce status"
            className="flex-1"
          >
            {donutData.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                Send or log an email to populate status distribution.
              </div>
            ) : (
              <div className="py-1 flex justify-center">
                <DonutBreakdown
                  data={donutData}
                  format={(v) => `${v} emails`}
                  centerLabel="Emails"
                  size={160}
                  description="Breakdown of email statuses."
                />
              </div>
            )}
          </ChartCard>
        </div>
      </div>

      {/* Module Breakdown */}
      {moduleBreakdown.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            Emails by Module / Record Type
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {moduleBreakdown.map((m) => (
              <button
                key={m.source_type}
                type="button"
                onClick={() =>
                  setSourceTypeFilter((prev) => (prev === m.source_type ? 'ALL' : m.source_type))
                }
                className={`text-left p-3 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                  sourceTypeFilter === m.source_type
                    ? 'border-primary bg-primary/5'
                    : 'border-border bg-muted/20 hover:border-primary/40'
                }`}
              >
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {m.source_type}
                </div>
                <div className="text-lg font-extrabold font-mono text-foreground">{m.count}</div>
                <div className="text-[10px] text-muted-foreground">
                  {m.delivered_count} del · {m.opened_count} open
                  {m.received_count > 0 ? ` · ${m.received_count} rcv` : ''}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Detailed Email Report Table */}
      <div className="bg-card border border-border rounded-xl shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-primary" />
            <h3 className="font-bold text-sm text-foreground">
              Detailed Email Delivery &amp; Engagement Report ({dispatches.length})
            </h3>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
              <tr>
                <th className="p-3">Ref / Date</th>
                <th className="p-3">Direction</th>
                <th className="p-3">Recipient / Sender</th>
                <th className="p-3">Subject</th>
                <th className="p-3">Record</th>
                <th className="p-3">Status</th>
                <th className="p-3 text-right">Opens / Clicks</th>
                <th className="p-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {dispatches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-muted-foreground">
                    {loading ? 'Loading email report...' : 'No email records found matching the selected filters.'}
                  </td>
                </tr>
              ) : (
                dispatches.map((d) => {
                  const isInbound = d.direction === 'INBOUND' || d.status === 'RECEIVED';
                  const isOpen = expandedRowId === d.id;
                  const evList = rowEvents[d.id] || [];
                  return (
                    <React.Fragment key={d.id}>
                      <tr className="hover:bg-muted/20">
                        <td className="p-3 whitespace-nowrap">
                          <div className="font-mono font-semibold text-primary">{d.dispatch_number}</div>
                          <div className="text-[10px] text-muted-foreground">
                            {new Date(d.received_at || d.sent_at || d.created_at).toLocaleString('en-IN', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })}
                          </div>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 font-medium">
                            {isInbound ? (
                              <>
                                <ArrowDownLeft className="h-3 w-3 text-teal-600" /> Received
                              </>
                            ) : (
                              <>
                                <ArrowUpRight className="h-3 w-3 text-blue-600" /> Sent
                              </>
                            )}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="font-medium text-foreground">
                            {isInbound ? d.sender_email || d.from_email : d.recipient}
                          </div>
                          {(d.recipient_name || d.sender_name) && (
                            <div className="text-[10px] text-muted-foreground">
                              {isInbound ? d.sender_name : d.recipient_name}
                            </div>
                          )}
                        </td>
                        <td className="p-3 max-w-[240px]">
                          <div className="font-medium text-foreground truncate">{d.subject || '(No Subject)'}</div>
                          {(d.bounce_reason || d.error_details) && (
                            <div className="text-[10px] text-rose-600 truncate">
                              {d.bounce_reason || d.error_details}
                            </div>
                          )}
                        </td>
                        <td className="p-3 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                          {d.source_type || 'GENERAL'}
                          {d.source_id ? ` · ${String(d.source_id).slice(0, 8)}` : ''}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${getEmailStatusBadgeClass(
                              d.status
                            )}`}
                          >
                            {formatEmailStatusLabel(d.status)}
                          </span>
                        </td>
                        <td className="p-3 text-right font-mono">
                          {Number(d.open_count || 0)} / {Number(d.click_count || 0)}
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleTimeline(d.id)}
                            className="h-7 px-2 text-xs gap-1"
                          >
                            {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                            <span>Timeline</span>
                          </Button>
                        </td>
                      </tr>
                      {isOpen && (
                        <tr>
                          <td colSpan={8} className="p-3 bg-muted/20">
                            <div className="space-y-2">
                              <div className="text-xs text-foreground whitespace-pre-wrap p-2.5 rounded-lg bg-card border border-border">
                                {d.body_text || '(No text body)'}
                              </div>
                              {evList.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {evList.map((ev) => (
                                    <span
                                      key={ev.id}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border bg-card text-[10px]"
                                    >
                                      <strong>{formatEmailStatusLabel(ev.event_type)}</strong>
                                      <span className="text-muted-foreground">
                                        {new Date(ev.occurred_at).toLocaleString('en-IN', {
                                          dateStyle: 'short',
                                          timeStyle: 'short',
                                        })}
                                      </span>
                                      {ev.reason && <span className="text-rose-600">({ev.reason})</span>}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
