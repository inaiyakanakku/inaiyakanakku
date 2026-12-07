import React, { useEffect, useState } from 'react';
import { Globe, Lock, LogIn, Mail, UserPlus } from 'lucide-react';
import {
  AuthSessionPayload,
  apiRequest,
  googleSignInWithChromeIdentity,
  saveAuthSession,
} from '../../shared/api';
import { ApiEnv } from '../../shared/storage';

interface AuthViewProps {
  apiEnv: ApiEnv;
  onChangeEnv: (next: ApiEnv) => void;
  onAuthenticated: (payload: AuthSessionPayload) => void;
}

export function AuthView({ apiEnv, onChangeEnv, onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ googleEnabled?: boolean }>('/auth/oidc/config', {
      token: null,
      companyId: null,
      apiEnv,
    })
      .then((cfg) => {
        if (active) setGoogleEnabled(Boolean(cfg?.googleEnabled));
      })
      .catch(() => {
        if (active) setGoogleEnabled(false);
      });
    return () => {
      active = false;
    };
  }, [apiEnv]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const body =
        mode === 'login'
          ? { email: email.trim(), password }
          : {
              email: email.trim(),
              password,
              companyName: companyName.trim(),
              displayName: displayName.trim(),
            };
      const session = await apiRequest<AuthSessionPayload>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
        token: null,
        companyId: null,
        apiEnv,
      });
      await saveAuthSession(session);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setGoogleBusy(true);
    try {
      const session = await googleSignInWithChromeIdentity(apiEnv);
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSelectEnv = (next: ApiEnv) => {
    // Request optional host permission synchronously before async work when switching to localhost
    if (next === 'localhost' && typeof chrome !== 'undefined' && chrome.permissions?.request) {
      chrome.permissions
        .request({ origins: ['http://localhost/*'] })
        .catch(() => {});
    }
    onChangeEnv(next);
  };

  return (
    <div className="panel-scroll" style={{ justifyContent: 'center' }}>
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="../icons/icon-48.png" alt="Inaiya Kanakku" className="brand-logo" />
          <div>
            <div style={{ fontSize: 15, fontWeight: 800 }}>Inaiya Kanakku</div>
            <div className="item-sub">GST Billing & Quick Invoice Side Panel</div>
          </div>
        </div>

        <div className="row-2" role="group" aria-label="Authentication mode">
          <button
            type="button"
            className={`btn btn-sm ${mode === 'login' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            <LogIn size={13} /> Sign In
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'register' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => {
              setMode('register');
              setError(null);
            }}
          >
            <UserPlus size={13} /> New Business
          </button>
        </div>

        {error && <div className="banner banner-error">{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {mode === 'register' && (
            <>
              <div className="field">
                <label className="field-label" htmlFor="auth-company">
                  Business / Workspace Name
                </label>
                <input
                  id="auth-company"
                  className="input"
                  required
                  minLength={2}
                  placeholder="Sri Murugan Traders"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="auth-display">
                  Your Name
                </label>
                <input
                  id="auth-display"
                  className="input"
                  required
                  minLength={2}
                  placeholder="Sundar"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="field">
            <label className="field-label" htmlFor="auth-email">
              <span>
                <Mail size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Work Email
              </span>
            </label>
            <input
              id="auth-email"
              className="input"
              type="email"
              required
              autoComplete="email"
              placeholder="owner@business.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="auth-password">
              <span>
                <Lock size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Password
              </span>
            </label>
            <input
              id="auth-password"
              className="input"
              type="password"
              required
              minLength={6}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={busy || googleBusy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign In to Side Panel' : 'Create Account'}
          </button>
        </form>

        {googleEnabled && (
          <>
            <div className="divider" />
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy || googleBusy}
              onClick={handleGoogleLogin}
            >
              {googleBusy ? 'Connecting Google…' : 'Continue with Google'}
            </button>
          </>
        )}

        <div className="divider" />

        <div className="field">
          <span className="field-label">
            <span>
              <Globe size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Server Environment
            </span>
          </span>
          <div className="row-2">
            <button
              type="button"
              className={`btn btn-sm ${apiEnv === 'production' ? 'btn-soft' : 'btn-outline'}`}
              onClick={() => handleSelectEnv('production')}
            >
              Production
            </button>
            <button
              type="button"
              className={`btn btn-sm ${apiEnv === 'localhost' ? 'btn-soft' : 'btn-outline'}`}
              onClick={() => handleSelectEnv('localhost')}
            >
              Localhost :3000
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
