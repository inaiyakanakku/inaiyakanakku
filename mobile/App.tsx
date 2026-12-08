import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { CreditCard, FileText, LayoutDashboard, Users, UserCircle } from 'lucide-react-native';
import {
  apiRequest,
  getCachedSessionSnapshot,
  getStoredToken,
  isOfflineNetworkError,
  MobileCompany,
  MobileUser,
  setCachedSessionSnapshot,
  setStoredSession,
} from './src/api/client';
import {
  OfflineSyncSnapshot,
  setActiveSyncCompany,
  startOfflineSyncMonitor,
  subscribeOfflineSync,
} from './src/offline/syncEngine';
import { OfflineBanner } from './src/offline/OfflineBanner';
import {
  buildThemeColors,
  DisplayMode,
  THEME_PRESETS,
  ThemeContext,
  ThemePresetId,
} from './src/theme';
import { AuthScreen } from './src/screens/AuthScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { InvoicesScreen } from './src/screens/InvoicesScreen';
import { PaymentsScreen } from './src/screens/PaymentsScreen';
import { CatalogScreen } from './src/screens/CatalogScreen';
import { AccountScreen } from './src/screens/AccountScreen';

type TabKey = 'dashboard' | 'invoices' | 'payments' | 'catalog' | 'account';

const THEME_PRESET_KEY = 'inaiya_theme_preset';
const DISPLAY_MODE_KEY = 'inaiya_display_mode';
const VALID_PRESETS = new Set<string>(THEME_PRESETS.map((p) => p.id));

