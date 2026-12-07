import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  ExternalLink,
  LogOut,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { apiRequest, clearAuthSession } from '../../shared/api';
import {
  ApiEnv,
  ExtensionCompany,
  ExtensionUser,
  getWebBaseUrl,
} from '../../shared/storage';
import {
  DisplayMode,
  THEME_PRESETS,
  ThemePresetId,
  formatMoney,
} from '../../shared/themes';

interface OverviewTabProps {
  user: ExtensionUser;
  company: ExtensionCompany;
  companies: ExtensionCompany[];
  apiEnv: ApiEnv;
  themePreset: ThemePresetId;
  displayMode: DisplayMode;
  refreshSignal: number;
  onChangeTheme: (preset: ThemePresetId, mode: DisplayMode) => void;
  onSwitchCompany: (nextCompanyId: string) => Promise<void>;
  onCollectInvoice: (invoice: any) => void;
  onSignedOut: () => void;
}

export function OverviewTab({
  user,
  company,
  companies,
  apiEnv,
  themePreset,
  displayMode,
  refreshSignal,
  onChangeTheme,
  onSwitchCompany,
  onCollectInvoice,
  onSignedOut,
}: OverviewTabProps) {
  const currency = company.baseCurrency === 'INR' ? '₹' : `${company.baseCurrency} `;
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [switchingCompany, setSwitchingCompany] = useState(false);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/dashboard/metrics');
      setMetrics(data);
    } catch {
      setMetrics(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [company.id, refreshSignal, loadMetrics]);

  const inv = metrics?.invoicesSummary;
  const recentInvoices: any[] = metrics?.recentInvoices || [];
  const unpaidInvoices = recentInvoices.filter((r) => Number(r.balance_due || 0) > 0);

  const openWebUrl = (path: string) => {
    const url = `${getWebBaseUrl(apiEnv)}${path}`;
    if (chrome.tabs?.create) {
      chrome.tabs.create({ url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleSignOut = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network/expired session error when logging out locally
    }
    await clearAuthSession();
    onSignedOut();
  };

  const handlePickCompany = async (nextId: string) => {
    if (nextId === company.id) return;
    setSwitchingCompany(true);
    try {
      await onSwitchCompany(nextId);
    } finally {
      setSwitchingCompany(false);
    }
  };

  return (
    <div className="panel-scroll">
      <div className="card">
        <div className="card-title">
          <span>Business Snapshot</span>
          <button
            type="button"
            className="icon-btn"
            aria-label="Refresh metrics"
            onClick={loadMetrics}
          >
            <RefreshCw size={13} />
          </button>
        </div>

        <div className="kpi-grid">
          <div className="kpi-card">
            <div className="kpi-label">Total Billed</div>
            <div className="kpi-value">
              {loading ? '…' : formatMoney(inv?.totalInvoiced ?? inv?.total_invoiced ?? 0, currency)}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Collected</div>
            <div className="kpi-value" style={{ color: 'var(--primary)' }}>
              {loading ? '…' : formatMoney(inv?.totalCollected ?? inv?.total_collected ?? 0, currency)}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Outstanding</div>
            <div className="kpi-value">
              {loading ? '…' : formatMoney(inv?.totalOutstanding ?? inv?.total_outstanding ?? 0, currency)}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Overdue Invoices</div>
            <div className="kpi-value" style={{ color: 'var(--danger)' }}>
              {loading ? '…' : String(inv?.overdueCount ?? inv?.overdue_count ?? 0)}
            </div>
          </div>
        </div>
      </div>

      {unpaidInvoices.length > 0 && (
        <div className="card">
          <div className="card-title">Pending Collections</div>
          {unpaidInvoices.slice(0, 5).map((item) => (
            <div key={item.id} className="list-item">
              <div className="list-item-head">
                <div>
                  <div className="item-title">{item.invoice_number}</div>
                  <div className="item-sub">{item.customer_name}</div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <strong>{formatMoney(item.balance_due, currency)}</strong>
                  <div>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => onCollectInvoice(item)}
                    >
                      Collect
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {companies.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span>
              <Building2 size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Active Workspace
            </span>
          </div>
          <select
            className="select"
            disabled={switchingCompany}
            value={company.id}
            onChange={(e) => handlePickCompany(e.target.value)}
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName || c.legalName} ({c.baseCurrency || 'INR'})
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="card">
        <div className="card-title">
          <span>Appearance & Theme</span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() =>
              onChangeTheme(themePreset, displayMode === 'light' ? 'dark' : 'light')
            }
          >
            {displayMode === 'light' ? <Moon size={12} /> : <Sun size={12} />}
            {displayMode === 'light' ? 'Dark' : 'Light'}
          </button>
        </div>

        <div className="theme-swatches">
          {THEME_PRESETS.map((preset) => {
            const dotColor =
              displayMode === 'dark' ? preset.darkPrimary : preset.lightPrimary;
            return (
              <button
                type="button"
                key={preset.id}
                className={`theme-chip ${themePreset === preset.id ? 'active' : ''}`}
                onClick={() => onChangeTheme(preset.id, displayMode)}
              >
                <span className="swatch-dot" style={{ background: dotColor }} />
                <span>{preset.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="card-title">Account</div>
        <div className="item-sub">
          Signed in as <strong>{user.displayName}</strong> ({user.email})
        </div>
        <div className="row-2">
          <button type="button" className="btn btn-soft btn-sm" onClick={() => openWebUrl('/')}>
            <ExternalLink size={12} /> Full Dashboard
          </button>
          <button type="button" className="btn btn-danger-soft btn-sm" onClick={handleSignOut}>
            <LogOut size={12} /> Sign Out
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
          <button type="button" className="link-btn" onClick={() => openWebUrl('/?legal=privacy')}>
            Privacy Policy
          </button>
          <button type="button" className="link-btn" onClick={() => openWebUrl('/?legal=terms')}>
            Terms of Service
          </button>
        </div>
      </div>
    </div>
  );
}
