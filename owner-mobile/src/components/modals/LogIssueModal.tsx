import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { MaintenanceIssue, Property } from '../../types';
import { getInitialFloorsForProperty, isValidUuid } from '../../services/propertyDataService';
import { safeStorage } from '../../utils/safeStorage';
import { showGlassSuccess } from '../glass/GlassSuccessModal';
import { pickImageFromDevice } from '../../utils/imagePicker';
import { apiClient } from '../../api/client';

interface LogIssueModalProps {
  visible: boolean;
  onClose: () => void;
  properties: Property[];
  initialPropertyId?: string;
  initialSelectedIssueId?: string | null;
  initialViewMode?: 'FORM' | 'HISTORY';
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
  initialSelectedIssueId,
  initialViewMode,
  onIssueLogged,
}) => {
  const [viewMode, setViewMode] = useState<'FORM' | 'HISTORY'>(initialViewMode || 'FORM');
  const [selectedIssueDetail, setSelectedIssueDetail] = useState<MaintenanceIssue | null>(null);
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
  const [propertyRooms, setPropertyRooms] = useState<string[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('ALL');
  const formScrollRef = useRef<any>(null);

  useEffect(() => {
    if (initialPropertyId) {
      setSelectedPropertyId(initialPropertyId);
    } else if (properties[0]?.id && !selectedPropertyId) {
      setSelectedPropertyId(properties[0].id);
    }
  }, [initialPropertyId, properties]);

  const loadPropertyRooms = async (propId: string) => {
    if (!propId) {
      setPropertyRooms([]);
      return;
    }
    setLoadingRooms(true);
    try {
      const roomLabels = new Set<string>();
      const addRoomList = (roomsArr?: any[]) => {
        if (!Array.isArray(roomsArr)) return;
        roomsArr.forEach((r) => {
          const num = String(r?.roomNumber || r?.number || '').trim();
          if (num) {
            roomLabels.add(/^room\s+/i.test(num) ? num : `Room ${num}`);
          }
        });
      };

      // 1. Live backend property details if UUID
      if (isValidUuid(propId)) {
        try {
          const detail = await apiClient<Property>(`/owner/properties/${propId}`);
          addRoomList(detail?.rooms);
        } catch {
          // fallback below
        }
      }

      // 2. Also read from passed property object & locally cached floors
      const matchedProp = properties.find((p) => p.id === propId);
      addRoomList(matchedProp?.rooms);

      let cachedFloorsRaw: string | null = await safeStorage.getItem(`@staynest_floors_${propId}`).catch(() => null);
      if (!cachedFloorsRaw && typeof window !== 'undefined' && window.localStorage) {
        cachedFloorsRaw = window.localStorage.getItem(`staynest_floors_${propId}`);
      }
      if (cachedFloorsRaw) {
        try {
          const floorsParsed = JSON.parse(cachedFloorsRaw);
          if (Array.isArray(floorsParsed)) {
            floorsParsed.forEach((f: any) => addRoomList(f?.rooms));
          }
        } catch {}
      }

      // 3. Only if non-UUID default/demo prop had no saved rooms, use modular fallback
      if (roomLabels.size === 0 && !isValidUuid(propId)) {
        const modFloors = getInitialFloorsForProperty(propId);
        modFloors.forEach((f) => addRoomList(f.rooms));
      }

      const sorted = Array.from(roomLabels).sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
      );
      setPropertyRooms(sorted);
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (visible) {
      setSelectedIssueDetail(null);
      setHistoryFilter('ALL');
      setViewMode(initialViewMode || (initialSelectedIssueId ? 'HISTORY' : 'FORM'));
      if (initialPropertyId) {
        setSelectedPropertyId(initialPropertyId);
      }
      void loadIssues(initialSelectedIssueId);
      const targetProp = initialPropertyId || selectedPropertyId;
      if (targetProp) {
        void loadPropertyRooms(targetProp);
      }
    }
  }, [visible, initialSelectedIssueId, initialViewMode, initialPropertyId]);

  useEffect(() => {
    if (visible && selectedPropertyId) {
      void loadPropertyRooms(selectedPropertyId);
    }
  }, [selectedPropertyId]);

  const dynamicLocationOptions = useMemo(() => {
    const commonAreas = ['Common Area', 'Corridor', 'Kitchen', 'Washroom', 'Terrace', 'Main Gate / Parking'];
    const baseRooms = propertyRooms.length > 0 ? propertyRooms : LOCATION_OPTIONS.filter((l) => l.startsWith('Room '));
    const q = customLocation.trim().toLowerCase();
    const all = [...baseRooms, ...commonAreas];
    if (!q) return all;
    return all.filter((opt) => opt.toLowerCase().includes(q));
  }, [propertyRooms, customLocation]);

  const matchesSelectedProperty = (iss: MaintenanceIssue, propId: string): boolean => {
    if (!propId) return true;
    if (iss.propertyId === propId) return true;
    if ((propId === 'prop-pg-1' && iss.propertyId === 'staynest-pg-01') || (propId === 'staynest-pg-01' && iss.propertyId === 'prop-pg-1')) {
      return true;
    }
    if (!iss.propertyId && properties[0]?.id === propId) {
      return true;
    }
    if (iss.propertyName) {
      const targetProp = properties.find((p) => p.id === propId);
      if (targetProp?.name && iss.propertyName.trim().toLowerCase() === targetProp.name.trim().toLowerCase()) {
        return true;
      }
    }
    return false;
  };

  const propertyScopedIssues = useMemo(() => {
    return issuesList.filter((iss) => matchesSelectedProperty(iss, selectedPropertyId));
  }, [issuesList, selectedPropertyId, properties]);

  const filteredIssues = useMemo(() => {
    if (historyFilter === 'OPEN') return propertyScopedIssues.filter((i) => i.status !== 'RESOLVED');
    if (historyFilter === 'RESOLVED') return propertyScopedIssues.filter((i) => i.status === 'RESOLVED');
    return propertyScopedIssues;
  }, [propertyScopedIssues, historyFilter]);

  const loadIssues = async (targetDetailId?: string | null) => {
    try {
      let merged: MaintenanceIssue[] = [];
      try {
        const remote = await apiClient<any[]>('/owner/issues');
        if (Array.isArray(remote)) {
          merged = remote.map((r) => {
            let parsedPhotos: string[] | undefined;
            if (r.photosJson) {
              try {
                const arr = JSON.parse(String(r.photosJson));
                if (Array.isArray(arr)) parsedPhotos = arr;
              } catch {}
            }
            return {
              id: String(r.id),
              propertyId: String(r.propertyId || ''),
              propertyName: String(r.propertyName || 'StayNests PG'),
              roomNumber: r.roomNumber ? String(r.roomNumber) : 'Common Area',
              issueCategory: (r.issueCategory || 'ELECTRICAL') as IssueCategory,
              selectedOption: String(r.selectedOption || 'Issue'),
              description: r.description ? String(r.description) : undefined,
              photos: parsedPhotos,
              handledBy: r.handledBy ? String(r.handledBy) : undefined,
              priority: (r.priority || 'MEDIUM') as 'LOW' | 'MEDIUM' | 'HIGH',
              status: (r.status || 'OPEN') as 'OPEN' | 'IN_PROGRESS' | 'RESOLVED',
              reportedDate: String(r.reportedDate || new Date().toISOString()),
              resolvedDate: r.resolvedDate ? String(r.resolvedDate) : undefined,
            };
          });
        }
      } catch {}

      const stored = await safeStorage.getItem('@staynest_maintenance_issues');
      if (stored) {
        const parsed: MaintenanceIssue[] = JSON.parse(stored);
        const mockIds = new Set(['ISS-101', 'ISS-102', 'ISS-103']);
        const seen = new Set(merged.map((m) => m.id));
        const localOnly = Array.isArray(parsed)
          ? parsed.filter((iss) => iss?.id && !mockIds.has(iss.id) && !seen.has(iss.id))
          : [];
        merged = [...merged, ...localOnly];
      }
      merged.sort((a, b) => new Date(b.reportedDate || 0).getTime() - new Date(a.reportedDate || 0).getTime());
      await safeStorage.setItem('@staynest_maintenance_issues', JSON.stringify(merged));
      setIssuesList(merged);
      if (targetDetailId) {
        const found = merged.find((m) => m.id === targetDetailId);
        if (found) setSelectedIssueDetail(found);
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
      const propName = selectedProp?.name || 'StayNests PG';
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
      await apiClient('/owner/issues', {
        method: 'POST',
        body: JSON.stringify({
          id: newIssue.id,
          propertyId: newIssue.propertyId,
          propertyName: newIssue.propertyName,
          roomNumber: newIssue.roomNumber,
          issueCategory: newIssue.issueCategory,
          selectedOption: newIssue.selectedOption,
          description: newIssue.description,
          photosJson: photos.length > 0 ? JSON.stringify(photos) : null,
          handledBy: newIssue.handledBy,
          priority: newIssue.priority,
        }),
      }).catch(() => {});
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
    await apiClient(`/owner/issues/${issueId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status: newStatus }),
    }).catch(() => {});
    if (selectedIssueDetail?.id === issueId) {
      setSelectedIssueDetail((prev) => (prev ? { ...prev, status: newStatus } : prev));
    }
    onIssueLogged?.();
  };

  const currentPropObj = properties.find((p) => p.id === selectedPropertyId) || properties[0];
  const isFormValid = selectedOption.trim().length > 0;

  return (
    <Modal visible={visible} animationType="slide" transparent={false} statusBarTranslucent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.safeRoot}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
        >
          {/* Top Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => {
                Keyboard.dismiss();
                if (viewMode === 'HISTORY' && !initialViewMode) {
                  setViewMode('FORM');
                } else {
                  onClose();
                }
              }}
              style={styles.backCircle}
              activeOpacity={0.75}
            >
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M15 18l-6-6 6-6" stroke="#111827" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </TouchableOpacity>
            <View style={{ alignItems: 'center', flex: 1, paddingHorizontal: 6 }}>
              <Text style={styles.headerTitle}>{viewMode === 'FORM' ? 'Log issue' : 'Maintenance Issues'}</Text>
              {viewMode === 'HISTORY' && (
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#6B7280', marginTop: 1 }} numberOfLines={1}>
                  {currentPropObj?.name ? `${currentPropObj.name} • ` : ''}
                  {propertyScopedIssues.filter((i) => i.status !== 'RESOLVED').length} Open • {propertyScopedIssues.length} Total
                </Text>
              )}
            </View>
            <TouchableOpacity
              onPress={() => {
                Keyboard.dismiss();
                setViewMode((m) => (m === 'FORM' ? 'HISTORY' : 'FORM'));
              }}
              style={styles.historyPill}
              activeOpacity={0.8}
            >
              <Text style={styles.historyPillText}>
                {viewMode === 'FORM' ? `Issues (${propertyScopedIssues.length})` : '+ Log New'}
              </Text>
            </TouchableOpacity>
          </View>

          {viewMode === 'FORM' ? (
            <View style={{ flex: 1 }}>
              <ScrollView
                ref={formScrollRef}
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 16, paddingBottom: 140 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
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

              {/* Docked Bottom CTA above Android navigation buttons & keyboard */}
              <View style={styles.stickyFooter}>
                <TouchableOpacity
                  style={[
                    styles.submitPillBtn,
                    !isFormValid && styles.submitPillDisabled,
                  ]}
                  onPress={() => {
                    Keyboard.dismiss();
                    void handleLogIssue();
                  }}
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
              contentContainerStyle={{ padding: 16, paddingBottom: 48 }}
              showsVerticalScrollIndicator={false}
            >
              {/* Direct Property Switcher Inside Issue History */}
              <View style={{ marginBottom: 12 }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: '#6B7280', marginBottom: 6, textTransform: 'uppercase' }}>
                  Property
                </Text>
                <TouchableOpacity
                  style={styles.selectBox}
                  onPress={() => setShowPropertySheet(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.selectText} numberOfLines={1}>
                    🏢 {currentPropObj?.name || 'Select Property'}
                  </Text>
                  <Text style={styles.chevronDown}>⌄</Text>
                </TouchableOpacity>
              </View>

              {/* Filter Tabs with Property-Wise Exact Counts */}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                {([
                  { key: 'ALL', label: `All (${propertyScopedIssues.length})` },
                  { key: 'OPEN', label: `Open (${propertyScopedIssues.filter((i) => i.status !== 'RESOLVED').length})` },
                  { key: 'RESOLVED', label: `Resolved (${propertyScopedIssues.filter((i) => i.status === 'RESOLVED').length})` },
                ] as const).map((tab) => {
                  const active = historyFilter === tab.key;
                  return (
                    <TouchableOpacity
                      key={tab.key}
                      onPress={() => setHistoryFilter(tab.key)}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 8,
                        borderRadius: 99,
                        backgroundColor: active ? '#0F172A' : '#FFFFFF',
                        borderWidth: 1,
                        borderColor: active ? '#0F172A' : '#E5E7EB',
                      }}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '800', color: active ? '#FFFFFF' : '#475569' }}>
                        {tab.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {filteredIssues.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: '#FFF7ED', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                    <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                      <Path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76Z" stroke="#EA580C" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  </View>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: '#111827' }}>No issues for this property</Text>
                  <Text style={{ fontSize: 13, color: '#6B7280', marginTop: 4, textAlign: 'center' }}>
                    Tap &quot;+ Log New&quot; above to log an issue for {currentPropObj?.name || 'this property'}, or switch property above.
                  </Text>
                </View>
              ) : (
                filteredIssues.map((iss) => {
                  const sec = ISSUE_SECTIONS.find((s) => s.key === iss.issueCategory) || ISSUE_SECTIONS[0];
                  const isResolved = iss.status === 'RESOLVED';
                  return (
                    <TouchableOpacity
                      key={iss.id}
                      style={styles.issueCard}
                      onPress={() => setSelectedIssueDetail(iss)}
                      activeOpacity={0.85}
                    >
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
                        {!isResolved ? (
                          <TouchableOpacity
                            style={styles.resolveBtn}
                            onPress={() => handleStatusChange(iss.id, 'RESOLVED')}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803D' }}>✓ Mark Resolved</Text>
                          </TouchableOpacity>
                        ) : (
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#FF6B00' }}>View Details ›</Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          )}
        </KeyboardAvoidingView>

        {/* ─── ISSUE DETAIL VIEW (FULL PHOTOS & DETAILS) ─── */}
        <Modal
          visible={!!selectedIssueDetail}
          transparent
          animationType="slide"
          onRequestClose={() => setSelectedIssueDetail(null)}
        >
          <View style={styles.sheetBackdrop}>
            <View style={[styles.sheetCard, { maxHeight: '90%' }]}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} numberOfLines={1}>
                  {selectedIssueDetail?.selectedOption || 'Issue Details'}
                </Text>
                <TouchableOpacity onPress={() => setSelectedIssueDetail(null)}>
                  <Text style={{ fontSize: 18, color: '#6B7280', fontWeight: '700' }}>✕</Text>
                </TouchableOpacity>
              </View>
              {selectedIssueDetail && (
                <ScrollView showsVerticalScrollIndicator={false}>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                    <View style={[styles.statusBadge, { backgroundColor: '#FFF4ED' }]}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: '#EA580C' }}>
                        {selectedIssueDetail.issueCategory}
                      </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: selectedIssueDetail.priority === 'HIGH' ? '#FEE2E2' : '#F3F4F6' }]}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: selectedIssueDetail.priority === 'HIGH' ? '#DC2626' : '#374151' }}>
                        Priority: {selectedIssueDetail.priority}
                      </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: selectedIssueDetail.status === 'RESOLVED' ? '#DCFCE7' : '#FEF3C7' }]}>
                      <Text style={{ fontSize: 11, fontWeight: '800', color: selectedIssueDetail.status === 'RESOLVED' ? '#15803D' : '#92400E' }}>
                        {selectedIssueDetail.status}
                      </Text>
                    </View>
                  </View>

                  <View style={{ backgroundColor: '#F8F9FA', borderRadius: 12, padding: 12, gap: 6, marginBottom: 14 }}>
                    <Text style={{ fontSize: 12, color: '#4B5563' }}>
                      <Text style={{ fontWeight: '800', color: '#111827' }}>Property: </Text>
                      {selectedIssueDetail.propertyName}
                    </Text>
                    <Text style={{ fontSize: 12, color: '#4B5563' }}>
                      <Text style={{ fontWeight: '800', color: '#111827' }}>Location (Where): </Text>
                      {selectedIssueDetail.roomNumber || 'Common Area'}
                    </Text>
                    <Text style={{ fontSize: 12, color: '#4B5563' }}>
                      <Text style={{ fontWeight: '800', color: '#111827' }}>Handled by: </Text>
                      {selectedIssueDetail.handledBy || 'Unassigned'}
                    </Text>
                    <Text style={{ fontSize: 12, color: '#4B5563' }}>
                      <Text style={{ fontWeight: '800', color: '#111827' }}>Reported: </Text>
                      {new Date(selectedIssueDetail.reportedDate).toLocaleString('en-IN')}
                    </Text>
                  </View>

                  <Text style={styles.label}>Description</Text>
                  <Text style={{ fontSize: 14, color: '#111827', backgroundColor: '#F8F9FA', padding: 12, borderRadius: 12, marginBottom: 14 }}>
                    {selectedIssueDetail.description || 'No additional description provided.'}
                  </Text>

                  <Text style={styles.label}>Attached Photos</Text>
                  {selectedIssueDetail.photos && selectedIssueDetail.photos.length > 0 ? (
                    <View style={{ gap: 10, marginBottom: 16 }}>
                      {selectedIssueDetail.photos.map((uri, idx) => (
                        <Image
                          key={`detail-photo-${idx}`}
                          source={{ uri }}
                          style={{ width: '100%', height: 220, borderRadius: 14, borderWidth: 1, borderColor: '#E5E7EB', backgroundColor: '#F8F9FA' }}
                          resizeMode="cover"
                        />
                      ))}
                    </View>
                  ) : (
                    <Text style={{ fontSize: 13, color: '#9CA3AF', marginBottom: 16 }}>No photos attached to this issue.</Text>
                  )}

                  {selectedIssueDetail.status !== 'RESOLVED' && (
                    <TouchableOpacity
                      style={[styles.submitPillBtn, { backgroundColor: '#16A34A', marginTop: 4 }]}
                      onPress={() => handleStatusChange(selectedIssueDetail.id, 'RESOLVED')}
                    >
                      <Text style={styles.submitPillText}>✓  Mark Issue Resolved</Text>
                    </TouchableOpacity>
                  )}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>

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

        {/* ─── BOTTOM SHEET: WHERE / LOCATION (DYNAMIC PROPERTY ROOMS) ─── */}
        <Modal
          visible={showWhereSheet}
          transparent
          animationType="slide"
          statusBarTranslucent={false}
          onRequestClose={() => setShowWhereSheet(false)}
        >
          <KeyboardAvoidingView style={styles.sheetBackdrop} behavior="padding">
            <View style={[styles.sheetCard, { maxHeight: '82%' }]}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <View>
                  <Text style={styles.sheetTitle}>Select room / location</Text>
                  <Text style={{ fontSize: 11, color: '#6B7280', fontWeight: '600', marginTop: 2 }}>
                    {loadingRooms
                      ? 'Loading property rooms...'
                      : `${propertyRooms.length} room${propertyRooms.length === 1 ? '' : 's'} loaded for ${currentPropObj?.name || 'property'}`}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    Keyboard.dismiss();
                    setShowWhereSheet(false);
                  }}
                >
                  <Text style={{ fontSize: 18, color: '#6B7280', fontWeight: '700' }}>✕</Text>
                </TouchableOpacity>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 12 }}>
                <TextInput
                  style={[styles.textArea, { flex: 1, minHeight: 44, paddingVertical: 10 }]}
                  value={customLocation}
                  onChangeText={setCustomLocation}
                  placeholder="Search or type Room / Flat (e.g. 204)"
                  placeholderTextColor="#9CA3AF"
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    Keyboard.dismiss();
                    if (customLocation.trim()) {
                      setLocationWhere(customLocation.trim());
                    }
                    setShowWhereSheet(false);
                  }}
                />
                {customLocation.trim().length > 0 && (
                  <TouchableOpacity
                    style={{ backgroundColor: '#FF6B00', paddingHorizontal: 14, paddingVertical: 11, borderRadius: 12 }}
                    onPress={() => {
                      Keyboard.dismiss();
                      setLocationWhere(customLocation.trim());
                      setShowWhereSheet(false);
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>Use</Text>
                  </TouchableOpacity>
                )}
              </View>
              <ScrollView
                style={{ maxHeight: 300 }}
                showsVerticalScrollIndicator={true}
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.chipWrap}>
                  {dynamicLocationOptions.map((loc) => (
                    <TouchableOpacity
                      key={loc}
                      style={[styles.issueChip, locationWhere === loc && styles.issueChipActive]}
                      onPress={() => {
                        Keyboard.dismiss();
                        setLocationWhere(loc);
                        setCustomLocation('');
                        setShowWhereSheet(false);
                      }}
                    >
                      <Text style={[styles.issueChipText, locationWhere === loc && styles.issueChipTextActive]}>{loc}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>
            </View>
          </KeyboardAvoidingView>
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
  safeRoot: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    paddingTop: Platform.OS === 'android' ? Math.max((RNStatusBar.currentHeight || 0) + 6, 18) : 0,
    paddingBottom: Platform.OS === 'android' ? 18 : 0,
  },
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
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'android' ? 16 : 12,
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
    paddingBottom: Platform.OS === 'android' ? 32 : 28,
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