export default function App() {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<MobileUser | null>(null);
  const [activeCompany, setActiveCompany] = useState<MobileCompany | null>(null);
  const [companies, setCompanies] = useState<MobileCompany[]>([]);
  const [tab, setTab] = useState<TabKey>('dashboard');

  const [themePreset, setThemePresetState] = useState<ThemePresetId>('emerald');
  const [displayMode, setDisplayModeState] = useState<DisplayMode>('light');

  const [refreshSignal, setRefreshSignal] = useState(0);
  const [syncSnapshot, setSyncSnapshot] = useState<OfflineSyncSnapshot>({
    isOnline: true,
    isSyncing: false,
    pendingCount: 0,
    errorCount: 0,
    queue: [],
    lastSyncedAt: null,
  });
  const activeCompanyIdRef = useRef<string | null>(null);
  activeCompanyIdRef.current = activeCompany?.id || null;
  const [openInvoiceId, setOpenInvoiceId] = useState<string | null>(null);
  const [openCreateInvoiceTrigger, setOpenCreateInvoiceTrigger] = useState(0);
  const [catalogInitialTab, setCatalogInitialTab] = useState<'customers' | 'products'>('customers');
  const [catalogOpenAddReq, setCatalogOpenAddReq] = useState<{
    tab: 'customers' | 'products';
    seq: number;
  }>({ tab: 'customers', seq: 0 });
  const [catalogOpenCustomerReq, setCatalogOpenCustomerReq] = useState<{
    customerId?: string | null;
    customerName?: string | null;
    seq: number;
  }>({ seq: 0 });

  const colors = useMemo(
    () => buildThemeColors(themePreset, displayMode),
    [themePreset, displayMode]
  );

  const syncThemeFromServer = async (authToken: string, companyId?: string | null) => {
    try {
      const themeRes = await apiRequest<{ themePreset?: string; displayMode?: string }>(
        '/layouts/theme',
        { token: authToken, companyId: companyId || undefined }
      );
      if (themeRes?.themePreset && VALID_PRESETS.has(themeRes.themePreset)) {
        const nextPreset = themeRes.themePreset as ThemePresetId;
        setThemePresetState(nextPreset);
        await AsyncStorage.setItem(THEME_PRESET_KEY, nextPreset);
      }
      if (themeRes?.displayMode === 'light' || themeRes?.displayMode === 'dark') {
        setDisplayModeState(themeRes.displayMode);
        await AsyncStorage.setItem(DISPLAY_MODE_KEY, themeRes.displayMode);
      }
    } catch {
      // Keep local theme preferences if server sync is unavailable
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const [savedPreset, savedMode, stored] = await Promise.all([
          AsyncStorage.getItem(THEME_PRESET_KEY).catch(() => null),
          AsyncStorage.getItem(DISPLAY_MODE_KEY).catch(() => null),
          getStoredToken(),
        ]);

        if (savedPreset && VALID_PRESETS.has(savedPreset)) {
          setThemePresetState(savedPreset as ThemePresetId);
        }
        if (savedMode === 'light' || savedMode === 'dark') {
          setDisplayModeState(savedMode);
        }

        if (stored) {
          try {
            const [me, myCompanies] = await Promise.all([
              apiRequest<{
                user: MobileUser;
                activeCompany: MobileCompany;
              }>('/me', { token: stored }),
              apiRequest<MobileCompany[]>('/me/companies', { token: stored }).catch(() => []),
            ]);
            const companiesList = Array.isArray(myCompanies) ? myCompanies : [];
            const resolvedCompany = me.activeCompany || companiesList[0] || null;
            const normalizedCompanies =
              companiesList.length > 0 ? companiesList : resolvedCompany ? [resolvedCompany] : [];
            setToken(stored);
            setUser(me.user);
            setActiveCompany(resolvedCompany);
            setCompanies(normalizedCompanies);
            if (resolvedCompany?.id) {
              await setStoredSession(stored, resolvedCompany.id);
              await setActiveSyncCompany(resolvedCompany.id);
            }
            if (me.user && resolvedCompany) {
              await setCachedSessionSnapshot({
                user: me.user,
                activeCompany: resolvedCompany,
                companies: normalizedCompanies,
                updatedAt: new Date().toISOString(),
              });
            }
            await syncThemeFromServer(stored, resolvedCompany?.id);
          } catch (err) {
            if (isOfflineNetworkError(err)) {
              const snapshot = await getCachedSessionSnapshot();
              if (snapshot?.user && snapshot?.activeCompany) {
                setToken(stored);
                setUser(snapshot.user);
                setActiveCompany(snapshot.activeCompany);
                setCompanies(
                  snapshot.companies?.length > 0 ? snapshot.companies : [snapshot.activeCompany]
                );
                await setActiveSyncCompany(snapshot.activeCompany.id);
              }
            } else {
              await setStoredSession(null, null);
              await setCachedSessionSnapshot(null);
            }
          }
        }
      } catch {
        // ignore unexpected boot storage failure
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  useEffect(() => {
    const unsub = subscribeOfflineSync(setSyncSnapshot);
    const stopMonitor = startOfflineSyncMonitor(
      () => activeCompanyIdRef.current,
      () => setRefreshSignal((s) => s + 1)
    );
    return () => {
      unsub();
      stopMonitor();
    };
  }, []);

  useEffect(() => {
    void setActiveSyncCompany(activeCompany?.id || null);
  }, [activeCompany?.id]);

  const persistServerTheme = (preset: ThemePresetId, mode: DisplayMode) => {
    if (!token || !activeCompany) return;
    apiRequest('/layouts/theme', {
      method: 'POST',
      token,
      companyId: activeCompany.id,
      body: JSON.stringify({ themePreset: preset, displayMode: mode }),
    }).catch(() => {});
  };

  const setThemePreset = (preset: ThemePresetId) => {
    setThemePresetState(preset);
    AsyncStorage.setItem(THEME_PRESET_KEY, preset).catch(() => {});
    persistServerTheme(preset, displayMode);
  };

  const setDisplayMode = (mode: DisplayMode) => {
    setDisplayModeState(mode);
    AsyncStorage.setItem(DISPLAY_MODE_KEY, mode).catch(() => {});
    persistServerTheme(themePreset, mode);
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    await setStoredSession(null, null);
    await setCachedSessionSnapshot(null);
    await setActiveSyncCompany(null);
    setToken(null);
    setUser(null);
    setActiveCompany(null);
    setCompanies([]);
    setTab('dashboard');
  };

  const themeContextValue = useMemo(
    () => ({
      themePreset,
      displayMode,
      colors,
      setThemePreset,
      setDisplayMode,
    }),
    [themePreset, displayMode, colors, token, activeCompany]
  );

  if (booting) {
    return (
      <ThemeContext.Provider value={themeContextValue}>
        <SafeAreaProvider>
          <StatusBar style={colors.isDark ? 'light' : 'dark'} />
          <SafeAreaView style={[styles.bootWrap, { backgroundColor: colors.bg }]}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.bootText, { color: colors.muted }]}>Loading Inaiya Kanakku...</Text>
          </SafeAreaView>
        </SafeAreaProvider>
      </ThemeContext.Provider>
    );
  }

  if (!token || !user || !activeCompany) {
    return (
      <ThemeContext.Provider value={themeContextValue}>
        <SafeAreaProvider>
          <StatusBar style={colors.isDark ? 'light' : 'dark'} />
          <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
            <AuthScreen
              onAuthenticated={(payload) => {
                const nextCompanies =
                  payload.companies && payload.companies.length > 0
                    ? payload.companies
                    : payload.activeCompany
                    ? [payload.activeCompany]
                    : [];
                setToken(payload.token);
                setUser(payload.user);
                setActiveCompany(payload.activeCompany);
                setCompanies(nextCompanies);
                setTab('dashboard');
                setRefreshSignal((s) => s + 1);
                void setCachedSessionSnapshot({
                  user: payload.user,
                  activeCompany: payload.activeCompany,
                  companies: nextCompanies,
                  updatedAt: new Date().toISOString(),
                });
                if (payload.activeCompany?.id) {
                  void setActiveSyncCompany(payload.activeCompany.id);
                }
                syncThemeFromServer(payload.token, payload.activeCompany?.id);
              }}
            />
          </SafeAreaView>
        </SafeAreaProvider>
      </ThemeContext.Provider>
    );
  }

  const bumpRefresh = () => setRefreshSignal((s) => s + 1);

  const navigateToCatalog = (sub: 'customers' | 'products' = 'customers', openAdd = false) => {
    setCatalogInitialTab(sub);
    if (openAdd) {
      setCatalogOpenAddReq((prev) => ({ tab: sub, seq: prev.seq + 1 }));
    }
    setTab('catalog');
  };

  const navigateToCustomerDetail = (customerId?: string | null, customerName?: string | null) => {
    setCatalogInitialTab('customers');
    setCatalogOpenCustomerReq((prev) => ({ customerId, customerName, seq: prev.seq + 1 }));
    setTab('catalog');
  };

  return (
    <ThemeContext.Provider value={themeContextValue}>
      <SafeAreaProvider>
        <StatusBar style={colors.isDark ? 'light' : 'dark'} />
        <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]} edges={['top', 'bottom']}>
          <View
            style={[
              styles.topHeader,
              { backgroundColor: colors.card, borderBottomColor: colors.border },
            ]}
          >
            <Text style={[styles.headerTitle, { color: colors.text }]}>
              {tab === 'dashboard'
                ? 'Dashboard'
                : tab === 'invoices'
                ? 'Invoices'
                : tab === 'payments'
                ? 'Payments'
                : tab === 'catalog'
                ? 'Catalog'
                : 'Account & Plan'}
            </Text>
            <TouchableOpacity onPress={() => setTab('account')}>
              <Text style={[styles.headerCompany, { color: colors.primary }]}>
                {activeCompany.displayName}
              </Text>
            </TouchableOpacity>
          </View>

        <OfflineBanner
          companyId={activeCompany.id}
          snapshot={syncSnapshot}
          onSyncedSuccess={bumpRefresh}
        />

        <View style={[styles.flex, { backgroundColor: colors.bg }]}>
          {tab === 'dashboard' && (
            <DashboardScreen
              user={user}
              company={activeCompany}
              refreshSignal={refreshSignal}
              onCreateInvoice={() => {
                setTab('invoices');
                setOpenCreateInvoiceTrigger((t) => t + 1);
              }}
              onGoInvoices={(invId) => {
                if (invId) setOpenInvoiceId(invId);
                setTab('invoices');
              }}
              onGoPayments={() => setTab('payments')}
              onGoCatalog={(sub) => navigateToCatalog(sub || 'customers', false)}
            />
          )}
          {tab === 'invoices' && (
            <InvoicesScreen
              company={activeCompany}
              openInvoiceId={openInvoiceId}
              openCreateTrigger={openCreateInvoiceTrigger}
              refreshSignal={refreshSignal}
              onClearOpenInvoice={() => setOpenInvoiceId(null)}
              onGoCatalog={navigateToCatalog}
              onOpenCustomer={navigateToCustomerDetail}
              onDataChanged={bumpRefresh}
            />
          )}
          {tab === 'payments' && (
            <PaymentsScreen
              company={activeCompany}
              refreshSignal={refreshSignal}
              onGoCatalog={navigateToCatalog}
              onDataChanged={bumpRefresh}
            />
          )}
          {tab === 'catalog' && (
            <CatalogScreen
              company={activeCompany}
              initialTab={catalogInitialTab}
              openAddRequest={catalogOpenAddReq}
              openCustomerRequest={catalogOpenCustomerReq}
              refreshSignal={refreshSignal}
              onDataChanged={bumpRefresh}
            />
          )}
          {tab === 'account' && (
            <AccountScreen
              user={user}
              company={activeCompany}
              companies={companies}
              onUserUpdated={(updatedUser) => setUser(updatedUser)}
              onSwitchCompany={async (c) => {
                setActiveCompany(c);
                await setStoredSession(token, c.id);
                await setActiveSyncCompany(c.id);
                await setCachedSessionSnapshot({
                  user,
                  activeCompany: c,
                  companies,
                  updatedAt: new Date().toISOString(),
                });
                syncThemeFromServer(token, c.id);
                bumpRefresh();
              }}
              onLogout={handleLogout}
            />
          )}
        </View>

        <View
          style={[
            styles.tabBar,
            { backgroundColor: colors.card, borderTopColor: colors.border },
          ]}
        >
          {[
            { key: 'dashboard' as TabKey, label: 'Dashboard', Icon: LayoutDashboard },
            { key: 'invoices' as TabKey, label: 'Invoices', Icon: FileText },
            { key: 'payments' as TabKey, label: 'Payments', Icon: CreditCard },
            { key: 'catalog' as TabKey, label: 'Catalog', Icon: Users },
            { key: 'account' as TabKey, label: 'Account', Icon: UserCircle },
          ].map(({ key, label, Icon }) => {
            const active = tab === key;
            const navigateToCatalog = (sub: 'customers' | 'products' = 'customers', openAdd = false) => {
    setCatalogInitialTab(sub);
    if (openAdd) {
      setCatalogOpenAddReq((prev) => ({ tab: sub, seq: prev.seq + 1 }));
    }
    setTab('catalog');
  };

  const navigateToCustomerDetail = (customerId?: string | null, customerName?: string | null) => {
    setCatalogInitialTab('customers');
    setCatalogOpenCustomerReq((prev) => ({ customerId, customerName, seq: prev.seq + 1 }));
    setTab('catalog');
  };

  return (
              <TouchableOpacity
                key={key}
                style={styles.tabItem}
                onPress={() => setTab(key)}
              >
                <Icon size={19} color={active ? colors.primary : colors.muted} />
                <Text
                  style={[
                    styles.tabLabel,
                    { color: active ? colors.primary : colors.muted },
                    active && styles.tabLabelActive,
                  ]}
                >
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  </ThemeContext.Provider>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bootWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  bootText: { fontSize: 14, fontWeight: '600' },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: { fontSize: 18, fontWeight: '800' },
  headerCompany: { fontSize: 12, fontWeight: '700' },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingVertical: 8,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabLabel: { fontSize: 10.5, fontWeight: '600' },
  tabLabelActive: { fontWeight: '800' },
});
