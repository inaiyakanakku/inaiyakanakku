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
import { FileText, Plus, Users, ArrowRight } from 'lucide-react-native';
import { apiRequest, MobileCompany, MobileUser } from '../api/client';
import { COLORS, formatMoney, formatShortDate } from '../theme';

interface DashboardScreenProps {
  user: MobileUser;
  company: MobileCompany;
  onGoInvoices: () => void;
  onGoCatalog: () => void;
}

export function DashboardScreen({
  user,
  company,
  onGoInvoices,
  onGoCatalog,
}: DashboardScreenProps) {
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;

  const loadMetrics = useCallback(async () => {
    try {
      const data = await apiRequest('/dashboard/metrics');
      setMetrics(data);
    } catch {
      // Keep previous metrics on transient error
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    loadMetrics();
  }, [company.id, loadMetrics]);

  const inv = metrics?.invoicesSummary;
  const quo = metrics?.quotationsSummary;
  const recentInvoices = metrics?.recentInvoices || [];

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadMetrics();
          }}
          tintColor={COLORS.primary}
        />
      }
    >
      <View style={styles.header}>
        <Text style={styles.greeting}>Hello, {user.displayName}</Text>
        <Text style={styles.companyLabel}>{company.displayName}</Text>
      </View>

      <View style={styles.quickRow}>
        <TouchableOpacity style={styles.quickPrimary} onPress={onGoInvoices}>
          <Plus size={16} color="#FFFFFF" />
          <Text style={styles.quickPrimaryText}>New Invoice</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickSecondary} onPress={onGoCatalog}>
          <Users size={16} color={COLORS.primary} />
          <Text style={styles.quickSecondaryText}>Customers &amp; Items</Text>
        </TouchableOpacity>
      </View>

      {loading && !metrics ? (
        <View style={styles.loaderBox}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : (
        <>
          <View style={styles.kpiGrid}>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Invoice Value Issued</Text>
              <Text style={styles.kpiValue}>{formatMoney(inv?.invoicedTotal ?? 0, currency)}</Text>
              <Text style={styles.kpiSub}>{inv?.totalCount ?? 0} total invoices</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Payments Collected</Text>
              <Text style={[styles.kpiValue, { color: COLORS.primary }]}>
                {formatMoney(inv?.collectedTotal ?? 0, currency)}
              </Text>
              <Text style={styles.kpiSub}>Received to date</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Outstanding Balance</Text>
              <Text style={[styles.kpiValue, { color: COLORS.warning }]}>
                {formatMoney(inv?.outstandingTotal ?? 0, currency)}
              </Text>
              <Text style={styles.kpiSub}>{inv?.overdueCount ?? 0} overdue</Text>
            </View>
            <View style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Open Quotations</Text>
              <Text style={styles.kpiValue}>
                {formatMoney(quo?.openPipelineTotal ?? 0, currency)}
              </Text>
              <Text style={styles.kpiSub}>{quo?.openDealsCount ?? 0} active quotes</Text>
            </View>
          </View>

          <View style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionTitleRow}>
                <FileText size={16} color={COLORS.primary} />
                <Text style={styles.sectionTitle}>Recent Invoices</Text>
              </View>
              <TouchableOpacity onPress={onGoInvoices} style={styles.linkRow}>
                <Text style={styles.linkText}>View all</Text>
                <ArrowRight size={14} color={COLORS.primary} />
              </TouchableOpacity>
            </View>

            {recentInvoices.length === 0 ? (
              <Text style={styles.emptyText}>No invoices created yet.</Text>
            ) : (
              recentInvoices.map((row: any) => (
                <TouchableOpacity key={row.id} style={styles.invoiceRow} onPress={onGoInvoices}>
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
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 32 },
  header: { marginBottom: 14 },
  greeting: { fontSize: 22, fontWeight: '800', color: COLORS.text },
  companyLabel: { fontSize: 13, color: COLORS.muted, marginTop: 2, fontWeight: '600' },
  quickRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  quickPrimary: {
    flex: 1,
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
    flex: 1,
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
  quickSecondaryText: { color: COLORS.primary, fontWeight: '700', fontSize: 13 },
  loaderBox: { paddingVertical: 48, alignItems: 'center' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 16 },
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
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  linkText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  emptyText: { fontSize: 13, color: COLORS.muted, textAlign: 'center', paddingVertical: 20 },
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
});
