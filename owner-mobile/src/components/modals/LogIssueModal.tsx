import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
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
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { MaintenanceIssue, Property } from '../../types';
import { safeStorage } from '../../utils/safeStorage';
import { showGlassSuccess } from '../glass/GlassSuccessModal';
import { pickImageFromDevice } from '../../utils/imagePicker';

interface LogIssueModalProps {
  visible: boolean;
  onClose: () => void;
  properties: Property[];
  initialPropertyId?: string;
  onIssueLogged?: () => void;
}

type IssueCategory = 'ELECTRICAL' | 'PLUMBING' | 'APPLIANCES' | 'INTERNET' | 'HOUSEKEEPING' | 'OTHER';

interface CategorySection {
  key: IssueCategory;
  title: string;
  bgColor: string;
  iconColor: string;
  options: string[];
}

const ISSUE_SECTIONS: CategorySection[] = [
  {
    key: 'ELECTRICAL',
    title: 'Electrical',
    bgColor: '#FEF9C3',
    iconColor: '#D97706',
    options: ['No power', 'Fan / Light', 'Switchboard', 'MCB tripping'],
  },
  {
    key: 'PLUMBING',
    title: 'Plumbing',
    bgColor: '#DBEAFE',
    iconColor: '#2563EB',
    options: ['Tap / Leakage', 'Drainage', 'Low pressure', 'Geyser'],
  },
  {
    key: 'APPLIANCES',
    title: 'Appliances',
    bgColor: '#E0F2FE',
    iconColor: '#0284C7',
    options: ['AC', 'Refrigerator', 'Washing machine', 'TV'],
  },
  {
    key: 'INTERNET',
    title: 'Internet',
    bgColor: '#DBEAFE',
    iconColor: '#1D4ED8',
    options: ['No connectivity', 'Slow speed', 'Router'],
  },
  {
    key: 'HOUSEKEEPING',
    title: 'Housekeeping',
    bgColor: '#F3E8FF',
    iconColor: '#7C3AED',
    options: ['Room cleaning', 'Washroom', 'Garbage', 'Pest control'],
  },
];

const LOCATION_OPTIONS = [
  'Common Area',
  'Room 101',
  'Room 102',
  'Room 103',
  'Room 201',
  'Room 202',
  'Corridor',
  'Kitchen',
  'Terrace',
];

const HANDLER_OPTIONS = ['Assign later', 'Owner (Self)', 'Electrician', 'Plumber', 'Housekeeping Staff'];

const CategorySvgIcon = ({ cat, color }: { cat: IssueCategory; color: string }) => {
  if (cat === 'ELECTRICAL') {
    return (
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
        <Path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z" fill={color} />
      </Svg>
    );
  }
  if (cat === 'PLUMBING') {
    return (
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
        <Path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" stroke={color} strokeWidth={2} fill="none" />
      </Svg>
    );
  }
  if (cat === 'APPLIANCES') {
    return (
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
        <Path d="M12 2v20M2 12h20M4.93 4.93l14.14 14.14M19.07 4.93 4.93 19.07" stroke={color} strokeWidth={2} strokeLinecap="round" />
      </Svg>
    );
  }
  if (cat === 'INTERNET') {
    return (
      <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
        <Path d="M5 12.55a11 11 0 0 1 14.08 0M8.53 16.11a6 6 0 0 1 6.95 0M12 20h.01" stroke={color} strokeWidth={2} strokeLinecap="round" />
      </Svg>
    );
  }
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2L12 3Z" fill={color} />
    </Svg>
  );
};

