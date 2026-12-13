import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ScrollView,
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { apiClient } from '../api/client';
import { Property } from '../types';
import { safeStorage } from '../utils/safeStorage';
import { emitDataChanged } from '../utils/appEvents';
import { useAuth } from '../context/AuthContext';
import { searchAddressPlaces, GeocodedLocation } from '../utils/locationHelper';
import {
  FloorUnitMatrixBuilder,
  MatrixFloor,
  getInitialMatrixFloors,
} from './FloorUnitMatrixBuilder';
import { LocationPickerModal } from './modals/LocationPickerModal';

export interface PropertyCreationWizardProps {
  /** Optional header title when shown inside a modal */
  title?: string;
  showHeader?: boolean;
  showSkipButton?: boolean;
  onSkip?: () => void;
  onCancel?: () => void;
  onCreated: (createdProperty: Property) => void | Promise<void>;
}

export const PropertyCreationWizard: React.FC<PropertyCreationWizardProps> = ({
  title = 'Add Property',
  showHeader = false,
  showSkipButton = false,
  onSkip,
  onCancel,
  onCreated,
}) => {
  const { user } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  const [propertyName, setPropertyName] = useState('');
  const [propertyMode, setPropertyMode] = useState<'PG' | 'RENTAL_BUILDING'>('PG');
  const [genderPolicy, setGenderPolicy] = useState<'BOYS' | 'GIRLS' | 'CO_ED'>('CO_ED');
  const [foodPolicy, setFoodPolicy] = useState<'3_MEALS' | '2_MEALS' | 'BREAKFAST_ONLY' | 'NO_FOOD'>('3_MEALS');
  const [showFoodDropdown, setShowFoodDropdown] = useState(false);
  const [addressLine, setAddressLine] = useState('');
  const [cityName, setCityName] = useState('');
  const [pincode, setPincode] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [startingRent, setStartingRent] = useState('0');
  const [startingDeposit, setStartingDeposit] = useState('0');
  const [focusedInput, setFocusedInput] = useState<string | null>(null);
  const [addressSuggestions, setAddressSuggestions] = useState<GeocodedLocation[]>([]);
  const addrTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [matrixFloors, setMatrixFloors] = useState<MatrixFloor[]>(() =>
    getInitialMatrixFloors('PG', 0, 0)
  );
  const [submitting, setSubmitting] = useState(false);

  const handleAddressChange = (val: string) => {
    setAddressLine(val);
    if (addrTimerRef.current) clearTimeout(addrTimerRef.current);
    const trimmed = val.trim();
    if (trimmed.length < 3) {
      setAddressSuggestions([]);
      return;
    }
    addrTimerRef.current = setTimeout(async () => {
      try {
        const query = cityName.trim() ? `${trimmed}, ${cityName.trim()}` : trimmed;
        const results = await searchAddressPlaces(query);
        setAddressSuggestions(results.slice(0, 4));
      } catch {
        setAddressSuggestions([]);
      }
    }, 350);
  };

  const handleNextToMatrix = () => {
    if (!propertyName.trim() || propertyName.trim().length < 3) {
      Alert.alert('Required', 'Please enter a Property Name (at least 3 characters).');
      return;
    }
    if (!cityName.trim()) {
      Alert.alert('Required', 'Please enter your City.');
      return;
    }
    const parsedRent = Math.max(500, parseInt(startingRent.replace(/[^0-9]/g, ''), 10) || 8500);
    const parsedDeposit = Math.max(0, parseInt(startingDeposit.replace(/[^0-9]/g, ''), 10) || 0);
    setMatrixFloors(
      getInitialMatrixFloors(propertyMode === 'RENTAL_BUILDING' ? 'RENTAL' : 'PG', parsedRent, 0, parsedDeposit)
    );
    setStep(2);
  };

  const handleSubmitProperty = async () => {
    const parsedRent = Math.max(500, parseInt(startingRent.replace(/[^0-9]/g, ''), 10) || 8500);
    const parsedDeposit = Math.max(0, parseInt(startingDeposit.replace(/[^0-9]/g, ''), 10) || 0);
    const isRentalMode = propertyMode === 'RENTAL_BUILDING';

    const generatedFloors = matrixFloors.map((mFloor) => ({
      floorNumber: mFloor.floor_number,
      label: mFloor.label,
      rooms: mFloor.units.map((mUnit) => {
        const unitRent = Math.max(500, mUnit.monthly_rent || parsedRent);
        const unitDeposit = (mUnit.deposit && mUnit.deposit > 0) ? mUnit.deposit : (parsedDeposit > 0 ? parsedDeposit : unitRent);
        const unitCap = isRentalMode ? 1 : Math.max(1, mUnit.sharing_capacity || 2);
        const beds = Array.from({ length: unitCap }, (_, idx) => ({
          id: `bed-${mUnit.unit_number}-${idx + 1}-${Date.now()}`,
          bedLabel: isRentalMode ? 'Unit' : `Bed ${idx + 1}`,
          status: 'AVAILABLE' as const,
        }));
        return {
          id: `room-${mUnit.unit_number}-${Date.now()}`,
          roomNumber: mUnit.unit_number,
          floorNumber: mFloor.floor_number,
          sharingType: mUnit.unit_type || 'DOUBLE',
          rentRupees: unitRent,
          depositRupees: unitDeposit,
          ac: true,
          attachedBathroom: true,
          beds,
        };
      }),
    }));

    const backendFloorsPayload = generatedFloors.map((fl) => ({
      floorNumber: fl.floorNumber,
      rooms: fl.rooms.map((rm) => ({
        roomNumber: rm.roomNumber,
        sharingType: rm.sharingType,
        capacity: rm.beds.length,
        rentRupees: rm.rentRupees,
        depositRupees: rm.depositRupees,
        beds: rm.beds.map((b) => ({ bedLabel: b.bedLabel })),
      })),
    }));

    setSubmitting(true);
    try {
      const createdProp = await apiClient<Property>('/owner/properties', {
        method: 'POST',
        body: JSON.stringify({
          name: propertyName.trim(),
          propertyType: isRentalMode ? 'RENTAL_BUILDING' : 'PG',
          genderPolicy: isRentalMode ? 'CO_ED' : genderPolicy,
          cityId: '00000000-0000-0000-0000-000000000001',
          addressLine: addressLine.trim() || cityName.trim(),
          pincode: pincode.replace(/\D/g, '').slice(0, 6) || undefined,
          latitude: latitude ?? undefined,
          longitude: longitude ?? undefined,
          startingPricePaise: parsedRent * 100,
          foodIncluded: isRentalMode ? false : foodPolicy !== 'NO_FOOD',
          amenities: ['HIGH_SPEED_WIFI', 'POWER_BACKUP'],
          floors: backendFloorsPayload,
        }),
      });

      if (createdProp?.id) {
        const stampedProp: Property = {
          ...createdProp,
          ownerId: createdProp.ownerId || user?.id,
        };
        try {
          const existingRaw = await safeStorage.getItem('@staynest_custom_properties');
          const existing: Property[] = existingRaw ? JSON.parse(existingRaw) : [];
          const merged = [stampedProp, ...existing.filter((p) => p.id !== stampedProp.id)];
          await safeStorage.setItem('@staynest_custom_properties', JSON.stringify(merged));
          await safeStorage.setItem('@staynest_active_property_id', stampedProp.id);
        } catch {}

        if (createdProp.rooms && createdProp.rooms.length > 0) {
          const byFloor = new Map<number, any[]>();
          createdProp.rooms.forEach((r) => {
            const flNum = r.floorNumber || 1;
            if (!byFloor.has(flNum)) byFloor.set(flNum, []);
            byFloor.get(flNum)!.push({
              id: r.id,
              roomNumber: r.roomNumber,
              floorNumber: flNum,
              sharingType: r.sharingType || 'DOUBLE',
              rentRupees: r.rentMonthlyPaise ? Math.round(r.rentMonthlyPaise / 100) : parsedRent,
              depositRupees: r.depositPaise ? Math.round(r.depositPaise / 100) : (parsedDeposit > 0 ? parsedDeposit : parsedRent),
              ac: true,
              attachedBathroom: true,
              beds: (r.beds || []).map((b) => ({
                id: b.id,
                bedLabel: b.bedLabel,
                status: b.status || 'AVAILABLE',
              })),
            });
          });
          const realFloors = Array.from(byFloor.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([floorNumber, rooms]) => ({ floorNumber, rooms }));
          await safeStorage
            .setItem(`@staynest_floors_${createdProp.id}`, JSON.stringify(realFloors))
            .catch(() => {});
        } else {
          await safeStorage
            .setItem(`@staynest_floors_${createdProp.id}`, JSON.stringify(generatedFloors))
            .catch(() => {});
        }
      }

      emitDataChanged();
      await onCreated(createdProp);
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not create property.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      {showHeader && (
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={onCancel} style={styles.backBtn} activeOpacity={0.8}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a' }}>←</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.modalTitle}>{title}</Text>
            <Text style={styles.modalSub}>
              {step === 1 ? 'Step 1 of 2 • Property Details & Location' : 'Step 2 of 2 • Floors, Rooms & Rent Matrix'}
            </Text>
          </View>
        </View>
      )}

      {step === 2 ? (
        <FloorUnitMatrixBuilder
          propertyMode={propertyMode === 'RENTAL_BUILDING' ? 'RENTAL' : 'PG'}
          floors={matrixFloors}
          defaultMaintenance={0}
          defaultDeposit={Math.max(0, parseInt(startingDeposit.replace(/[^0-9]/g, ''), 10) || 0)}
          onChangeFloors={setMatrixFloors}
          onBackStep={() => setStep(1)}
          onSubmit={handleSubmitProperty}
          submitting={submitting}
        />
      ) : (
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={true}
          nestedScrollEnabled
          contentContainerStyle={{ paddingBottom: 220 }}
        >
          <Text style={styles.sectionHeading}>Property Details</Text>

          <Text style={styles.label}>PROPERTY TYPE</Text>
          <View style={styles.chipRow}>
            {[
              { id: 'PG', label: 'PG / Hostel' },
              { id: 'RENTAL_BUILDING', label: 'Rental Building' },
            ].map((opt) => {
              const active = propertyMode === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.chip, active && styles.chipActive]}
                  onPress={() => setPropertyMode(opt.id as 'PG' | 'RENTAL_BUILDING')}
                  activeOpacity={0.8}
                >
                  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M4 21V6.5C4 5.4 4.9 4.5 6 4.5H13C14.1 4.5 15 5.4 15 6.5V21"
                      stroke={active ? '#ea580c' : '#64748b'}
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                    <Path
                      d="M15 11H18.5C19.6 11 20.5 11.9 20.5 13V21M2.5 21H21.5"
                      stroke={active ? '#ea580c' : '#64748b'}
                      strokeWidth={2}
                      strokeLinecap="round"
                    />
                  </Svg>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>PROPERTY NAME *</Text>
          <TextInput
            style={[styles.input, focusedInput === 'propertyName' && styles.inputFocused]}
            value={propertyName}
            onChangeText={setPropertyName}
            onFocus={() => setFocusedInput('propertyName')}
            onBlur={() => setFocusedInput(null)}
            placeholder={
              propertyMode === 'PG'
                ? 'e.g. Sri Venkateswara Luxury PG'
                : 'e.g. Sri Lakshmi Residency'
            }
            placeholderTextColor="#cbd5e1"
          />

          <View style={styles.quickNameWrap}>
            <Text style={styles.quickNameLabel}>Quick Suggestions:</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickNameScroll}>
              {(propertyMode === 'PG'
                ? ['Sri Venkateswara PG', 'Sri Balaji PG', 'Sri Sai Luxury PG', 'StayNests Elite PG', 'Co-Living Hub']
                : ['Sri Lakshmi Residency', 'Balaji Towers', 'Sai Nilayam', 'Green View Enclave', 'Surya Apartments']
              ).map((sug) => (
                <TouchableOpacity
                  key={sug}
                  style={[styles.quickNameChip, propertyName === sug && styles.quickNameChipActive]}
                  onPress={() => setPropertyName(sug)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.quickNameChipText, propertyName === sug && styles.quickNameChipTextActive]}>
                    {sug}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {propertyMode === 'PG' && (
            <>
              <Text style={styles.label}>PG GENDER POLICY</Text>
              <View style={styles.chipRow}>
                {[
                  { id: 'BOYS', label: 'Boys Only' },
                  { id: 'GIRLS', label: 'Girls Only' },
                  { id: 'CO_ED', label: 'Co-Ed' },
                ].map((opt) => {
                  const active = genderPolicy === opt.id;
                  return (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => setGenderPolicy(opt.id as 'BOYS' | 'GIRLS' | 'CO_ED')}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.label}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>FOOD & MESS FACILITY</Text>
              <TouchableOpacity
                style={[styles.input, styles.dropdownTrigger, showFoodDropdown && styles.inputFocused]}
                onPress={() => setShowFoodDropdown(!showFoodDropdown)}
                activeOpacity={0.8}
              >
                <Text style={styles.dropdownTriggerText}>
                  {foodPolicy === '3_MEALS'
                    ? '3 Meals Included (Breakfast, Lunch, Dinner)'
                    : foodPolicy === '2_MEALS'
                    ? '2 Meals Included (Breakfast & Dinner)'
                    : foodPolicy === 'BREAKFAST_ONLY'
                    ? 'Breakfast Only Included'
                    : 'No Food / Room Only'}
                </Text>
                <Text style={styles.dropdownChevron}>{showFoodDropdown ? '▲' : '▼'}</Text>
              </TouchableOpacity>

              {showFoodDropdown && (
                <View style={styles.dropdownMenu}>
                  {[
                    { id: '3_MEALS', label: '3 Meals Included (Breakfast, Lunch, Dinner)' },
                    { id: '2_MEALS', label: '2 Meals Included (Breakfast & Dinner)' },
                    { id: 'BREAKFAST_ONLY', label: 'Breakfast Only Included' },
                    { id: 'NO_FOOD', label: 'No Food / Room Only' },
                  ].map((opt) => (
                    <TouchableOpacity
                      key={opt.id}
                      style={[styles.dropdownItem, foodPolicy === opt.id && styles.dropdownItemActive]}
                      onPress={() => {
                        setFoodPolicy(opt.id as any);
                        setShowFoodDropdown(false);
                      }}
                    >
                      <Text style={[styles.dropdownItemText, foodPolicy === opt.id && styles.dropdownItemTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          )}

          <TouchableOpacity
            style={styles.locationCard}
            onPress={() => setShowLocationPicker(true)}
            activeOpacity={0.85}
          >
            <View style={styles.locationIconBox}>
              <Svg width={19} height={19} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M12 21C15.5 17.4 19 14.1764 19 10.2C19 6.22355 15.866 3 12 3C8.13401 3 5 6.22355 5 10.2C5 14.1764 8.5 17.4 12 21Z"
                  stroke="#ea580c"
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
                <Circle cx={12} cy={10} r={2.5} stroke="#ea580c" strokeWidth={2} />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '800', color: '#0f172a' }}>
                Pick Location on Map / GPS
              </Text>
              <Text style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                {latitude && longitude
                  ? `Pinned (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`
                  : 'Auto-fill full street address, city & pincode'}
              </Text>
            </View>
            <View style={styles.locationOpenPill}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#ea580c' }}>Open Map</Text>
            </View>
          </TouchableOpacity>

          <Text style={styles.label}>ADDRESS / AREA</Text>
          <TextInput
            style={[styles.input, focusedInput === 'addressLine' && styles.inputFocused]}
            value={addressLine}
            onChangeText={handleAddressChange}
            onFocus={() => setFocusedInput('addressLine')}
            onBlur={() => setFocusedInput(null)}
            placeholder="e.g. Opp. PVP Square, MG Road"
            placeholderTextColor="#cbd5e1"
          />
          {addressSuggestions.length > 0 && (
            <View style={styles.suggestionsBox}>
              {addressSuggestions.map((item, idx) => (
                <TouchableOpacity
                  key={`${item.latitude}-${item.longitude}-${idx}`}
                  style={[
                    styles.suggestionItem,
                    idx < addressSuggestions.length - 1 && { borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
                  ]}
                  onPress={() => {
                    setAddressLine(item.addressLine || item.locality || item.displayName || '');
                    if (item.cityName) setCityName(item.cityName);
                    if (item.pincode) setPincode(item.pincode);
                    setLatitude(item.latitude);
                    setLongitude(item.longitude);
                    setAddressSuggestions([]);
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#0f172a' }} numberOfLines={1}>
                    {item.addressLine || item.locality || item.cityName}
                  </Text>
                  <Text style={{ fontSize: 11, color: '#64748b', marginTop: 1 }} numberOfLines={1}>
                    {item.displayName || [item.cityName, item.stateName, item.pincode].filter(Boolean).join(', ')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>CITY *</Text>
              <TextInput
                style={[styles.input, focusedInput === 'cityName' && styles.inputFocused]}
                value={cityName}
                onChangeText={setCityName}
                onFocus={() => setFocusedInput('cityName')}
                onBlur={() => setFocusedInput(null)}
                placeholder="e.g. Hyderabad"
                placeholderTextColor="#cbd5e1"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>PINCODE</Text>
              <TextInput
                style={[styles.input, focusedInput === 'pincode' && styles.inputFocused]}
                value={pincode}
                onChangeText={(v) => setPincode(v.replace(/\D/g, '').slice(0, 6))}
                onFocus={() => setFocusedInput('pincode')}
                onBlur={() => setFocusedInput(null)}
                keyboardType="numeric"
                maxLength={6}
                placeholder="500081"
                placeholderTextColor="#cbd5e1"
              />
            </View>
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>
                {propertyMode === 'PG' ? 'RENT / BED (₹) *' : 'UNIT RENT (₹) *'}
              </Text>
              <TextInput
                style={[styles.input, focusedInput === 'rent' && styles.inputFocused]}
                value={startingRent}
                onChangeText={setStartingRent}
                onFocus={() => setFocusedInput('rent')}
                onBlur={() => setFocusedInput(null)}
                keyboardType="numeric"
                placeholder="8500"
                placeholderTextColor="#cbd5e1"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>SECURITY DEPOSIT (₹) *</Text>
              <TextInput
                style={[styles.input, focusedInput === 'deposit' && styles.inputFocused]}
                value={startingDeposit}
                onChangeText={setStartingDeposit}
                onFocus={() => setFocusedInput('deposit')}
                onBlur={() => setFocusedInput(null)}
                keyboardType="numeric"
                placeholder="8500"
                placeholderTextColor="#cbd5e1"
              />
            </View>
          </View>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={handleNextToMatrix}
            activeOpacity={0.85}
          >
            <Text style={styles.buttonText}>Next: Floors & Rooms →</Text>
          </TouchableOpacity>

          {showSkipButton && onSkip ? (
            <TouchableOpacity style={styles.skipButton} onPress={onSkip}>
              <Text style={styles.skipText}>Skip & Add Property Later</Text>
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      )}

      <LocationPickerModal
        visible={showLocationPicker}
        initialLat={latitude}
        initialLng={longitude}
        initialAddress={addressLine}
        initialCity={cityName}
        onClose={() => setShowLocationPicker(false)}
        onConfirm={(loc) => {
          setLatitude(loc.latitude);
          setLongitude(loc.longitude);
          if (loc.addressLine) setAddressLine(loc.addressLine);
          if (loc.cityName) setCityName(loc.cityName);
          if (loc.pincode) setPincode(loc.pincode);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  modalSub: {
    fontSize: 11.5,
    color: '#64748b',
    fontWeight: '600',
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 12,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.4,
    marginBottom: 5,
  },
  input: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 12,
    justifyContent: 'center',
  },
  inputFocused: {
    borderColor: '#fb923c',
    backgroundColor: '#fffdfb',
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  chip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
  },
  chipActive: {
    borderColor: '#ea580c',
    backgroundColor: '#fff7ed',
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#475569',
  },
  chipTextActive: {
    color: '#ea580c',
    fontWeight: '800',
  },
  quickNameWrap: {
    marginTop: -4,
    marginBottom: 12,
  },
  quickNameLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#94a3b8',
    marginBottom: 6,
  },
  quickNameScroll: {
    gap: 6,
    paddingRight: 10,
  },
  quickNameChip: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 99,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  quickNameChipActive: {
    backgroundColor: '#fff7ed',
    borderColor: '#fdba74',
  },
  quickNameChipText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748b',
  },
  quickNameChipTextActive: {
    color: '#ea580c',
    fontWeight: '700',
  },
  dropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dropdownTriggerText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0f172a',
    flex: 1,
  },
  dropdownChevron: {
    fontSize: 10,
    color: '#64748b',
    marginLeft: 8,
  },
  dropdownMenu: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    marginTop: -6,
    marginBottom: 12,
    overflow: 'hidden',
  },
  dropdownItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  dropdownItemActive: {
    backgroundColor: '#fff7ed',
  },
  dropdownItemText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  dropdownItemTextActive: {
    color: '#ea580c',
    fontWeight: '800',
  },
  locationCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 14,
  },
  locationIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationOpenPill: {
    backgroundColor: '#fff7ed',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 99,
    borderWidth: 1,
    borderColor: '#fdba74',
  },
  suggestionsBox: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#fed7aa',
    marginTop: -6,
    marginBottom: 12,
    overflow: 'hidden',
  },
  suggestionItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  primaryButton: {
    backgroundColor: '#ea580c',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '800',
  },
  skipButton: {
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
  },
});
