import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as WebBrowser from 'expo-web-browser';
import {
  Building2,
  Camera,
  Check,
  ChevronDown,
  CreditCard,
  ExternalLink,
  LogOut,
  Moon,
  Palette,
  Pencil,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react-native';
import { apiRequest, API_BASE_URL, MobileCompany, MobileUser } from '../api/client';
import { cachedFetchObject } from '../offline/syncEngine';
import { THEME_PRESETS, useAppTheme } from '../theme';

interface AccountScreenProps {
  user: MobileUser;
  company: MobileCompany;
  companies: MobileCompany[];
  onUserUpdated?: (u: MobileUser) => void;
  onSwitchCompany: (c: MobileCompany) => void;
  onLogout: () => void;
}

function getInitials(name?: string | null, email?: string | null): string {
  const src = (name || email || 'IK').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return src.slice(0, 2).toUpperCase();
}

export function AccountScreen({
  user,
  company,
  companies,
  onUserUpdated,
  onSwitchCompany,
  onLogout,
}: AccountScreenProps) {
  const { themePreset, displayMode, colors, setThemePreset, setDisplayMode } = useAppTheme();

  const [billing, setBilling] = useState<any>(null);
  const [loadingBilling, setLoadingBilling] = useState(true);
  const [trialBusy, setTrialBusy] = useState(false);

  const [profileBusy, setProfileBusy] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(user.displayName || '');
  const [themeModalOpen, setThemeModalOpen] = useState(false);

  useEffect(() => {
    setNameInput(user.displayName || '');
  }, [user.displayName]);

  const loadBilling = async () => {
    setLoadingBilling(true);
    try {
      const { data } = await cachedFetchObject(
        company.id,
        'billing_sub',
        '/billing/subscription'
      );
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

  const handlePickPhoto = async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Needed',
          'Please allow photo library access in settings to upload a profile picture.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.4,
        base64: true,
      });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      if (!asset.base64) {
        Alert.alert('Upload Failed', 'Could not read image data from your gallery.');
        return;
      }

      const mime = asset.mimeType && asset.mimeType.startsWith('image/')
        ? asset.mimeType
        : 'image/jpeg';
      const dataUrl = `data:${mime};base64,${asset.base64}`;

      setProfileBusy(true);
      const updated = await apiRequest<MobileUser>('/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ imageUrl: dataUrl }),
      });
      onUserUpdated?.({ ...user, ...updated, imageUrl: updated?.imageUrl ?? dataUrl });
    } catch (err: any) {
      Alert.alert('Photo Update Failed', err?.message || 'Could not update profile photo.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handleRemovePhoto = async () => {
    setProfileBusy(true);
    try {
      const updated = await apiRequest<MobileUser>('/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ imageUrl: null }),
      });
      onUserUpdated?.({ ...user, ...updated, imageUrl: null });
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not remove profile photo.');
    } finally {
      setProfileBusy(false);
    }
  };

  const handleSaveName = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) {
      Alert.alert('Validation', 'Display name cannot be empty.');
      return;
    }
    setProfileBusy(true);
    try {
      const updated = await apiRequest<MobileUser>('/me/profile', {
        method: 'PATCH',
        body: JSON.stringify({ displayName: trimmed }),
      });
      onUserUpdated?.({ ...user, ...updated, displayName: updated?.displayName ?? trimmed });
      setEditingName(false);
    } catch (err: any) {
      Alert.alert('Update Failed', err?.message || 'Could not update display name.');
    } finally {
      setProfileBusy(false);
    }
  };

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

  const initials = getInitials(user.displayName, user.email);
  const webOrigin = API_BASE_URL.replace(/\/api\/v1$/, '') || 'https://www.inaiyakanakku.com';

  const openLegalUrl = async (path: string) => {
    try {
      await WebBrowser.openBrowserAsync(`${webOrigin}${path}`);
    } catch {
      Alert.alert('Open Link', `Visit ${webOrigin}${path} in your browser.`);
    }
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: colors.bg }]}
      contentContainerStyle={styles.content}
    >
      {/* Profile Card with Avatar Photo & Name Edit */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.profileRow}>
          <TouchableOpacity
            style={[
              styles.avatarWrap,
              { backgroundColor: colors.primarySoft, borderColor: colors.primary },
            ]}
            onPress={handlePickPhoto}
            disabled={profileBusy}
            activeOpacity={0.8}
          >
            {user.imageUrl ? (
              <Image source={{ uri: user.imageUrl }} style={styles.avatarImg} />
            ) : (
              <Text style={[styles.avatarInitials, { color: colors.primary }]}>{initials}</Text>
            )}
            <View
              style={[
                styles.cameraBadge,
                { backgroundColor: colors.primary, borderColor: colors.card },
              ]}
            >
              {profileBusy ? (
                <ActivityIndicator size={10} color={colors.primaryFg} />
              ) : (
                <Camera size={11} color={colors.primaryFg} />
              )}
            </View>
          </TouchableOpacity>

          <View style={styles.profileInfo}>
            {editingName ? (
              <View style={styles.nameEditRow}>
                <TextInput
                  style={[
                    styles.nameInput,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.primary,
                      color: colors.text,
                    },
                  ]}
                  value={nameInput}
                  onChangeText={setNameInput}
                  placeholder="Your name"
                  placeholderTextColor={colors.muted}
                  autoFocus
                />
                <TouchableOpacity
                  style={[styles.iconActionBtn, { backgroundColor: colors.primary }]}
                  onPress={handleSaveName}
                  disabled={profileBusy}
                >
                  <Check size={14} color={colors.primaryFg} />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.iconActionBtn,
                    { backgroundColor: colors.inputBg, borderWidth: 1, borderColor: colors.border },
                  ]}
                  onPress={() => {
                    setEditingName(false);
                    setNameInput(user.displayName || '');
                  }}
                >
                  <X size={14} color={colors.muted} />
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.nameRow}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                  {user.displayName}
                </Text>
                <TouchableOpacity
                  style={styles.editIconBtn}
                  onPress={() => setEditingName(true)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Pencil size={13} color={colors.primary} />
                </TouchableOpacity>
              </View>
            )}
            <Text style={[styles.email, { color: colors.muted }]} numberOfLines={1}>
              {user.email}
            </Text>
            <View style={styles.photoActionsRow}>
              <TouchableOpacity
                style={[styles.photoActionPill, { backgroundColor: colors.primarySoft }]}
                onPress={handlePickPhoto}
                disabled={profileBusy}
              >
                <Camera size={12} color={colors.primary} />
                <Text style={[styles.photoActionText, { color: colors.primary }]}>
                  {user.imageUrl ? 'Change Photo' : 'Add Photo'}
                </Text>
              </TouchableOpacity>
              {!!user.imageUrl && (
                <TouchableOpacity
                  style={[styles.photoActionPill, { backgroundColor: colors.dangerSoft }]}
                  onPress={handleRemovePhoto}
                  disabled={profileBusy}
                >
                  <Text style={[styles.photoActionText, { color: colors.danger }]}>Remove</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
        <Text style={[styles.server, { color: colors.muted }]}>API: {API_BASE_URL}</Text>
      </View>

      {/* Appearance & Theme Card (Compact) */}
      {(() => {
        const activePreset = THEME_PRESETS.find((p) => p.id === themePreset) || THEME_PRESETS[0];
        return (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.themeHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Palette size={16} color={colors.primary} />
                <Text style={[styles.cardTitle, { color: colors.text }]}>Appearance</Text>
              </View>

              <View style={[styles.modePillGroup, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
                <TouchableOpacity
                  style={[
                    styles.modePillBtn,
                    displayMode === 'light' && { backgroundColor: colors.primarySoft },
                  ]}
                  onPress={() => setDisplayMode('light')}
                >
                  <Sun size={13} color={displayMode === 'light' ? colors.primary : colors.muted} />
                  <Text
                    style={[
                      styles.modePillText,
                      { color: displayMode === 'light' ? colors.primary : colors.muted },
                    ]}
                  >
                    Light
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modePillBtn,
                    displayMode === 'dark' && { backgroundColor: colors.primarySoft },
                  ]}
                  onPress={() => setDisplayMode('dark')}
                >
                  <Moon size={13} color={displayMode === 'dark' ? colors.primary : colors.muted} />
                  <Text
                    style={[
                      styles.modePillText,
                      { color: displayMode === 'dark' ? colors.primary : colors.muted },
                    ]}
                  >
                    Dark
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={[
                styles.themeDropdownBtn,
                { backgroundColor: colors.inputBg, borderColor: colors.border },
              ]}
              onPress={() => setThemeModalOpen(true)}
              activeOpacity={0.75}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <View style={styles.dualSwatchWrap}>
                  <View style={[styles.swatchDot, { backgroundColor: activePreset.lightPrimary }]} />
                  <View
                    style={[
                      styles.swatchDot,
                      styles.swatchDotOverlap,
                      { backgroundColor: activePreset.darkPrimary, borderColor: colors.card },
                    ]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.presetName, { color: colors.text }]} numberOfLines={1}>
                    {activePreset.name}
                  </Text>
                </View>
                <View style={[styles.badgeChip, { backgroundColor: colors.primarySoft }]}>
                  <Text style={[styles.badgeChipText, { color: colors.primary }]}>{activePreset.badge}</Text>
                </View>
              </View>
              <ChevronDown size={16} color={colors.muted} />
            </TouchableOpacity>
          </View>
        );
      })()}

      {/* Active Workspace */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowHeader}>
          <Building2 size={16} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>Active Workspace</Text>
        </View>
        {companies.map((c) => {
          const active = c.id === company.id;
          return (
            <TouchableOpacity
              key={c.id}
              style={[
                styles.companyItem,
                active && { backgroundColor: colors.primarySoft },
              ]}
              onPress={() => onSwitchCompany(c)}
            >
              <Text
                style={[
                  styles.companyName,
                  { color: active ? colors.primary : colors.text },
                ]}
              >
                {c.displayName} ({c.baseCurrency})
              </Text>
              {active && (
                <Text style={[styles.activeTag, { color: colors.primary }]}>Active</Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Plan & Usage */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowHeader}>
          <CreditCard size={16} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>Plan &amp; Usage</Text>
        </View>
        {loadingBilling ? (
          <ActivityIndicator color={colors.primary} />
        ) : billing ? (
          <>
            <Text style={[styles.planText, { color: colors.primary }]}>
              {billing.plan?.name || 'Starter'} · {billing.subscription?.status || 'ACTIVE'}
            </Text>
            <Text style={[styles.usageText, { color: colors.muted }]}>
              Monthly Invoices: {billing.usage?.invoicesThisMonth ?? 0} /{' '}
              {billing.plan?.limits?.invoicesPerMonth ?? '∞'}
            </Text>
            <Text style={[styles.usageText, { color: colors.muted }]}>
              Team Users: {billing.usage?.teamUsers ?? 0} /{' '}
              {billing.plan?.limits?.teamUsers ?? '∞'}
            </Text>
            {billing.subscription?.planId === 'starter' && !billing.subscription?.hasUsedTrial && (
              <TouchableOpacity
                style={[styles.trialBtn, { backgroundColor: colors.primary }]}
                onPress={handleStartTrial}
                disabled={trialBusy}
              >
                <Sparkles size={15} color={colors.primaryFg} />
                <Text style={[styles.trialBtnText, { color: colors.primaryFg }]}>
                  {trialBusy ? 'Activating...' : 'Start 14-Day Free Trial'}
                </Text>
              </TouchableOpacity>
            )}
            {billing.subscription?.planId !== 'enterprise' && (
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                {billing.subscription?.planId !== 'growth' && (
                  <TouchableOpacity
                    style={[
                      styles.trialBtn,
                      { flex: 1, marginTop: 0, backgroundColor: colors.primarySoft },
                    ]}
                    onPress={() => handleUpgradePlan('growth')}
                    disabled={trialBusy}
                  >
                    <Text style={[styles.trialBtnText, { color: colors.primary }]}>
                      Growth ₹499/mo
                    </Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[
                    styles.trialBtn,
                    {
                      flex: 1,
                      marginTop: 0,
                      backgroundColor: colors.isDark ? '#27272A' : '#11221C',
                    },
                  ]}
                  onPress={() => handleUpgradePlan('enterprise')}
                  disabled={trialBusy}
                >
                  <Text style={[styles.trialBtnText, { color: '#FFFFFF' }]}>
                    Enterprise ₹1,299/mo
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        ) : (
          <Text style={[styles.usageText, { color: colors.muted }]}>
            Unable to load plan details.
          </Text>
        )}
      </View>

      {/* Privacy & Legal (Play Store Compliance Links) */}
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.rowHeader}>
          <ShieldCheck size={16} color={colors.primary} />
          <Text style={[styles.cardTitle, { color: colors.text }]}>Privacy &amp; Legal</Text>
        </View>
        {[
          { label: 'Privacy Policy', path: '/privacy' },
          { label: 'Terms of Service', path: '/terms' },
          { label: 'Account & Data Deletion (Web)', path: '/delete-account' },
        ].map((item) => (
          <TouchableOpacity
            key={item.path}
            style={[
              styles.companyItem,
              { borderTopWidth: 1, borderTopColor: colors.divider, borderRadius: 0 },
            ]}
            onPress={() => openLegalUrl(item.path)}
          >
            <Text style={[styles.companyName, { color: colors.text }]}>{item.label}</Text>
            <ExternalLink size={14} color={colors.muted} />
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={[
          styles.logoutBtn,
          { backgroundColor: colors.card, borderColor: colors.border },
        ]}
        onPress={onLogout}
      >
        <LogOut size={16} color={colors.text} />
        <Text style={[styles.logoutText, { color: colors.text }]}>Sign Out</Text>
      </TouchableOpacity>

      <Modal visible={themeModalOpen} animationType="slide" onRequestClose={() => setThemeModalOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
          <View style={[styles.themeModalHeader, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Palette size={18} color={colors.primary} />
              <Text style={[styles.themeModalTitle, { color: colors.text }]}>
                Choose Theme ({THEME_PRESETS.length})
              </Text>
            </View>
            <TouchableOpacity onPress={() => setThemeModalOpen(false)}>
              <X size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView style={{ flex: 1, padding: 14 }} contentContainerStyle={{ paddingBottom: 28 }}>
            <View style={styles.presetGrid}>
              {THEME_PRESETS.map((preset) => {
                const active = themePreset === preset.id;
                const swatchColor = displayMode === 'dark' ? preset.darkPrimary : preset.lightPrimary;
                return (
                  <TouchableOpacity
                    key={preset.id}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active ? colors.primarySoft : colors.card,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}
                    onPress={() => {
                      setThemePreset(preset.id);
                      setThemeModalOpen(false);
                    }}
                  >
                    <View style={styles.dualSwatchWrap}>
                      <View style={[styles.swatchDot, { backgroundColor: swatchColor }]} />
                      <View
                        style={[
                          styles.swatchDot,
                          styles.swatchDotOverlap,
                          {
                            backgroundColor: displayMode === 'dark' ? preset.lightPrimary : preset.darkPrimary,
                            borderColor: active ? colors.primarySoft : colors.card,
                          },
                        ]}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.presetName,
                          { color: active ? colors.primary : colors.text },
                        ]}
                        numberOfLines={1}
                      >
                        {preset.name}
                      </Text>
                      <Text style={[styles.presetBadge, { color: colors.muted }]}>
                        {preset.badge}
                      </Text>
                    </View>
                    {active && <Check size={14} color={colors.primary} />}
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatarWrap: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  avatarImg: { width: 62, height: 62, borderRadius: 31 },
  avatarInitials: { fontSize: 22, fontWeight: '800' },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  editIconBtn: { padding: 4 },
  nameEditRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nameInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 14,
    fontWeight: '600',
  },
  iconActionBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 18, fontWeight: '800', flexShrink: 1 },
  email: { fontSize: 13, marginTop: 2 },
  photoActionsRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  photoActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  photoActionText: { fontSize: 11.5, fontWeight: '700' },
  server: { fontSize: 11, marginTop: 12 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  cardTitle: { fontSize: 14, fontWeight: '700' },
  themeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modePillGroup: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: 9,
    padding: 2,
    gap: 2,
  },
  modePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  modePillText: { fontSize: 11.5, fontWeight: '700' },
  themeDropdownBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 8,
  },
  dualSwatchWrap: { flexDirection: 'row', alignItems: 'center' },
  swatchDotOverlap: { marginLeft: -5, borderWidth: 1.5 },
  badgeChip: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  badgeChipText: { fontSize: 10.5, fontWeight: '700' },
  themeModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  themeModalTitle: { fontSize: 17, fontWeight: '800' },
  presetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetChip: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  swatchDot: { width: 15, height: 15, borderRadius: 8 },
  presetName: { fontSize: 12.5, fontWeight: '700' },
  presetBadge: { fontSize: 10, marginTop: 1 },
  companyItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginTop: 4,
  },
  companyName: { fontSize: 13, fontWeight: '600' },
  activeTag: { fontSize: 11, fontWeight: '800' },
  planText: { fontSize: 15, fontWeight: '800' },
  usageText: { fontSize: 12, marginTop: 4 },
  trialBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 10,
    paddingVertical: 10,
  },
  trialBtnText: { fontSize: 13, fontWeight: '700' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
  },
  logoutText: { fontSize: 14, fontWeight: '700' },
});
