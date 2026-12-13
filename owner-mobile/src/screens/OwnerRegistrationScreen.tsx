import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  SafeAreaView,
  StatusBar as RNStatusBar,
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../api/client';
import { Property } from '../types';
import { safeStorage } from '../utils/safeStorage';
import { emitDataChanged } from '../utils/appEvents';
import { searchAddressPlaces, GeocodedLocation } from '../utils/locationHelper';
import {
  FloorUnitMatrixBuilder,
  MatrixFloor,
  getInitialMatrixFloors,
} from '../components/FloorUnitMatrixBuilder';
import { LocationPickerModal } from '../components/modals/LocationPickerModal';
import { BrandLoader } from '../components/BrandLoader';
import { PropertyCreationWizard } from '../components/PropertyCreationWizard';

interface OwnerRegistrationScreenProps {
  onComplete: (createdProperty?: Property | null) => void;
}

export const OwnerRegistrationScreen: React.FC<OwnerRegistrationScreenProps> = ({ onComplete }) => {
  const { user, updateProfile } = useAuth();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1: Owner Basic Details
  const [fullName, setFullName] = useState(
    user?.fullName && user.fullName !== 'PG Owner' ? user.fullName : ''
  );
  const [email, setEmail] = useState(
    user?.email && !user.email.startsWith('owner_') ? user.email : ''
  );

  // Step 2: Property Basic Details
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
  const [addressSuggestions, setAddressSuggestions] = useState<GeocodedLocation[]>([]);
  const addrTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // Input Focus State for Light Orange Highlighting (Requirement 5)
  const [focusedInput, setFocusedInput] = useState<string | null>(null);

  // Step 3: Floors, Rooms & Beds Matrix
  const [matrixFloors, setMatrixFloors] = useState<MatrixFloor[]>(() =>
    getInitialMatrixFloors('PG', 0, 0)
  );
  const [loading, setLoading] = useState(false);

  const cleanPhone = (user?.phone || '').replace(/[^0-9]/g, '').slice(-10) || '9876543210';

  const handleNextFromOwner = async () => {
    if (!fullName.trim()) {
      Alert.alert('Required', 'Please enter your Full Name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      Alert.alert('Required', 'Please enter a valid Email Address.');
      return;
    }
    setLoading(true);
    try {
      // Keep isProfileComplete as false so user remains inside the wizard on iPhone/Android
      await updateProfile(fullName.trim(), email.trim(), false);
      await safeStorage
        .setItem(
          '@staynest_owner_custom_profile',
          JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            phone: cleanPhone,
            location: 'India',
          })
        )
        .catch(() => {});
      setStep(2);
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save your profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleNextFromPropertyBasic = () => {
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
    setStep(3);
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

    setLoading(true);
    try {
      await safeStorage
        .setItem(
          '@staynest_owner_custom_profile',
          JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            phone: cleanPhone,
            location: `${cityName.trim()}, India`,
          })
        )
        .catch(() => {});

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
        await safeStorage
          .setItem('@staynest_custom_properties', JSON.stringify([createdProp]))
          .catch(() => {});
        await safeStorage.setItem('@staynest_active_property_id', createdProp.id).catch(() => {});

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
      await updateProfile(fullName.trim(), email.trim(), true).catch(() => {});
      onComplete(createdProp);
    } catch (err: any) {
      Alert.alert('Save Failed', err?.message || 'Could not save your property. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSkipOnboarding = async () => {
    setLoading(true);
    try {
      await updateProfile(fullName.trim(), email.trim(), true).catch(() => {});
    } finally {
      setLoading(false);
      onComplete(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
        style={styles.container}
      >
        {step >= 2 ? (
          <View style={styles.wizardFullContainer}>
            <View style={styles.wizardHeaderCompact}>
              <View style={styles.badgeRow}>
                <View style={styles.badgePill}>
                  <Text style={styles.badgeText}>WELCOME TO STAYNEST</Text>
                </View>
                <Text style={styles.stepBadge}>Step 2 of 2 • Property</Text>
              </View>
              <Text style={styles.title}>Add Your First Property</Text>
            </View>
            <View style={[styles.card, { flex: 1, paddingBottom: 8 }]}>
              <PropertyCreationWizard
                showSkipButton
                onSkip={handleSkipOnboarding}
                onCreated={async (createdProp) => {
                  await updateProfile(fullName.trim(), email.trim(), true).catch(() => {});
                  onComplete(createdProp);
                }}
              />
            </View>
          </View>
        ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={true}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.badgeRow}>
                <View style={styles.badgePill}>
                  <Text style={styles.badgeText}>WELCOME TO STAYNEST</Text>
                </View>
                <Text style={styles.stepBadge}>
                  Step 1 of 2 • Owner
                </Text>
              </View>
              <Text style={styles.title}>
                Complete Your Owner Profile
              </Text>
              <Text style={styles.subtitle}>
                Enter your basic details to set up your owner account.
              </Text>
            </View>

            {/* Step 1: Owner Basic Details */}
            <>
                <View style={styles.verifiedPhoneBox}>
                  <View>
                    <Text style={styles.verifiedPhoneLabel}>VERIFIED MOBILE NUMBER</Text>
                    <Text style={styles.verifiedPhoneValue}>+91 {user?.phone || ''}</Text>
                  </View>
                  <View style={styles.verifiedPill}>
                    <Text style={styles.verifiedPillText}>✓ Verified</Text>
                  </View>
                </View>

                <Text style={styles.sectionHeading}>1. Owner Basic Details</Text>

                <Text style={styles.label}>FULL NAME *</Text>
                <TextInput
                  style={[styles.input, focusedInput === 'fullName' && styles.inputFocused]}
                  value={fullName}
                  onChangeText={setFullName}
                  onFocus={() => setFocusedInput('fullName')}
                  onBlur={() => setFocusedInput(null)}
                  placeholder="Enter full name"
                  placeholderTextColor="#cbd5e1"
                  autoFocus
                />

                <Text style={styles.label}>EMAIL ADDRESS *</Text>
                <TextInput
                  style={[styles.input, focusedInput === 'email' && styles.inputFocused]}
                  value={email}
                  onChangeText={setEmail}
                  onFocus={() => setFocusedInput('email')}
                  onBlur={() => setFocusedInput(null)}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholder="Enter email address"
                  placeholderTextColor="#cbd5e1"
                />

                <TouchableOpacity
                  style={[styles.primaryButton, loading && styles.buttonDisabled]}
                  onPress={handleNextFromOwner}
                  disabled={loading}
                  activeOpacity={0.85}
                >
                  {loading ? (
                    <BrandLoader variant="inline" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.buttonText}>Next: Property Details →</Text>
                  )}
                </TouchableOpacity>
            </>
          </View>
        </ScrollView>
        )}
      </KeyboardAvoidingView>

      <BrandLoader
        variant="overlay"
        visible={loading && step === 3}
        message="Saving property details..."
      />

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
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAF7F4',
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 34) : 0,
    paddingBottom: Platform.OS === 'android' ? 28 : 10,
  },
  container: {
    flex: 1,
    backgroundColor: '#FAF7F4',
  },
  wizardFullContainer: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  wizardHeaderCompact: {
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  scrollContent: {
    flexGrow: 1,
    padding: 18,
    paddingBottom: 220,
  },
  quickNameWrap: {
    marginTop: -4,
    marginBottom: 12,
  },
  quickNameLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#94a3b8',
    marginBottom: 5,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  quickNameScroll: {
    flexDirection: 'row',
    gap: 6,
    paddingBottom: 2,
  },
  quickNameChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  quickNameChipActive: {
    backgroundColor: '#fff7ed',
    borderColor: '#fb923c',
  },
  quickNameChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  quickNameChipTextActive: {
    color: '#ea580c',
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.92)',
    shadowColor: '#1E293B',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
  },
  header: {
    marginBottom: 16,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  badgePill: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#ea580c',
    letterSpacing: 0.6,
  },
  stepBadge: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
  },
  title: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  verifiedPhoneBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 16,
  },
  verifiedPhoneLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  verifiedPhoneValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 2,
  },
  verifiedPill: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  verifiedPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#16a34a',
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 10,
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
    height: 48,
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 12,
    justifyContent: 'center',
  },
  inputFocused: {
    borderColor: '#fb923c',
    backgroundColor: '#fffdfb',
    borderWidth: 1.5,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
  equalLabelWrap: {
    minHeight: 22,
    justifyContent: 'flex-end',
  },
  dropdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
    marginBottom: 12,
  },
  dropdownHeaderActive: {
    borderColor: '#fb923c',
    backgroundColor: '#fffdfb',
  },
  dropdownHeaderText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  dropdownArrow: {
    fontSize: 12,
    color: '#64748b',
  },
  dropdownMenu: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#fed7aa',
    borderRadius: 12,
    paddingVertical: 4,
    marginBottom: 14,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
  },
  dropdownItem: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 0.5,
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
  chipRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: '#fff7ed',
    borderColor: '#ea580c',
    borderWidth: 1.5,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  chipTextActive: {
    color: '#ea580c',
    fontWeight: '800',
  },
  primaryButton: {
    backgroundColor: '#ea580c',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  skipButton: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
  },
});
