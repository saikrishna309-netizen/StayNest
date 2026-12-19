import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Tenant } from '../../types';
import { isTenantIn24hCooldown, ReminderCooldownMap } from '../../services/reminderService';

interface PendingDuesModalProps {
  visible: boolean;
  onClose: () => void;
  propertyName: string;
  dueTenants: Tenant[];
  reminderCooldownMap: ReminderCooldownMap;
  onSendSingleReminder: (tenant: Tenant) => Promise<void>;
  onBulkSendAll: (
    targets: Tenant[],
    onProgress: (done: number, total: number) => void
  ) => Promise<{ sentCount: number; skippedCooldown: number; quotaStopped: boolean; failedCount: number }>;
  onSendPayLink: (tenant: Tenant) => Promise<void>;
  onUpdateTenant: (tenant: Tenant) => void;
}

type DueFilterType = 'ALL' | 'RENT' | 'DEPOSIT' | 'ELECTRICITY';

export const PendingDuesModal: React.FC<PendingDuesModalProps> = ({
  visible,
  onClose,
  propertyName,
  dueTenants,
  reminderCooldownMap,
  onSendSingleReminder,
  onBulkSendAll,
  onSendPayLink,
  onUpdateTenant,
}) => {
  const [filterType, setFilterType] = useState<DueFilterType>('ALL');
  const [sendingBulk, setSendingBulk] = useState(false);
  const [bulkProgress, setBulkProgress] = useState({ done: 0, total: 0 });
  const [busyTenantId, setBusyTenantId] = useState<string | null>(null);

  const computeTenantBreakup = (t: Tenant) => {
    const totalRent = t.monthlyRentPaise ? Math.round(t.monthlyRentPaise / 100) : 8500;
    const rentDue =
      typeof t.outstandingPaise === 'number'
        ? Math.round(t.outstandingPaise / 100)
        : t.rentStatus === 'PAID'
          ? 0
          : totalRent;
    const depositDue = typeof t.depositDuePaise === 'number' ? Math.round(t.depositDuePaise / 100) : 0;
    const electricityDue =
      typeof t.electricityDuePaise === 'number' ? Math.max(0, Math.round(t.electricityDuePaise / 100)) : 0;
    return {
      totalRent,
      rentDue,
      depositDue,
      electricityDue,
      totalDue: rentDue + depositDue + electricityDue,
      paidRent: Math.max(0, totalRent - rentDue),
    };
  };

  const filteredTenants = useMemo(() => {
    return dueTenants.filter((t) => {
      const b = computeTenantBreakup(t);
      if (filterType === 'RENT') return b.rentDue > 0;
      if (filterType === 'DEPOSIT') return b.depositDue > 0;
      if (filterType === 'ELECTRICITY') return b.electricityDue > 0;
      return b.totalDue > 0;
    });
  }, [dueTenants, filterType]);

  const totalPendingAmount = useMemo(() => {
    return filteredTenants.reduce((acc, t) => acc + computeTenantBreakup(t).totalDue, 0);
  }, [filteredTenants]);

  const eligibleForBulkCount = useMemo(() => {
    return filteredTenants.filter((t) => !isTenantIn24hCooldown(t.id, reminderCooldownMap).inCooldown).length;
  }, [filteredTenants, reminderCooldownMap]);

  const handleBulkPress = () => {
    if (filteredTenants.length === 0) return;

    const executeBulk = async () => {
      setSendingBulk(true);
      setBulkProgress({ done: 0, total: filteredTenants.length });
      try {
        const res = await onBulkSendAll(filteredTenants, (done, total) => {
          setBulkProgress({ done, total });
        });
        const lines = [`✓ Sent to ${res.sentCount} resident(s)`];
        if (res.skippedCooldown > 0) lines.push(`⏳ ${res.skippedCooldown} already reminded within 24h`);
        if (res.failedCount > 0) lines.push(`⚠️ ${res.failedCount} could not deliver`);
        if (res.quotaStopped) lines.push('Stopped early: monthly reminder quota reached.');
        Alert.alert('Bulk Reminder Summary', lines.join('\n'));
      } finally {
        setSendingBulk(false);
        setBulkProgress({ done: 0, total: 0 });
      }
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (
        window.confirm(
          `Send rent due message to all ${eligibleForBulkCount} eligible pending resident(s)? (Residents already reminded within 24h are skipped.)`
        )
      ) {
        void executeBulk();
      }
    } else {
      Alert.alert(
        'Send Reminder to All Pending?',
        `This will send rent due alerts to ${eligibleForBulkCount} resident(s) in 1 click. Residents reminded in the last 24 hours are automatically skipped.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: `Send All (${eligibleForBulkCount})`, onPress: () => void executeBulk() },
        ]
      );
    }
  };

  return (
    <Modal
      visible={visible}
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      statusBarTranslucent={false}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} activeOpacity={0.75}>
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Pending Dues</Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              {propertyName || 'All Properties'} • {dueTenants.length} resident(s) pending
            </Text>
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Total Summary + 1-Click Send All */}
          <View style={styles.heroCard}>
            <View style={styles.heroTop}>
              <View>
                <Text style={styles.heroLabel}>TOTAL PENDING IN VIEW</Text>
                <Text style={styles.heroAmount}>₹{totalPendingAmount.toLocaleString('en-IN')}</Text>
              </View>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{filteredTenants.length} Due</Text>
              </View>
            </View>

            {filteredTenants.length > 0 && (
              <TouchableOpacity
                style={[styles.bulkSendBtn, (sendingBulk || eligibleForBulkCount === 0) && { opacity: 0.65 }]}
                disabled={sendingBulk}
                onPress={handleBulkPress}
                activeOpacity={0.85}
              >
                {sendingBulk ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator color="#ffffff" size="small" />
                    <Text style={styles.bulkSendText}>
                      Sending {bulkProgress.done}/{bulkProgress.total}...
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.bulkSendText}>
                    📩 Send Due Message to All ({eligibleForBulkCount} Ready)
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </View>

          {/* Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
          >
            {([
              { key: 'ALL', label: `All (${dueTenants.length})` },
              { key: 'RENT', label: 'Rent Due' },
              { key: 'DEPOSIT', label: 'Deposit Due' },
              { key: 'ELECTRICITY', label: 'Electricity Due' },
            ] as const).map((tab) => {
              const active = filterType === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => setFilterType(tab.key)}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                >
                  <Text style={[styles.filterPillText, active && styles.filterPillTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* Resident Cards */}
          {filteredTenants.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={{ fontSize: 32, marginBottom: 8 }}>🎉</Text>
              <Text style={styles.emptyTitle}>All Dues Cleared!</Text>
              <Text style={styles.emptySub}>No residents match this filter.</Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {filteredTenants.map((t) => {
                const b = computeTenantBreakup(t);
                const cooldown = isTenantIn24hCooldown(t.id, reminderCooldownMap);
                const isBusy = busyTenantId === t.id;

                return (
                  <View key={t.id} style={styles.card}>
                    <View style={styles.cardTop}>
                      <View style={{ flex: 1, paddingRight: 10 }}>
                        <Text style={styles.tenantName} numberOfLines={1}>
                          {t.fullName}
                        </Text>
                        <Text style={styles.roomMeta}>
                          Room {t.roomNumber || '101'}
                          {t.bedLabel ? ` (${t.bedLabel})` : ''} • {t.phone}
                        </Text>
                        <Text style={styles.breakupMeta}>
                          {b.rentDue > 0 ? `Rent ₹${b.rentDue.toLocaleString('en-IN')}` : ''}
                          {b.electricityDue > 0 ? ` • Elec ₹${b.electricityDue.toLocaleString('en-IN')}` : ''}
                          {b.depositDue > 0 ? ` • Deposit ₹${b.depositDue.toLocaleString('en-IN')}` : ''}
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.dueAmt}>₹{b.totalDue.toLocaleString('en-IN')}</Text>
                        <Text style={styles.dueSub}>DUE</Text>
                      </View>
                    </View>

                    <View style={styles.actionsRow}>
                      <TouchableOpacity
                        style={[
                          styles.remindBtn,
                          cooldown.inCooldown && styles.remindBtnSent,
                        ]}
                        disabled={isBusy}
                        onPress={async () => {
                          setBusyTenantId(t.id);
                          try {
                            await onSendSingleReminder(t);
                          } finally {
                            setBusyTenantId(null);
                          }
                        }}
                      >
                        <Text
                          style={[
                            styles.remindBtnText,
                            cooldown.inCooldown && styles.remindBtnSentText,
                          ]}
                        >
                          {isBusy
                            ? 'Sending...'
                            : cooldown.inCooldown
                              ? `✓ Sent (${cooldown.hoursLeft}h)`
                              : '💬 Send Due'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.payLinkBtn}
                        onPress={() => void onSendPayLink(t)}
                      >
                        <Text style={styles.payLinkBtnText}>🔗 ₹0 Link</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.callBtn}
                        onPress={() => {
                          const clean = (t.phone || '').replace(/[^0-9]/g, '');
                          Linking.openURL(`tel:${clean}`).catch(() => {});
                        }}
                      >
                        <Text style={styles.callBtnText}>📞</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.updateBtn}
                        onPress={() => {
                          onClose();
                          onUpdateTenant(t);
                        }}
                      >
                        <Text style={styles.updateBtnText}>Update</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAF9F6',
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrow: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
  },
  heroCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#fed7aa',
    padding: 16,
    gap: 14,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabel: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#9a3412',
    letterSpacing: 0.5,
  },
  heroAmount: {
    fontSize: 26,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 2,
  },
  countBadge: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  countBadgeText: {
    fontSize: 12,
    fontWeight: '900',
    color: '#ea580c',
  },
  bulkSendBtn: {
    backgroundColor: '#16a34a',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkSendText: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#ffffff',
  },
  filterPill: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  filterPillActive: {
    backgroundColor: '#0f172a',
    borderColor: '#0f172a',
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  filterPillTextActive: {
    color: '#ffffff',
  },
  emptyCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 32,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  emptySub: {
    fontSize: 12.5,
    color: '#64748b',
    marginTop: 4,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    gap: 12,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  tenantName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  roomMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  breakupMeta: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    marginTop: 4,
  },
  dueAmt: {
    fontSize: 18,
    fontWeight: '900',
    color: '#dc2626',
  },
  dueSub: {
    fontSize: 10,
    fontWeight: '800',
    color: '#b91c1c',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  remindBtn: {
    flex: 1.3,
    backgroundColor: '#16a34a',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  remindBtnSent: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
  },
  remindBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  remindBtnSentText: {
    color: '#059669',
  },
  payLinkBtn: {
    flex: 1,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  payLinkBtnText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#1d4ed8',
  },
  callBtn: {
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 8,
    alignItems: 'center',
  },
  callBtnText: {
    fontSize: 13,
  },
  updateBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 9,
    alignItems: 'center',
  },
  updateBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
});