const CameraOutlineIcon = ({ size = 24, color = '#FF6B00' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Circle cx={12} cy={13} r={4} stroke={color} strokeWidth={1.8} />
  </Svg>
);

export const LogIssueModal: React.FC<LogIssueModalProps> = ({
  visible,
  onClose,
  properties,
  initialPropertyId,
  onIssueLogged,
}) => {
  const [viewMode, setViewMode] = useState<'FORM' | 'HISTORY'>('FORM');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string>(
    initialPropertyId || properties[0]?.id || 'prop-pg-1'
  );
  const [showPropertySheet, setShowPropertySheet] = useState(false);
  const [showIssueTypeSheet, setShowIssueTypeSheet] = useState(false);
  const [showWhereSheet, setShowWhereSheet] = useState(false);
  const [showHandlerSheet, setShowHandlerSheet] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState<IssueCategory>('ELECTRICAL');
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [description, setDescription] = useState('');
  const [locationWhere, setLocationWhere] = useState<string>('');
  const [customLocation, setCustomLocation] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH'>('MEDIUM');
  const [photos, setPhotos] = useState<string[]>([]);
  const [handledBy, setHandledBy] = useState<string>('Assign later');
  const [submitting, setSubmitting] = useState(false);
  const [issuesList, setIssuesList] = useState<MaintenanceIssue[]>([]);

  useEffect(() => {
    if (initialPropertyId) {
      setSelectedPropertyId(initialPropertyId);
    }
  }, [initialPropertyId]);

  useEffect(() => {
    if (visible) {
      setViewMode('FORM');
      void loadIssues();
    }
  }, [visible]);

  const loadIssues = async () => {
    try {
      const stored = await safeStorage.getItem('@staynest_maintenance_issues');
      if (stored) {
        const parsed: MaintenanceIssue[] = JSON.parse(stored);
        const mockIds = new Set(['ISS-101', 'ISS-102', 'ISS-103']);
        const realIssues = Array.isArray(parsed) ? parsed.filter((iss) => !mockIds.has(iss?.id)) : [];
        setIssuesList(realIssues);
      } else {
        setIssuesList([]);
      }
    } catch {
      setIssuesList([]);
    }
  };

  const handleAddPhoto = async () => {
    const picked = await pickImageFromDevice();
    if (picked) {
      setPhotos((prev) => [...prev, picked]);
    }
  };

  const handleLogIssue = async () => {
    if (!selectedOption.trim()) {
      Alert.alert('Select Issue Type', 'Please select an issue type before logging.');
      return;
    }

    setSubmitting(true);
    try {
      const selectedProp = properties.find((p) => p.id === selectedPropertyId) || properties[0];
      const propName = selectedProp?.name || 'StayNest PG';
      const resolvedLocation = customLocation.trim() || locationWhere.trim() || 'Common Area';

      const newIssue: MaintenanceIssue = {
        id: `ISS-${Date.now().toString().slice(-4)}`,
        propertyId: selectedPropertyId,
        propertyName: propName,
        roomNumber: resolvedLocation,
        issueCategory: selectedCategory,
        selectedOption,
        description: description.trim() || undefined,
        photos: photos.length > 0 ? photos : undefined,
        handledBy: handledBy !== 'Assign later' ? handledBy : undefined,
        priority,
        status: 'OPEN',
        reportedDate: new Date().toISOString(),
      };

      const updated = [newIssue, ...issuesList];
      setIssuesList(updated);
      await safeStorage.setItem('@staynest_maintenance_issues', JSON.stringify(updated));
      onIssueLogged?.();

      showGlassSuccess({
        title: 'Issue Logged',
        message: `${selectedOption} logged for ${propName} (${resolvedLocation}).`,
        buttonText: 'View Issues',
      });

      setSelectedOption('');
      setDescription('');
      setLocationWhere('');
      setCustomLocation('');
      setPhotos([]);
      setHandledBy('Assign later');
      setViewMode('HISTORY');
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Could not log issue');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusChange = async (issueId: string, newStatus: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED') => {
    const updated = issuesList.map((item) =>
      item.id === issueId
        ? {
            ...item,
            status: newStatus,
            resolvedDate: newStatus === 'RESOLVED' ? new Date().toISOString() : undefined,
          }
        : item
    );
    setIssuesList(updated);
    await safeStorage.setItem('@staynest_maintenance_issues', JSON.stringify(updated));
    onIssueLogged?.();
  };

  const currentPropObj = properties.find((p) => p.id === selectedPropertyId) || properties[0];
  const isFormValid = selectedOption.trim().length > 0;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.safeRoot}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {/* Top Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => (viewMode === 'HISTORY' ? setViewMode('FORM') : onClose())}
              style={styles.backCircle}
              activeOpacity={0.75}
            >
              <Text style={styles.backCircleText}>‹</Text>
            </TouchableOpacity>
            <Text style={styles.headerTitle}>{viewMode === 'FORM' ? 'Log issue' : 'Logged issues'}</Text>
            <TouchableOpacity
              onPress={() => setViewMode((m) => (m === 'FORM' ? 'HISTORY' : 'FORM'))}
              style={styles.historyPill}
              activeOpacity={0.8}
            >
              <Text style={styles.historyPillText}>
                {viewMode === 'FORM' ? `Issues (${issuesList.length})` : '+ New'}
              </Text>
            </TouchableOpacity>
          </View>

          {viewMode === 'FORM' ? (
            <View style={{ flex: 1 }}>
              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {/* Property */}
                <Text style={styles.label}>Property</Text>
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setShowPropertySheet(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.selectText} numberOfLines={1}>
                    {currentPropObj?.name || 'Select Property'}
                  </Text>
                  <Text style={styles.chevronDown}>⌄</Text>
                </TouchableOpacity>

                {/* Issue Type */}
                <Text style={styles.label}>Issue type</Text>
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setShowIssueTypeSheet(true)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[styles.selectText, !selectedOption && { color: '#9CA3AF' }]}
                    numberOfLines={1}
                  >
                    {selectedOption || 'Select type'}
                  </Text>
                  <Text style={styles.chevronDown}>⌄</Text>
                </TouchableOpacity>

                {/* Describe the issue */}
                <Text style={styles.label}>Describe the issue</Text>
                <TextInput
                  style={styles.textArea}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Explain the issue you're facing..."
                  placeholderTextColor="#9CA3AF"
                  multiline
                  numberOfLines={4}
                  textAlignVertical="top"
                />

                {/* Where */}
                <Text style={styles.label}>Where</Text>
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setShowWhereSheet(true)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[styles.selectText, !(customLocation || locationWhere) && { color: '#9CA3AF' }]}
                    numberOfLines={1}
                  >
                    {customLocation || locationWhere || 'Select location'}
                  </Text>
                  <Text style={styles.chevronDown}>⌄</Text>
                </TouchableOpacity>

                {/* Priority */}
                <Text style={styles.label}>Priority</Text>
                <View style={styles.priorityRow}>
                  {(['LOW', 'MEDIUM', 'HIGH'] as const).map((p) => {
                    const isSel = priority === p;
                    const labelText = p === 'LOW' ? 'Low' : p === 'MEDIUM' ? 'Medium' : 'High';
                    return (
                      <TouchableOpacity
                        key={p}
                        style={[styles.priorityPill, isSel && styles.priorityPillActive]}
                        onPress={() => setPriority(p)}
                        activeOpacity={0.85}
                      >
                        <Text style={[styles.priorityText, isSel && styles.priorityTextActive]}>
                          {labelText}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Add photos */}
                <Text style={styles.label}>Add photos</Text>
                <View style={styles.photosRow}>
                  <TouchableOpacity
                    style={styles.addPhotoDashedBox}
                    onPress={handleAddPhoto}
                    activeOpacity={0.8}
                  >
                    <CameraOutlineIcon size={24} color="#FF6B00" />
                  </TouchableOpacity>

                  {photos.map((uri, idx) => (
                    <View key={`${idx}-${uri.slice(0, 16)}`} style={styles.photoThumbWrap}>
                      <Image source={{ uri }} style={styles.photoThumb} resizeMode="cover" />
                      <TouchableOpacity
                        style={styles.removePhotoBtn}
                        onPress={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900' }}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>

                {/* Handled by (optional) */}
                <Text style={styles.label}>Handled by (optional)</Text>
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setShowHandlerSheet(true)}
                  activeOpacity={0.8}
                >
                  <Text
                    style={[styles.selectText, handledBy === 'Assign later' && { color: '#9CA3AF' }]}
                    numberOfLines={1}
                  >
                    {handledBy}
                  </Text>
                  <Text style={styles.chevronDown}>⌄</Text>
                </TouchableOpacity>
              </ScrollView>

              {/* Sticky Bottom CTA */}
              <View style={styles.stickyFooter}>
                <TouchableOpacity
                  style={[
                    styles.submitPillBtn,
                    !isFormValid && styles.submitPillDisabled,
                  ]}
                  onPress={handleLogIssue}
                  disabled={submitting}
                  activeOpacity={0.88}
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.submitPillText}>✓  Log issue</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            /* LOGGED ISSUES LIST */
            <ScrollView
              style={{ flex: 1, backgroundColor: '#F8F9FA' }}
              contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
              showsVerticalScrollIndicator={false}
            >
              {issuesList.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: '#111827' }}>No issues logged yet</Text>
                  <Text style={{ fontSize: 13, color: '#6B7280', marginTop: 4, textAlign: 'center' }}>
                    Tap &quot;+ New&quot; above to log an electrical, plumbing, appliance, internet, or housekeeping issue.
                  </Text>
                </View>
              ) : (
                issuesList.map((iss) => {
                  const sec = ISSUE_SECTIONS.find((s) => s.key === iss.issueCategory) || ISSUE_SECTIONS[0];
                  const isResolved = iss.status === 'RESOLVED';
                  return (
                    <View key={iss.id} style={styles.issueCard}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                          <View style={[styles.catBadge, { backgroundColor: sec.bgColor }]}>
                            <CategorySvgIcon cat={sec.key} color={sec.iconColor} />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={{ fontSize: 15, fontWeight: '800', color: '#111827' }} numberOfLines={1}>
                              {iss.selectedOption}
                            </Text>
                            <Text style={{ fontSize: 11, color: '#6B7280' }}>
                              {iss.propertyName} • {iss.roomNumber || 'Common Area'}
                            </Text>
                          </View>
                        </View>
                        <View
                          style={[
                            styles.statusBadge,
                            { backgroundColor: isResolved ? '#DCFCE7' : iss.priority === 'HIGH' ? '#FEE2E2' : '#FFF4ED' },
                          ]}
                        >
                          <Text
                            style={{
                              fontSize: 10,
                              fontWeight: '800',
                              color: isResolved ? '#15803D' : iss.priority === 'HIGH' ? '#DC2626' : '#EA580C',
                            }}
                          >
                            {isResolved ? 'RESOLVED' : iss.priority}
                          </Text>
                        </View>
                      </View>

                      {iss.description ? (
                        <Text style={{ fontSize: 13, color: '#374151', marginBottom: 8 }}>{iss.description}</Text>
                      ) : null}

                      {iss.photos && iss.photos.length > 0 && (
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                          {iss.photos.map((pUri, i) => (
                            <Image
                              key={`${iss.id}-p-${i}`}
                              source={{ uri: pUri }}
                              style={{ width: 76, height: 76, borderRadius: 10, marginRight: 8, borderWidth: 1, borderColor: '#E5E7EB' }}
                              resizeMode="cover"
                            />
                          ))}
                        </ScrollView>
                      )}

                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTopWidth: 1, borderTopColor: '#F3F4F6' }}>
                        <Text style={{ fontSize: 11, color: '#9CA3AF' }}>
                          {iss.handledBy ? `Handler: ${iss.handledBy} • ` : ''}
                          {new Date(iss.reportedDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                        </Text>
                        {!isResolved && (
                          <TouchableOpacity
                            style={styles.resolveBtn}
                            onPress={() => handleStatusChange(iss.id, 'RESOLVED')}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D' }}>✓ Mark Resolved</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </ScrollView>
          )}
        </KeyboardAvoidingView>

        {/* ─── BOTTOM SHEET: SELECT ISSUE TYPE (MATCHING SCREENSHOT 1) ─── */}
        <Modal
          visible={showIssueTypeSheet}
          transparent
          animationType="slide"
          onRequestClose={() => setShowIssueTypeSheet(false)}
        >
          <View style={styles.sheetBackdrop}>
            <View style={styles.sheetCard}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Select issue type</Text>
                <TouchableOpacity onPress={() => setShowIssueTypeSheet(false)}>
                  <Text style={{ fontSize: 18, color: '#6B7280', fontWeight: '700' }}>✕</Text>
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
                {ISSUE_SECTIONS.map((sec) => (
                  <View key={sec.key} style={{ marginBottom: 18 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                      <View style={[styles.catBadge, { backgroundColor: sec.bgColor }]}>
                        <CategorySvgIcon cat={sec.key} color={sec.iconColor} />
                      </View>
                      <Text style={{ fontSize: 15, fontWeight: '800', color: '#111827' }}>{sec.title}</Text>
                    </View>
                    <View style={styles.chipWrap}>
                      {sec.options.map((opt) => {
                        const sel = selectedOption === opt && selectedCategory === sec.key;
                        return (
                          <TouchableOpacity
                            key={opt}
                            style={[styles.issueChip, sel && styles.issueChipActive]}
                            onPress={() => {
                              setSelectedCategory(sec.key);
                              setSelectedOption(opt);
                              setShowIssueTypeSheet(false);
                            }}
                            activeOpacity={0.8}
                          >
                            <Text style={[styles.issueChipText, sel && styles.issueChipTextActive]}>{opt}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))}
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* ─── BOTTOM SHEET: SELECT PROPERTY ─── */}
        <Modal
          visible={showPropertySheet}
          transparent
          animationType="fade"
          onRequestClose={() => setShowPropertySheet(false)}
        >
          <View style={styles.sheetBackdrop}>
            <View style={styles.sheetCard}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Select property</Text>
                <TouchableOpacity onPress={() => setShowPropertySheet(false)}>
                  <Text style={{ fontSize: 18, color: '#6B7280' }}>✕</Text>
                </TouchableOpacity>
              </View>
              {properties.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={styles.listPickRow}
                  onPress={() => {
                    setSelectedPropertyId(p.id);
                    setShowPropertySheet(false);
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#111827' }}>{p.name}</Text>
                  {p.id === selectedPropertyId && <Text style={{ color: '#FF6B00', fontWeight: '900' }}>✓</Text>}
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </Modal>

        {/* ─── BOTTOM SHEET: WHERE / LOCATION ─── */}
        <Modal
          visible={showWhereSheet}
          transparent
          animationType="slide"
          onRequestClose={() => setShowWhereSheet(false)}
        >
          <View style={styles.sheetBackdrop}>
            <View style={styles.sheetCard}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Select location</Text>
                <TouchableOpacity onPress={() => setShowWhereSheet(false)}>
                  <Text style={{ fontSize: 18, color: '#6B7280' }}>✕</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={[styles.textArea, { minHeight: 44, marginBottom: 12 }]}
                value={customLocation}
                onChangeText={setCustomLocation}
                placeholder="Or type Room / Flat number (e.g. 204)"
                placeholderTextColor="#9CA3AF"
              />
              <View style={styles.chipWrap}>
                {LOCATION_OPTIONS.map((loc) => (
                  <TouchableOpacity
                    key={loc}
                    style={[styles.issueChip, locationWhere === loc && styles.issueChipActive]}
                    onPress={() => {
                      setLocationWhere(loc);
                      setCustomLocation('');
                      setShowWhereSheet(false);
                    }}
                  >
                    <Text style={[styles.issueChipText, locationWhere === loc && styles.issueChipTextActive]}>{loc}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
        </Modal>

        {/* ─── BOTTOM SHEET: HANDLED BY ─── */}
        <Modal
          visible={showHandlerSheet}
          transparent
          animationType="fade"
          onRequestClose={() => setShowHandlerSheet(false)}
        >
          <View style={styles.sheetBackdrop}>
            <View style={styles.sheetCard}>
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Handled by (optional)</Text>
                <TouchableOpacity onPress={() => setShowHandlerSheet(false)}>
                  <Text style={{ fontSize: 18, color: '#6B7280' }}>✕</Text>
                </TouchableOpacity>
              </View>
              {HANDLER_OPTIONS.map((h) => (
                <TouchableOpacity
                  key={h}
                  style={styles.listPickRow}
                  onPress={() => {
                    setHandledBy(h);
                    setShowHandlerSheet(false);
                  }}
                >
                  <Text style={{ fontSize: 14, fontWeight: '700', color: '#111827' }}>{h}</Text>
                  {handledBy === h && <Text style={{ color: '#FF6B00', fontWeight: '900' }}>✓</Text>}
                </TouchableOpacity>
              ))}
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
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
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
  historyPill: {
    backgroundColor: '#FFF4ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
  },
  historyPillText: { fontSize: 11, fontWeight: '800', color: '#EA580C' },
  label: { fontSize: 13, fontWeight: '700', color: '#111827', marginBottom: 8, marginTop: 14 },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  selectText: { fontSize: 14, fontWeight: '600', color: '#111827', flex: 1 },
  chevronDown: { fontSize: 16, color: '#6B7280', marginLeft: 8 },
  textArea: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#111827',
    minHeight: 100,
  },
  priorityRow: { flexDirection: 'row', gap: 10 },
  priorityPill: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  priorityPillActive: { backgroundColor: '#FF6B00', borderColor: '#FF6B00' },
  priorityText: { fontSize: 13, fontWeight: '700', color: '#374151' },
  priorityTextActive: { color: '#FFFFFF' },
  photosRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  addPhotoDashedBox: {
    width: 78,
    height: 78,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#FDBA74',
    backgroundColor: '#FFFBF7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoThumbWrap: { position: 'relative' },
  photoThumb: { width: 78, height: 78, borderRadius: 14, borderWidth: 1, borderColor: '#E5E7EB' },
  removePhotoBtn: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickyFooter: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  submitPillBtn: {
    backgroundColor: '#FF6B00',
    borderRadius: 99,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitPillDisabled: { backgroundColor: '#FDBA74' },
  submitPillText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E5E7EB',
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  catBadge: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  issueChip: {
    backgroundColor: '#F3F4F6',
    borderRadius: 99,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  issueChipActive: { backgroundColor: '#FFF4ED', borderWidth: 1, borderColor: '#FF6B00' },
  issueChipText: { fontSize: 13, fontWeight: '600', color: '#111827' },
  issueChipTextActive: { color: '#FF6B00', fontWeight: '700' },
  listPickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
  },
  issueCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 12,
  },
  statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 99 },
  resolveBtn: { backgroundColor: '#DCFCE7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
});
