import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertTriangle,
  ArrowRight,
  BarChart2,
  CheckCircle2,
  CreditCard,
  FileText,
  Package,
  Plus,
  Users,
} from 'lucide-react-native';
import { MobileCompany, MobileUser } from '../api/client';
import {
  cachedFetchList,
  cachedFetchObject,
  overlayQueuedList,
  readCompanyQueue,
} from '../offline/syncEngine';
import { formatMoney, formatShortDate, useAppTheme } from '../theme';

interface DashboardScreenProps {
  user: MobileUser;
  company: MobileCompany;
  refreshSignal?: number;
  onCreateInvoice: () => void;
  onGoInvoices: (invoiceId?: string) => void;
  onGoPayments: () => void;
  onGoCatalog: (initialTab?: 'customers' | 'products') => void;
}

function getInitials(name?: string | null, email?: string | null): string {
  const src = (name || email || 'IK').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

export function DashboardScreen({
  user,
  company,
  refreshSignal = 0,
  onCreateInvoice,
  onGoInvoices,
  onGoPayments,
  onGoCatalog,
}: DashboardScreenProps) {
  const { colors } = useAppTheme();

  const [metrics, setMetrics] = useState<any>(null);
  const [counts, setCounts] = useState({ customers: 0, products: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  const loadOverview = useCallback(async () => {
    setError(null);
    try {
      const [metricsRes, custRes, prodRes, queue] = await Promise.all([
        cachedFetchObject<any>(company.id, 'dashboard_metrics', '/dashboard/metrics'),
        cachedFetchList(company.id, 'customers', '/customers?limit=200', 'customer').catch(() => ({
          items: [] as any[],
        })),
        cachedFetchList(company.id, 'products', '/products?limit=200', 'product').catch(() => ({
          items: [] as any[],
        })),
        readCompanyQueue(company.id).catch(() => []),
      ]);
      const baseMetrics = metricsRes.data || {};
      const overlaidRecent = Array.isArray(baseMetrics.recentInvoices)
        ? overlayQueuedList('invoice', baseMetrics.recentInvoices, queue).slice(0, 8)
        : baseMetrics.recentInvoices;
      const pendingInvoiceCreates = queue.filter(
        (q) => q.entity === 'invoice' && q.op === 'CREATE'
      ).length;
      const nextMetrics = {
        ...baseMetrics,
        recentInvoices: overlaidRecent,
        invoices: baseMetrics.invoices
          ? {
              ...baseMetrics.invoices,
              totalCount:
                Number(baseMetrics.invoices.totalCount || 0) + pendingInvoiceCreates,
            }
          : baseMetrics.invoices,
      };
      setMetrics(nextMetrics);
      setCounts({
        customers: custRes.items.length,
        products: prodRes.items.length,
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to load dashboard overview.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [company.id]);

  useEffect(() => {
    setLoading(true);
    loadOverview();
  }, [company.id, refreshSignal, loadOverview]);

  const inv = metrics?.invoicesSummary;
  const quo = metrics?.quotationsSummary;
  const pay = metrics?.paymentsSummary;
  const monthlySeries: Array<{ month: string; invoiced: number; collected: number }> =
    metrics?.monthlySeries || [];
  const maxBar = Math.max(
    1,
    ...monthlySeries.map((m) => Math.max(Number(m.invoiced || 0), Number(m.collected || 0)))
  );
  const hasMonthlyData = monthlySeries.some((m) => m.invoiced > 0 || m.collected > 0);
  const recentInvoices = metrics?.recentInvoices || [];
  const recentActivity = metrics?.recentActivity || [];
  const initials = getInitials(user.displayName, user.email);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadOverview();
          }}
          tintColor={colors.primary}
        />
      }
    >
      <View style={styles.headerRow}>
        <View
          style={[
            styles.avatarCircle,
            { backgroundColor: colors.primarySoft, borderColor: colors.primary },
          ]}
        >
          {user.imageUrl ? (
            <Image source={{ uri: user.imageUrl }} style={styles.avatarImage} />
          ) : (
            <Text style={[styles.avatarInitials, { color: colors.primary }]}>{initials}</Text>
          )}
        </View>
        <View style={styles.headerText}>
          <Text style={[styles.greeting, { color: colors.text }]} numberOfLines={1}>
            Hello, {user.displayName}
          </Text>
          <Text style={[styles.companyLabel, { color: colors.muted }]} numberOfLines={1}>
            {company.displayName} · Overview
          </Text>
        </View>
      </View>

      <View style={styles.quickGrid}>
        <TouchableOpacity
          style={[styles.quickPrimary, { backgroundColor: colors.primary }]}
          onPress={onCreateInvoice}
        >
          <Plus size={15} color={colors.primaryFg} />
          <Text style={[styles.quickPrimaryText, { color: colors.primaryFg }]}>New Invoice</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.quickSecondary, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={onGoPayments}
        >
          <CreditCard size={15} color={colors.primary} />
          <Text style={[styles.quickSecondaryText, { color: colors.primary }]}>Payments</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.quickSecondary, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => onGoCatalog('customers')}
        >
          <Users size={15} color={colors.primary} />
          <Text style={[styles.quickSecondaryText, { color: colors.primary }]}>
            Customers ({counts.customers})
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.quickSecondary, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => onGoCatalog('products')}
        >
          <Package size={15} color={colors.primary} />
          <Text style={[styles.quickSecondaryText, { color: colors.primary }]}>
            Products ({counts.products})
          </Text>
        </TouchableOpacity>
      </View>

      {error && (
        <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
          <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
        </View>
      )}

      {loading && !metrics ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <>
          <View style={styles.kpiGrid}>
            <TouchableOpacity
              style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => onGoInvoices()}
            >
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Invoice Value Issued</Text>
              <Text style={[styles.kpiValue, { color: colors.text }]}>
                {formatMoney(inv?.invoicedTotal ?? 0, currency)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                {inv?.totalCount ?? 0} total invoices
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={onGoPayments}
            >
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Payments Collected</Text>
              <Text style={[styles.kpiValue, { color: colors.primary }]}>
                {formatMoney(inv?.collectedTotal ?? 0, currency)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>Received to date</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => onGoInvoices()}
            >
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Outstanding Balance</Text>
              <Text style={[styles.kpiValue, { color: colors.warning }]}>
                {formatMoney(inv?.outstandingTotal ?? 0, currency)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                {inv?.overdueCount ?? 0} overdue
              </Text>
            </TouchableOpacity>

            <View
              style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Open Quotations</Text>
              <Text style={[styles.kpiValue, { color: colors.text }]}>
                {formatMoney(quo?.openPipelineTotal ?? 0, currency)}
              </Text>
              <Text style={[styles.kpiSub, { color: colors.muted }]}>
                {quo?.openDealsCount ?? 0} active quotes
              </Text>
            </View>
          </View>

          {/* Needs Attention Summary */}
          <View
            style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
              <View style={styles.sectionTitleRow}>
                {(inv?.overdueCount ?? 0) > 0 || (pay?.pendingCount ?? 0) > 0 ? (
                  <AlertTriangle size={16} color={colors.warning} />
                ) : (
                  <CheckCircle2 size={16} color={colors.primary} />
                )}
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Needs Attention</Text>
              </View>
            </View>
            {(inv?.overdueCount ?? 0) === 0 && (pay?.pendingCount ?? 0) === 0 ? (
              <Text style={[styles.caughtUpText, { color: colors.muted }]}>
                All caught up — no overdue invoices or pending payments.
              </Text>
            ) : (
              <View style={{ gap: 8 }}>
                {(inv?.overdueCount ?? 0) > 0 && (
                  <TouchableOpacity
                    style={[styles.alertRow, { backgroundColor: colors.warningSoft }]}
                    onPress={() => onGoInvoices()}
                  >
                    <Text style={[styles.alertTitle, { color: colors.text }]}>
                      {inv.overdueCount} invoice{inv.overdueCount === 1 ? '' : 's'} need follow-up
                    </Text>
                    <Text style={[styles.alertAmt, { color: colors.warning }]}>
                      {formatMoney(inv.overdueAmount, currency)}
                    </Text>
                  </TouchableOpacity>
                )}
                {(pay?.pendingCount ?? 0) > 0 && (
                  <TouchableOpacity
                    style={[styles.alertRow, { backgroundColor: colors.warningSoft }]}
                    onPress={onGoPayments}
                  >
                    <Text style={[styles.alertTitle, { color: colors.text }]}>
                      {pay.pendingCount} pending payments
                    </Text>
                    <ArrowRight size={14} color={colors.warning} />
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>

          {/* 6-Month Invoiced vs Collected Chart */}
          <View
            style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
              <View style={styles.sectionTitleRow}>
                <BarChart2 size={16} color={colors.primary} />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Invoiced vs Collected (6M)
                </Text>
              </View>
            </View>
            {!hasMonthlyData ? (
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                No invoice or payment activity in the last 6 months yet.
              </Text>
            ) : (
              <View style={styles.chartWrap}>
                {monthlySeries.map((m) => {
                  const invPct = Math.round((Number(m.invoiced || 0) / maxBar) * 100);
                  const colPct = Math.round((Number(m.collected || 0) / maxBar) * 100);
                  return (
                    <View key={m.month} style={styles.barCol}>
                      <View style={styles.barsPair}>
                        <View style={[styles.barTrack, { backgroundColor: colors.divider }]}>
                          <View
                            style={[
                              styles.barInvoiced,
                              { backgroundColor: colors.primary, height: `${Math.max(4, invPct)}%` },
                            ]}
                          />
                        </View>
                        <View style={[styles.barTrack, { backgroundColor: colors.divider }]}>
                          <View
                            style={[
                              styles.barCollected,
                              {
                                backgroundColor: colors.chartSecondary,
                                height: `${Math.max(4, colPct)}%`,
                              },
                            ]}
                          />
                        </View>
                      </View>
                      <Text style={[styles.barMonth, { color: colors.muted }]}>{m.month}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Recent Invoices */}
          <View
            style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
              <View style={styles.sectionTitleRow}>
                <FileText size={16} color={colors.primary} />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Invoices</Text>
              </View>
              <TouchableOpacity onPress={() => onGoInvoices()} style={styles.linkRow}>
                <Text style={[styles.linkText, { color: colors.primary }]}>View all</Text>
                <ArrowRight size={14} color={colors.primary} />
              </TouchableOpacity>
            </View>

            {recentInvoices.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.muted }]}>
                No invoices created yet. Tap New Invoice above.
              </Text>
            ) : (
              recentInvoices.map((row: any) => (
                <TouchableOpacity
                  key={row.id}
                  style={[styles.invoiceRow, { borderBottomColor: colors.divider }]}
                  onPress={() => onGoInvoices(row.id)}
                >
                  <View style={styles.invoiceLeft}>
                    <Text style={[styles.invoiceNum, { color: colors.primary }]}>
                      {row.invoiceNumber}
                    </Text>
                    <Text style={[styles.invoiceCust, { color: colors.text }]}>
                      {row.customerName}
                    </Text>
                    <Text style={[styles.invoiceDate, { color: colors.muted }]}>
                      {formatShortDate(row.issueDate)}
                    </Text>
                  </View>
                  <View style={styles.invoiceRight}>
                    <Text style={[styles.invoiceAmt, { color: colors.text }]}>
                      {formatMoney(row.grandTotal, currency)}
                    </Text>
                    <View
                      style={[
                        styles.badge,
                        row.status === 'PAID'
                          ? { backgroundColor: colors.primarySoft }
                          : row.status === 'OVERDUE'
                          ? { backgroundColor: colors.dangerSoft }
                          : { backgroundColor: colors.warningSoft },
                      ]}
                    >
                      <Text style={[styles.badgeText, { color: colors.text }]}>
                        {String(row.status || 'ISSUED')}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </View>

          {/* Recent Activity */}
          {recentActivity.length > 0 && (
            <View
              style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Activity</Text>
              </View>
              {recentActivity.map((act: any) => (
                <View
                  key={act.id}
                  style={[styles.activityRow, { borderBottomColor: colors.divider }]}
                >
                  <Text style={[styles.activityAction, { color: colors.text }]}>{act.action}</Text>
                  <Text style={[styles.activityMeta, { color: colors.muted }]}>
                    {act.entityType} · {formatShortDate(act.occurredAt)}
                  </Text>
                </View>
              ))}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: 46, height: 46, borderRadius: 23 },
  avatarInitials: { fontSize: 16, fontWeight: '800' },
  headerText: { flex: 1 },
  greeting: { fontSize: 21, fontWeight: '800' },
  companyLabel: { fontSize: 13, marginTop: 2, fontWeight: '600' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickPrimary: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 12,
    paddingVertical: 11,
  },
  quickPrimaryText: { fontWeight: '700', fontSize: 13 },
  quickSecondary: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 11,
  },
  quickSecondaryText: { fontWeight: '700', fontSize: 12 },
  errorBox: { borderRadius: 10, padding: 10 },
  errorText: { fontSize: 12, fontWeight: '600' },
  loaderBox: { paddingVertical: 48, alignItems: 'center' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.4%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  kpiLabel: { fontSize: 11, fontWeight: '600' },
  kpiValue: { fontSize: 18, fontWeight: '800', marginTop: 6 },
  kpiSub: { fontSize: 11, marginTop: 4 },
  sectionCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: 14, fontWeight: '700' },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkText: { fontSize: 12, fontWeight: '700' },
  caughtUpText: { fontSize: 12, paddingVertical: 6 },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
  },
  alertTitle: { fontSize: 12, fontWeight: '700' },
  alertAmt: { fontSize: 12, fontWeight: '800' },
  chartWrap: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 110, paddingTop: 10 },
  barCol: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  barsPair: { flexDirection: 'row', gap: 3, alignItems: 'flex-end', height: 80 },
  barTrack: { width: 10, height: '100%', justifyContent: 'flex-end', borderRadius: 4, overflow: 'hidden' },
  barInvoiced: { width: '100%', borderRadius: 4 },
  barCollected: { width: '100%', borderRadius: 4 },
  barMonth: { fontSize: 10, marginTop: 4, fontWeight: '600' },
  emptyText: { fontSize: 13, textAlign: 'center', paddingVertical: 16 },
  invoiceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  invoiceLeft: { flex: 1, paddingRight: 8 },
  invoiceNum: { fontSize: 13, fontWeight: '700' },
  invoiceCust: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  invoiceDate: { fontSize: 11, marginTop: 2 },
  invoiceRight: { alignItems: 'flex-end', gap: 4 },
  invoiceAmt: { fontSize: 14, fontWeight: '800' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  activityRow: { paddingVertical: 7, borderBottomWidth: 1 },
  activityAction: { fontSize: 12, fontWeight: '700' },
  activityMeta: { fontSize: 11, marginTop: 2 },
});
