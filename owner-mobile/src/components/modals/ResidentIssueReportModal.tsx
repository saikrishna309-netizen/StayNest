import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  SafeAreaView,
  Alert,
  Platform,
} from 'react-native';
import { Property, MaintenanceIssue } from '../../types';
import { safeStorage } from '../../utils/safeStorage';

interface ResidentIssueReportModalProps {
  visible: boolean;
  onClose: () => void;
  property?: Property | null;
  initialPropertyId?: string;
  initialPropertyName?: string;
  onIssueReported?: (newIssue: MaintenanceIssue) => void;
}

type IssueCategory = 'ELECTRICAL' | 'PLUMBING' | 'INTERNET' | 'HOUSEKEEPING' | 'OTHER';

const CATEGORY_CHIPS: { key: IssueCategory; label: string; icon: string }[] = [
  { key: 'ELECTRICAL', label: 'Electrical', icon: '⚡' },
  { key: 'PLUMBING', label: 'Plumbing', icon: '🚰' },
  { key: 'INTERNET', label: 'Wi-Fi / Internet', icon: '🌐' },
  { key: 'HOUSEKEEPING', label: 'Cleaning', icon: '🧹' },
  { key: 'OTHER', label: 'Carpentry / Other', icon: '🚪' },
];

const COMMON_ISSUES: Record<IssueCategory, string[]> = {
  ELECTRICAL: [
    'Geyser Not Heating Water',
    'No Power / Main MCB Tripped',
    'Ceiling Fan Not Rotating',
    'Switch / Socket Defective',
    'AC Not Cooling / Water Dripping',
    'Light / Tube Bulb Defective',
  ],
  PLUMBING: [
    'Tap Leaking / Broken Tap',
    'Washroom Drain Clogged',
    'Flush Valve Not Working',
    'No Water / Low Pressure',
    'Washbasin Pipe Blocked',
    'Shower Head Jammed',
  ],
  INTERNET: [
    'Wi-Fi Offline / No Internet',
    'Very Slow Internet Speed',
    'Low Wi-Fi Signal in Room',
    'Frequent Disconnections',
    'Router Blinking Red',
  ],
  HOUSEKEEPING: [
    'Room Cleaning Required',
    'Washroom Deep Cleaning Needed',
    'Dustbin / Trash Not Cleared',
    'Water RO Filter Cleaning',
    'Pest Control / Mosquito Spray',
  ],
  OTHER: [
    'Door Lock / Handle Broken',
    'Cupboard / Wardrobe Door Stuck',
    'Window Glass / Latch Damaged',
    'Bed Frame / Mattress Issue',
    'Curtain Rod Broken',
  ],
};

