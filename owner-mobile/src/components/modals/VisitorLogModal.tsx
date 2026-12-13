import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Alert,
  Platform,
  SafeAreaView,
  StatusBar as RNStatusBar,
  KeyboardAvoidingView,
  Linking,
} from 'react-native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { Property, Tenant, VisitorEntry } from '../../types';
import { safeStorage } from '../../utils/safeStorage';
import { normalizeIndianPhone } from '../../services/upiPaymentService';

interface VisitorLogModalProps {
  visible: boolean;
  onClose: () => void;
  properties: Property[];
  tenants: Tenant[];
  initialPropertyId?: string;
}

const VISIT_PURPOSES = [
  'Friend / Family',
  'Delivery / Courier',
  'Maintenance / Service',
  'Cab / Ride Drop',
  'Official / Interview',
  'Other',
];

export const VisitorLogModal: React.FC<VisitorLogModalProps> = ({
  visible,
  onClose,
  properties,
  tenants,
  initialPropertyId,
}) => {
  const [activeTab, setActiveTab] = useState<'NEW' | 'INSIDE' | 'HISTORY'>('INSIDE');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    initialPropertyId || properties[0]?.id || ''
  );
  const [showPropertyDropdown, setShowPropertyDropdown] = useState(false);

  // Form fields
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [selectedTenantId, setSelectedTenantId] = useState<string>('');
  const [roomNumber, setRoomNumber] = useState('');
  const [purpose, setPurpose] = useState('Friend / Family');
  const [personCount, setPersonCount] = useState('1');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [showTenantDropdown, setShowTenantDropdown] = useState(false);

  // Visitor records
  const [visitors, setVisitors] = useState<VisitorEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (initialPropertyId) {
      setSelectedPropertyId(initialPropertyId);
    }
  }, [initialPropertyId]);

  useEffect(() => {
    if (visible && selectedPropertyId) {
      loadVisitors();
    }
  }, [visible, selectedPropertyId]);

  const storageKey = `@staynest_visitor_logs_${selectedPropertyId || 'default'}`;

  const loadVisitors = async () => {
    try {
      const stored = await safeStorage.getItem(storageKey);
      if (stored) {
        setVisitors(JSON.parse(stored));
      } else {
        // Initial sample visitor for demonstration
        const sample: VisitorEntry[] = [
          {
            id: 'VIS-901',
            propertyId: selectedPropertyId,
            visitorName: 'Karthik Rao',
            visitorPhone: '9848022338',
            tenantName: 'Rahul Sharma',
            roomNumber: '101',
            purpose: 'Friend / Family',
            personCount: 1,
            checkInTime: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
            status: 'INSIDE',
          },
        ];
        setVisitors(sample);
        await safeStorage.setItem(storageKey, JSON.stringify(sample));
      }
    } catch {
      // ignore
    }
  };

  const handleSelectTenant = (t: Tenant) => {
    setSelectedTenantId(t.id);
    setRoomNumber(t.roomNumber || '');
    setShowTenantDropdown(false);
  };

  const handleCheckIn = async () => {
    if (!visitorName.trim()) {
      Alert.alert('Required', 'Please enter the visitor name.');
      return;
    }

    try {
      const tenantObj = tenants.find((t) => t.id === selectedTenantId);
      const targetTenantName = tenantObj?.fullName || 'Resident / Management';
      const targetRoom = roomNumber.trim() || tenantObj?.roomNumber || 'Common Area';

      const newEntry: VisitorEntry = {
        id: `VIS-${Date.now().toString().slice(-4)}`,
        propertyId: selectedPropertyId,
        visitorName: visitorName.trim(),
        visitorPhone: visitorPhone.trim(),
        tenantId: selectedTenantId || undefined,
        tenantName: targetTenantName,
        roomNumber: targetRoom,
        purpose,
        personCount: parseInt(personCount, 10) || 1,
        vehicleNumber: vehicleNumber.trim() || undefined,
        checkInTime: new Date().toISOString(),
        status: 'INSIDE',
      };

      const updated = [newEntry, ...visitors];
      setVisitors(updated);
      await safeStorage.setItem(storageKey, JSON.stringify(updated));

      // Reset form
      setVisitorName('');
      setVisitorPhone('');
      setSelectedTenantId('');
      setRoomNumber('');
      setVehicleNumber('');
      setActiveTab('INSIDE');

      Alert.alert('✓ Visitor Checked In', `${newEntry.visitorName} checked in for ${targetTenantName} (${targetRoom}).`);
    } catch {
      Alert.alert('Error', 'Could not record visitor check-in');
    }
  };

  const handleCheckOut = async (visitorId: string) => {
    try {
      const updated = visitors.map((v) => {
        if (v.id === visitorId) {
          return {
            ...v,
            status: 'CHECKED_OUT' as const,
            checkOutTime: new Date().toISOString(),
          };
        }
        return v;
      });
      setVisitors(updated);
      await safeStorage.setItem(storageKey, JSON.stringify(updated));
    } catch {
      Alert.alert('Error', 'Could not check out visitor');
    }
  };

  const handleCall = (phone: string) => {
    if (!phone) return;
    Linking.openURL(`tel:${phone}`);
  };

  const handleWhatsApp = (phone: string, text: string) => {
    if (!phone) return;
    const clean = normalizeIndianPhone(phone);
    const url = `https://wa.me/${clean}?text=${encodeURIComponent(text)}`;
    Linking.openURL(url);
  };

  const activeVisitors = visitors.filter((v) => v.status === 'INSIDE');
  const pastVisitors = visitors.filter((v) => v.status === 'CHECKED_OUT');

  const filteredPast = pastVisitors.filter(
    (v) =>
      v.visitorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.tenantName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (v.visitorPhone && v.visitorPhone.includes(searchQuery))
  );

  const currentPropObj = properties.find((p) => p.id === selectedPropertyId) || properties[0];
  const propertyTenants = tenants.filter(
    (t) => !selectedPropertyId || t.propertyId === selectedPropertyId
  );

  return (
    <Modal visible={visible} animationType="slide" transparent={false} statusBarTranslucent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
        >
        {/* Header Bar */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} activeOpacity={0.7}>
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Path d="M15 18l-6-6 6-6" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 8 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>Gate Pass & Visitor Log</Text>
            <Text style={styles.headerSub} numberOfLines={1}>Resident Security & In/Out Register</Text>
          </View>
          <View style={{ width: 36 }} />
        </View>

        {/* Property Selector */}
        <View style={styles.propBar}>
          <TouchableOpacity
            style={styles.propSelector}
            onPress={() => setShowPropertyDropdown(!showPropertyDropdown)}
            activeOpacity={0.8}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                <Path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4" stroke="#ea580c" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              <Text style={styles.propName} numberOfLines={1}>{currentPropObj?.name || 'Select Property'}</Text>
            </View>
            <Text style={styles.dropdownArrow}>{showPropertyDropdown ? '▲' : '▼'}</Text>
          </TouchableOpacity>

          {showPropertyDropdown && (
            <View style={styles.dropdownMenu}>
              {properties.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.dropdownItem, p.id === selectedPropertyId && styles.dropdownItemActive]}
                  onPress={() => {
                    setSelectedPropertyId(p.id);
                    setShowPropertyDropdown(false);
                  }}
                >
                  <Text style={[styles.dropdownItemText, p.id === selectedPropertyId && { color: '#ea580c', fontWeight: '700' }]}>
                    {p.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Tabs */}
        <View style={styles.tabBar}>
          <TouchableOpacity
            style={[styles.tab, activeTab === 'INSIDE' && styles.tabActive]}
            onPress={() => setActiveTab('INSIDE')}
          >
            <Text style={[styles.tabText, activeTab === 'INSIDE' && styles.tabTextActive]}>
              🟢 Inside ({activeVisitors.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === 'NEW' && styles.tabActive]}
            onPress={() => setActiveTab('NEW')}
          >
            <Text style={[styles.tabText, activeTab === 'NEW' && styles.tabTextActive]}>
              + Check In Visitor
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tab, activeTab === 'HISTORY' && styles.tabActive]}
            onPress={() => setActiveTab('HISTORY')}
          >
            <Text style={[styles.tabText, activeTab === 'HISTORY' && styles.tabTextActive]}>
              📋 History ({pastVisitors.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Body based on tab */}
        {activeTab === 'INSIDE' && (
          <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 40 }}>
            {activeVisitors.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={{ fontSize: 44, marginBottom: 12 }}>🛡️</Text>
                <Text style={styles.emptyTitle}>No Active Visitors Inside</Text>
                <Text style={styles.emptySub}>
                  All registered guests have checked out. Tap "+ Check In Visitor" to log new entries at the main gate.
                </Text>
                <TouchableOpacity
                  style={styles.primaryActionBtn}
                  onPress={() => setActiveTab('NEW')}
                  activeOpacity={0.8}
                >
                  <Text style={styles.primaryActionBtnText}>+ Check In Visitor Now</Text>
                </TouchableOpacity>
              </View>
            ) : (
              activeVisitors.map((entry) => {
                const inTime = new Date(entry.checkInTime);
                const minutesAgo = Math.max(0, Math.round((Date.now() - inTime.getTime()) / 60000));
                const durationText =
                  minutesAgo < 60 ? `${minutesAgo}m ago` : `${Math.floor(minutesAgo / 60)}h ${minutesAgo % 60}m ago`;

                return (
                  <View key={entry.id} style={styles.visitorCard}>
                    <View style={styles.cardHeader}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.visitorNameText}>{entry.visitorName}</Text>
                        <Text style={styles.visitorMetaText}>
                          {entry.visitorPhone ? `📞 ${entry.visitorPhone} • ` : ''}
                          {entry.personCount > 1 ? `${entry.personCount} Persons` : '1 Person'}
                        </Text>
                      </View>
                      <View style={styles.insideBadge}>
                        <Text style={styles.insideBadgeText}>🟢 INSIDE</Text>
                      </View>
                    </View>

                    <View style={styles.visitDetailsRow}>
                      <View style={styles.detailBox}>
                        <Text style={styles.detailLabel}>Visiting Resident</Text>
                        <Text style={styles.detailValBold}>
                          {entry.tenantName} {entry.roomNumber ? `(Room ${entry.roomNumber})` : ''}
                        </Text>
                      </View>
                      <View style={styles.detailBox}>
                        <Text style={styles.detailLabel}>Purpose</Text>
                        <Text style={styles.detailVal}>{entry.purpose}</Text>
                      </View>
                    </View>

                    <View style={styles.timeRow}>
                      <Text style={styles.timeLabel}>
                        🕒 Checked in at: {inTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({durationText})
                      </Text>
                    </View>

                    {/* Action buttons */}
                    <View style={styles.actionRow}>
                      {entry.visitorPhone ? (
                        <TouchableOpacity
                          style={styles.iconBtn}
                          onPress={() => handleCall(entry.visitorPhone)}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.iconBtnText}>📞 Call Visitor</Text>
                        </TouchableOpacity>
                      ) : null}

                      <TouchableOpacity
                        style={styles.checkOutBtn}
                        onPress={() => handleCheckOut(entry.id)}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.checkOutBtnText}>✓ Check Out</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>
        )}

        {activeTab === 'NEW' && (
          <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 140 }} keyboardShouldPersistTaps="handled">
            <View style={styles.formCard}>
              <Text style={styles.formTitle}>Visitor Gate Pass Entry</Text>

              {/* Resident being visited */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Resident / Tenant Visited <Text style={{ color: '#dc2626' }}>*</Text>
                </Text>
                <TouchableOpacity
                  style={styles.selectTrigger}
                  onPress={() => setShowTenantDropdown(!showTenantDropdown)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.selectTriggerText}>
                    {selectedTenantId
                      ? propertyTenants.find((t) => t.id === selectedTenantId)?.fullName || 'Select Resident'
                      : 'Select Resident / Room'}
                  </Text>
                  <Text style={{ color: '#64748b' }}>{showTenantDropdown ? '▲' : '▼'}</Text>
                </TouchableOpacity>

                {showTenantDropdown && (
                  <View style={styles.tenantDropdownMenu}>
                    {propertyTenants.length === 0 ? (
                      <Text style={{ padding: 12, color: '#94a3b8', fontSize: 12 }}>
                        No active residents found in this property.
                      </Text>
                    ) : (
                      propertyTenants.map((t) => (
                        <TouchableOpacity
                          key={t.id}
                          style={styles.tenantDropdownItem}
                          onPress={() => handleSelectTenant(t)}
                        >
                          <Text style={styles.tenantItemName}>{t.fullName}</Text>
                          <Text style={styles.tenantItemRoom}>Room {t.roomNumber || '—'}</Text>
                        </TouchableOpacity>
                      ))
                    )}
                  </View>
                )}
              </View>

              {/* Room Number */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Room / Flat Number</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="e.g. 101 or Flat 3B"
                  placeholderTextColor="#94a3b8"
                  value={roomNumber}
                  onChangeText={setRoomNumber}
                />
              </View>

              {/* Visitor Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>
                  Visitor Name <Text style={{ color: '#dc2626' }}>*</Text>
                </Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="Full Name of Visitor"
                  placeholderTextColor="#94a3b8"
                  value={visitorName}
                  onChangeText={setVisitorName}
                />
              </View>

              {/* Visitor Phone */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Visitor Mobile Number</Text>
                <TextInput
                  style={styles.textInput}
                  placeholder="10-digit Mobile Number"
                  placeholderTextColor="#94a3b8"
                  keyboardType="phone-pad"
                  value={visitorPhone}
                  onChangeText={setVisitorPhone}
                />
              </View>

              {/* Purpose Chips */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Purpose of Visit</Text>
                <View style={styles.chipRow}>
                  {VISIT_PURPOSES.map((p) => {
                    const isSelected = purpose === p;
                    return (
                      <TouchableOpacity
                        key={p}
                        style={[styles.chip, isSelected && styles.chipActive]}
                        onPress={() => setPurpose(p)}
                        activeOpacity={0.7}
                      >
                        <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                          {p}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Persons & Vehicle */}
              <View style={styles.rowInputs}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.inputLabel}>Persons</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="1"
                    placeholderTextColor="#94a3b8"
                    keyboardType="number-pad"
                    value={personCount}
                    onChangeText={setPersonCount}
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 2 }]}>
                  <Text style={styles.inputLabel}>Vehicle No (Optional)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="e.g. AP 16 DX 1234"
                    placeholderTextColor="#94a3b8"
                    autoCapitalize="characters"
                    value={vehicleNumber}
                    onChangeText={setVehicleNumber}
                  />
                </View>
              </View>

              {/* Check in button */}
              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleCheckIn}
                activeOpacity={0.85}
              >
                <Text style={styles.submitBtnText}>✓ Issue Gate Pass & Check In</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}

        {activeTab === 'HISTORY' && (
          <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
            {/* Search bar */}
            <View style={styles.searchBox}>
              <Svg width={15} height={15} viewBox="0 0 24 24" fill="none" style={{ marginRight: 8 }}>
                <Circle cx={11} cy={11} r={7} stroke="#64748b" strokeWidth={2} />
                <Path d="m20 20-3.5-3.5" stroke="#64748b" strokeWidth={2} strokeLinecap="round" />
              </Svg>
              <TextInput
                style={styles.searchInput}
                placeholder="Search visitor or resident..."
                placeholderTextColor="#94a3b8"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery ? (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Text style={{ color: '#94a3b8', fontSize: 14 }}>✕</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            {filteredPast.length === 0 ? (
              <View style={styles.emptyContainer}>
                <Text style={{ fontSize: 36, marginBottom: 8 }}>📋</Text>
                <Text style={styles.emptyTitle}>No Visitor History Found</Text>
                <Text style={styles.emptySub}>
                  Completed visits will appear here after visitors check out.
                </Text>
              </View>
            ) : (
              filteredPast.map((item) => {
                const inTime = new Date(item.checkInTime);
                const outTime = item.checkOutTime ? new Date(item.checkOutTime) : null;

                return (
                  <View key={item.id} style={styles.historyCard}>
                    <View style={styles.historyTopRow}>
                      <Text style={styles.historyName}>{item.visitorName}</Text>
                      <View style={styles.departedBadge}>
                        <Text style={styles.departedText}>CHECKED OUT</Text>
                      </View>
                    </View>
                    <Text style={styles.historySub}>
                      Visited: <Text style={{ fontWeight: '700' }}>{item.tenantName}</Text> (Room {item.roomNumber})
                    </Text>
                    <Text style={styles.historyTimes}>
                      In: {inTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • Out: {outTime ? outTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                    </Text>
                  </View>
                );
              })
            )}
          </ScrollView>
        )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 34) + 6 : 0,
    paddingBottom: Platform.OS === 'android' ? 32 : 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#fed7aa',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#fed7aa',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1e293b',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 11,
    fontWeight: '500',
    color: '#64748b',
    marginTop: 1,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 14,
    color: '#64748b',
    fontWeight: '700',
  },
  propBar: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  propSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
  },
  propName: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: '#1e293b',
  },
  dropdownArrow: {
    fontSize: 11,
    color: '#64748b',
  },
  dropdownMenu: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 4,
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  dropdownItemActive: {
    backgroundColor: '#f0f9ff',
  },
  dropdownItemText: {
    fontSize: 13,
    color: '#334155',
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: '#0284c7',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  tabTextActive: {
    color: '#0284c7',
    fontWeight: '800',
  },
  body: {
    flex: 1,
    padding: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  primaryActionBtn: {
    backgroundColor: '#0284c7',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
  },
  primaryActionBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 14,
  },
  visitorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  visitorNameText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  visitorMetaText: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  insideBadge: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  insideBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803d',
  },
  visitDetailsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 10,
    backgroundColor: '#f8fafc',
    padding: 10,
    borderRadius: 8,
  },
  detailBox: {
    flex: 1,
  },
  detailLabel: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  detailVal: {
    fontSize: 12,
    color: '#1e293b',
    marginTop: 2,
  },
  detailValBold: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 2,
  },
  timeRow: {
    marginBottom: 12,
  },
  timeLabel: {
    fontSize: 11,
    color: '#64748b',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'flex-end',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 10,
  },
  iconBtn: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#eff6ff',
    borderRadius: 8,
  },
  iconBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563eb',
  },
  checkOutBtn: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#86efac',
    borderRadius: 8,
  },
  checkOutBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#15803d',
  },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
  },
  formTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 16,
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  selectTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  selectTriggerText: {
    fontSize: 14,
    color: '#0f172a',
  },
  tenantDropdownMenu: {
    backgroundColor: '#ffffff',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    marginTop: 4,
    maxHeight: 180,
    overflow: 'scroll',
  },
  tenantDropdownItem: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  tenantItemName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  tenantItemRoom: {
    fontSize: 12,
    color: '#64748b',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: '#f1f5f9',
    borderRadius: 16,
  },
  chipActive: {
    backgroundColor: '#0284c7',
  },
  chipText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '600',
  },
  chipTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  rowInputs: {
    flexDirection: 'row',
    gap: 10,
  },
  submitBtn: {
    backgroundColor: '#0284c7',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0f172a',
  },
  historyCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  historyTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  historyName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  departedBadge: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  departedText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748b',
  },
  historySub: {
    fontSize: 12,
    color: '#475569',
    marginBottom: 2,
  },
  historyTimes: {
    fontSize: 11,
    color: '#94a3b8',
  },
});
