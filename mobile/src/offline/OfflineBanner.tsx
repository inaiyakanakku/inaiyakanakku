import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  CloudOff,
  RefreshCw,
  Trash2,
  Wifi,
  X,
} from 'lucide-react-native';
import { useAppTheme } from '../theme';
import {
  discardQueueItem,
  OfflineSyncSnapshot,
  probeOnlineAndSync,
  syncCompanyQueue,
} from './syncEngine';

interface OfflineBannerProps {
  companyId: string;
  snapshot: OfflineSyncSnapshot;
  onSyncedSuccess?: () => void;
}

export function OfflineBanner({ companyId, snapshot, onSyncedSuccess }: OfflineBannerProps) {
  const { colors } = useAppTheme();
  const [queueModalOpen, setQueueModalOpen] = useState(false);

  const showBanner = !snapshot.isOnline || snapshot.pendingCount > 0 || snapshot.isSyncing;
  if (!showBanner) return null;

  const isOffline = !snapshot.isOnline;
  const hasErrors = snapshot.errorCount > 0;
  const bg = isOffline || hasErrors ? colors.warningSoft : colors.infoSoft;
  const fg = isOffline || hasErrors ? colors.warning : colors.info;

  const handleSyncNow = async () => {
    const ok = await probeOnlineAndSync(companyId);
    if (ok) {
      const count = await syncCompanyQueue(companyId, true);
      if (count > 0) onSyncedSuccess?.();
    }
  };

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => setQueueModalOpen(true)}
        style={[styles.banner, { backgroundColor: bg, borderBottomColor: colors.border }]}
      >
        <View style={styles.bannerLeft}>
          {isOffline ? (
            <CloudOff size={15} color={fg} />
          ) : snapshot.isSyncing ? (
            <ActivityIndicator size="small" color={fg} />
          ) : (
            <Wifi size={15} color={fg} />
          )}
          <View style={{ flex: 1 }}>
            <Text style={[styles.bannerTitle, { color: fg }]} numberOfLines={1}>
              {isOffline
                ? snapshot.pendingCount > 0
                  ? `Offline Mode · ${snapshot.pendingCount} queued`
                  : 'Offline Mode · Cached data available'
                : snapshot.isSyncing
                ? `Syncing ${snapshot.pendingCount} offline record(s)...`
                : hasErrors
                ? `${snapshot.errorCount} sync issue(s) · Tap to review`
                : `${snapshot.pendingCount} offline record(s) ready to sync`}
            </Text>
          </View>
        </View>

        {snapshot.pendingCount > 0 && !snapshot.isSyncing && (
          <TouchableOpacity
            onPress={handleSyncNow}
            style={[styles.syncPill, { backgroundColor: fg }]}
          >
            <RefreshCw size={11} color="#FFFFFF" />
            <Text style={styles.syncPillText}>Sync Now</Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>

      <Modal
        visible={queueModalOpen}
        animationType="slide"
        onRequestClose={() => setQueueModalOpen(false)}
      >
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
          <View
            style={[
              styles.modalHeader,
              { backgroundColor: colors.card, borderBottomColor: colors.border },
            ]}
          >
            <View>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Offline Sync Queue ({snapshot.pendingCount})
              </Text>
              <Text style={{ fontSize: 11.5, color: colors.muted }}>
                {snapshot.isOnline ? 'Connected to server' : 'Device appears offline'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setQueueModalOpen(false)} style={{ padding: 6 }}>
              <X size={20} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
            {snapshot.queue.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={{ fontSize: 13, color: colors.muted }}>
                  All local records are synced with the server.
                </Text>
              </View>
            ) : (
              snapshot.queue.map((item) => (
                <View
                  key={item.id}
                  style={[
                    styles.queueCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <View style={styles.queueRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>
                        {item.label}
                      </Text>
                      <Text style={{ fontSize: 11.5, color: colors.muted, marginTop: 2 }}>
                        {item.op} {item.entity.toUpperCase()} ·{' '}
                        {new Date(item.createdAt).toLocaleTimeString('en-IN', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor:
                            item.status === 'ERROR' ? colors.dangerSoft : colors.warningSoft,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '700',
                          color: item.status === 'ERROR' ? colors.danger : colors.warning,
                        }}
                      >
                        {item.status}
                      </Text>
                    </View>
                  </View>

                  {item.lastError && (
                    <View
                      style={[styles.errorLine, { backgroundColor: colors.dangerSoft }]}
                    >
                      <AlertTriangle size={13} color={colors.danger} />
                      <Text style={{ fontSize: 11.5, color: colors.danger, flex: 1 }}>
                        {item.lastError}
                      </Text>
                    </View>
                  )}

                  <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
                    <TouchableOpacity
                      onPress={() => discardQueueItem(companyId, item.id)}
                      style={[styles.actionBtn, { borderColor: colors.border }]}
                    >
                      <Trash2 size={13} color={colors.danger} />
                      <Text style={{ fontSize: 12, fontWeight: '600', color: colors.danger }}>
                        Discard
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </ScrollView>

          {snapshot.pendingCount > 0 && (
            <View
              style={[
                styles.modalFooter,
                { backgroundColor: colors.card, borderTopColor: colors.border },
              ]}
            >
              <TouchableOpacity
                disabled={snapshot.isSyncing}
                onPress={handleSyncNow}
                style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
              >
                <RefreshCw size={15} color={colors.primaryFg} />
                <Text style={{ color: colors.primaryFg, fontWeight: '700', fontSize: 14 }}>
                  {snapshot.isSyncing ? 'Syncing...' : 'Retry & Sync All'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 8,
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  bannerTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  syncPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  emptyBox: {
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  queueCard: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  errorLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 8,
    borderRadius: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  modalFooter: {
    padding: 14,
    borderTopWidth: 1,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 10,
  },
});
