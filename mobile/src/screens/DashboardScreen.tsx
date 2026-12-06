import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { apiRequest, extractArray, MobileCompany, MobileUser } from '../api/client';
import { COLORS, formatMoney, formatShortDate } from '../theme';

interface DashboardScreenProps {
  user: MobileUser;
  company: MobileCompany;
  refreshSignal?: number;
  onCreateInvoice: () => void;
  onGoInvoices: (invoiceId?: string) => void;
  onGoPayments: () => void;
  onGoCatalog: (initialTab?: 'customers' | 'products') => void;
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
  const [metrics, setMetrics] = useState<any>(null);
  const [counts, setCounts] = useState({ customers: 0, products: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  const loadOverview = useCallback(async () => {
    setError(null);
    try {
      const [metricsData, custData, prodData] = await Promise.all([
        apiRequest('/dashboard/metrics'),
        apiRequest('/customers?limit=200').catch(() => []),
        apiRequest('/products?limit=200').catch(() => []),
      ]);
      setMetrics(metricsData);
      setCounts({
        customers: extractArray(custData).length,
        products: extractArray(prodData).length,
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to load dashboard overview.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadOverview();
          }}
          tintColor={COLORS.primary}
        />
      }
    >
      <View style={styles.header}>
        <Text style={styles.greeting}>Hello, {user.displayName}</Text>
        <Text style={styles.companyLabel}>{company.displayName} · Overview</Text>
      </View>

      <View style={styles.quickGrid}>
        <TouchableOpacity style={styles.quickPrimary} onPress={onCreateInvoice}>
          <Plus size={15} color="#FFFFFF" />
          <Text style={styles.quickPrimaryText}>New Invoice</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickSecondary} onPress={onGoPayments}>
          <CreditCard size={15} color={COLORS.primary} />
          <Text style={styles.quickSecondaryText}>Payments</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickSecondary} onPress={() => onGoCatalog('customers')}>
          <Users size={15} color={COLORS.primary} />
          <Text style={styles.quickSecondaryText}>Customers ({counts.customers})</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickSecondary} onPress={() => onGoCatalog('products')}>
          <Package size={15} color={COLORS.primary} />
          <Text style={styles.quickSecondaryText}>Products ({counts.products})</Text>
        </TouchableOpacity>
      </View>

      {error && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {loading && !metrics ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : (
        <>
          <View style={styles.kpiGrid}>
            <TouchableOpacity style={styles.kpiCard} onPress={() => onGoInvoices()}>
              <Text style={styles.kpiLabel}>Invoice Value Issued</Text>
              <Text style={styles.kpiValue}>{formatMoney(inv?.invoicedTotal ?? 0, currency)}</Text>
              <Text style={styles.kpiSub}>{inv?.totalCount ?? 0} total invoices</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.kpiCard} onPress={onGoPayments}>
              <Text style={styles.kpiLabel}>Payments Collected</Text>
              <Text style={[styles.kpiValue, { color: COLORS.primary }]}>
                {formatMoney(inv?.collectedTotal ?? 0, currency)}
              </Text>
              <Text style={styles.kpiSub}>Received to date</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.kpiCard} onPress={() => onGoInvoices()}>
              <Text style={styles.kpiLabel}>Outstanding Balance</Text>
              <Text style={[styles.kpiValue, { color: COLORS.warning }]}>
                {formatMoney(inv?.outstandingTotal ?? 0, currency)}
              </Text>
              <Text style={styles.kpiSub}>{inv?.overdueCount ?? 0} overdue</Text>
            </TouchableOpacity>

            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Open Quotations</Text>
              <Text style={styles.kpiValue}>
                {formatMoney(quo?.openPipelineTotal ?? 0, currency)}
              </Text>
              <Text style={styles.kpiSub}>{quo?.openDealsCount ?? 0} active quotes</Text>
            </View>
          </View>

          {/* Needs Attention Summary */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                {(inv?.overdueCount ?? 0) > 0 || (pay?.pendingCount ?? 0) > 0 ? (
                  <AlertTriangle size={16} color={COLORS.warning} />
                ) : (
                  <CheckCircle2 size={16} color={COLORS.primary} />
                )}
                <Text style={styles.sectionTitle}>Needs Attention</Text>
              </View>
            </View>
            {(inv?.overdueCount ?? 0) === 0 && (pay?.pendingCount ?? 0) === 0 ? (
              <Text style={styles.caughtUpText}>All caught up — no overdue invoices or pending payments.</Text>
            ) : (
              <View style={{ gap: 8 }}>
                {(inv?.overdueCount ?? 0) > 0 && (
                  <TouchableOpacity style={styles.alertRow} onPress={() => onGoInvoices()}>
                    <Text style={styles.alertTitle}>
                      {inv.overdueCount} invoice{inv.overdueCount === 1 ? '' : 's'} need follow-up
                    </Text>
                    <Text style={styles.alertAmt}>{formatMoney(inv.overdueAmount, currency)}</Text>
                  </TouchableOpacity>
                )}
                {(pay?.pendingCount ?? 0) > 0 && (
                  <TouchableOpacity style={styles.alertRow} onPress={onGoPayments}>
                    <Text style={styles.alertTitle}>{pay.pendingCount} pending payments</Text>
                    <ArrowRight size={14} color={COLORS.warning} />
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>

          {/* 6-Month Invoiced vs Collected Chart */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <BarChart2 size={16} color={COLORS.primary} />
                <Text style={styles.sectionTitle}>Invoiced vs Collected (6M)</Text>
              </View>
            </View>
            {!hasMonthlyData ? (
              <Text style={styles.emptyText}>No invoice or payment activity in the last 6 months yet.</Text>
            ) : (
              <View style={styles.chartWrap}>
                {monthlySeries.map((m) => {
                  const invPct = Math.round((Number(m.invoiced || 0) / maxBar) * 100);
                  const colPct = Math.round((Number(m.collected || 0) / maxBar) * 100);
                  return (
                    <View key={m.month} style={styles.barCol}>
                      <View style={styles.barsPair}>
                        <View style={styles.barTrack}>
                          <View style={[styles.barInvoiced, { height: `${Math.max(4, invPct)}%` }]} />
                        </View>
                        <View style={styles.barTrack}>
                          <View style={[styles.barCollected, { height: `${Math.max(4, colPct)}%` }]} />
                        </View>
                      </View>
                      <Text style={styles.barMonth}>{m.month}</Text>
                    </View>
                  );
                })}
              </View>
            )}
          </View>

          {/* Recent Invoices */}
          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <FileText size={16} color={COLORS.primary} />
                <Text style={styles.sectionTitle}>Recent Invoices</Text>
              </View>
              <TouchableOpacity onPress={() => onGoInvoices()} style={styles.linkRow}>
                <Text style={styles.linkText}>View all</Text>
                <ArrowRight size={14} color={COLORS.primary} />
              </TouchableOpacity>
            </View>

            {recentInvoices.length === 0 ? (
              <Text style={styles.emptyText}>No invoices created yet. Tap New Invoice above.</Text>
            ) : (
              recentInvoices.map((row: any) => (
                <TouchableOpacity
                  key={row.id}
                  style={styles.invoiceRow}
                  onPress={() => onGoInvoices(row.id)}
                >
                  <View style={styles.invoiceLeft}>
                    <Text style={styles.invoiceNum}>{row.invoiceNumber}</Text>
                    <Text style={styles.invoiceCust}>{row.customerName}</Text>
                    <Text style={styles.invoiceDate}>{formatShortDate(row.issueDate)}</Text>
                  </View>
                  <View style={styles.invoiceRight}>
                    <Text style={styles.invoiceAmt}>{formatMoney(row.grandTotal, currency)}</Text>
                    <View
                      style={[
                        styles.badge,
                        row.status === 'PAID'
                          ? styles.badgePaid
                          : row.status === 'OVERDUE'
                          ? styles.badgeOverdue
                          : styles.badgePending,
                      ]}
                    >
                      <Text style={styles.badgeText}>{String(row.status || 'ISSUED')}</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </View>

          {/* Recent Activity */}
          {recentActivity.length > 0 && (
            <View style={styles.sectionCard}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Recent Activity</Text>
              </View>
              {recentActivity.map((act: any) => (
                <View key={act.id} style={styles.activityRow}>
                  <Text style={styles.activityAction}>{act.action}</Text>
                  <Text style={styles.activityMeta}>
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
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 32, gap: 14 },
  header: {},
  greeting: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  companyLabel: { fontSize: 13, color: COLORS.muted, marginTop: 2, fontWeight: '600' },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickPrimary: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 11,
  },
  quickPrimaryText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  quickSecondary: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 11,
  },
  quickSecondaryText: { color: COLORS.primary, fontWeight: '700', fontSize: 12 },
  errorBox: { backgroundColor: COLORS.dangerSoft, borderRadius: 10, padding: 10 },
  errorText: { fontSize: 12, color: COLORS.danger, fontWeight: '600' },
  loaderBox: { paddingVertical: 48, alignItems: 'center' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48.4%',
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  kpiLabel: { fontSize: 11, color: COLORS.muted, fontWeight: '600' },
  kpiValue: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginTop: 6 },
  kpiSub: { fontSize: 11, color: COLORS.muted, marginTop: 4 },
  sectionCard: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  caughtUpText: { fontSize: 12, color: COLORS.muted, paddingVertical: 6 },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.warningSoft,
    padding: 10,
    borderRadius: 10,
  },
  alertTitle: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  alertAmt: { fontSize: 12, fontWeight: '800', color: COLORS.warning },
  chartWrap: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 110, paddingTop: 10 },
  barCol: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  barsPair: { flexDirection: 'row', gap: 3, alignItems: 'flex-end', height: 80 },
  barTrack: { width: 10, height: '100%', justifyContent: 'flex-end', backgroundColor: '#EDF3F0', borderRadius: 4, overflow: 'hidden' },
  barInvoiced: { width: '100%', backgroundColor: COLORS.primary, borderRadius: 4 },
  barCollected: { width: '100%', backgroundColor: '#6EE7B7', borderRadius: 4 },
  barMonth: { fontSize: 10, color: COLORS.muted, marginTop: 4, fontWeight: '600' },
  emptyText: { fontSize: 13, color: COLORS.muted, textAlign: 'center', paddingVertical: 16 },
  invoiceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF4F1',
  },
  invoiceLeft: { flex: 1, paddingRight: 8 },
  invoiceNum: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  invoiceCust: { fontSize: 13, fontWeight: '600', color: COLORS.text, marginTop: 2 },
  invoiceDate: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
  invoiceRight: { alignItems: 'flex-end', gap: 4 },
  invoiceAmt: { fontSize: 14, fontWeight: '800', color: COLORS.text },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6 },
  badgePaid: { backgroundColor: COLORS.primarySoft },
  badgeOverdue: { backgroundColor: COLORS.dangerSoft },
  badgePending: { backgroundColor: COLORS.warningSoft },
  badgeText: { fontSize: 10, fontWeight: '700', color: COLORS.text },
  activityRow: { paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#EEF4F1' },
  activityAction: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  activityMeta: { fontSize: 11, color: COLORS.muted, marginTop: 2 },
});
