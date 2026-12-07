import { useCallback, useEffect, useState } from 'react';
import {
  BarChart2,
  CreditCard,
  ExternalLink,
  Moon,
  Receipt,
  Search,
  Sun,
} from 'lucide-react';
import { AuthSessionPayload, apiRequest, saveAuthSession } from '../shared/api';
import {
  ApiEnv,
  ExtensionCompany,
  ExtensionUser,
  PendingContextAction,
  STORAGE_KEYS,
  getWebBaseUrl,
  storageGet,
  storageRemove,
  storageSet,
} from '../shared/storage';
import {
  DisplayMode,
  ThemePresetId,
  applyPaletteToRoot,
  buildThemePalette,
} from '../shared/themes';
import { AuthView } from './components/AuthView';
import { LookupTab } from './components/LookupTab';
import { OverviewTab } from './components/OverviewTab';
import { PaymentTab } from './components/PaymentTab';
import { QuickBillTab } from './components/QuickBillTab';

type TabId = 'quick-bill' | 'lookup' | 'payment' | 'overview';

export function App() {
  const [booting, setBooting] = useState(true);
  const [apiEnv, setApiEnv] = useState<ApiEnv>('production');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<ExtensionUser | null>(null);
  const [company, setCompany] = useState<ExtensionCompany | null>(null);
  const [companies, setCompanies] = useState<ExtensionCompany[]>([]);

  const [themePreset, setThemePreset] = useState<ThemePresetId>('emerald');
  const [displayMode, setDisplayMode] = useState<DisplayMode>('light');
  const [activeTab, setActiveTab] = useState<TabId>('quick-bill');
  const [refreshSignal, setRefreshSignal] = useState(0);

  const [prefillCustomer, setPrefillCustomer] = useState<any | null>(null);
  const [prefillProduct, setPrefillProduct] = useState<any | null>(null);
  const [prefillInvoice, setPrefillInvoice] = useState<any | null>(null);
  const [contextText, setContextText] = useState<string | null>(null);

  useEffect(() => {
    applyPaletteToRoot(buildThemePalette(themePreset, displayMode));
  }, [themePreset, displayMode]);

  const applyPendingContext = useCallback((pending?: PendingContextAction | null) => {
    if (!pending?.text) return;
    setContextText(pending.text);
    setActiveTab(pending.action === 'lookup' ? 'lookup' : 'quick-bill');
    void storageRemove([STORAGE_KEYS.PENDING_CONTEXT]);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const stored = await storageGet<any>([
        STORAGE_KEYS.TOKEN,
        STORAGE_KEYS.COMPANY_ID,
        STORAGE_KEYS.USER,
        STORAGE_KEYS.COMPANIES,
        STORAGE_KEYS.API_ENV,
        STORAGE_KEYS.THEME_PRESET,
        STORAGE_KEYS.DISPLAY_MODE,
        STORAGE_KEYS.PENDING_CONTEXT,
      ]);

      if (!active) return;

      const env: ApiEnv = stored[STORAGE_KEYS.API_ENV] === 'localhost' ? 'localhost' : 'production';
      setApiEnv(env);
      if (stored[STORAGE_KEYS.THEME_PRESET]) {
        setThemePreset(stored[STORAGE_KEYS.THEME_PRESET] as ThemePresetId);
      }
      if (stored[STORAGE_KEYS.DISPLAY_MODE] === 'dark' || stored[STORAGE_KEYS.DISPLAY_MODE] === 'light') {
        setDisplayMode(stored[STORAGE_KEYS.DISPLAY_MODE] as DisplayMode);
      }

      const savedToken = stored[STORAGE_KEYS.TOKEN] as string | undefined;
      const savedUser = stored[STORAGE_KEYS.USER] as ExtensionUser | undefined;
      const savedCompanies = (stored[STORAGE_KEYS.COMPANIES] as ExtensionCompany[]) || [];
      const savedCompanyId = stored[STORAGE_KEYS.COMPANY_ID] as string | undefined;

      if (savedToken && savedUser) {
        setToken(savedToken);
        setUser(savedUser);
        setCompanies(savedCompanies);
        const match =
          savedCompanies.find((c) => c.id === savedCompanyId) || savedCompanies[0] || null;
        setCompany(match);

        // Sync fresh session & theme quietly
        apiRequest<any>('/me')
          .then((me) => {
            if (!active) return;
            if (me?.user) setUser(me.user);
            if (me?.activeCompany) setCompany(me.activeCompany);
            if (Array.isArray(me?.companies)) setCompanies(me.companies);
          })
          .catch(() => {});

        apiRequest<any>('/layouts/theme')
          .then((t) => {
            if (!active || !t) return;
            if (t.themePreset) setThemePreset(t.themePreset as ThemePresetId);
            if (t.displayMode === 'light' || t.displayMode === 'dark') {
              setDisplayMode(t.displayMode);
            }
          })
          .catch(() => {});
      }

      applyPendingContext(stored[STORAGE_KEYS.PENDING_CONTEXT] as PendingContextAction | undefined);
      setBooting(false);
    })();

    return () => {
      active = false;
    };
  }, [applyPendingContext]);

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
    const listener = (message: any) => {
      if (message?.type === 'CONTEXT_SELECTION' && message?.text) {
        applyPendingContext({
          action: message.action === 'lookup' ? 'lookup' : 'quick-bill',
          text: String(message.text),
          createdAt: Date.now(),
        });
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => {
      chrome.runtime.onMessage.removeListener(listener);
    };
  }, [applyPendingContext]);

  const handleChangeEnv = async (next: ApiEnv) => {
    setApiEnv(next);
    await storageSet({ [STORAGE_KEYS.API_ENV]: next });
  };

  const handleAuthenticated = async (payload: AuthSessionPayload) => {
    setToken(payload.token);
    setUser(payload.user);
    setCompany(payload.activeCompany);
    setCompanies(payload.companies || [payload.activeCompany]);
    setRefreshSignal((n) => n + 1);
    apiRequest<any>('/layouts/theme')
      .then((t) => {
        if (t?.themePreset) setThemePreset(t.themePreset as ThemePresetId);
        if (t?.displayMode === 'light' || t?.displayMode === 'dark') {
          setDisplayMode(t.displayMode);
        }
      })
      .catch(() => {});
  };

  const handleChangeTheme = async (nextPreset: ThemePresetId, nextMode: DisplayMode) => {
    setThemePreset(nextPreset);
    setDisplayMode(nextMode);
    await storageSet({
      [STORAGE_KEYS.THEME_PRESET]: nextPreset,
      [STORAGE_KEYS.DISPLAY_MODE]: nextMode,
    });
    if (token) {
      apiRequest('/layouts/theme', {
        method: 'POST',
        body: JSON.stringify({ themePreset: nextPreset, displayMode: nextMode }),
      }).catch(() => {});
    }
  };

  const handleSwitchCompany = async (nextCompanyId: string) => {
    const res = await apiRequest<any>('/me/active-company', {
      method: 'POST',
      body: JSON.stringify({ companyId: nextCompanyId }),
    });
    const nextCompany =
      res?.activeCompany || companies.find((c) => c.id === nextCompanyId) || company;
    if (nextCompany && user && token) {
      setCompany(nextCompany);
      await saveAuthSession({
        token,
        user,
        activeCompany: nextCompany,
        companies,
      });
      setRefreshSignal((n) => n + 1);
    }
  };

  const handleDataChanged = () => {
    setRefreshSignal((n) => n + 1);
    chrome.runtime?.sendMessage?.({ type: 'REFRESH_BADGE' }).catch(() => {});
  };

  const openWebDashboard = () => {
    const url = getWebBaseUrl(apiEnv);
    if (chrome.tabs?.create) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  if (booting) {
    return (
      <div className="app-shell" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <span className="item-sub">Loading Inaiya Kanakku…</span>
      </div>
    );
  }

  if (!token || !user || !company) {
    return (
      <div className="app-shell">
        <AuthView
          apiEnv={apiEnv}
          onChangeEnv={handleChangeEnv}
          onAuthenticated={handleAuthenticated}
        />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="top-bar">
        <div className="brand-row">
          <img src="../icons/icon-48.png" alt="Inaiya Kanakku" className="brand-logo" />
          <div className="brand-meta">
            <span className="brand-name">{company.displayName || company.legalName}</span>
            <span className="brand-sub">{user.displayName} · Inaiya Kanakku</span>
          </div>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="icon-btn"
            aria-label={displayMode === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            onClick={() =>
              handleChangeTheme(themePreset, displayMode === 'light' ? 'dark' : 'light')
            }
          >
            {displayMode === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <button
            type="button"
            className="icon-btn"
            aria-label="Open full web dashboard"
            onClick={openWebDashboard}
          >
            <ExternalLink size={14} />
          </button>
        </div>
      </header>

      <div className="tablist" role="tablist" aria-label="Side panel sections">
        <button
          type="button"
          role="tab"
          id="tab-quick-bill"
          aria-selected={activeTab === 'quick-bill'}
          onClick={() => setActiveTab('quick-bill')}
        >
          <Receipt size={13} /> Quick Bill
        </button>
        <button
          type="button"
          role="tab"
          id="tab-lookup"
          aria-selected={activeTab === 'lookup'}
          onClick={() => setActiveTab('lookup')}
        >
          <Search size={13} /> Lookup
        </button>
        <button
          type="button"
          role="tab"
          id="tab-payment"
          aria-selected={activeTab === 'payment'}
          onClick={() => setActiveTab('payment')}
        >
          <CreditCard size={13} /> Payment
        </button>
        <button
          type="button"
          role="tab"
          id="tab-overview"
          aria-selected={activeTab === 'overview'}
          onClick={() => setActiveTab('overview')}
        >
          <BarChart2 size={13} /> Overview
        </button>
      </div>

      {activeTab === 'quick-bill' && (
        <div role="tabpanel" aria-labelledby="tab-quick-bill" style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <QuickBillTab
            company={company}
            apiEnv={apiEnv}
            prefillCustomer={prefillCustomer}
            prefillProduct={prefillProduct}
            contextText={contextText}
            onConsumePrefill={() => {
              setPrefillCustomer(null);
              setPrefillProduct(null);
              setContextText(null);
            }}
            onDataChanged={handleDataChanged}
          />
        </div>
      )}

      {activeTab === 'lookup' && (
        <div role="tabpanel" aria-labelledby="tab-lookup" style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <LookupTab
            company={company}
            contextQuery={contextText}
            onConsumeContext={() => setContextText(null)}
            onBillCustomer={(cust) => {
              setPrefillCustomer(cust);
              setActiveTab('quick-bill');
            }}
            onBillProduct={(prod) => {
              setPrefillProduct(prod);
              setActiveTab('quick-bill');
            }}
          />
        </div>
      )}

      {activeTab === 'payment' && (
        <div role="tabpanel" aria-labelledby="tab-payment" style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <PaymentTab
            company={company}
            refreshSignal={refreshSignal}
            prefillInvoice={prefillInvoice}
            onConsumePrefill={() => setPrefillInvoice(null)}
            onDataChanged={handleDataChanged}
          />
        </div>
      )}

      {activeTab === 'overview' && (
        <div role="tabpanel" aria-labelledby="tab-overview" style={{ flex: 1, display: 'flex', minHeight: 0 }}>
          <OverviewTab
            user={user}
            company={company}
            companies={companies}
            apiEnv={apiEnv}
            themePreset={themePreset}
            displayMode={displayMode}
            refreshSignal={refreshSignal}
            onChangeTheme={handleChangeTheme}
            onSwitchCompany={handleSwitchCompany}
            onCollectInvoice={(inv) => {
              setPrefillInvoice(inv);
              setActiveTab('payment');
            }}
            onSignedOut={() => {
              setToken(null);
              setUser(null);
              setCompany(null);
              setCompanies([]);
            }}
          />
        </div>
      )}
    </div>
  );
}
