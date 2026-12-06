import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ElectricityBillData, POPULAR_DISCOMS, powerBillService } from '../../services/powerBillService';

interface ElectricityBillModalProps {
  visible: boolean;
  onClose: () => void;
  activeTenantsCount: number;
  propertyId?: string;
  onExpenseAdded?: () => void;
}

const BoltIcon = ({ size = 20, color = '#FF6B00' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" fill={color} />
  </Svg>
);

export const ElectricityBillModal: React.FC<ElectricityBillModalProps> = ({
  visible,
  onClose,
  activeTenantsCount,
  propertyId,
  onExpenseAdded,
}) => {
  const [billData, setBillData] = useState<ElectricityBillData>(powerBillService.getBillData(propertyId));
  const [selectedBoard, setSelectedBoard] = useState(billData.board);
  const [consumerNo, setConsumerNo] = useState(billData.consumerNumber);
  const [manualUnitsInput, setManualUnitsInput] = useState(String(billData.units || ''));
  const [manualAmountInput, setManualAmountInput] = useState(String(billData.billAmountRupees || ''));
  const [fetching, setFetching] = useState(false);
  const [addingExpense, setAddingExpense] = useState(false);
  const [showBoardSheet, setShowBoardSheet] = useState(false);

  // Sub-meter calculator state
  const [calcMode, setCalcMode] = useState<'EQUAL' | 'SUB_METER'>('EQUAL');
  const [unitRate, setUnitRate] = useState('10');
  const [roomNum, setRoomNum] = useState('101');
  const [prevUnits, setPrevUnits] = useState('120');
  const [currUnits, setCurrUnits] = useState('185');

  useEffect(() => {
    if (!visible) return;
    void powerBillService.loadPropertyBillFromServer(propertyId).then((data) => {
      setBillData(data);
      setSelectedBoard(data.board);
      setConsumerNo(data.consumerNumber);
      setManualUnitsInput(String(data.units || ''));
      setManualAmountInput(String(data.billAmountRupees || ''));
    });
  }, [visible, propertyId]);

  const residentsCount = Math.max(activeTenantsCount || 1, 1);
  const equalSplitAmount = Math.round(billData.billAmountRupees / residentsCount);
  const pUnits = parseFloat(prevUnits) || 0;
  const cUnits = parseFloat(currUnits) || 0;
  const consumedUnits = Math.max(cUnits - pUnits, 0);
  const subMeterCost = Math.round(consumedUnits * (parseFloat(unitRate) || 10));

  const handleSaveOrFetchBill = async () => {
    const rawInput = consumerNo.trim();
    if (!rawInput) {
      Alert.alert('Required', 'Please enter your DISCOM consumer number / USCNO.');
      return;
    }
    setFetching(true);
    try {
      const unitsNum = Number(manualUnitsInput.replace(/\D/g, '') || 0);
      const amountNum = Number(manualAmountInput.replace(/\D/g, '') || 0);
      const fetched = await powerBillService.fetchLatestBill(rawInput, selectedBoard, propertyId, unitsNum, amountNum);
      setBillData(fetched);
      setManualUnitsInput(String(fetched.units));
      setManualAmountInput(String(fetched.billAmountRupees));
      Alert.alert(
        'Power Bill Updated',
        `Saved for ${selectedBoard}\nAmount: ₹${fetched.billAmountRupees.toLocaleString('en-IN')} (${fetched.units} kWh)`
      );
    } catch {
      Alert.alert('Error', 'Could not update power bill. Please try again.');
    } finally {
      setFetching(false);
    }
  };

  const handleAddToExpenses = async () => {
    setAddingExpense(true);
    try {
      await powerBillService.addBillToExpenses(billData, propertyId);
      const updated = { ...billData, status: 'RECORDED_IN_EXPENSES' as const };
      setBillData(updated);
      await powerBillService.saveBillToServer(updated, propertyId);
      onExpenseAdded?.();
      Alert.alert('Recorded in Expenses', `₹${billData.billAmountRupees.toLocaleString('en-IN')} added under Utilities.`);
    } catch {
      Alert.alert('Error', 'Could not record electricity bill expense.');
    } finally {
      setAddingExpense(false);
    }
  };

  const handleSendWhatsAppNotice = () => {
    const encoded = powerBillService.generateWhatsAppReminder(billData, residentsCount, equalSplitAmount);
    const waUrl = `https://wa.me/?text=${encoded}`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(waUrl, '_blank');
    } else {
      Linking.openURL(waUrl).catch(() => {});
    }
  };

  return (
    <Modal visible={visible} transparent={false} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safeRoot}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {/* Full-Page Top Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={onClose} style={styles.backCircle} activeOpacity={0.75}>
              <Text style={styles.backCircleText}>‹</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Electricity &amp; Power Bill</Text>
            <View style={{ width: 34 }} />
          </View>

          <ScrollView
            style={{ flex: 1, backgroundColor: '#F8F9FA' }}
            contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Hero Summary Card */}
            <View style={styles.heroCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={styles.boltCircle}>
                    <BoltIcon size={20} color="#FF6B00" />
                  </View>
                  <View>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#4B5563' }}>Current Month Bill</Text>
                    <Text style={{ fontSize: 11, color: '#9CA3AF' }}>{billData.board.split(' - ')[0]}</Text>
                  </View>
                </View>
                <View
                  style={[
                    styles.statusPill,
                    { backgroundColor: billData.status === 'RECORDED_IN_EXPENSES' ? '#DCFCE7' : '#FEE2E2' },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '800',
                      color: billData.status === 'RECORDED_IN_EXPENSES' ? '#15803D' : '#DC2626',
                    }}
                  >
                    {billData.status === 'RECORDED_IN_EXPENSES' ? 'Recorded' : 'Unpaid'}
                  </Text>
                </View>
              </View>

              <Text style={styles.bigAmount}>₹{billData.billAmountRupees.toLocaleString('en-IN')}</Text>
              <Text style={{ fontSize: 12, color: '#4B5563', fontWeight: '600', marginTop: 2 }}>
                {billData.units} kWh • Consumer: {billData.consumerNumber || '—'} • Due: {billData.dueDate}
              </Text>
            </View>

            {/* DISCOM & Bill Entry Card */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>DISCOM &amp; Meter Bill Details</Text>

              <Text style={styles.fieldLabel}>State Electricity Board</Text>
              <TouchableOpacity style={styles.selectBox} onPress={() => setShowBoardSheet(true)} activeOpacity={0.8}>
                <Text style={styles.selectText} numberOfLines={1}>{selectedBoard}</Text>
                <Text style={styles.chevronDown}>⌄</Text>
              </TouchableOpacity>

              <Text style={styles.fieldLabel}>Consumer / USCNO / Service Number</Text>
              <TextInput
                style={styles.input}
                value={consumerNo}
                onChangeText={setConsumerNo}
                placeholder="Enter consumer or service number"
                placeholderTextColor="#9CA3AF"
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Units Consumed (kWh)</Text>
                  <TextInput
                    style={styles.input}
                    value={manualUnitsInput}
                    onChangeText={(v) => setManualUnitsInput(v.replace(/\D/g, ''))}
                    keyboardType="numeric"
                    placeholder="e.g. 380"
                    placeholderTextColor="#9CA3AF"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Bill Amount (₹)</Text>
                  <TextInput
                    style={styles.input}
                    value={manualAmountInput}
                    onChangeText={(v) => setManualAmountInput(v.replace(/\D/g, ''))}
                    keyboardType="numeric"
                    placeholder="e.g. 3450"
                    placeholderTextColor="#9CA3AF"
                  />
                </View>
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, fetching && { opacity: 0.7 }]}
                onPress={handleSaveOrFetchBill}
                disabled={fetching}
                activeOpacity={0.85}
              >
                {fetching ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Save &amp; Sync Power Bill</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Split & Sub-Meter Calculator */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Tenant Split &amp; Sub-Meter Calculator</Text>
              <View style={styles.modeTabs}>
                <TouchableOpacity
                  style={[styles.modeTab, calcMode === 'EQUAL' && styles.modeTabActive]}
                  onPress={() => setCalcMode('EQUAL')}
                >
                  <Text style={[styles.modeTabText, calcMode === 'EQUAL' && styles.modeTabTextActive]}>
                    Equal Split ({residentsCount})
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modeTab, calcMode === 'SUB_METER' && styles.modeTabActive]}
                  onPress={() => setCalcMode('SUB_METER')}
                >
                  <Text style={[styles.modeTabText, calcMode === 'SUB_METER' && styles.modeTabTextActive]}>
                    Room Sub-Meter
                  </Text>
                </TouchableOpacity>
              </View>

              {calcMode === 'EQUAL' ? (
                <View style={styles.splitSummaryBox}>
                  <Text style={{ fontSize: 12, color: '#6B7280', fontWeight: '600' }}>Per Resident Share</Text>
                  <Text style={{ fontSize: 22, fontWeight: '900', color: '#FF6B00', marginTop: 4 }}>
                    ₹{equalSplitAmount.toLocaleString('en-IN')} / tenant
                  </Text>
                </View>
              ) : (
                <View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Room</Text>
                      <TextInput style={styles.input} value={roomNum} onChangeText={setRoomNum} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Rate (₹/unit)</Text>
                      <TextInput style={styles.input} value={unitRate} onChangeText={setUnitRate} keyboardType="numeric" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Prev Reading</Text>
                      <TextInput style={styles.input} value={prevUnits} onChangeText={setPrevUnits} keyboardType="numeric" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.fieldLabel}>Curr Reading</Text>
                      <TextInput style={styles.input} value={currUnits} onChangeText={setCurrUnits} keyboardType="numeric" />
                    </View>
                  </View>
                  <View style={styles.splitSummaryBox}>
                    <Text style={{ fontSize: 12, color: '#6B7280', fontWeight: '600' }}>
                      Room {roomNum}: {consumedUnits} kWh × ₹{unitRate}
                    </Text>
                    <Text style={{ fontSize: 20, fontWeight: '900', color: '#FF6B00', marginTop: 4 }}>
                      ₹{subMeterCost.toLocaleString('en-IN')}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* Quick Actions */}
            <View style={{ gap: 10 }}>
              <TouchableOpacity
                style={[styles.primaryBtn, { backgroundColor: '#16A34A' }]}
                onPress={handleSendWhatsAppNotice}
                activeOpacity={0.85}
              >
                <Text style={styles.primaryBtnText}>Share Split Notice on WhatsApp</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.outlineBtn, addingExpense && { opacity: 0.7 }]}
                onPress={handleAddToExpenses}
                disabled={addingExpense}
                activeOpacity={0.85}
              >
                <Text style={styles.outlineBtnText}>
                  {addingExpense ? 'Recording...' : 'Record Bill in Monthly Expenses'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>

        {/* Board Selector Sheet */}
        <Modal visible={showBoardSheet} transparent animationType="slide" onRequestClose={() => setShowBoardSheet(false)}>
          <View style={styles.sheetBackdrop}>
            <View style={styles.sheetCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <Text style={{ fontSize: 17, fontWeight: '800', color: '#111827' }}>Select Electricity Board</Text>
                <TouchableOpacity onPress={() => setShowBoardSheet(false)}>
                  <Text style={{ fontSize: 18, color: '#6B7280' }}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 380 }}>
                {POPULAR_DISCOMS.map((b) => (
                  <TouchableOpacity
                    key={b.id}
                    style={styles.boardRow}
                    onPress={() => {
                      setSelectedBoard(b.name);
                      setShowBoardSheet(false);
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#111827', flex: 1 }}>{b.name}</Text>
                    {selectedBoard === b.name && <Text style={{ color: '#FF6B00', fontWeight: '900' }}>✓</Text>}
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeRoot: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backCircleText: { fontSize: 22, color: '#111827', fontWeight: '600', lineHeight: 24 },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#111827' },
  heroCard: {
    backgroundColor: '#FFF4ED',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FFEDD5',
    marginBottom: 14,
  },
  boltCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  bigAmount: { fontSize: 28, fontWeight: '900', color: '#111827' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#111827', marginBottom: 10 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: '#4B5563', marginTop: 10, marginBottom: 6 },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  selectText: { fontSize: 13, fontWeight: '600', color: '#111827', flex: 1 },
  chevronDown: { fontSize: 16, color: '#6B7280', marginLeft: 8 },
  input: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  primaryBtn: {
    backgroundColor: '#FF6B00',
    borderRadius: 99,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  outlineBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#FF6B00',
    borderRadius: 99,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineBtnText: { color: '#FF6B00', fontSize: 14, fontWeight: '800' },
  modeTabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  modeTab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
  },
  modeTabActive: { backgroundColor: '#FFF4ED', borderWidth: 1, borderColor: '#FF6B00' },
  modeTabText: { fontSize: 12, fontWeight: '700', color: '#4B5563' },
  modeTabTextActive: { color: '#FF6B00' },
  splitSummaryBox: {
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  sheetBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)', justifyContent: 'flex-end' },
  sheetCard: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20 },
  boardRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: '#F3F4F6' },
});