export const ResidentIssueReportModal: React.FC<ResidentIssueReportModalProps> = ({
  visible,
  onClose,
  property,
  initialPropertyId,
  initialPropertyName,
  onIssueReported,
}) => {
  const [roomNumber, setRoomNumber] = useState('');
  const [residentName, setResidentName] = useState('');
  const [residentPhone, setResidentPhone] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<IssueCategory>('PLUMBING');
  const [selectedProblem, setSelectedProblem] = useState<string>(COMMON_ISSUES.PLUMBING[0]);
  const [customDetails, setCustomDetails] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [submitting, setSubmitting] = useState(false);
  const [submittedIssue, setSubmittedIssue] = useState<MaintenanceIssue | null>(null);

  const effectivePropId = property?.id || initialPropertyId || 'prop-pg-1';
  const propName = property?.name || initialPropertyName || 'StayNests Residence';

  const handleSelectCategory = (cat: IssueCategory) => {
    setSelectedCategory(cat);
    if (COMMON_ISSUES[cat]?.length > 0) {
      setSelectedProblem(COMMON_ISSUES[cat][0]);
    }
  };

  const handleSubmit = async () => {
    if (!roomNumber.trim()) {
      Alert.alert('Required', 'Please enter your Room / Unit Number.');
      return;
    }
    if (!residentName.trim()) {
      Alert.alert('Required', 'Please enter your Name.');
      return;
    }

    setSubmitting(true);
    try {
      const issueId = `ISS-${Date.now().toString().slice(-4)}`;
      const newIssue: MaintenanceIssue = {
        id: issueId,
        propertyId: effectivePropId,
        propertyName: propName,
        roomNumber: roomNumber.trim(),
        issueCategory: selectedCategory,
        selectedOption: selectedProblem,
        description: [
          `Reported by: ${residentName.trim()} (${residentPhone.trim() || 'No phone'})`,
          customDetails.trim(),
        ]
          .filter(Boolean)
          .join(' • '),
        priority,
        status: 'OPEN',
        reportedDate: new Date().toISOString(),
      };

      // Read existing issues and prepend
      const stored = await safeStorage.getItem('@staynest_maintenance_issues');
      const existing: MaintenanceIssue[] = stored ? JSON.parse(stored) : [];
      const updated = [newIssue, ...existing];
      await safeStorage.setItem('@staynest_maintenance_issues', JSON.stringify(updated));

      setSubmittedIssue(newIssue);
      if (onIssueReported) {
        onIssueReported(newIssue);
      }
    } catch {
      Alert.alert('Error', 'Unable to submit issue. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedIssue(null);
    setRoomNumber('');
    setResidentName('');
    setResidentPhone('');
    setCustomDetails('');
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} activeOpacity={0.7}>
            <Text style={styles.backBtnText}>← Close</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.headerTitle}>🛠️ Resident Service Desk</Text>
            <Text style={styles.headerSub}>{propName}</Text>
          </View>
          <View style={{ width: 40 }} />
        </View>

        <ScrollView style={styles.scrollContainer} contentContainerStyle={{ paddingBottom: 40 }}>
          {submittedIssue ? (
            /* Success confirmation card */
            <View style={styles.successCard}>
              <View style={styles.successIconCircle}>
                <Text style={{ fontSize: 36 }}>✓</Text>
              </View>
              <Text style={styles.successTitle}>Ticket Logged Successfully!</Text>
              <Text style={styles.ticketBadge}>TICKET #{submittedIssue.id}</Text>
              <Text style={styles.successSub}>
                Your request for <Text style={{ fontWeight: '700' }}>Room {submittedIssue.roomNumber}</Text> ({submittedIssue.selectedOption}) has been dispatched to the facility team.
              </Text>

              <View style={styles.summaryBox}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Category:</Text>
                  <Text style={styles.summaryVal}>{submittedIssue.issueCategory}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Status:</Text>
                  <Text style={[styles.summaryVal, { color: '#ea580c', fontWeight: '800' }]}>
                    🟡 OPEN (Assigned)
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Property:</Text>
                  <Text style={styles.summaryVal}>{propName}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={styles.doneBtn}
                onPress={handleReset}
                activeOpacity={0.85}
              >
                <Text style={styles.doneBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          ) : (
            /* Form Card */
            <View style={styles.formCard}>
              <View style={styles.formHeader}>
                <Text style={styles.formHeadline}>Scan & Report an Issue</Text>
                <Text style={styles.formSub}>
                  Raise maintenance tickets in 10 seconds. We'll attend to it right away.
                </Text>
              </View>

              {/* Room Number & Resident Name */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>
                  Room / Flat Number <Text style={{ color: '#dc2626' }}>*</Text>
                </Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 204 or Flat 3B"
                  placeholderTextColor="#94a3b8"
                  value={roomNumber}
                  onChangeText={setRoomNumber}
                />
              </View>

              <View style={styles.inputRow}>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.label}>
                    Your Name <Text style={{ color: '#dc2626' }}>*</Text>
                  </Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Resident Name"
                    placeholderTextColor="#94a3b8"
                    value={residentName}
                    onChangeText={setResidentName}
                  />
                </View>
                <View style={[styles.inputGroup, { flex: 1 }]}>
                  <Text style={styles.label}>Mobile Phone</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="10-digit Phone"
                    placeholderTextColor="#94a3b8"
                    keyboardType="phone-pad"
                    value={residentPhone}
                    onChangeText={setResidentPhone}
                  />
                </View>
              </View>

              {/* Category Picker */}
              <Text style={styles.label}>
                Select Category <Text style={{ color: '#dc2626' }}>*</Text>
              </Text>
              <View style={styles.catChipsRow}>
                {CATEGORY_CHIPS.map((c) => {
                  const isSelected = selectedCategory === c.key;
                  return (
                    <TouchableOpacity
                      key={c.key}
                      style={[styles.catChip, isSelected && styles.catChipActive]}
                      onPress={() => handleSelectCategory(c.key)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.catChipIcon}>{c.icon}</Text>
                      <Text style={[styles.catChipText, isSelected && styles.catChipTextActive]}>
                        {c.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Common Specific Issues Chips */}
              <Text style={styles.label}>Common Issues (Tap to Select)</Text>
              <View style={styles.problemChipsRow}>
                {COMMON_ISSUES[selectedCategory]?.map((prob) => {
                  const isSelected = selectedProblem === prob;
                  return (
                    <TouchableOpacity
                      key={prob}
                      style={[styles.problemChip, isSelected && styles.problemChipActive]}
                      onPress={() => setSelectedProblem(prob)}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.problemChipText, isSelected && styles.problemChipTextActive]}>
                        {isSelected ? '✓ ' : ''}{prob}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Additional Notes */}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Additional Details (Optional)</Text>
                <TextInput
                  style={[styles.input, { height: 75, textAlignVertical: 'top' }]}
                  placeholder="Describe where the issue is (e.g. bathroom tap, near bed switch)..."
                  placeholderTextColor="#94a3b8"
                  multiline
                  value={customDetails}
                  onChangeText={setCustomDetails}
                />
              </View>

              {/* Priority Chips */}
              <Text style={styles.label}>Urgency</Text>
              <View style={styles.priorityRow}>
                {(['LOW', 'MEDIUM', 'HIGH'] as const).map((p) => {
                  const isSelected = priority === p;
                  return (
                    <TouchableOpacity
                      key={p}
                      style={[
                        styles.priorityChip,
                        isSelected && p === 'HIGH' && { backgroundColor: '#fee2e2', borderColor: '#ef4444' },
                        isSelected && p === 'MEDIUM' && { backgroundColor: '#ffedd5', borderColor: '#f97316' },
                        isSelected && p === 'LOW' && { backgroundColor: '#f0fdf4', borderColor: '#22c55e' },
                      ]}
                      onPress={() => setPriority(p)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.priorityText,
                          isSelected && p === 'HIGH' && { color: '#dc2626', fontWeight: '800' },
                          isSelected && p === 'MEDIUM' && { color: '#ea580c', fontWeight: '800' },
                          isSelected && p === 'LOW' && { color: '#16a34a', fontWeight: '800' },
                        ]}
                      >
                        {p === 'HIGH' ? '🔥 Urgent (High)' : p === 'MEDIUM' ? '⚡ Normal (Medium)' : '🟢 Low Priority'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Submit button */}
              <TouchableOpacity
                style={styles.submitBtn}
                onPress={handleSubmit}
                disabled={submitting}
                activeOpacity={0.85}
              >
                <Text style={styles.submitBtnText}>
                  {submitting ? 'Registering...' : '✓ Submit Maintenance Ticket'}
                </Text>
              </TouchableOpacity>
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
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  scrollContainer: {
    flex: 1,
    padding: 16,
  },
  formCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 18,
  },
  formHeader: {
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 12,
  },
  formHeadline: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
  },
  formSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
  },
  inputGroup: {
    marginBottom: 14,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 10,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  catChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  catChipActive: {
    backgroundColor: '#eff6ff',
    borderColor: '#2563eb',
  },
  catChipIcon: {
    fontSize: 14,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  catChipTextActive: {
    color: '#1d4ed8',
    fontWeight: '800',
  },
  problemChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 16,
  },
  problemChip: {
    backgroundColor: '#f1f5f9',
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  problemChipActive: {
    backgroundColor: '#ea580c',
  },
  problemChipText: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '600',
  },
  problemChipTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
  },
  priorityChip: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  priorityText: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  submitBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  submitBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
  successCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  successIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#ecfdf5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#a7f3d0',
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 6,
  },
  ticketBadge: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    color: '#15803d',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 12,
  },
  successSub: {
    fontSize: 13,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  summaryBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    width: '100%',
    marginBottom: 24,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryLabel: {
    fontSize: 12,
    color: '#64748b',
  },
  summaryVal: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0f172a',
  },
  doneBtn: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    paddingVertical: 13,
    width: '100%',
    alignItems: 'center',
  },
  doneBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
});
