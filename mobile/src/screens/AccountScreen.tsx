import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Building2, CreditCard, LogOut, Sparkles, Trash2 } from 'lucide-react-native';
import { apiRequest, API_BASE_URL, MobileCompany, MobileUser } from '../api/client';
import { COLORS } from '../theme';

interface AccountScreenProps {
  user: MobileUser;
  company: MobileCompany;
  companies: MobileCompany[];
  onSwitchCompany: (c: MobileCompany) => void;
  onLogout: () => void;
}

export function AccountScreen({
  user,
  company,
  companies,
  onSwitchCompany,
  onLogout,
}: AccountScreenProps) {
  const [billing, setBilling] = useState<any>(null);
  const [loadingBilling, setLoadingBilling] = useState(true);
  const [trialBusy, setTrialBusy] = useState(false);

  const loadBilling = async () => {
    setLoadingBilling(true);
    try {
      const data = await apiRequest('/billing/subscription');
      setBilling(data);
    } catch {
      setBilling(null);
    } finally {
      setLoadingBilling(false);
    }
  };

  useEffect(() => {
    loadBilling();
  }, [company.id]);

  const handleStartTrial = async () => {
    setTrialBusy(true);
    try {
      const data = await apiRequest('/billing/start-trial', { method: 'POST' });
      setBilling(data);
      Alert.alert('Trial Activated', 'Your 14-day Growth Business free trial is now active.');
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Could not start trial.');
    } finally {
      setTrialBusy(false);
    }
  };

  const handleUpgradePlan = async (planId: 'growth' | 'enterprise') => {
    setTrialBusy(true);
    try {
      const data = await apiRequest('/billing/upgrade', {
        method: 'POST',
        body: JSON.stringify({
          planId,
          billingCycle: 'ANNUAL',
          idempotencyKey: `mob-upg-${planId}-${Date.now()}`,
        }),
      });
      setBilling(data);
      Alert.alert('Plan Updated', `Switched workspace to ${data?.plan?.name || planId}.`);
    } catch (err: any) {
      Alert.alert('Notice', err?.message || 'Could not upgrade plan.');
    } finally {
      setTrialBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    try {
      const preview = await apiRequest<any>('/me/delete-preview');
      const soleCount = preview?.companiesToDelete?.length || 0;
      Alert.alert(
        'Permanently Delete Account?',
        `This will delete ${user.email}, ${soleCount} sole-owned organization(s), ${preview?.invoicesCount || 0} invoices, and ${preview?.customersCount || 0} customers. This cannot be undone.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Delete Forever',
            style: 'destructive',
            onPress: async () => {
              await apiRequest('/me', {
                method: 'DELETE',
                body: JSON.stringify({ confirmText: 'DELETE' }),
              });
              onLogout();
            },
          },
        ]
      );
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to load deletion summary.');
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.name}>{user.displayName}</Text>
        <Text style={styles.email}>{user.email}</Text>
        <Text style={styles.server}>API: {API_BASE_URL}</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.rowHeader}>
          <Building2 size={16} color={COLORS.primary} />
          <Text style={styles.cardTitle}>Active Workspace</Text>
        </View>
        {companies.map((c) => {
          const active = c.id === company.id;
          return (
            <TouchableOpacity
              key={c.id}
              style={[styles.companyItem, active && styles.companyItemActive]}
              onPress={() => onSwitchCompany(c)}
            >
              <Text style={[styles.companyName, active && { color: COLORS.primary }]}>
                {c.displayName} ({c.baseCurrency})
              </Text>
              {active && <Text style={styles.activeTag}>Active</Text>}
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.card}>
        <View style={styles.rowHeader}>
          <CreditCard size={16} color={COLORS.primary} />
          <Text style={styles.cardTitle}>Plan &amp; Usage</Text>
        </View>
        {loadingBilling ? (
          <ActivityIndicator color={COLORS.primary} />
        ) : billing ? (
          <>
            <Text style={styles.planText}>
              {billing.plan?.name || 'Starter'} · {billing.subscription?.status || 'ACTIVE'}
            </Text>
            <Text style={styles.usageText}>
              Monthly Invoices: {billing.usage?.invoicesThisMonth ?? 0} /{' '}
              {billing.plan?.limits?.invoicesPerMonth ?? '∞'}
            </Text>
            <Text style={styles.usageText}>
              Team Users: {billing.usage?.teamUsers ?? 0} /{' '}
              {billing.plan?.limits?.teamUsers ?? '∞'}
            </Text>
            {billing.subscription?.planId === 'starter' && !billing.subscription?.hasUsedTrial && (
              <TouchableOpacity
                style={styles.trialBtn}
                onPress={handleStartTrial}
                disabled={trialBusy}
              >
                <Sparkles size={15} color="#FFFFFF" />
                <Text style={styles.trialBtnText}>
                  {trialBusy ? 'Activating...' : 'Start 14-Day Free Trial'}
                </Text>
              </TouchableOpacity>
            )}
            {billing.subscription?.planId !== 'enterprise' && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                {billing.subscription?.planId !== 'growth' && (
                  <TouchableOpacity
                    style={[styles.trialBtn, { flex: 1, marginTop: 0, backgroundColor: COLORS.primarySoft }]}
                    onPress={() => handleUpgradePlan('growth')}
                    disabled={trialBusy}
                  >
                    <Text style={[styles.trialBtnText, { color: COLORS.primary }]}>
                      Growth ₹499/mo
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[styles.trialBtn, { flex: 1, marginTop: 0, backgroundColor: '#11221C' }]}
                  onPress={() => handleUpgradePlan('enterprise')}
                  disabled={trialBusy}
                >
                  <Text style={styles.trialBtnText}>Enterprise ₹1,299/mo</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        ) : (
          <Text style={styles.usageText}>Unable to load plan details.</Text>
        )}
      </View>

      <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
        <LogOut size={16} color={COLORS.text} />
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.deleteBtn} onPress={handleDeleteAccount}>
        <Trash2 size={16} color={COLORS.danger} />
        <Text style={styles.deleteText}>Delete Account</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
  },
  name: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  email: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  server: { fontSize: 11, color: COLORS.muted, marginTop: 8 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  companyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  companyItemActive: { backgroundColor: COLORS.primarySoft },
  companyName: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  activeTag: { fontSize: 11, fontWeight: '800', color: COLORS.primary },
  planText: { fontSize: 15, fontWeight: '800', color: COLORS.primary },
  usageText: { fontSize: 12, color: COLORS.muted, marginTop: 4 },
  trialBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 10,
  },
  trialBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingVertical: 13,
  },
  logoutText: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderRadius: 12,
    paddingVertical: 13,
  },
  deleteText: { fontSize: 14, fontWeight: '700', color: COLORS.danger },
});
