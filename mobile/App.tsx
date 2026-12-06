import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { FileText, LayoutDashboard, Users, UserCircle } from 'lucide-react-native';
import {
  apiRequest,
  getStoredToken,
  MobileCompany,
  MobileUser,
  setStoredSession,
} from './src/api/client';
import { COLORS } from './src/theme';
import { AuthScreen } from './src/screens/AuthScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { InvoicesScreen } from './src/screens/InvoicesScreen';
import { CatalogScreen } from './src/screens/CatalogScreen';
import { AccountScreen } from './src/screens/AccountScreen';

type TabKey = 'dashboard' | 'invoices' | 'catalog' | 'account';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<MobileUser | null>(null);
  const [activeCompany, setActiveCompany] = useState<MobileCompany | null>(null);
  const [companies, setCompanies] = useState<MobileCompany[]>([]);
  const [tab, setTab] = useState<TabKey>('dashboard');

  useEffect(() => {
    (async () => {
      try {
        const stored = await getStoredToken();
        if (stored) {
          const me = await apiRequest<{
            user: MobileUser;
            activeCompany: MobileCompany;
            companies: MobileCompany[];
          }>('/auth/me', { token: stored });
          setToken(stored);
          setUser(me.user);
          setActiveCompany(me.activeCompany);
          setCompanies(me.companies || []);
        }
      } catch {
        await setStoredSession(null, null);
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    await setStoredSession(null, null);
    setToken(null);
    setUser(null);
    setActiveCompany(null);
    setCompanies([]);
    setTab('dashboard');
  };

  if (booting) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={styles.bootWrap}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.bootText}>Loading Inaiya Kanakku...</Text>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (!token || !user || !activeCompany) {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <SafeAreaView style={styles.flex}>
          <AuthScreen
            onAuthenticated={(payload) => {
              setToken(payload.token);
              setUser(payload.user);
              setActiveCompany(payload.activeCompany);
              setCompanies(payload.companies || []);
              setTab('dashboard');
            }}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <View style={styles.topHeader}>
          <Text style={styles.headerTitle}>
            {tab === 'dashboard'
              ? 'Dashboard'
              : tab === 'invoices'
              ? 'Invoices'
              : tab === 'catalog'
              ? 'Customers & Items'
              : 'Account & Plan'}
          </Text>
          <Text style={styles.headerCompany}>{activeCompany.displayName}</Text>
        </View>

        <View style={styles.flex}>
          {tab === 'dashboard' && (
            <DashboardScreen
              user={user}
              company={activeCompany}
              onGoInvoices={() => setTab('invoices')}
              onGoCatalog={() => setTab('catalog')}
            />
          )}
          {tab === 'invoices' && <InvoicesScreen company={activeCompany} />}
          {tab === 'catalog' && <CatalogScreen company={activeCompany} />}
          {tab === 'account' && (
            <AccountScreen
              user={user}
              company={activeCompany}
              companies={companies}
              onSwitchCompany={async (c) => {
                setActiveCompany(c);
                await setStoredSession(token, c.id);
              }}
              onLogout={handleLogout}
            />
          )}
        </View>

        <View style={styles.tabBar}>
          {[
            { key: 'dashboard' as TabKey, label: 'Dashboard', Icon: LayoutDashboard },
            { key: 'invoices' as TabKey, label: 'Invoices', Icon: FileText },
            { key: 'catalog' as TabKey, label: 'Catalog', Icon: Users },
            { key: 'account' as TabKey, label: 'Account', Icon: UserCircle },
          ].map(({ key, label, Icon }) => {
            const active = tab === key;
            return (
              <TouchableOpacity
                key={key}
                style={styles.tabItem}
                onPress={() => setTab(key)}
              >
                <Icon size={20} color={active ? COLORS.primary : COLORS.muted} />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.bg },
  bootWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.bg, gap: 12 },
  bootText: { fontSize: 14, fontWeight: '600', color: COLORS.muted },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  headerCompany: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 8,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: COLORS.muted },
  tabLabelActive: { color: COLORS.primary, fontWeight: '800' },
});
