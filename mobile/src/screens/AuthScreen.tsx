import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import Svg, { Path } from 'react-native-svg';
import { Eye, EyeOff, Lock, Mail, Building2, User } from 'lucide-react-native';
import { API_BASE_URL, apiRequest, setStoredSession, MobileCompany, MobileUser } from '../api/client';
import { COLORS } from '../theme';

WebBrowser.maybeCompleteAuthSession();

interface AuthScreenProps {
  onAuthenticated: (payload: {
    token: string;
    user: MobileUser;
    activeCompany: MobileCompany;
    companies: MobileCompany[];
  }) => void;
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [companyName, setCompanyName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ googleEnabled?: boolean }>('/auth/oidc/config', { token: null, companyId: null })
      .then((cfg) => setGoogleEnabled(Boolean(cfg?.googleEnabled)))
      .catch(() => {});
  }, []);

  const handleGoogleSignIn = async () => {
    setError(null);
    if (!googleEnabled) {
      setError('Google Sign-In is not configured on the server yet (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET).');
      return;
    }

    setGoogleBusy(true);
    try {
      const redirectUri = 'inaiyakanakku://auth';
      const authUrl = `${API_BASE_URL}/auth/google/login?redirect_after=${encodeURIComponent(redirectUri)}`;
      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

      if (result.type === 'success' && result.url) {
        const queryPart = result.url.split('?')[1] || '';
        const params = new URLSearchParams(queryPart);
        const ssoError = params.get('sso_error');
        const ssoCode = params.get('sso_code');

        if (ssoError) {
          throw new Error(`Google Sign-In failed (${ssoError}).`);
        }
        if (!ssoCode) {
          throw new Error('Google Sign-In did not return an exchange code.');
        }

        const data = await apiRequest<{
          token: string;
          user: MobileUser;
          activeCompany: MobileCompany;
          companies: MobileCompany[];
        }>('/auth/oidc/exchange', {
          method: 'POST',
          body: JSON.stringify({ code: ssoCode }),
          token: null,
          companyId: null,
        });

        await setStoredSession(data.token, data.activeCompany?.id || null);
        onAuthenticated(data);
      }
    } catch (err: any) {
      setError(err?.message || 'Google Sign-In failed. Please try again.');
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleSubmit = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }
    if (mode === 'register' && (!companyName.trim() || !displayName.trim())) {
      setError('Please enter your business name and full name.');
      return;
    }

    setBusy(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const body =
        mode === 'login'
          ? { email: email.trim(), password }
          : {
              email: email.trim(),
              password,
              displayName: displayName.trim(),
              companyName: companyName.trim(),
              baseCurrency: 'INR',
            };

      const data = await apiRequest<{
        token: string;
        user: MobileUser;
        activeCompany: MobileCompany;
        companies: MobileCompany[];
      }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(body),
        token: null,
        companyId: null,
      });

      await setStoredSession(data.token, data.activeCompany?.id || null);
      onAuthenticated(data);
    } catch (err: any) {
      setError(err?.message || 'Authentication failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.brandHeader}>
          <Image source={require('../../assets/icon.png')} style={styles.logo} />
          <Text style={styles.brandTitle}>Inaiya Kanakku</Text>
          <Text style={styles.brandSub}>Billing · GST · Business Ledger</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.segmentRow}>
            <TouchableOpacity
              style={[styles.segmentBtn, mode === 'login' && styles.segmentActive]}
              onPress={() => {
                setMode('login');
                setError(null);
              }}
            >
              <Text style={[styles.segmentText, mode === 'login' && styles.segmentTextActive]}>
                Sign In
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.segmentBtn, mode === 'register' && styles.segmentActive]}
              onPress={() => {
                setMode('register');
                setError(null);
              }}
            >
              <Text style={[styles.segmentText, mode === 'register' && styles.segmentTextActive]}>
                Create Workspace
              </Text>
            </TouchableOpacity>
          </View>

          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {mode === 'register' && (
            <>
              <Text style={styles.label}>Company / Business Name</Text>
              <View style={styles.inputRow}>
                <Building2 size={16} color={COLORS.muted} />
                <TextInput
                  style={styles.input}
                  value={companyName}
                  onChangeText={setCompanyName}
                  placeholder="e.g. Sri Murugan Enterprises"
                  placeholderTextColor={COLORS.muted}
                />
              </View>

              <Text style={styles.label}>Your Full Name</Text>
              <View style={styles.inputRow}>
                <User size={16} color={COLORS.muted} />
                <TextInput
                  style={styles.input}
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="e.g. Sundar Kumar"
                  placeholderTextColor={COLORS.muted}
                />
              </View>
            </>
          )}

          <Text style={styles.label}>Email Address</Text>
          <View style={styles.inputRow}>
            <Mail size={16} color={COLORS.muted} />
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="you@company.com"
              placeholderTextColor={COLORS.muted}
              autoCapitalize="none"
              keyboardType="email-address"
              autoCorrect={false}
            />
          </View>

          <Text style={styles.label}>Password</Text>
          <View style={styles.inputRow}>
            <Lock size={16} color={COLORS.muted} />
            <TextInput
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              placeholder="Enter password"
              placeholderTextColor={COLORS.muted}
              secureTextEntry={!showPassword}
              contextMenuHidden
              selectTextOnFocus={false}
              autoCapitalize="none"
            />
            <TouchableOpacity onPress={() => setShowPassword((s) => !s)} style={styles.eyeBtn}>
              {showPassword ? (
                <EyeOff size={17} color={COLORS.muted} />
              ) : (
                <Eye size={17} color={COLORS.muted} />
              )}
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.primaryBtn, (busy || googleBusy) && styles.disabledBtn]}
            onPress={handleSubmit}
            disabled={busy || googleBusy}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {mode === 'login' ? 'Sign In' : 'Create Workspace'}
              </Text>
            )}
          </TouchableOpacity>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR</Text>
            <View style={styles.dividerLine} />
          </View>

          <TouchableOpacity
            style={[styles.googleBtn, (busy || googleBusy) && styles.disabledBtn]}
            onPress={handleGoogleSignIn}
            disabled={busy || googleBusy}
          >
            {googleBusy ? (
              <ActivityIndicator color={COLORS.text} size="small" />
            ) : (
              <>
                <Svg width={18} height={18} viewBox="0 0 24 24">
                  <Path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <Path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <Path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <Path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </Svg>
                <Text style={styles.googleBtnText}>Continue with Google</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.bg },
  container: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  brandHeader: { alignItems: 'center', marginBottom: 24 },
  logo: { width: 64, height: 64, borderRadius: 16, marginBottom: 12 },
  brandTitle: { fontSize: 24, fontWeight: '800', color: COLORS.text },
  brandSub: { fontSize: 13, color: COLORS.muted, marginTop: 4 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
  },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    padding: 4,
    marginBottom: 16,
  },
  segmentBtn: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  segmentActive: { backgroundColor: COLORS.card, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 4, elevation: 1 },
  segmentText: { fontSize: 13, fontWeight: '600', color: COLORS.muted },
  segmentTextActive: { color: COLORS.primary },
  errorBox: {
    backgroundColor: COLORS.dangerSoft,
    borderRadius: 10,
    padding: 10,
    marginBottom: 12,
  },
  errorText: { fontSize: 12, color: COLORS.danger, fontWeight: '500' },
  label: { fontSize: 12, fontWeight: '600', color: COLORS.text, marginBottom: 6, marginTop: 10 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 44,
    backgroundColor: '#FFFFFF',
    gap: 8,
  },
  input: { flex: 1, fontSize: 14, color: COLORS.text },
  eyeBtn: { padding: 4 },
  primaryBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  disabledBtn: { opacity: 0.7 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 14,
    gap: 10,
  },
  dividerLine: { flex: 1, height: 1, backgroundColor: COLORS.border },
  dividerText: { fontSize: 11, fontWeight: '700', color: COLORS.muted },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    height: 46,
    backgroundColor: '#FFFFFF',
  },
  googleBtnText: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
});
