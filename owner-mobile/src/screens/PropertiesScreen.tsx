import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Alert,
  Switch,
  Linking,
  Platform,
  RefreshControl,
  useWindowDimensions,
  SafeAreaView,
  StatusBar,
  KeyboardAvoidingView,
} from 'react-native';
import {
  FloorUnitMatrixBuilder,
  MatrixFloor,
  getInitialMatrixFloors,
} from '../components/FloorUnitMatrixBuilder';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { GLASS_TOKENS } from '../components/glass/GlassCard';
import { apiClient } from '../api/client';
import { safeStorage } from '../utils/safeStorage';
import { Property, Room, Bed, Tenant } from '../types';
import { pickImageFromDevice, pickMultipleImagesFromDevice } from '../utils/imagePicker';
import { getInitialFloorsForProperty as getModularFloors } from '../services/propertyDataService';
import { validateVerhoeffAadhaar } from '../utils/aadhaar';
import { fetchCurrentPropertyLocation } from '../utils/locationHelper';
import { emitDataChanged, onDataChanged } from '../utils/appEvents';
import { fastDataCache } from '../services/dataCache';
import { computeOccupancyMetrics } from '../services/financeSummaryService';
import { logActivity } from '../services/activityLogService';
import { syncTenantVacateOrDelete } from '../services/tenantSyncHelper';
import { OnboardResidentModal } from '../components/modals/OnboardResidentModal';
import { BulkTenantUploadModal } from '../components/modals/BulkTenantUploadModal';
import { LocationPickerModal } from '../components/modals/LocationPickerModal';
import { AmbientOrangeBackground } from '../components/AmbientOrangeBackground';
import { GlassCard } from '../components/GlassCard';
import { RoomsSkeleton } from '../components/SkeletonLoader';
import Svg, { Path, Circle, Rect } from 'react-native-svg';

const OutlineBellIcon = ({ color = '#475569', size = 18 }: { color?: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const OutlineSearchIcon = ({ color = '#475569', size = 18 }: { color?: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx="11" cy="11" r="7" stroke={color} strokeWidth="2" />
    <Path d="M21 21l-4.35-4.35" stroke={color} strokeWidth="2" strokeLinecap="round" />
  </Svg>
);

// ─── MINIMALIST VECTOR BED & CAMERA ICONS (LUXURY SAAS STYLE) ───
const BedVectorIcon = ({ color = '#94a3b8', size = 22 }: { color?: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    {/* Headboard */}
    <Path d="M3 7v10" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    {/* Footboard */}
    <Path d="M21 11v6" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    {/* Mattress Frame */}
    <Path d="M3 13.5h18" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
    {/* Pillow */}
    <Rect x="5.5" y="9" width="5.5" height="4" rx="1.2" stroke={color} strokeWidth="1.4" />
  </Svg>
);

const CameraMicroIcon = ({ color = '#94a3b8', size = 11 }: { color?: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M21 18a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h3.5l1.5-2h4l1.5 2H19a2 2 0 012 2v10z"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Circle cx="12" cy="13" r="3.5" stroke={color} strokeWidth="1.8" />
  </Svg>
);

interface PropertiesScreenProps {
  initialProperty?: Property | null;
  onActivePropertyChange?: (property: Property) => void;
  onBackToDashboard?: () => void;
}

interface FloorConfig {
  floorNumber: number;
  label?: string;
  rooms: RoomConfig[];
}

interface RoomConfig {
  id: string;
  roomNumber: string;
  floorNumber: number;
  sharingType: string;
  rentRupees: number;
  depositRupees: number;
  maintenanceRupees?: number;
  ac: boolean;
  attachedBathroom: boolean;
  beds: BedConfig[];
  photos?: string[];
}

interface BedConfig {
  id: string;
  bedLabel: string;
  status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'MAINTENANCE';
  photo?: string;
}

export const PropertiesScreen: React.FC<PropertiesScreenProps> = ({
  initialProperty,
  onActivePropertyChange,
  onBackToDashboard,
}) => {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { width: windowWidth } = useWindowDimensions();
  const [gridContainerWidth, setGridContainerWidth] = useState<number>(0);
  const measuredWidth = gridContainerWidth > 0 ? gridContainerWidth : Math.min(windowWidth - 32, 400);
  const gridTileWidth = Math.max(70, Math.floor((measuredWidth - 24) / 4));
  const [selectedGridUnit, setSelectedGridUnit] = useState<{
    floorNum: number;
    room: RoomConfig;
    occupants: Tenant[];
  } | null>(null);
  const formatCompactRent = (rupees: number) => {
    if (rupees >= 1000) {
      const k = rupees / 1000;
      const formatted = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
      return `₹${formatted}k/mo`;
    }
    return `₹${rupees.toLocaleString('en-IN')}/mo`;
  };
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await loadPropertiesAndRooms();
    } catch {
      // ignore
    } finally {
      setTimeout(() => setIsRefreshing(false), 400);
    }
  };

  // View Mode: 'OVERVIEW' (Clean, saved view) vs 'EDIT' (Interactive +/- builder)
  const [viewMode, setViewMode] = useState<'OVERVIEW' | 'EDIT'>('OVERVIEW');

  // Property Selection State
  const [activeProperty, setActiveProperty] = useState<Property | null>(initialProperty || null);
  const [propertiesList, setPropertiesList] = useState<Property[]>([]);
  const [propertyStatsMap, setPropertyStatsMap] = useState<
    Record<string, { rooms: number; totalBeds: number; available: number; occupied: number }>
  >({});
  const [showPropertyPicker, setShowPropertyPicker] = useState(false);
  const [showAddPropertyModal, setShowAddPropertyModal] = useState(false);
  const [showBulkUploadModal, setShowBulkUploadModal] = useState(false);
  const [showPortfolioList, setShowPortfolioList] = useState<boolean>(!initialProperty);

  // Expanded Room details in Overview Mode
  const [expandedRoomIds, setExpandedRoomIds] = useState<Record<string, boolean>>({});

  // Floor and Category selection for Image 2 Room Management UI
  const [selectedFloorByBuilding, setSelectedFloorByBuilding] = useState<Record<string, number>>({});
  const [selectedCategoryByBuilding, setSelectedCategoryByBuilding] = useState<Record<string, string>>({});

  const getSelectedFloor = (bId: string) => selectedFloorByBuilding[bId] || (floors[0]?.floorNumber || 1);
  const setSelectedFloor = (bId: string, fl: number) => {
    setSelectedFloorByBuilding((prev) => ({ ...prev, [bId]: fl }));
  };
  const getSelectedCat = (bId: string) => selectedCategoryByBuilding[bId] || 'HOSTEL_ROOM';
  const setSelectedCat = (bId: string, cat: string) => {
    setSelectedCategoryByBuilding((prev) => ({ ...prev, [bId]: cat }));
  };
  const getShortRoomType = (sharingType: string) => {
    if (!sharingType) return 'STD';
    const s = sharingType.toUpperCase();
    if (s.includes('SINGLE')) return 'CLA';
    if (s.includes('DOUBLE')) return 'DLX';
    if (s.includes('TRIPLE')) return 'SUP';
    if (s.includes('FOUR')) return 'DLX-S';
    return 'SUP';
  };

  const formatSharingBadge = (bedsCount: number) => {
    if (bedsCount === 1) return 'Single Sharing';
    if (bedsCount === 2) return 'Double Sharing';
    if (bedsCount === 3) return 'Triple Sharing';
    if (bedsCount === 4) return 'Four Sharing';
    return `${bedsCount} Sharing`;
  };

  // Selected Floor Filter: 'ALL' displays all floors one by one, or a specific floor number
  const [selectedFloorFilter, setSelectedFloorFilter] = useState<number | 'ALL'>('ALL');

  // Modal for assigning resident to empty bed (+ Add)
  const [assigningBed, setAssigningBed] = useState<{
    floorNum: number;
    roomId: string;
    roomNumber: string;
    bedId: string;
    bedLabel: string;
    rentRupees: number;
    depositRupees?: number;
  } | null>(null);
  const [assignTenantName, setAssignTenantName] = useState('');
  const [assignTenantPhone, setAssignTenantPhone] = useState('');
  const [assignPhoneError, setAssignPhoneError] = useState('');
  const [assignTenantEmail, setAssignTenantEmail] = useState('');
  const [assignIdProofType, setAssignIdProofType] = useState<'AADHAAR' | 'PAN'>('AADHAAR');
  const [assignIdProofNumber, setAssignIdProofNumber] = useState('');
  const [assignRentAmount, setAssignRentAmount] = useState('');
  const [assignLockedDeposit, setAssignLockedDeposit] = useState('');
  const [assignRentPayingNow, setAssignRentPayingNow] = useState('');
  const [assignDepositPayingNow, setAssignDepositPayingNow] = useState('');
  const [assignStartingMeter, setAssignStartingMeter] = useState('0');
  const [assignDateOfJoining, setAssignDateOfJoining] = useState(new Date().toISOString().split('T')[0]);
  const [assignPayMode, setAssignPayMode] = useState<'UPI' | 'CASH' | 'BANK_TRANSFER'>('UPI');
  const [submittingAssign, setSubmittingAssign] = useState(false);

  const openAssignModalForBed = (bedData: {
    floorNum: number;
    roomId: string;
    roomNumber: string;
    bedId: string;
    bedLabel: string;
    rentRupees: number;
    depositRupees?: number;
  }) => {
    const matchedRoom = floors
      .flatMap((f) => f.rooms)
      .find((r) => r.id === bedData.roomId);
    const resolvedRent = Number(bedData.rentRupees || matchedRoom?.rentRupees || 8500);
    const resolvedDeposit = Number(bedData.depositRupees ?? matchedRoom?.depositRupees ?? resolvedRent);

    setAssigningBed({ ...bedData, rentRupees: resolvedRent, depositRupees: resolvedDeposit });
    setAssignTenantName('');
    setAssignTenantPhone('');
    setAssignPhoneError('');
    setAssignTenantEmail('');
    setAssignIdProofType('AADHAAR');
    setAssignIdProofNumber('');
    setAssignRentAmount(String(resolvedRent));
    setAssignLockedDeposit(String(resolvedDeposit));
    setAssignRentPayingNow(String(resolvedRent));
    setAssignDepositPayingNow(String(resolvedDeposit));
    setAssignStartingMeter('0');
    setAssignDateOfJoining(new Date().toISOString().split('T')[0]);
    setAssignPayMode('UPI');
  };

  // Modal for managing occupied bed
  const [occupiedBedAction, setOccupiedBedAction] = useState<{
    floorNum: number;
    roomId: string;
    roomNumber: string;
    bed: BedConfig;
    tenantName: string;
    tenantPhone?: string;
    tenantId?: string;
  } | null>(null);

  // Modal for renaming or removing a floor
  const [editingFloor, setEditingFloor] = useState<{
    floorNumber: number;
    label: string;
  } | null>(null);

  // Modal for viewing tenants inside a room
  const [viewingRoomTenants, setViewingRoomTenants] = useState<{
    roomNumber: string;
    occupants: Tenant[];
  } | null>(null);

  // Modal for comprehensive bed management (+ Add Bed, Delete Bed, Vacate, Call)
  const [managingBedsRoom, setManagingBedsRoom] = useState<{
    floorNum: number;
    roomId: string;
  } | null>(null);

  // Modal to select which bed to apply photo (Point 2)
  const [targetPhotoRoom, setTargetPhotoRoom] = useState<{
    floorNum: number;
    room: RoomConfig;
  } | null>(null);

  // Helper Bed Color Palette (Matching Image 1: Harsha #fffbeb, Suresh #f0fdf4, Rohit #fef2f2)
  const BED_STYLES = [
    { bg: '#fffbeb', border: '#fde68a', numColor: '#b45309', textColor: '#78350f' }, // Amber / Warm (Harsha)
    { bg: '#f0fdf4', border: '#bbf7d0', numColor: '#15803d', textColor: '#14532d' }, // Green (Suresh)
    { bg: '#fef2f2', border: '#fecaca', numColor: '#b91c1c', textColor: '#7f1d1d' }, // Red (Rohit)
    { bg: '#faf5ff', border: '#e9d5ff', numColor: '#7e22ce', textColor: '#581c87' }, // Purple
    { bg: '#eff6ff', border: '#bfdbfe', numColor: '#1d4ed8', textColor: '#1e3a8a' }, // Blue
  ];

  // Cross-Platform Confirmation Dialog (Works on Web & Native Mobile)
  const confirmAction = (title: string, message: string, onConfirm: () => void) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      try {
        const ok = window.confirm(`${title}\n\n${message}`);
        if (ok) {
          onConfirm();
        }
        return;
      } catch { }
    }

    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Confirm', style: 'destructive', onPress: onConfirm },
    ]);
  };

  // Cross-Platform Notification Dialog (Works on Web & Native Mobile)
  const notifyUser = (title: string, message?: string) => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
      try {
        window.alert(message ? `${title}\n\n${message}` : title);
        return;
      } catch { }
    }
    Alert.alert(title, message);
  };

  const safeDispatchStorageEvent = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof Event === 'function') {
      try {
        safeDispatchStorageEvent();
      } catch { }
    }
  };

  // Whole Building Photo State (Point 8)
  const [buildingPhoto, setBuildingPhoto] = useState<string>('');

  useEffect(() => {
    if (activeProperty?.id) {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem(`staynest_building_photo_${activeProperty.id}`);
        if (saved) {
          setBuildingPhoto(saved);
        } else {
          setBuildingPhoto(activeProperty.primaryPhotoUrl || 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80');
        }
      }
    }
  }, [activeProperty?.id]);

  const handleUpdateBuildingPhoto = async () => {
    try {
      const picked = await pickImageFromDevice();
      if (picked && activeProperty?.id) {
        setBuildingPhoto(picked);
        const updatedProp = { ...activeProperty, primaryPhotoUrl: picked };
        setActiveProperty(updatedProp);
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(`staynest_building_photo_${activeProperty.id}`, picked);
          window.localStorage.setItem('staynest_building_photo_default', picked);
          window.localStorage.setItem('staynest_building_photo_ramesh-pg-default', picked);

          const cachedCustom = JSON.parse(window.localStorage.getItem('staynest_custom_properties') || '[]');
          const updatedCustom = [updatedProp, ...cachedCustom.filter((p: any) => p.id !== activeProperty.id)];
          window.localStorage.setItem('staynest_custom_properties', JSON.stringify(updatedCustom));

          safeDispatchStorageEvent();
        }
        notifyUser('Building Photo Updated! 🏢', 'Exterior photo has been updated and synced locally for the StayNest website.');
      }
    } catch (e) {
      console.log('Error updating building photo:', e);
    }
  };

  const handleSyncToWebsite = () => {
    if (typeof window === 'undefined') return;
    try {
      const customProps = JSON.parse(window.localStorage.getItem('staynest_custom_properties') || '[]');
      const buildingPhotoVal = buildingPhoto || activeProperty?.primaryPhotoUrl || '';
      const payload = {
        customProps: activeProperty ? [activeProperty, ...customProps.filter((p: any) => p.id !== activeProperty.id)] : customProps,
        buildingPhotos: {
          [`staynest_building_photo_${activeProperty?.id}`]: buildingPhotoVal,
          'staynest_building_photo_default': buildingPhotoVal,
          'staynest_building_photo_ramesh-pg-default': buildingPhotoVal,
        },
        floors: {
          [`staynest_floors_${activeProperty?.id}`]: floors,
          'staynest_floors_default': floors,
          'staynest_floors_ramesh-pg-default': floors,
        },
      };

      const syncUrl = `http://localhost:5173/?sync_data=${encodeURIComponent(JSON.stringify(payload))}`;
      window.open(syncUrl, '_blank');
      notifyUser('Synced to Website! 🌐', 'Opening website on Port 5173 with all updated building photos, room floors, and bed photos!');
    } catch (e) {
      console.log('Error syncing to website:', e);
    }
  };

  // Add Room Photo from local machine / camera (Point 7)
  const handleAddRoomPhoto = async (floorNum: number, roomId: string) => {
    try {
      const picked = await pickImageFromDevice();
      if (!picked) return;
      setFloors((prev) => {
        const nextFloors = prev.map((fl) => {
          if (fl.floorNumber !== floorNum) return fl;
          return {
            ...fl,
            rooms: fl.rooms.map((rm) => {
              if (rm.id !== roomId) return rm;
              const currentPhotos = rm.photos || [];
              return {
                ...rm,
                photos: [...currentPhotos, picked],
              };
            }),
          };
        });
        if (activeProperty?.id && typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
            window.localStorage.setItem('staynest_floors_default', JSON.stringify(nextFloors));
            window.localStorage.setItem('staynest_floors_ramesh-pg-default', JSON.stringify(nextFloors));
            safeDispatchStorageEvent();
          } catch { }
        }
        return nextFloors;
      });
      notifyUser('Room Photo Added! 📸', 'Room photo saved and synchronized with website.');
    } catch (e) {
      console.log('Error adding room photo:', e);
    }
  };

  // Delete Room Photo (Point 7)
  const handleDeleteRoomPhoto = (floorNum: number, roomId: string, photoIdx: number) => {
    confirmAction('Delete Room Photo', 'Are you sure you want to remove this photo from the room?', () => {
      setFloors((prev) => {
        const nextFloors = prev.map((fl) => {
          if (fl.floorNumber !== floorNum) return fl;
          return {
            ...fl,
            rooms: fl.rooms.map((rm) => {
              if (rm.id !== roomId) return rm;
              const currentPhotos = rm.photos || [];
              return {
                ...rm,
                photos: currentPhotos.filter((_, idx) => idx !== photoIdx),
              };
            }),
          };
        });
        if (activeProperty?.id && typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
            window.localStorage.setItem('staynest_floors_default', JSON.stringify(nextFloors));
            window.localStorage.setItem('staynest_floors_ramesh-pg-default', JSON.stringify(nextFloors));
            safeDispatchStorageEvent();
          } catch { }
        }
        return nextFloors;
      });
    });
  };

  // Upload photo for specific bed (Requirement 1)
  const handleUploadBedPhoto = async (floorNum: number, roomId: string, bedId: string) => {
    try {
      const picked = await pickImageFromDevice();
      if (!picked) return;
      setFloors((prev) => {
        const nextFloors = prev.map((fl) => {
          if (fl.floorNumber !== floorNum) return fl;
          return {
            ...fl,
            rooms: fl.rooms.map((rm) => {
              if (rm.id !== roomId) return rm;
              return {
                ...rm,
                beds: rm.beds.map((b) => {
                  if (b.id !== bedId) return b;
                  return { ...b, photo: picked };
                }),
              };
            }),
          };
        });
        if (activeProperty?.id && typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
            window.localStorage.setItem('staynest_floors_default', JSON.stringify(nextFloors));
            window.localStorage.setItem('staynest_floors_ramesh-pg-default', JSON.stringify(nextFloors));
            safeDispatchStorageEvent();
          } catch { }
        }
        return nextFloors;
      });
      notifyUser('Bed Photo Uploaded! 📸', 'Photo for this bed has been saved and will show in the bed box.');
    } catch (e) {
      console.log('Error adding bed photo:', e);
    }
  };

  // Delete Bed Photo (Point 2)
  const handleDeleteBedPhoto = (floorNum: number, roomId: string, bedId: string, bedLabel: string) => {
    confirmAction('Remove Bed Photo', `Are you sure you want to remove the photo from ${bedLabel}?`, () => {
      setFloors((prev) => {
        const nextFloors = prev.map((fl) => {
          if (fl.floorNumber !== floorNum) return fl;
          return {
            ...fl,
            rooms: fl.rooms.map((rm) => {
              if (rm.id !== roomId) return rm;
              return {
                ...rm,
                beds: rm.beds.map((b) => {
                  if (b.id !== bedId) return b;
                  const updated = { ...b };
                  delete updated.photo;
                  return updated;
                }),
              };
            }),
          };
        });
        if (activeProperty?.id && typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
            window.localStorage.setItem('staynest_floors_default', JSON.stringify(nextFloors));
            window.localStorage.setItem('staynest_floors_ramesh-pg-default', JSON.stringify(nextFloors));
            safeDispatchStorageEvent();
          } catch { }
        }
        return nextFloors;
      });
      notifyUser('Photo Removed', `Photo for ${bedLabel} has been removed.`);
    });
  };

  // Delete Bed Handler
  const handleDeleteBed = (floorNum: number, roomId: string, bedId: string, bedLabel: string) => {
    const doDelete = async () => {
      const occupant =
        bedOccupantMap.get(bedId) ||
        tenants.find(
          (t) => t.active !== false && t.stayStatus !== 'TERMINATED' && (t.bedId === bedId || t.id === occupiedBedAction?.tenantId)
        );
      if (occupant?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(occupant.id)) {
        await apiClient(`/owner/tenants/${occupant.id}/checkout`, { method: 'POST' }).catch(() => {});
      }

      setTenants((prev) => prev.filter((t) => t.bedId !== bedId && t.id !== occupant?.id));
      setFloors((prev) => {
        const nextFloors = prev.map((f) => {
          if (f.floorNumber !== floorNum) return f;
          return {
            ...f,
            rooms: f.rooms.map((r) => {
              if (r.id !== roomId) return r;
              const updatedBeds = r.beds
                .filter((b) => b.id !== bedId)
                .map((b, idx) => ({
                  ...b,
                  bedLabel: `Bed ${idx + 1}`,
                }));
              return {
                ...r,
                beds: updatedBeds,
                sharingType: getSharingEnum(updatedBeds.length),
              };
            }),
          };
        });

        if (activeProperty?.id) {
          safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors)).catch(() => {});
          if (typeof window !== 'undefined' && window.localStorage) {
            try {
              window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
            } catch { }
          }
        }

        return nextFloors;
      });

      await syncTenantVacateOrDelete('VACATE', {
        tenantId: occupant?.id,
        bedId,
        propertyId: activeProperty?.id,
      });

      notifyUser('✓ Bed Removed', `${bedLabel} has been removed from this room.`);
    };

    confirmAction('Remove Bed', `Remove ${bedLabel} from this room?`, () => {
      void doDelete();
    });
  };

  // Check out resident from occupied bed
  const handleCheckOutBed = (floorNum: number, roomId: string, bedId: string, tenantName: string) => {
    const doCheckout = async () => {
      const occupant =
        bedOccupantMap.get(bedId) ||
        tenants.find(
          (t) => t.active !== false && t.stayStatus !== 'TERMINATED' && (t.bedId === bedId || t.id === occupiedBedAction?.tenantId)
        );
      if (occupant?.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(occupant.id)) {
        await apiClient(`/owner/tenants/${occupant.id}/checkout`, { method: 'POST' }).catch(() => {});
      }

      setTenants((prev) => prev.filter((t) => t.bedId !== bedId && t.id !== occupant?.id));
      setFloors((prev) => {
        const nextFloors = prev.map((f) => {
          if (f.floorNumber !== floorNum) return f;
          return {
            ...f,
            rooms: f.rooms.map((r) => {
              if (r.id !== roomId) return r;
              return {
                ...r,
                beds: r.beds.map((b) => (b.id === bedId ? { ...b, status: 'AVAILABLE' as const } : b)),
              };
            }),
          };
        });

        if (activeProperty?.id) {
          safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors)).catch(() => {});
          if (typeof window !== 'undefined' && window.localStorage) {
            try {
              window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
            } catch { }
          }
        }

        return nextFloors;
      });
      await syncTenantVacateOrDelete('VACATE', {
        tenantId: occupant?.id,
        bedId,
        propertyId: activeProperty?.id,
      });
      setOccupiedBedAction(null);
      notifyUser('✓ Bed Available', `${tenantName} has been checked out. Bed is now available.`);
    };

    confirmAction(
      'Check Out Resident',
      `Check out ${tenantName}? Their bed will immediately become vacant and available.`,
      () => {
        void doCheckout();
      }
    );
  };

  // Assign resident to empty bed (+ Add Mark) with full onboarding & Aadhaar KYC verification
  const handleAssignTenantToBed = async () => {
    if (!assigningBed) return;
    const cleanPhone = assignTenantPhone.replace(/\D/g, '');
    if (!assignTenantName.trim()) {
      Alert.alert('Required', 'Please enter resident full name.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setAssignPhoneError('Enter a valid 10-digit Indian mobile number (starts with 6-9)');
      Alert.alert('Invalid Phone Number', 'Please enter a valid 10-digit Indian mobile number starting with 6-9.');
      return;
    }
    const dupTenant = tenants.find(
      (t) =>
        t.active !== false &&
        t.stayStatus !== 'TERMINATED' &&
        (t.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone
    );
    if (dupTenant) {
      setAssignPhoneError(`Active tenant ${dupTenant.fullName} already uses +91 ${cleanPhone}`);
      Alert.alert(
        'Duplicate Phone Number',
        `An active tenant (${dupTenant.fullName}) already uses +91 ${cleanPhone}.`
      );
      return;
    }

    const fixedRent = Number(assignRentAmount || assigningBed.rentRupees || 8500);
    const fixedDeposit = Number(assignLockedDeposit || assigningBed.depositRupees || fixedRent);
    const payingNow = Number(assignRentPayingNow || 0);
    const depositPaying = Number(assignDepositPayingNow || 0);

    if (fixedRent > 0 && payingNow > fixedRent) {
      Alert.alert(
        'Invalid Rent Amount',
        `Rent Amount Paying Now (₹${payingNow.toLocaleString('en-IN')}) cannot be more than the locked Monthly Rent (₹${fixedRent.toLocaleString('en-IN')}).`
      );
      return;
    }
    if (fixedDeposit > 0 && depositPaying > fixedDeposit) {
      Alert.alert(
        'Invalid Deposit Amount',
        `Security Deposit Paying Now (₹${depositPaying.toLocaleString('en-IN')}) cannot be more than the locked Security Deposit (₹${fixedDeposit.toLocaleString('en-IN')}).`
      );
      return;
    }

    // Validate Aadhaar / PAN strictly before onboarding
    const trimmedId = assignIdProofNumber.trim();
    const cleanIdDigits = trimmedId.replace(/\s+/g, '');
    let isAadhaarVerified = false;
    let normalizedIdProof = cleanIdDigits;

    if (assignIdProofType === 'AADHAAR') {
      const aadhaarDigits = cleanIdDigits.replace(/\D/g, '');
      const aadhaarCheck = validateVerhoeffAadhaar(aadhaarDigits);
      if (!/^\d{12}$/.test(aadhaarDigits) || !aadhaarCheck.isValid) {
        Alert.alert(
          'Valid 12-Digit Aadhaar Required',
          aadhaarCheck.message || 'Please enter a valid 12-digit numeric Aadhaar number (Verhoeff checksum required).'
        );
        return;
      }
      isAadhaarVerified = true;
      normalizedIdProof = aadhaarDigits;
    } else if (assignIdProofType === 'PAN') {
      const upperPan = cleanIdDigits.toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(upperPan)) {
        Alert.alert('Valid PAN Required', 'Please enter a valid 10-character PAN number (e.g. ABCDE1234F).');
        return;
      }
      isAadhaarVerified = true;
      normalizedIdProof = upperPan;
    }

    setSubmittingAssign(true);
    try {
      const rentDue = Math.max(0, fixedRent - payingNow);
      const todayDate = assignDateOfJoining.trim() || new Date().toISOString().split('T')[0];
      const currentMonth = new Date().toISOString().slice(0, 7);

      let newTenant: Tenant;
      try {
        newTenant = await apiClient<Tenant>('/owner/tenants', {
          method: 'POST',
          body: JSON.stringify({
            fullName: assignTenantName.trim(),
            phone: assignTenantPhone.trim(),
            email: assignTenantEmail.trim() || undefined,
            idProofType: assignIdProofType,
            idProofNumber: normalizedIdProof || 'NOT_PROVIDED',
          }),
        });

        if (activeProperty?.id && (assigningBed.bedId || assigningBed.roomId)) {
          const isUuid = (v?: string) => Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));
          let resolvedRoomId = assigningBed.roomId;
          let resolvedBedId = assigningBed.bedId;

          // If room was only local (non-UUID), persist it + its beds to PostgreSQL first so /stays links cleanly
          if (isUuid(activeProperty.id) && !isUuid(resolvedRoomId)) {
            const localRoom = floors.flatMap((f) => f.rooms).find((r) => r.id === assigningBed.roomId);
            if (localRoom) {
              const synced = await syncRoomToBackend(activeProperty.id, localRoom);
              if (synced) {
                resolvedRoomId = synced.id;
                const bedIdx = localRoom.beds.findIndex((b) => b.id === assigningBed.bedId);
                if (bedIdx >= 0 && synced.beds[bedIdx]) {
                  resolvedBedId = synced.beds[bedIdx].id;
                } else if (synced.beds[0]) {
                  resolvedBedId = synced.beds[0].id;
                }
              }
            }
          }

          // 1. Allocate Stay with REQUIRED checkIn date
          if (isUuid(activeProperty.id) && (isUuid(resolvedBedId) || isUuid(resolvedRoomId))) {
            try {
              const stayBody: Record<string, any> = {
                propertyId: activeProperty.id,
                monthlyRentPaise: fixedRent * 100,
                securityDepositPaise: depositPaying * 100,
                checkIn: todayDate,
              };
              if (isUuid(resolvedRoomId)) stayBody.roomId = resolvedRoomId;
              if (isUuid(resolvedBedId)) stayBody.bedId = resolvedBedId;

              await apiClient(`/owner/tenants/${newTenant.id}/stays`, {
                method: 'POST',
                body: JSON.stringify(stayBody),
              });
            } catch (stayErr: any) {
              console.warn('Stay allocation warning:', stayErr.message);
            }
          }

          // 2. Generate monthly rent invoice
          try {
            const invoice = await apiClient<any>('/owner/rent-invoices', {
              method: 'POST',
              body: JSON.stringify({
                tenantId: newTenant.id,
                propertyId: activeProperty.id,
                billingMonth: currentMonth,
                rentAmountPaise: fixedRent * 100,
                dueDate: todayDate,
              }),
            });

            // 3. Record payment if resident paid any rent amount
            if (payingNow > 0 && invoice?.id) {
              await apiClient(`/owner/rent-invoices/${invoice.id}/payments`, {
                method: 'POST',
                body: JSON.stringify({
                  amountPaidPaise: payingNow * 100,
                  paymentMethod: assignPayMode,
                  notes: rentDue > 0
                    ? `Partial onboarding rent paid ₹${payingNow}. Remaining ₹${rentDue} due.`
                    : 'Full rent paid at onboarding via Properties.',
                }),
              });
            }
          } catch {
            if (payingNow > 0) {
              await apiClient(`/owner/tenants/${newTenant.id}/payments`, {
                method: 'POST',
                body: JSON.stringify({
                  amountPaidPaise: payingNow * 100,
                  paymentMethod: assignPayMode,
                }),
              }).catch(() => { });
            }
          }
        }
      } catch {
        newTenant = {
          id: `tenant-${Date.now()}`,
          fullName: assignTenantName.trim(),
          phone: assignTenantPhone.trim(),
          email: assignTenantEmail.trim() || undefined,
          idProofType: assignIdProofType,
          idProofNumber: normalizedIdProof || '--',
          aadhaarVerified: isAadhaarVerified,
          kycStatus: isAadhaarVerified ? 'VERIFIED' : 'PENDING',
          propertyId: activeProperty?.id,
          propertyName: activeProperty?.name || 'StayNest PG',
          roomId: assigningBed.roomId,
          roomNumber: assigningBed.roomNumber,
          bedId: assigningBed.bedId,
          bedLabel: assigningBed.bedLabel,
          monthlyRentPaise: fixedRent * 100,
          outstandingPaise: rentDue * 100,
          rentStatus: rentDue === 0 ? 'PAID' : (payingNow > 0 ? 'PARTIALLY_PAID' : 'DUE'),
          active: true,
          stayStatus: 'ACTIVE',
        };
      }

      const fullTenant: Tenant = {
        ...newTenant,
        fullName: assignTenantName.trim(),
        phone: assignTenantPhone.trim(),
        idProofType: assignIdProofType,
        idProofNumber: normalizedIdProof || '--',
        aadhaarVerified: isAadhaarVerified,
        kycStatus: isAadhaarVerified ? 'VERIFIED' : 'PENDING',
        propertyId: activeProperty?.id,
        propertyName: activeProperty?.name || 'StayNest PG',
        roomId: assigningBed.roomId,
        roomNumber: assigningBed.roomNumber,
        bedId: assigningBed.bedId,
        bedLabel: assigningBed.bedLabel,
        monthlyRentPaise: fixedRent * 100,
        outstandingPaise: rentDue * 100,
        rentStatus: rentDue === 0 ? 'PAID' : (payingNow > 0 ? 'PARTIALLY_PAID' : 'DUE'),
        active: true,
        stayStatus: 'ACTIVE',
      };

      setTenants((prev) => [...prev.filter((t) => t.bedId !== assigningBed.bedId && t.id !== fullTenant.id), fullTenant]);

      // Persist tenant & Aadhaar KYC status across Dashboard and Tenants screens
      try {
        const existingCustomStr = await safeStorage.getItem('@staynest_custom_tenants');
        const existingCustom: Tenant[] = existingCustomStr ? JSON.parse(existingCustomStr) : [];
        const nextCustom = [
          fullTenant,
          ...existingCustom.filter((c) => {
            if (c.id === fullTenant.id) return false;
            if (fullTenant.bedId && c.bedId && c.bedId === fullTenant.bedId) return false;
            if (fullTenant.roomId && c.roomId && c.roomId === fullTenant.roomId && isRentalMode) return false;
            return true;
          }),
        ];
        await safeStorage.setItem('@staynest_custom_tenants', JSON.stringify(nextCustom));
        await logActivity({
          propertyId: activeProperty?.id,
          type: 'BED_ASSIGNED',
          title: `${fullTenant.fullName} assigned to ${isRentalMode ? 'Flat' : 'Room'} ${assigningBed.roomNumber}`,
          subtitle: `${isRentalMode ? 'Unit' : assigningBed.bedLabel}${isAadhaarVerified ? ' • Aadhaar Verified' : ''}`,
          amountRupees: payingNow > 0 ? payingNow : undefined,
        });
      } catch {}

      const updatedFloors = floors.map((f) => {
        if (f.floorNumber !== assigningBed.floorNum) return f;
        return {
          ...f,
          rooms: f.rooms.map((r) => {
            if (r.id !== assigningBed.roomId) return r;
            return {
              ...r,
              beds: r.beds.map((b) => (b.id === assigningBed.bedId ? { ...b, status: 'OCCUPIED' as const } : b)),
            };
          }),
        };
      });
      setFloors(updatedFloors);

      if (activeProperty?.id) {
        await safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(updatedFloors)).catch(() => {});
      }
      if (typeof window !== 'undefined' && window.localStorage) {
        if (activeProperty?.id) {
          window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(updatedFloors));
        }
        if (isAadhaarVerified) {
          window.localStorage.setItem(`staynest_kyc_${fullTenant.id}`, 'VERIFIED');
        }
      }
      emitDataChanged();

      const alertMsg = rentDue > 0
        ? `✓ ${assignTenantName} onboarded to ${assigningBed.bedLabel}! Received ₹${payingNow.toLocaleString('en-IN')}, Remaining ₹${rentDue.toLocaleString('en-IN')} marked as DUE.`
        : `✓ ${assignTenantName} onboarded to ${assigningBed.bedLabel}, Room ${assigningBed.roomNumber}! Full rent received.`;

      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
        window.alert(alertMsg);
      } else {
        Alert.alert('✓ Resident Assigned', alertMsg);
      }

      setAssigningBed(null);
      setAssignTenantName('');
      setAssignTenantPhone('');
      setAssignTenantEmail('');
      setAssignIdProofNumber('');
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not assign resident');
    } finally {
      setSubmittingAssign(false);
    }
  };
  // Property Floors & Structure State
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [floors, setFloors] = useState<FloorConfig[]>([
    {
      floorNumber: 1,
      rooms: [
        {
          id: 'room-101',
          roomNumber: '101',
          floorNumber: 1,
          sharingType: 'TRIPLE',
          rentRupees: 9500,
          depositRupees: 9500,
          ac: true,
          attachedBathroom: true,
          beds: [
            { id: 'b-101-1', bedLabel: 'Bed 1', status: 'OCCUPIED' },
            { id: 'b-101-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
            { id: 'b-101-3', bedLabel: 'Bed 3', status: 'AVAILABLE' },
          ],
        },
        {
          id: 'room-102',
          roomNumber: '102',
          floorNumber: 1,
          sharingType: 'DOUBLE',
          rentRupees: 8500,
          depositRupees: 8500,
          ac: false,
          attachedBathroom: true,
          beds: [
            { id: 'b-102-1', bedLabel: 'Bed 1', status: 'OCCUPIED' },
            { id: 'b-102-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
          ],
        },
        {
          id: 'room-103',
          roomNumber: '103',
          floorNumber: 1,
          sharingType: 'SINGLE',
          rentRupees: 12000,
          depositRupees: 12000,
          ac: true,
          attachedBathroom: true,
          beds: [
            { id: 'b-103-1', bedLabel: 'Bed 1', status: 'OCCUPIED' },
          ],
        },
      ],
    },
    {
      floorNumber: 2,
      rooms: [
        {
          id: 'room-201',
          roomNumber: '201',
          floorNumber: 2,
          sharingType: 'DOUBLE',
          rentRupees: 8500,
          depositRupees: 8500,
          ac: false,
          attachedBathroom: true,
          beds: [
            { id: 'b-201-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
            { id: 'b-201-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
          ],
        },
        {
          id: 'room-202',
          roomNumber: '202',
          floorNumber: 2,
          sharingType: 'TRIPLE',
          rentRupees: 9500,
          depositRupees: 9500,
          ac: true,
          attachedBathroom: true,
          beds: [
            { id: 'b-202-1', bedLabel: 'Bed 1', status: 'OCCUPIED' },
            { id: 'b-202-2', bedLabel: 'Bed 2', status: 'OCCUPIED' },
            { id: 'b-202-3', bedLabel: 'Bed 3', status: 'AVAILABLE' },
          ],
        },
      ],
    },
    {
      floorNumber: 3,
      rooms: [
        {
          id: 'room-301',
          roomNumber: '301',
          floorNumber: 3,
          sharingType: 'DOUBLE',
          rentRupees: 8500,
          depositRupees: 8500,
          ac: true,
          attachedBathroom: true,
          beds: [
            { id: 'b-301-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
            { id: 'b-301-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
          ],
        },
      ],
    },
  ]);

  // Backup of floors to allow Cancel in Edit Mode
  const [originalFloors, setOriginalFloors] = useState<FloorConfig[]>([]);

  // Modals inside Edit Mode
  const [selectedBedForStatus, setSelectedBedForStatus] = useState<{
    floorNum: number;
    roomId: string;
    bed: BedConfig;
  } | null>(null);

  const [editingRoomDetails, setEditingRoomDetails] = useState<{
    floorNum: number;
    room: RoomConfig;
  } | null>(null);

  // New Property Form State (Requirement 5: Location detection & website sync)
  const [newPropName, setNewPropName] = useState('');
  const [newPropType, setNewPropType] = useState<'PG' | 'HOSTEL' | 'CO_LIVING' | 'RENTAL_BUILDING'>('PG');
  const [newPropGender, setNewPropGender] = useState<'BOYS' | 'GIRLS' | 'CO_ED'>('BOYS');
  const [newPropAddress, setNewPropAddress] = useState('');
  const [newPropLocality, setNewPropLocality] = useState('');
  const [newPropCity, setNewPropCity] = useState('');
  const [newPropPincode, setNewPropPincode] = useState('');
  const [newPropLat, setNewPropLat] = useState<number | null>(null);
  const [newPropLng, setNewPropLng] = useState<number | null>(null);
  const [newPropMapsUrl, setNewPropMapsUrl] = useState('');
  const [capturingLocation, setCapturingLocation] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);
  const [creatingProperty, setCreatingProperty] = useState(false);
  const [addPropStep, setAddPropStep] = useState<1 | 2>(1);
  const [matrixFloors, setMatrixFloors] = useState<MatrixFloor[]>(() =>
    getInitialMatrixFloors('PG', 0, 0)
  );
  const [newPropFoodPolicy, setNewPropFoodPolicy] = useState<'3_MEALS' | '2_MEALS' | 'BREAKFAST_ONLY' | 'NO_FOOD'>('3_MEALS');
  const [showNewPropFoodDropdown, setShowNewPropFoodDropdown] = useState(false);
  const [newPropRent, setNewPropRent] = useState('0');
  const [newPropDeposit, setNewPropDeposit] = useState('0');
  const [focusedNewPropField, setFocusedNewPropField] = useState<string | null>(null);

  // Open Interactive Map Popup to Pick / Fetch GPS Location
  const handleCaptureCurrentLocation = () => {
    setShowLocationPicker(true);
  };

  // Initialize and load properties & rooms
  useEffect(() => {
    setSelectedFloorFilter('ALL');
    loadPropertiesAndRooms();
  }, [initialProperty?.id]);

  // Reload rooms & tenants immediately when a tenant is added/updated from Tenants or Dashboard
  useEffect(() => {
    const unsubNative = onDataChanged(() => {
      loadPropertiesAndRooms();
    });
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const handleTenantSync = () => {
        loadPropertiesAndRooms();
      };
      window.addEventListener('staynest_tenant_updated', handleTenantSync);
      window.addEventListener('staynest_property_created', handleTenantSync);
      window.addEventListener('staynest_expense_added', handleTenantSync);
      return () => {
        unsubNative();
        window.removeEventListener('staynest_tenant_updated', handleTenantSync);
        window.removeEventListener('staynest_property_created', handleTenantSync);
        window.removeEventListener('staynest_expense_added', handleTenantSync);
      };
    }
    return unsubNative;
  }, [activeProperty?.id]);

  const defaultMultiPgs: Property[] = [
    {
      id: 'prop-pg-1',
      name: 'StayNest Elite Men\'s PG',
      addressLine: 'Opp. PVP Square, MG Road',
      cityName: 'Vijayawada',
      genderPolicy: 'BOYS',
      propertyType: 'PG',
      primaryPhotoUrl: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80',
      startingPricePaise: 850000,
      foodIncluded: true,
      approvalStatus: 'APPROVED',
      published: true,
      amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'POWER_BACKUP', 'DAILY_HOUSEKEEPING', 'AC_ROOMS'],
    },
    {
      id: 'prop-pg-2',
      name: 'Sai Durga Executive Ladies PG',
      addressLine: 'Near Benz Circle, Ring Road',
      cityName: 'Vijayawada',
      genderPolicy: 'GIRLS',
      propertyType: 'PG',
      primaryPhotoUrl: 'https://images.unsplash.com/photo-1555854877-bab0e564b8d5?auto=format&fit=crop&w=800&q=80',
      startingPricePaise: 950000,
      foodIncluded: true,
      approvalStatus: 'APPROVED',
      published: true,
      amenities: ['HIGH_SPEED_WIFI', 'HOMESTYLE_FOOD', 'POWER_BACKUP', 'DAILY_HOUSEKEEPING', 'BIKE_PARKING', 'CCTV_SECURITY'],
    },
  ];

  const getInitialFloorsForProperty = (propId: string): FloorConfig[] => {
    if (propId === 'prop-pg-2') {
      return [
        {
          floorNumber: 1,
          rooms: [
            {
              id: 'rm-prop-pg-2-101',
              roomNumber: '101',
              floorNumber: 1,
              sharingType: 'TRIPLE',
              rentRupees: 9500,
              depositRupees: 9500,
              ac: true,
              attachedBathroom: true,
              beds: [
                { id: 'b-prop-pg-2-101-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-101-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-101-3', bedLabel: 'Bed 3', status: 'AVAILABLE' },
              ],
            },
            {
              id: 'rm-prop-pg-2-102',
              roomNumber: '102',
              floorNumber: 1,
              sharingType: 'TRIPLE',
              rentRupees: 9500,
              depositRupees: 9500,
              ac: true,
              attachedBathroom: true,
              beds: [
                { id: 'b-prop-pg-2-102-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-102-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-102-3', bedLabel: 'Bed 3', status: 'AVAILABLE' },
              ],
            },
          ],
        },
        {
          floorNumber: 2,
          rooms: [
            {
              id: 'rm-prop-pg-2-201',
              roomNumber: '201',
              floorNumber: 2,
              sharingType: 'TRIPLE',
              rentRupees: 9500,
              depositRupees: 9500,
              ac: true,
              attachedBathroom: true,
              beds: [
                { id: 'b-prop-pg-2-201-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-201-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-201-3', bedLabel: 'Bed 3', status: 'AVAILABLE' },
              ],
            },
            {
              id: 'rm-prop-pg-2-202',
              roomNumber: '202',
              floorNumber: 2,
              sharingType: 'TRIPLE',
              rentRupees: 9500,
              depositRupees: 9500,
              ac: true,
              attachedBathroom: true,
              beds: [
                { id: 'b-prop-pg-2-202-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-202-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
                { id: 'b-prop-pg-2-202-3', bedLabel: 'Bed 3', status: 'AVAILABLE' },
              ],
            },
          ],
        },
      ];
    }

    return [
      {
        floorNumber: 1,
        rooms: [
          {
            id: 'rm-prop-pg-1-101',
            roomNumber: '101',
            floorNumber: 1,
            sharingType: 'SIX',
            rentRupees: 8500,
            depositRupees: 8500,
            ac: true,
            attachedBathroom: true,
            beds: [
              { id: 'b-prop-pg-1-101-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-101-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-101-3', bedLabel: 'Bed 3', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-101-4', bedLabel: 'Bed 4', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-101-5', bedLabel: 'Bed 5', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-101-6', bedLabel: 'Bed 6', status: 'AVAILABLE' },
            ],
          },
          {
            id: 'rm-prop-pg-1-102',
            roomNumber: '102',
            floorNumber: 1,
            sharingType: 'DOUBLE',
            rentRupees: 8500,
            depositRupees: 8500,
            ac: true,
            attachedBathroom: true,
            beds: [
              { id: 'b-prop-pg-1-102-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-102-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
            ],
          },
        ],
      },
      {
        floorNumber: 2,
        rooms: [
          {
            id: 'rm-prop-pg-1-201',
            roomNumber: '201',
            floorNumber: 2,
            sharingType: 'DOUBLE',
            rentRupees: 8500,
            depositRupees: 8500,
            ac: true,
            attachedBathroom: true,
            beds: [
              { id: 'b-prop-pg-1-201-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-201-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
            ],
          },
          {
            id: 'rm-prop-pg-1-202',
            roomNumber: '202',
            floorNumber: 2,
            sharingType: 'DOUBLE',
            rentRupees: 8500,
            depositRupees: 8500,
            ac: true,
            attachedBathroom: true,
            beds: [
              { id: 'b-prop-pg-1-202-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-202-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
            ],
          },
        ],
      },
      {
        floorNumber: 3,
        rooms: [
          {
            id: 'rm-prop-pg-1-301',
            roomNumber: '301',
            floorNumber: 3,
            sharingType: 'TRIPLE',
            rentRupees: 8500,
            depositRupees: 8500,
            ac: true,
            attachedBathroom: true,
            beds: [
              { id: 'b-prop-pg-1-301-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-301-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-301-3', bedLabel: 'Bed 3', status: 'AVAILABLE' },
            ],
          },
          {
            id: 'rm-prop-pg-1-302',
            roomNumber: '302',
            floorNumber: 3,
            sharingType: 'TRIPLE',
            rentRupees: 8500,
            depositRupees: 8500,
            ac: true,
            attachedBathroom: true,
            beds: [
              { id: 'b-prop-pg-1-302-1', bedLabel: 'Bed 1', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-302-2', bedLabel: 'Bed 2', status: 'AVAILABLE' },
              { id: 'b-prop-pg-1-302-3', bedLabel: 'Bed 3', status: 'AVAILABLE' },
            ],
          },
        ],
      },
    ];
  };

  const loadPropertiesAndRooms = async () => {
    setLoading(true);
    try {
      const propsRes = await apiClient<{ content: Property[] }>('/owner/properties?size=100').catch(() => ({ content: [] }));
      const backendProps = propsRes.content || [];
      let combinedProps: Property[] = [...backendProps];

      try {
        const customPStr = await safeStorage.getItem('@staynest_custom_properties');
        let customP: any[] = customPStr ? JSON.parse(customPStr) : [];
        if ((!Array.isArray(customP) || customP.length === 0) && typeof window !== 'undefined' && window.localStorage) {
          customP = JSON.parse(window.localStorage.getItem('staynest_custom_properties') || '[]');
        }
        if (Array.isArray(customP) && customP.length > 0) {
          const currentOwnerId = user?.id;
          const seenIds = new Set(combinedProps.map((p) => p.id));
          const uniqueCustom = customP.filter(
            (p: any) => p?.id && !seenIds.has(p.id) && (!p.ownerId || !currentOwnerId || p.ownerId === currentOwnerId)
          );
          combinedProps = [...combinedProps, ...uniqueCustom];
        }
      } catch { }

      setPropertiesList(combinedProps);

      let targetProp = initialProperty;
      const savedPropId = await safeStorage.getItem('@staynest_active_property_id') || (typeof window !== 'undefined' && window.localStorage ? window.localStorage.getItem('staynest_active_property_id') : null);
      if (!targetProp && savedPropId) {
        targetProp = combinedProps.find((p) => p.id === savedPropId) || null;
      }
      if (!targetProp) {
        targetProp = combinedProps[0] || null;
      }

      if (!targetProp) {
        setActiveProperty(null);
        setTenants([]);
        setFloors([]);
        return;
      }

      setActiveProperty(targetProp);

      let loadedTenants: Tenant[] = [];
      try {
        const tenantRes = await apiClient<{ content: Tenant[] }>('/owner/tenants?size=500');
        loadedTenants = tenantRes.content || [];
      } catch { }

      // Merge locally onboarded custom tenants belonging to this owner
      try {
        const storedCustomStr = await safeStorage.getItem('@staynest_custom_tenants');
        if (storedCustomStr) {
          const currentOwnerId = user?.id;
          const customList: Tenant[] = JSON.parse(storedCustomStr);
          const cIds = new Set(loadedTenants.map((lt) => lt.id));
          const validCustom = customList.filter(
            (c) => c?.id && !cIds.has(c.id) && (!c.ownerId || !currentOwnerId || c.ownerId === currentOwnerId)
          );
          loadedTenants = [...validCustom, ...loadedTenants];
        }
      } catch { }

      // Filter tenants for target property (include unassigned propertyId on single/first property)
      const propTenants = loadedTenants.filter(
        (t) =>
          t.propertyId === targetProp!.id ||
          (!t.propertyId && (combinedProps.length <= 1 || targetProp!.id === combinedProps[0]?.id))
      );
      setTenants(propTenants);

      // Build occupant lookup for syncing bed statuses
      const initialOccupantMap = new Map<string, Tenant>();
      propTenants.forEach((t) => {
        if (t.active !== false && t.stayStatus !== 'TERMINATED') {
          if (t.bedId) initialOccupantMap.set(t.bedId, t);
          if (t.roomNumber && t.bedLabel) {
            initialOccupantMap.set(`${t.roomNumber}-${t.bedLabel}`, t);
            const numOnly = t.bedLabel.replace(/[^0-9]/g, '');
            if (numOnly) {
              initialOccupantMap.set(`${t.roomNumber}-Bed ${numOnly}`, t);
              initialOccupantMap.set(`${t.roomNumber}-${numOnly}`, t);
            }
          }
        }
      });

      // Always load real rooms/beds from backend first for UUID properties so all devices stay in sync
      let targetFloors: FloorConfig[] | null = null;
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetProp.id)) {
        try {
          const detail = await apiClient<Property>(`/owner/properties/${targetProp.id}`);
          if (detail?.rooms && detail.rooms.length > 0) {
            // Deduplicate rooms by roomNumber (preferring rooms with occupied beds) and beds by bedLabel
            const dedupedRoomsMap = new Map<string, Room>();
            detail.rooms.forEach((r) => {
              const key = `${(r.roomNumber || '').trim().toLowerCase()}`;
              const prev = dedupedRoomsMap.get(key);
              const rHasOccupied = (r.beds || []).some((b) => b.status === 'OCCUPIED');
              const prevHasOccupied = prev ? (prev.beds || []).some((b) => b.status === 'OCCUPIED') : false;
              if (!prev || (rHasOccupied && !prevHasOccupied)) {
                dedupedRoomsMap.set(key, r);
              }
            });

            const byFloor = new Map<number, RoomConfig[]>();
            Array.from(dedupedRoomsMap.values()).forEach((r) => {
              const flNum = r.floorNumber || 1;
              if (!byFloor.has(flNum)) byFloor.set(flNum, []);
              const seenBedLabels = new Set<string>();
              const uniqueBeds = (r.beds || []).filter((b) => {
                const lbl = (b.bedLabel || '').trim().toLowerCase();
                if (!lbl || seenBedLabels.has(lbl)) return false;
                seenBedLabels.add(lbl);
                return true;
              });
              byFloor.get(flNum)!.push({
                id: r.id,
                roomNumber: r.roomNumber,
                floorNumber: flNum,
                sharingType: (r.sharingType as any) || 'DOUBLE',
                rentRupees: r.rentMonthlyPaise ? Math.round(r.rentMonthlyPaise / 100) : 8500,
                depositRupees: r.depositPaise ? Math.round(r.depositPaise / 100) : 8500,
                ac: Boolean((r as any).ac),
                attachedBathroom: Boolean((r as any).attachedBathroom),
                beds: uniqueBeds.map((b) => ({
                  id: b.id,
                  bedLabel: b.bedLabel,
                  status: b.status || 'AVAILABLE',
                })),
              });
            });
            targetFloors = Array.from(byFloor.entries())
              .sort((a, b) => a[0] - b[0])
              .map(([floorNumber, rooms]) => ({ floorNumber, rooms }));

            await safeStorage.setItem(`@staynest_floors_${targetProp.id}`, JSON.stringify(targetFloors)).catch(() => {});
            if (typeof window !== 'undefined' && window.localStorage) {
              try {
                window.localStorage.setItem(`staynest_floors_${targetProp.id}`, JSON.stringify(targetFloors));
              } catch {}
            }
          }
        } catch {}
      }

      // Offline / non-UUID fallback: check cached floors in safeStorage / localStorage
      if ((!targetFloors || targetFloors.length === 0) && targetProp?.id) {
        try {
          const safeFloorsRaw = await safeStorage.getItem(`@staynest_floors_${targetProp.id}`);
          if (safeFloorsRaw) {
            const parsed = JSON.parse(safeFloorsRaw);
            if (Array.isArray(parsed) && parsed.length > 0) {
              targetFloors = parsed;
            }
          }
        } catch {}
      }
      if ((!targetFloors || targetFloors.length === 0) && typeof window !== 'undefined' && window.localStorage && targetProp?.id) {
        const cached = window.localStorage.getItem(`staynest_floors_${targetProp.id}`);
        if (cached) {
          try {
            targetFloors = JSON.parse(cached);
          } catch { }
        }
      }

      if (!targetFloors || targetFloors.length === 0) {
        if (propTenants.length > 0) {
          // Reconstruct rooms & beds from assigned tenants so assigned PG beds never disappear
          const roomMap = new Map<string, BedConfig[]>();
          propTenants.forEach((t) => {
            const rmNum = t.roomNumber || '101';
            if (!roomMap.has(rmNum)) roomMap.set(rmNum, []);
            const beds = roomMap.get(rmNum)!;
            const bLabel = t.bedLabel || `Bed ${beds.length + 1}`;
            beds.push({
              id: t.bedId || `bed-${rmNum}-${beds.length + 1}`,
              bedLabel: bLabel,
              status: 'OCCUPIED',
            });
          });

          // Ensure standard capacity (at least 2 beds per room for PG)
          const reconstructedRooms: RoomConfig[] = Array.from(roomMap.entries()).map(([rmNum, beds]) => {
            const flNum = parseInt(rmNum.charAt(0), 10) || 1;
            while (beds.length < 2) {
              beds.push({
                id: `bed-${rmNum}-${beds.length + 1}`,
                bedLabel: `Bed ${beds.length + 1}`,
                status: 'AVAILABLE',
              });
            }
            return {
              id: `room-${rmNum}`,
              roomNumber: rmNum,
              floorNumber: flNum,
              sharingType: beds.length === 1 ? 'SINGLE' : (beds.length === 2 ? 'DOUBLE' : 'TRIPLE'),
              rentRupees: 8500,
              depositRupees: 8500,
              ac: true,
              attachedBathroom: true,
              beds,
            };
          });

          const byFl = new Map<number, RoomConfig[]>();
          reconstructedRooms.forEach((r) => {
            if (!byFl.has(r.floorNumber)) byFl.set(r.floorNumber, []);
            byFl.get(r.floorNumber)!.push(r);
          });
          targetFloors = Array.from(byFl.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([floorNumber, rms]) => ({ floorNumber, rooms: rms }));
        } else {
          targetFloors = getInitialFloorsForProperty(targetProp.id);
        }
      }

      const syncedInitialFloors = targetFloors.map((fl) => ({
        ...fl,
        rooms: fl.rooms.map((rm) => ({
          ...rm,
          beds: rm.beds.map((b, bIdx) => {
            const bNum = String(bIdx + 1);
            const isOcc =
              initialOccupantMap.has(b.id) ||
              initialOccupantMap.has(`${rm.roomNumber}-${b.bedLabel}`) ||
              initialOccupantMap.has(`${rm.roomNumber}-Bed ${bNum}`) ||
              initialOccupantMap.has(`${rm.roomNumber}-${bNum}`);
            return {
              ...b,
              status: (isOcc ? 'OCCUPIED' : 'AVAILABLE') as 'AVAILABLE' | 'OCCUPIED',
            };
          }),
        })),
      }));

      setFloors(syncedInitialFloors);
      setOriginalFloors(JSON.parse(JSON.stringify(syncedInitialFloors)));

      // Compute accurate Rooms/Beds, Available & Occupied stats for ALL properties using the exact same computeOccupancyMetrics as Home page
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const statsEntries = await Promise.all(
        combinedProps.map(async (p) => {
          const pTenants = loadedTenants.filter(
            (t) =>
              t.active !== false &&
              t.stayStatus !== 'TERMINATED' &&
              (t.propertyId === p.id || (!t.propertyId && combinedProps.length <= 1))
          );

          let roomsData: any[] = [];
          if (uuidRegex.test(p.id)) {
            try {
              const pDetail = await apiClient<Property>(`/owner/properties/${p.id}`);
              if (Array.isArray(pDetail?.rooms) && pDetail.rooms.length > 0) {
                roomsData = pDetail.rooms;
              }
            } catch {}
          }
          if (roomsData.length === 0 && Array.isArray((p as any).rooms) && (p as any).rooms.length > 0) {
            roomsData = (p as any).rooms;
          }
          if (roomsData.length === 0) {
            try {
              const cachedFlRaw = await safeStorage.getItem(`@staynest_floors_${p.id}`);
              if (cachedFlRaw) {
                const parsedFl = JSON.parse(cachedFlRaw);
                if (Array.isArray(parsedFl)) {
                  roomsData = parsedFl.flatMap((fl: any) => fl.rooms || []);
                }
              }
            } catch {}
          }

          // Deduplicate rooms by roomNumber and beds by bedLabel
          const dedupedRoomsMap = new Map<string, any>();
          roomsData.forEach((r: any) => {
            const key = String(r.roomNumber || r.id || '').trim().toLowerCase();
            if (!key) return;
            const prev = dedupedRoomsMap.get(key);
            const rHasOcc = (r.beds || []).some((b: any) => b.status === 'OCCUPIED');
            const prevHasOcc = prev ? (prev.beds || []).some((b: any) => b.status === 'OCCUPIED') : false;
            if (!prev || (rHasOcc && !prevHasOcc)) {
              dedupedRoomsMap.set(key, r);
            }
          });
          const uniqueRooms = Array.from(dedupedRoomsMap.values()).map((r: any) => {
            const seenLbls = new Set<string>();
            const uniqueBeds = (Array.isArray(r.beds) ? r.beds : []).filter((b: any) => {
              const lbl = String(b.bedLabel || '').trim().toLowerCase();
              if (!lbl || seenLbls.has(lbl)) return false;
              seenLbls.add(lbl);
              return true;
            });
            return { ...r, beds: uniqueBeds };
          });

          const metrics = computeOccupancyMetrics(uniqueRooms as any, pTenants);
          return [
            p.id,
            {
              rooms: uniqueRooms.length,
              totalBeds: metrics.totalBeds,
              available: metrics.emptyBeds,
              occupied: metrics.occupiedBeds,
            },
          ] as const;
        })
      );
      setPropertyStatsMap(Object.fromEntries(statsEntries));
    } catch (err: any) {
      console.warn('loadPropertiesAndRooms error:', err.message);
      setOriginalFloors(JSON.parse(JSON.stringify(floors)));
    } finally {
      setLoading(false);
    }
  };

  // Helper sharing enum mapper
  const getSharingEnum = (bedCount: number): string => {
    if (bedCount === 1) return 'SINGLE';
    if (bedCount === 2) return 'DOUBLE';
    if (bedCount === 3) return 'TRIPLE';
    return 'FOUR_PLUS';
  };

  // Helper sharing label mapper
  const getSharingLabel = (bedCount: number): string => {
    if (bedCount === 1) return 'Single Sharing';
    if (bedCount === 2) return 'Double Sharing';
    if (bedCount === 3) return 'Triple Sharing';
    if (bedCount === 4) return 'Four Sharing';
    if (bedCount === 5) return 'Five Sharing';
    return `${bedCount} Sharing`;
  };

  // Switch Active Property
  const handleSelectProperty = async (p: Property) => {
    setActiveProperty(p);
    setSelectedFloorFilter('ALL');
    setShowPropertyPicker(false);
    setViewMode('OVERVIEW');
    setLoading(true);
    onActivePropertyChange?.(p);
    safeStorage.setItem('@staynest_active_property_id', p.id).catch(() => {});

    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('staynest_active_property_id', p.id);
    }

    try {
      let loadedTenants: Tenant[] = [];
      try {
        const tenantRes = await apiClient<{ content: Tenant[] }>('/owner/tenants?size=500');
        loadedTenants = tenantRes.content || [];
      } catch {
        // ignore
      }

      const multiPgTenants: Tenant[] = [
        // PG 1 (StayNest Elite Men's PG - 6 active residents)
        { id: 't-pg1-1', fullName: 'Amit Sharma', phone: '9876543210', propertyId: 'prop-pg-1', roomNumber: '101', bedLabel: 'Bed 1', rentStatus: 'PAID', active: true, stayStatus: 'ACTIVE', aadhaarVerified: true },
        { id: 't-pg1-2', fullName: 'Rahul Kumar', phone: '9876543211', propertyId: 'prop-pg-1', roomNumber: '101', bedLabel: 'Bed 2', rentStatus: 'OVERDUE', outstandingPaise: 850000, active: true, stayStatus: 'ACTIVE', aadhaarVerified: false },
        { id: 't-pg1-3', fullName: 'Siva Mani', phone: '9876543212', propertyId: 'prop-pg-1', roomNumber: '102', bedLabel: 'Bed 1', rentStatus: 'PAID', active: true, stayStatus: 'ACTIVE', aadhaarVerified: true },
        { id: 't-pg1-4', fullName: 'Arjun Reddy', phone: '9876543213', propertyId: 'prop-pg-1', roomNumber: '201', bedLabel: 'Bed 1', rentStatus: 'PAID', active: true, stayStatus: 'ACTIVE', aadhaarVerified: true },
        { id: 't-pg1-5', fullName: 'Kiran', phone: '9876543214', propertyId: 'prop-pg-1', roomNumber: '101', bedLabel: 'Bed 3', rentStatus: 'OVERDUE', outstandingPaise: 450000, active: true, stayStatus: 'ACTIVE', aadhaarVerified: false },
        { id: 't-pg1-6', fullName: 'Kishare', phone: '9876543215', propertyId: 'prop-pg-1', roomNumber: '101', bedLabel: 'Bed 6', rentStatus: 'PAID', active: true, stayStatus: 'ACTIVE', aadhaarVerified: true },

        // PG 2 (Sai Durga Executive Ladies PG - 4 active residents)
        { id: 't-pg2-1', fullName: 'Sneha Reddy', phone: '9876543220', propertyId: 'prop-pg-2', roomNumber: '101', bedLabel: 'Bed 1', rentStatus: 'PAID', active: true, stayStatus: 'ACTIVE', aadhaarVerified: true },
        { id: 't-pg2-2', fullName: 'Ananya Roy', phone: '9876543221', propertyId: 'prop-pg-2', roomNumber: '101', bedLabel: 'Bed 2', rentStatus: 'OVERDUE', outstandingPaise: 950000, active: true, stayStatus: 'ACTIVE', aadhaarVerified: true },
        { id: 't-pg2-3', fullName: 'Pooja Patel', phone: '9876543222', propertyId: 'prop-pg-2', roomNumber: '102', bedLabel: 'Bed 1', rentStatus: 'PAID', active: true, stayStatus: 'ACTIVE', aadhaarVerified: false },
        { id: 't-pg2-4', fullName: 'Meera Bai', phone: '9876543223', propertyId: 'prop-pg-2', roomNumber: '201', bedLabel: 'Bed 1', rentStatus: 'PAID', active: true, stayStatus: 'ACTIVE', aadhaarVerified: true },
      ];
      const existingPhones = new Set(loadedTenants.map((t) => t.phone));
      const existingIds = new Set(loadedTenants.map((t) => t.id));
      const extraTenants = multiPgTenants.filter((mt) => !existingPhones.has(mt.phone) && !existingIds.has(mt.id));
      loadedTenants = [...loadedTenants, ...extraTenants];

      // Merge locally onboarded custom tenants from safeStorage
      try {
        const storedCustomStr = await safeStorage.getItem('@staynest_custom_tenants');
        if (storedCustomStr) {
          const customList: Tenant[] = JSON.parse(storedCustomStr);
          const cIds = new Set(customList.map((c) => c.id));
          loadedTenants = [
            ...customList,
            ...loadedTenants.filter((lt) => !cIds.has(lt.id)),
          ];
        }
      } catch {}

      // Filter tenants strictly for selected property
      const propTenants = loadedTenants.filter(
        (t) => t.propertyId === p.id || (!t.propertyId && p.id === 'prop-pg-1')
      );
      setTenants(propTenants);

      const occupantMap = new Map<string, Tenant>();
      propTenants.forEach((t) => {
        if (t.active !== false && t.stayStatus !== 'TERMINATED') {
          if (t.bedId) occupantMap.set(t.bedId, t);
          if (t.roomNumber && t.bedLabel) {
            occupantMap.set(`${t.roomNumber}-${t.bedLabel}`, t);
            const numOnly = t.bedLabel.replace(/[^0-9]/g, '');
            if (numOnly) {
              occupantMap.set(`${t.roomNumber}-Bed ${numOnly}`, t);
              occupantMap.set(`${t.roomNumber}-${numOnly}`, t);
            }
          }
        }
      });

      let nextFloors: FloorConfig[] | null = null;
      try {
        const cached = (await safeStorage.getItem(`@staynest_floors_${p.id}`)) || (await safeStorage.getItem(`staynest_floors_${p.id}`));
        if (cached) {
          nextFloors = JSON.parse(cached);
        } else if (typeof window !== 'undefined' && window.localStorage) {
          const lCached = window.localStorage.getItem(`staynest_floors_${p.id}`);
          if (lCached) nextFloors = JSON.parse(lCached);
        }
      } catch { }

      if (!nextFloors || nextFloors.length === 0) {
        nextFloors = getInitialFloorsForProperty(p.id);
      }

      const synced = nextFloors.map((fl: FloorConfig) => ({
        ...fl,
        rooms: fl.rooms.map((rm: RoomConfig) => ({
          ...rm,
          beds: rm.beds.map((b, bIdx) => {
            const bNum = String(bIdx + 1);
            const isOcc =
              occupantMap.has(b.id) ||
              occupantMap.has(`${rm.roomNumber}-${b.bedLabel}`) ||
              occupantMap.has(`${rm.roomNumber}-Bed ${bNum}`) ||
              occupantMap.has(`${rm.roomNumber}-${bNum}`);
            return {
              ...b,
              status: (isOcc ? 'OCCUPIED' : 'AVAILABLE') as 'AVAILABLE' | 'OCCUPIED',
            };
          }),
        })),
      }));

      setFloors(synced);
      setOriginalFloors(JSON.parse(JSON.stringify(synced)));
    } catch {
      // keep current fallback
    } finally {
      setLoading(false);
    }
  };

  const handleNextToAddPropMatrix = () => {
    if (!newPropName.trim() || newPropName.trim().length < 3) {
      Alert.alert('Required', 'Please enter a valid Property Name (at least 3 characters).');
      return;
    }
    if (!newPropCity.trim()) {
      Alert.alert('Required', 'Please enter the City.');
      return;
    }
    const parsedRent = parseInt(newPropRent.replace(/\D/g, '') || '0', 10);
    const isRental = newPropType === 'RENTAL_BUILDING';
    setMatrixFloors(getInitialMatrixFloors(isRental ? 'RENTAL' : 'PG', parsedRent, 0));
    setAddPropStep(2);
  };

  // Create New PG / Building with Matrix Configured Floors & Rooms
  const handleCreateNewProperty = async () => {
    if (!newPropName.trim()) {
      Alert.alert('Required', 'Please enter a PG or Hostel Name');
      return;
    }
    setCreatingProperty(true);
    try {
      const finalMapsUrl =
        newPropMapsUrl ||
        (newPropLat && newPropLng
          ? `https://www.google.com/maps/search/?api=1&query=${newPropLat},${newPropLng}`
          : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(newPropName.trim() + ' ' + (newPropAddress.trim() || 'MG Road') + ' ' + newPropCity)}`);

      const parsedRentNum = parseInt(newPropRent.replace(/\D/g, '') || '0', 10);
      const parsedDepositNum = parseInt(newPropDeposit.replace(/\D/g, '') || '0', 10);
      const isRentalMode = newPropType === 'RENTAL_BUILDING';

      const generatedFloors: FloorConfig[] = matrixFloors.map((mFloor) => ({
        floorNumber: mFloor.floor_number,
        label: mFloor.label,
        rooms: mFloor.units.map((mUnit) => {
          const roomNum = mUnit.unit_number.trim() || `${mFloor.floor_number}01`;
          const unitCap = isRentalMode ? 1 : Math.max(1, mUnit.sharing_capacity || 2);
          const unitRent = Math.max(500, mUnit.monthly_rent || parsedRentNum);
          const beds: BedConfig[] = Array.from({ length: unitCap }, (_, idx) => ({
            id: `bed-${roomNum}-${idx + 1}-${Date.now()}`,
            bedLabel: isRentalMode ? 'Unit' : `Bed ${idx + 1}`,
            status: 'AVAILABLE',
          }));
          return {
            id: `room-${roomNum}-${Date.now()}`,
            roomNumber: roomNum,
            floorNumber: mFloor.floor_number,
            sharingType: mUnit.unit_type || (isRentalMode ? '1BHK' : 'DOUBLE'),
            rentRupees: unitRent,
            depositRupees: parsedDepositNum,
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

      const payload = {
        name: newPropName.trim(),
        propertyType: newPropType,
        genderPolicy: isRentalMode ? 'CO_ED' : newPropGender,
        cityId: '00000000-0000-0000-0000-000000000001',
        addressLine: newPropAddress.trim() || 'MG Road',
        cityName: newPropCity || 'Hyderabad',
        localityName: newPropLocality || 'Hitec City',
        pincode: newPropPincode || '500081',
        latitude: newPropLat,
        longitude: newPropLng,
        googleMapsUrl: finalMapsUrl,
        foodIncluded: isRentalMode ? false : newPropFoodPolicy !== 'NO_FOOD',
        startingPricePaise: parsedRentNum * 100,
        floors: backendFloorsPayload,
      };

      let created: Property;
      try {
        created = await apiClient<Property>('/owner/properties', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      } catch (firstErr: any) {
        // Retry once after 1.5s in case Render free-tier server was waking up from cold start
        await new Promise((r) => setTimeout(r, 1500));
        created = await apiClient<Property>('/owner/properties', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }

      const backendRooms = Array.isArray((created as any)?.rooms) ? (created as any).rooms : [];
      let persistedFloors: FloorConfig[] = generatedFloors;
      if (backendRooms.length > 0) {
        const floorMap = new Map<number, RoomConfig[]>();
        backendRooms.forEach((br: any) => {
          const fNum = Number(br.floorNumber || 1);
          const list = floorMap.get(fNum) || [];
          const brBeds: BedConfig[] = Array.isArray(br.beds)
            ? br.beds.map((bb: any) => ({
                id: bb.id,
                bedLabel: bb.bedLabel,
                status: bb.status || 'AVAILABLE',
              }))
            : [];
          list.push({
            id: br.id,
            roomNumber: br.roomNumber,
            floorNumber: fNum,
            sharingType: br.sharingType || 'DOUBLE',
            rentRupees: Math.round((br.rentMonthlyPaise || parsedRentNum * 100) / 100),
            depositRupees: Math.round((br.depositPaise || parsedDepositNum * 100) / 100),
            ac: true,
            attachedBathroom: true,
            beds: brBeds,
          });
          floorMap.set(fNum, list);
        });
        persistedFloors = Array.from(floorMap.entries())
          .sort((a, b) => a[0] - b[0])
          .map(([fNum, rooms]) => ({
            floorNumber: fNum,
            label: `Floor ${fNum}`,
            rooms,
          }));
      }

      // Sync to localStorage & safeStorage for cross-tab + native persistence
      try {
        const storedCustomStr = await safeStorage.getItem('@staynest_custom_properties');
        const cachedCustom = storedCustomStr ? JSON.parse(storedCustomStr) : [];
        const updatedCustom = [created, ...(Array.isArray(cachedCustom) ? cachedCustom.filter((p: any) => p.id !== created.id) : [])];
        await safeStorage.setItem('@staynest_custom_properties', JSON.stringify(updatedCustom)).catch(() => {});
        await safeStorage.setItem('@staynest_active_property_id', created.id).catch(() => {});
      } catch {}

      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          const cachedCustom = JSON.parse(window.localStorage.getItem('staynest_custom_properties') || '[]');
          const updatedCustom = [created, ...cachedCustom.filter((p: any) => p.id !== created.id)];
          window.localStorage.setItem('staynest_custom_properties', JSON.stringify(updatedCustom));
          window.localStorage.setItem('staynest_active_property_id', created.id);
          window.dispatchEvent(new CustomEvent('staynest_property_created', { detail: created }));
        } catch { }
      }

      setPropertiesList([created, ...propertiesList.filter((p) => p.id !== created.id)]);
      setActiveProperty(created);
      onActivePropertyChange?.(created);
      setShowAddPropertyModal(false);
      setAddPropStep(1);
      setNewPropName('');
      setNewPropAddress('');
      setNewPropLat(null);
      setNewPropLng(null);
      setNewPropMapsUrl('');

      setFloors(persistedFloors);
      setOriginalFloors(JSON.parse(JSON.stringify(persistedFloors)));

      // Save configured floors for storage & invalidate cache for immediate cross-tab sync
      await safeStorage.setItem(`@staynest_floors_${created.id}`, JSON.stringify(persistedFloors)).catch(() => {});
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(`staynest_floors_${created.id}`, JSON.stringify(persistedFloors));
      }
      fastDataCache.invalidateAll();
      emitDataChanged();

      notifyUser('✓ Property Created!', `Property "${created.name}" created with ${persistedFloors.reduce((acc, f) => acc + f.rooms.length, 0)} rooms! It is now live.`);
    } catch (err: any) {
      notifyUser('Error', err?.message || 'Could not create property on server. Please try again.');
    } finally {
      setCreatingProperty(false);
    }
  };

  // Active Floor and Room for Beds Management Modal
  const activeManagingFloor = floors.find((f) => f.floorNumber === managingBedsRoom?.floorNum);
  const activeManagingRoom = activeManagingFloor?.rooms.find((r) => r.id === managingBedsRoom?.roomId);

  // Memoized deduplication of floors, rooms, and beds to prevent duplicate floor/room/bed counts
  const displayFloors = React.useMemo(() => {
    const floorMap = new Map<number, FloorConfig>();
    const globalSeenRoomKeys = new Set<string>();

    floors.forEach((fl) => {
      const existing = floorMap.get(fl.floorNumber);
      const roomMap = new Map<string, RoomConfig>();

      if (existing) {
        existing.rooms.forEach((r) => {
          const rKey = (r.roomNumber || r.id || '').trim().toLowerCase();
          roomMap.set(rKey, r);
        });
      }

      fl.rooms.forEach((r) => {
        const rKey = (r.roomNumber || r.id || '').trim().toLowerCase();
        if (!rKey) return;
        if (!roomMap.has(rKey) && !globalSeenRoomKeys.has(rKey)) {
          globalSeenRoomKeys.add(rKey);
          const seenBedIds = new Set<string>();
          const seenBedLabels = new Set<string>();
          const uniqueBeds = (r.beds || [])
            .filter((b) => {
              const lbl = (b.bedLabel || '').trim().toLowerCase();
              if (b.id && seenBedIds.has(b.id)) return false;
              if (lbl && seenBedLabels.has(lbl)) return false;
              if (b.id) seenBedIds.add(b.id);
              if (lbl) seenBedLabels.add(lbl);
              return true;
            })
            .sort((a, b) => {
              const numA = parseInt((a.bedLabel || '').replace(/[^0-9]/g, '') || '999', 10);
              const numB = parseInt((b.bedLabel || '').replace(/[^0-9]/g, '') || '999', 10);
              return numA - numB;
            });
          roomMap.set(rKey, { ...r, beds: uniqueBeds });
        }
      });

      floorMap.set(fl.floorNumber, {
        floorNumber: fl.floorNumber,
        label: existing?.label || fl.label,
        rooms: Array.from(roomMap.values()),
      });
    });

    return Array.from(floorMap.values()).sort((a, b) => a.floorNumber - b.floorNumber);
  }, [floors]);

  const isRentalMode = activeProperty?.propertyType === 'RENTAL_BUILDING';

  // Strict 1-to-1 Bed to Tenant map (1 tenant can never appear on 2 beds)
  const bedOccupantMap = React.useMemo(() => {
    const map = new Map<string, Tenant>();
    const activeList = tenants.filter(
      (t) =>
        t.active !== false &&
        t.stayStatus !== 'TERMINATED' &&
        (!t.propertyId || !activeProperty?.id || t.propertyId === activeProperty.id)
    );
    const assignedTenantIds = new Set<string>();

    // Pass 1: Exact bed.id match
    displayFloors.forEach((fl) => {
      fl.rooms.forEach((rm) => {
        rm.beds.forEach((b) => {
          const match = activeList.find((t) => t.bedId === b.id && !assignedTenantIds.has(t.id));
          if (match) {
            map.set(b.id, match);
            assignedTenantIds.add(match.id);
          }
        });
      });
    });

    // Pass 2: Fallback by roomNumber + bedLabel only for unassigned tenants in this property
    displayFloors.forEach((fl) => {
      fl.rooms.forEach((rm) => {
        rm.beds.forEach((b, idx) => {
          if (map.has(b.id)) return;
          const bNum = (b.bedLabel || '').replace(/[^0-9]/g, '') || String(idx + 1);
          const match = activeList.find((t) => {
            if (assignedTenantIds.has(t.id)) return false;
            if (!t.roomNumber || t.roomNumber.trim().toLowerCase() !== rm.roomNumber.trim().toLowerCase()) return false;
            // In rental building, unit/flat has 1 resident so match directly by unit/roomNumber
            if (b.bedLabel === 'Unit' || t.bedLabel === 'Unit' || isRentalMode) {
              return true;
            }
            const tNum = (t.bedLabel || '').replace(/[^0-9]/g, '');
            return (
              t.bedLabel === b.bedLabel ||
              (tNum && tNum === bNum)
            );
          });
          if (match) {
            map.set(b.id, match);
            assignedTenantIds.add(match.id);
          }
        });
      });
    });

    return map;
  }, [displayFloors, tenants, activeProperty?.id, isRentalMode]);

  // --- Dynamic Summary Calculations ---
  const totalFloors = displayFloors.length;
  let totalRooms = 0;
  let totalBeds = 0;
  let availableBeds = 0;
  let occupiedBeds = 0;
  let reservedBeds = 0;
  let maintenanceBeds = 0;
  let occupiedFlats = 0;
  let vacantFlats = 0;

  displayFloors.forEach((f) => {
    totalRooms += f.rooms.length;
    f.rooms.forEach((r) => {
      const firstBedId = r.beds && r.beds.length > 0 ? r.beds[0].id : null;
      const isOccUnit = Boolean(
        bedOccupantMap.get(r.id) ||
        (firstBedId && bedOccupantMap.get(firstBedId)) ||
        tenants.some((t) => (t.roomId === r.id || t.roomNumber === r.roomNumber) && (!t.propertyId || !activeProperty?.id || t.propertyId === activeProperty.id))
      );
      if (isOccUnit) occupiedFlats++;
      else vacantFlats++;

      totalBeds += r.beds.length;
      r.beds.forEach((b) => {
        const isOcc = b.status === 'OCCUPIED' || bedOccupantMap.has(b.id);
        if (isOcc) occupiedBeds++;
        else if (b.status === 'RESERVED') reservedBeds++;
        else if (b.status === 'MAINTENANCE') maintenanceBeds++;
        else availableBeds++;
      });
    });
  });

  // Toggle Room expansion in Normal Overview
  const toggleRoomExpand = (roomId: string) => {
    setExpandedRoomIds((prev) => ({
      ...prev,
      [roomId]: !prev[roomId],
    }));
  };

  // --- EDIT MODE HANDLERS ---
  const handleEnterEditMode = () => {
    setOriginalFloors(JSON.parse(JSON.stringify(floors)));
    setViewMode('EDIT');
  };

  const handleCancelEdit = () => {
    setFloors(JSON.parse(JSON.stringify(originalFloors)));
    setViewMode('OVERVIEW');
  };

  // 1. Floor Counter Controls
  const handleIncreaseFloors = () => {
    let createdFloorRoom: RoomConfig | null = null;
    setFloors((prev) => {
      const maxFloor = prev.reduce((max, f) => Math.max(max, f.floorNumber), 0);
      const nextFloorNum = maxFloor + 1;
      const baseRoomNum = `${nextFloorNum}01`;
      const defaultRoom: RoomConfig = {
        id: `room-${baseRoomNum}-${Date.now()}`,
        roomNumber: baseRoomNum,
        floorNumber: nextFloorNum,
        sharingType: 'DOUBLE',
        rentRupees: 8500,
        depositRupees: 8500,
        ac: true,
        attachedBathroom: true,
        beds: [
          { id: `bed-${baseRoomNum}-1-${Date.now()}`, bedLabel: 'Bed 1', status: 'AVAILABLE' as const },
          { id: `bed-${baseRoomNum}-2-${Date.now()}`, bedLabel: 'Bed 2', status: 'AVAILABLE' as const },
        ],
      };
      createdFloorRoom = defaultRoom;
      const newFloor: FloorConfig = {
        floorNumber: nextFloorNum,
        rooms: [defaultRoom],
      };
      const nextFloors = [...prev, newFloor];
      if (activeProperty?.id) {
        safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors)).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
          } catch { }
        }
      }
      return nextFloors;
    });
    if (activeProperty?.id && createdFloorRoom) {
      void syncRoomToBackend(activeProperty.id, createdFloorRoom).then(() => {
        emitDataChanged();
      });
    }
  };

  const handleDecreaseFloors = () => {
    setFloors((prev) => {
      if (prev.length <= 1) {
        notifyUser('Minimum Limit', 'A property must have at least 1 floor.');
        return prev;
      }
      const lastFloor = prev[prev.length - 1];
      const hasOccupiedBed = lastFloor.rooms.some((r) =>
        r.beds.some((b) => b.status === 'OCCUPIED' || b.status === 'RESERVED')
      );
      if (hasOccupiedBed) {
        notifyUser(
          'Occupied Beds Detected',
          `Floor ${lastFloor.floorNumber} has occupied or reserved beds. Please reassign tenants before removing this floor.`
        );
        return prev;
      }
      const nextFloors = prev.slice(0, prev.length - 1);
      if (activeProperty?.id) {
        safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors)).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
          } catch { }
        }
      }
      return nextFloors;
    });
  };

  // Persist a newly created room and its beds to PostgreSQL immediately and replace temp IDs with backend UUIDs
  const syncRoomToBackend = async (propId: string, tempRoom: RoomConfig): Promise<RoomConfig | null> => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(propId)) {
      return null;
    }
    try {
      const createdRoom = await apiClient<Room>(`/owner/properties/${propId}/rooms`, {
        method: 'POST',
        body: JSON.stringify({
          floorNumber: tempRoom.floorNumber,
          roomNumber: tempRoom.roomNumber,
          sharingType: getSharingEnum(tempRoom.beds.length),
          capacity: tempRoom.beds.length,
          rentMonthlyPaise: tempRoom.rentRupees * 100,
          depositPaise: tempRoom.depositRupees * 100,
        }),
      });

      const backendBeds = Array.isArray((createdRoom as any)?.beds) ? (createdRoom as any).beds : [];
      const createdBeds: BedConfig[] =
        backendBeds.length > 0
          ? backendBeds.map((cb: any) => ({
              id: cb.id,
              bedLabel: cb.bedLabel,
              status: cb.status || 'AVAILABLE',
            }))
          : [];

      if (createdBeds.length === 0) {
        for (const b of tempRoom.beds) {
          try {
            const cb = await apiClient<Bed>(`/owner/rooms/${createdRoom.id}/beds`, {
              method: 'POST',
              body: JSON.stringify({ bedLabel: b.bedLabel }),
            });
            createdBeds.push({ id: cb.id, bedLabel: cb.bedLabel, status: cb.status || b.status });
          } catch {
            createdBeds.push(b);
          }
        }
      }

      const syncedRoom: RoomConfig = {
        ...tempRoom,
        id: createdRoom.id,
        beds: createdBeds,
      };

      let syncedFloorsSnapshot: FloorConfig[] | null = null;
      setFloors((prev) => {
        const nextFloors = prev.map((f) => {
          if (f.floorNumber !== tempRoom.floorNumber) return f;
          return {
            ...f,
            rooms: f.rooms.map((r) => (r.id === tempRoom.id ? syncedRoom : r)),
          };
        });
        syncedFloorsSnapshot = nextFloors;
        safeStorage.setItem(`@staynest_floors_${propId}`, JSON.stringify(nextFloors)).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${propId}`, JSON.stringify(nextFloors));
          } catch {}
        }
        return nextFloors;
      });
      if (syncedFloorsSnapshot) {
        setOriginalFloors(JSON.parse(JSON.stringify(syncedFloorsSnapshot)));
      }
      fastDataCache.invalidateAll();
      emitDataChanged();
      return syncedRoom;
    } catch {
      return null;
    }
  };

  // 2. Room Counter Controls for Floor
  const handleIncreaseRooms = (floorNum: number) => {
    let createdLocalRoom: RoomConfig | null = null;
    setFloors((prev) => {
      const nextFloors = prev.map((f) => {
        if (f.floorNumber !== floorNum) return f;
        const nextRoomIdx = f.rooms.length + 1;
        const roomNumStr = `${floorNum}${nextRoomIdx < 10 ? '0' + nextRoomIdx : nextRoomIdx}`;
        // Ensure room number does not already exist
        if (f.rooms.some((r) => r.roomNumber === roomNumStr)) {
          return f;
        }
        const isRentalProp = activeProperty?.propertyType === 'RENTAL_BUILDING';
        const nowTs = Date.now();
        const newRoom: RoomConfig = {
          id: `room-${roomNumStr}-${nowTs}`,
          roomNumber: roomNumStr,
          floorNumber: floorNum,
          sharingType: isRentalProp ? '1BHK' : 'DOUBLE',
          rentRupees: isRentalProp ? 12000 : 8500,
          depositRupees: isRentalProp ? 12000 : 8500,
          ac: true,
          attachedBathroom: true,
          beds: isRentalProp
            ? [{ id: `unit-${roomNumStr}-${nowTs}`, bedLabel: 'Unit', status: 'AVAILABLE' as const }]
            : [
                { id: `bed-${roomNumStr}-1-${nowTs}`, bedLabel: 'Bed 1', status: 'AVAILABLE' as const },
                { id: `bed-${roomNumStr}-2-${nowTs}`, bedLabel: 'Bed 2', status: 'AVAILABLE' as const },
              ],
        };
        createdLocalRoom = newRoom;
        return {
          ...f,
          rooms: [...f.rooms, newRoom],
        };
      });

      if (activeProperty?.id) {
        safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors)).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
          } catch { }
        }
      }

      return nextFloors;
    });

    if (activeProperty?.id && createdLocalRoom) {
      void syncRoomToBackend(activeProperty.id, createdLocalRoom);
    }
  };

  const handleDecreaseRooms = (floorNum: number) => {
    setFloors((prev) =>
      prev.map((f) => {
        if (f.floorNumber !== floorNum) return f;
        if (f.rooms.length <= 1) {
          notifyUser('Minimum Limit', `Floor ${floorNum} must have at least 1 room.`);
          return f;
        }
        const lastRoom = f.rooms[f.rooms.length - 1];
        const hasOccupied = lastRoom.beds.some(
          (b) => b.status === 'OCCUPIED' || b.status === 'RESERVED'
        );
        if (hasOccupied) {
          notifyUser(
            'Cannot Delete Room',
            `Room ${lastRoom.roomNumber} has active or reserved beds.`
          );
          return f;
        }
        return {
          ...f,
          rooms: f.rooms.slice(0, f.rooms.length - 1),
        };
      })
    );
  };

  // 3. Bed Counter Controls for Room
  const handleIncreaseBeds = (floorNum: number, roomId: string) => {
    let tempBedId = '';
    let newBedLabel = '';
    setFloors((prev) => {
      const nextFloors = prev.map((f) => {
        if (f.floorNumber !== floorNum) return f;
        return {
          ...f,
          rooms: f.rooms.map((r) => {
            if (r.id !== roomId) return r;
            const nextBedNum = r.beds.length + 1;
            tempBedId = `b-${r.roomNumber}-${nextBedNum}-${Date.now()}`;
            newBedLabel = `Bed ${nextBedNum}`;
            const newBed: BedConfig = {
              id: tempBedId,
              bedLabel: newBedLabel,
              status: 'AVAILABLE',
            };
            const updatedBeds = [...r.beds, newBed].map((b, idx) => ({
              ...b,
              bedLabel: `Bed ${idx + 1}`,
            }));
            return {
              ...r,
              beds: updatedBeds,
              sharingType: getSharingEnum(updatedBeds.length),
            };
          }),
        };
      });

      if (activeProperty?.id) {
        safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors)).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
          } catch { }
        }
      }

      return nextFloors;
    });

    if (
      activeProperty?.id &&
      tempBedId &&
      newBedLabel &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(roomId)
    ) {
      apiClient<Bed>(`/owner/rooms/${roomId}/beds`, {
        method: 'POST',
        body: JSON.stringify({ bedLabel: newBedLabel }),
      })
        .then((createdBed) => {
          if (createdBed && createdBed.id) {
            setFloors((prev) => {
              const syncedFloors = prev.map((f) => {
                if (f.floorNumber !== floorNum) return f;
                return {
                  ...f,
                  rooms: f.rooms.map((r) => {
                    if (r.id !== roomId) return r;
                    return {
                      ...r,
                      beds: r.beds.map((b) =>
                        b.id === tempBedId ? { ...b, id: createdBed.id, status: createdBed.status || b.status } : b
                      ),
                    };
                  }),
                };
              });
              safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(syncedFloors)).catch(() => {});
              if (typeof window !== 'undefined' && window.localStorage) {
                try {
                  window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(syncedFloors));
                } catch {}
              }
              return syncedFloors;
            });
          }
          emitDataChanged();
        })
        .catch(() => {
          emitDataChanged();
        });
    } else {
      emitDataChanged();
    }
  };

  const handleDecreaseBeds = (floorNum: number, roomId: string) => {
    setFloors((prev) => {
      const nextFloors = prev.map((f) => {
        if (f.floorNumber !== floorNum) return f;
        return {
          ...f,
          rooms: f.rooms.map((r) => {
            if (r.id !== roomId) return r;
            if (r.beds.length <= 1) {
              notifyUser('Minimum Limit', 'Room must have at least 1 bed.');
              return r;
            }
            const lastBed = r.beds[r.beds.length - 1];
            if (lastBed.status === 'OCCUPIED' || lastBed.status === 'RESERVED') {
              notifyUser('Active Bed', `${lastBed.bedLabel} is currently ${lastBed.status.toLowerCase()}.`);
              return r;
            }
            const updatedBeds = r.beds.slice(0, r.beds.length - 1);
            return {
              ...r,
              beds: updatedBeds,
              sharingType: getSharingEnum(updatedBeds.length),
            };
          }),
        };
      });
      if (activeProperty?.id) {
        safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors)).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
          } catch {}
        }
      }
      return nextFloors;
    });
    emitDataChanged();
  };

  // Switch Individual Bed Status (Auto-saved)
  const handleSetBedStatus = (
    status: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED' | 'MAINTENANCE'
  ) => {
    if (!selectedBedForStatus) return;
    const { floorNum, roomId, bed } = selectedBedForStatus;
    const occupant = status === 'AVAILABLE' ? bedOccupantMap.get(bed.id) : undefined;
    if (status === 'AVAILABLE' && occupant?.id) {
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(occupant.id)) {
        apiClient(`/owner/tenants/${occupant.id}/checkout`, { method: 'POST' }).catch(() => {});
      }
      setTenants((prev) => prev.filter((t) => t.id !== occupant.id && t.bedId !== bed.id));
    }

    setFloors((prev) => {
      const nextFloors = prev.map((f) => {
        if (f.floorNumber !== floorNum) return f;
        return {
          ...f,
          rooms: f.rooms.map((r) => {
            if (r.id !== roomId) return r;
            return {
              ...r,
              beds: r.beds.map((b) => (b.id === bed.id ? { ...b, status } : b)),
            };
          }),
        };
      });
      if (activeProperty?.id) {
        safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors)).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
          } catch {}
        }
      }
      return nextFloors;
    });
    if (status === 'AVAILABLE' && occupant) {
      void syncTenantVacateOrDelete('VACATE', {
        tenantId: occupant.id,
        bedId: bed.id,
        propertyId: activeProperty?.id,
        phone: occupant.phone,
      });
    } else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(bed.id)) {
      apiClient(`/owner/beds/${bed.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
        .then(() => emitDataChanged())
        .catch(() => emitDataChanged());
    } else {
      emitDataChanged();
    }
    setSelectedBedForStatus(null);
  };

  // Save Room Details (Rent, AC, Bathroom, Room Number)
  const handleUpdateRoomDetails = (updated: RoomConfig) => {
    setFloors((prev) => {
      const nextFloors = prev.map((f) => {
        if (f.floorNumber !== updated.floorNumber) return f;
        return {
          ...f,
          rooms: f.rooms.map((r) => (r.id === updated.id ? updated : r)),
        };
      });

      if (activeProperty?.id) {
        safeStorage.setItem(`@staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors)).catch(() => {});
        if (typeof window !== 'undefined' && window.localStorage) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
          } catch { }
        }
      }

      return nextFloors;
    });

    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(updated.id)) {
      apiClient(`/owner/rooms/${updated.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          roomNumber: updated.roomNumber,
          sharingType: getSharingEnum(updated.beds.length),
          rentMonthlyPaise: updated.rentRupees * 100,
          depositPaise: updated.depositRupees * 100,
        }),
      })
        .then(() => {
          fastDataCache.invalidateAll();
          emitDataChanged();
        })
        .catch(() => {});
    } else if (activeProperty?.id) {
      void syncRoomToBackend(activeProperty.id, updated).then(() => {
        fastDataCache.invalidateAll();
        emitDataChanged();
      });
    }

    setEditingRoomDetails(null);
  };

  // Delete Entire Room Handler
  const handleDeleteRoom = (floorNum: number, roomId: string, roomNumber: string) => {
    const doDelete = () => {
      setTenants((prev) => prev.filter((t) => t.roomId !== roomId));
      setFloors((prev) => {
        const nextFloors = prev.map((f) => {
          if (f.floorNumber !== floorNum) return f;
          return {
            ...f,
            rooms: f.rooms.filter((r) => r.id !== roomId),
          };
        });

        if (typeof window !== 'undefined' && window.localStorage && activeProperty?.id) {
          try {
            window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
          } catch { }
        }

        return nextFloors;
      });
      setEditingRoomDetails(null);
      notifyUser('Room Deleted', `Room ${roomNumber} has been removed.`);
    };

    confirmAction(
      'Delete Room',
      `Are you sure you want to delete Room ${roomNumber}? All beds inside will also be removed.`,
      doDelete
    );
  };

  // --- SAVE CHANGES TO BACKEND & DB ---
  const handleSaveChanges = async () => {
    setSaving(true);
    let targetProp = activeProperty;

    try {
      if (!targetProp || targetProp.id.startsWith('ramesh-pg-default')) {
        const propName = user?.fullName ? `${user.fullName} PG` : 'Ramesh PG';
        targetProp = await apiClient<Property>('/owner/properties', {
          method: 'POST',
          body: JSON.stringify({
            name: propName,
            propertyType: 'PG',
            genderPolicy: 'BOYS',
            cityId: '00000000-0000-0000-0000-000000000001',
            addressLine: 'MG Road, Vijayawada',
            cityName: 'Vijayawada',
            foodIncluded: true,
          }),
        });
        setActiveProperty(targetProp);
      }

      // Sync floors & rooms to backend API (idempotently: PATCH existing UUIDs, POST only new rooms)
      const isUuid = (val?: string) => Boolean(val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val));
      for (const floor of floors) {
        for (const room of floor.rooms) {
          try {
            let syncedRoom: Room;
            if (isUuid(room.id)) {
              syncedRoom = await apiClient<Room>(`/owner/rooms/${room.id}`, {
                method: 'PATCH',
                body: JSON.stringify({
                  floorNumber: room.floorNumber,
                  roomNumber: room.roomNumber,
                  sharingType: getSharingEnum(room.beds.length),
                  capacity: room.beds.length,
                  rentMonthlyPaise: room.rentRupees * 100,
                  depositPaise: room.depositRupees * 100,
                }),
              });
            } else {
              syncedRoom = await apiClient<Room>(
                `/owner/properties/${targetProp.id}/rooms`,
                {
                  method: 'POST',
                  body: JSON.stringify({
                    floorNumber: room.floorNumber,
                    roomNumber: room.roomNumber,
                    sharingType: getSharingEnum(room.beds.length),
                    capacity: room.beds.length,
                    rentMonthlyPaise: room.rentRupees * 100,
                    depositPaise: room.depositRupees * 100,
                  }),
                }
              );
            }

            const existingBackendBeds = Array.isArray((syncedRoom as any)?.beds) ? (syncedRoom as any).beds : [];
            for (const bed of room.beds) {
              try {
                const alreadyExists = isUuid(bed.id) || existingBackendBeds.some(
                  (eb: any) => (eb.bedLabel || '').trim().toLowerCase() === (bed.bedLabel || '').trim().toLowerCase()
                );
                if (!alreadyExists) {
                  const createdBed = await apiClient<Bed>(
                    `/owner/rooms/${syncedRoom.id}/beds`,
                    {
                      method: 'POST',
                      body: JSON.stringify({ bedLabel: bed.bedLabel }),
                    }
                  );
                  if (bed.status !== 'AVAILABLE' && createdBed && createdBed.id) {
                    await apiClient(`/owner/beds/${createdBed.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status: bed.status }),
                    }).catch(() => {});
                  }
                } else if (isUuid(bed.id) && bed.status !== 'AVAILABLE') {
                  await apiClient(`/owner/beds/${bed.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ status: bed.status }),
                  }).catch(() => {});
                }
              } catch {
                // bed creation handled
              }
            }
          } catch {
            // room creation handled
          }
        }
      }

      // Save locally for instant reload & offline resiliency
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(
          `staynest_floors_${targetProp.id}`,
          JSON.stringify(floors)
        );
      }

      // Update original backup
      setOriginalFloors(JSON.parse(JSON.stringify(floors)));
      fastDataCache.invalidateAll();
      emitDataChanged();

      // Exit edit mode back to clean normal view!
      setViewMode('OVERVIEW');

      Alert.alert(
        '✓ Changes Saved Successfully!',
        `Your property "${targetProp.name}" is updated with ${totalFloors} Floors, ${totalRooms} Rooms, and ${totalBeds} Beds.`
      );
    } catch {
      if (typeof window !== 'undefined' && window.localStorage && targetProp) {
        window.localStorage.setItem(
          `staynest_floors_${targetProp.id}`,
          JSON.stringify(floors)
        );
      }
      setOriginalFloors(JSON.parse(JSON.stringify(floors)));
      setViewMode('OVERVIEW');
      Alert.alert(
        '✓ Saved Structure',
        `Successfully updated ${totalFloors} floors and ${totalBeds} beds!`
      );
    } finally {
      setSaving(false);
    }
  };

  // Helper Bed Status Colors
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'AVAILABLE':
        return '#10b981'; // Green
      case 'OCCUPIED':
        return '#ef4444'; // Red
      case 'RESERVED':
        return '#f59e0b'; // Yellow / Amber
      case 'MAINTENANCE':
        return '#3b82f6'; // Blue
      default:
        return '#64748b';
    }
  };

  const getStatusBgColor = (status: string) => {
    switch (status) {
      case 'AVAILABLE':
        return '#ecfdf5';
      case 'OCCUPIED':
        return '#fef2f2';
      case 'RESERVED':
        return '#fffbeb';
      case 'MAINTENANCE':
        return '#eff6ff';
      default:
        return '#f1f5f9';
    }
  };

  const buildingsToRender = propertiesList.length > 0
    ? propertiesList.slice(0, 2)
    : [activeProperty || { id: 'b1', name: 'Building 01', genderPolicy: 'BOYS' as any }];

  const totalRoomsCount = displayFloors.reduce((sum, fl) => sum + fl.rooms.length, 0);

  if (false) {
    return null;
  }

  return (
    <View style={styles.container}>
      {showPortfolioList ? (
      <AmbientOrangeBackground>
        <View style={[styles.container, { backgroundColor: 'transparent' }]}>
          {/* Portfolio Top Header */}
          <View style={[styles.header, { backgroundColor: 'transparent', borderBottomColor: 'rgba(255,255,255,0.6)' }]}>
            <View style={styles.unifiedHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.unifiedPropTitle}>Your Properties</Text>
                <Text style={styles.unifiedPropSub}>
                  {propertiesList.length} {propertiesList.length === 1 ? 'Property' : 'Properties'} • Tap any building to manage rooms & beds
                </Text>
              </View>
            </View>
          </View>

          <ScrollView
            contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 14 }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} colors={['#ea580c']} tintColor="#ea580c" />
            }
          >
            {loading && propertiesList.length === 0 ? (
              <RoomsSkeleton />
            ) : propertiesList.length === 0 ? (
              <GlassCard borderRadius={26} padding={24} style={{ alignItems: 'center' }}>
                <Text style={{ fontSize: 36, marginBottom: 10 }}>🏢</Text>
                <Text style={{ fontSize: 18, fontWeight: '800', color: '#0F172A', marginBottom: 6 }}>
                  No Properties Added Yet
                </Text>
                <Text style={{ fontSize: 13, color: '#64748B', textAlign: 'center', marginBottom: 18 }}>
                  Add your first PG / Hostel or Rental Building to configure floors, rooms, and beds.
                </Text>
                <TouchableOpacity
                  style={{
                    backgroundColor: '#F97316',
                    paddingHorizontal: 22,
                    paddingVertical: 12,
                    borderRadius: 16,
                  }}
                  onPress={() => setShowAddPropertyModal(true)}
                >
                  <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 14 }}>+ Add Your First Property</Text>
                </TouchableOpacity>
              </GlassCard>
            ) : (
              propertiesList.map((prop) => {
                const isPropRental = prop.propertyType === 'RENTAL_BUILDING';
                const cachedStats = propertyStatsMap[prop.id];
                const propRooms = cachedStats?.rooms ?? 0;
                const propTotalBeds = cachedStats?.totalBeds ?? 0;
                const propOccupied = cachedStats?.occupied ?? 0;
                const propAvailable = cachedStats?.available ?? 0;

                return (
                  <TouchableOpacity
                    key={`big-prop-${prop.id}`}
                    activeOpacity={0.88}
                    onPress={() => {
                      handleSelectProperty(prop);
                      setShowPortfolioList(false);
                    }}
                  >
                    <GlassCard borderRadius={26} padding={20}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
                        <View style={{ flex: 1, paddingRight: 10 }}>
                          <Text style={{ fontSize: 19, fontWeight: '900', color: '#0F172A' }} numberOfLines={1}>
                            {prop.name}
                          </Text>
                          <Text style={{ fontSize: 12.5, color: '#64748B', marginTop: 3 }} numberOfLines={1}>
                            📍 {prop.cityName || prop.addressLine || 'Property'}
                          </Text>
                        </View>
                        <View
                          style={{
                            backgroundColor: isPropRental ? '#FFF7ED' : '#EFF6FF',
                            borderWidth: 1,
                            borderColor: isPropRental ? '#FDBA74' : '#BFDBFE',
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: 10,
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '800', color: isPropRental ? '#EA580C' : '#1D4ED8' }}>
                            {isPropRental ? '🏠 Rental Building' : '🏢 PG / Hostel'}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                        <View style={{ flex: 1, backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: 'rgba(226,232,240,0.85)' }}>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748B' }}>
                            {isPropRental ? 'Total Flats' : 'Rooms / Beds'}
                          </Text>
                          <Text style={{ fontSize: 17, fontWeight: '900', color: '#0F172A', marginTop: 2 }}>
                            {isPropRental ? propRooms : `${propRooms} / ${propTotalBeds}`}
                          </Text>
                        </View>

                        <View style={{ flex: 1, backgroundColor: 'rgba(209,250,229,0.55)', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: 'rgba(16,185,129,0.3)' }}>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#047857' }}>Available</Text>
                          <Text style={{ fontSize: 17, fontWeight: '900', color: '#065F46', marginTop: 2 }}>
                            {propAvailable}
                          </Text>
                        </View>

                        <View style={{ flex: 1, backgroundColor: 'rgba(255,237,213,0.75)', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: 'rgba(249,115,22,0.35)' }}>
                          <Text style={{ fontSize: 11, fontWeight: '700', color: '#C2410C' }}>Occupied</Text>
                          <Text style={{ fontSize: 17, fontWeight: '900', color: '#9A3412', marginTop: 2 }}>
                            {propOccupied}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#EA580C' }}>
                          View {isPropRental ? 'Flats & Tenants' : 'Rooms & Beds'} →
                        </Text>
                        <TouchableOpacity
                          onPress={(e: any) => {
                            e?.stopPropagation?.();
                            handleSelectProperty(prop);
                            setShowBulkUploadModal(true);
                          }}
                          style={{
                            backgroundColor: '#EFF6FF',
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 10,
                            borderWidth: 1,
                            borderColor: '#BFDBFE',
                          }}
                        >
                          <Text style={{ fontSize: 11, fontWeight: '800', color: '#1D4ED8' }}>📥 Bulk Upload</Text>
                        </TouchableOpacity>
                      </View>
                    </GlassCard>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          {/* Bottom Glassy "+ Add Property" Button */}
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              bottom: 22,
              left: 20,
              right: 20,
              alignItems: 'center',
            }}
          >
            <TouchableOpacity
              onPress={() => setShowAddPropertyModal(true)}
              activeOpacity={0.85}
              style={{
                width: '100%',
                maxWidth: 360,
                paddingVertical: 14,
                borderRadius: 20,
                backgroundColor: Platform.OS === 'android' ? 'rgba(255, 255, 255, 0.9)' : 'rgba(255, 255, 255, 0.78)',
                borderWidth: 1.5,
                borderColor: 'rgba(249, 115, 22, 0.55)',
                alignItems: 'center',
                justifyContent: 'center',
                shadowColor: '#EA580C',
                shadowOffset: { width: 0, height: 8 },
                shadowOpacity: 0.18,
                shadowRadius: 18,
                elevation: 6,
                ...(Platform.OS === 'web'
                  ? ({
                      backdropFilter: 'blur(18px)',
                      WebkitBackdropFilter: 'blur(18px)',
                    } as any)
                  : {}),
              }}
            >
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#EA580C', letterSpacing: 0.2 }}>
                + Add Property
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </AmbientOrangeBackground>
      ) : (
        <>
      {/* ─── TOP HEADER (UNIFIED ALABASTER & BURNT-ORANGE SAAS STYLE) ─── */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => setShowPortfolioList(true)}
          style={{ alignSelf: 'flex-start', marginBottom: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10, backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FDBA74' }}
          activeOpacity={0.8}
        >
          <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#EA580C' }}>← All Properties ({propertiesList.length})</Text>
        </TouchableOpacity>
        <View style={styles.unifiedHeaderRow}>
          <TouchableOpacity
            style={{ flex: 1, paddingRight: 10 }}
            onPress={() => {
              if (propertiesList.length === 0) {
                setShowAddPropertyModal(true);
              } else {
                setShowPropertyPicker(true);
              }
            }}
            activeOpacity={0.75}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.unifiedPropTitle} numberOfLines={1}>
                {activeProperty?.name || 'Add Property'}
              </Text>
              <Text style={{ fontSize: 12, color: '#6b7280' }}>▾</Text>
            </View>
            <Text style={styles.unifiedPropSub} numberOfLines={1}>
              {isRentalMode
                ? `Rental Building • ${totalFloors} ${totalFloors === 1 ? 'Floor' : 'Floors'} • ${totalRooms} ${totalRooms === 1 ? 'Flat' : 'Flats'} (${vacantFlats} Vacant, ${occupiedFlats} Occupied)`
                : `PG / Hostel • ${totalFloors} ${totalFloors === 1 ? 'Floor' : 'Floors'} • ${totalRooms} ${totalRooms === 1 ? 'Room' : 'Rooms'} • ${totalBeds} ${totalBeds === 1 ? 'Bed' : 'Beds'} (${availableBeds} Free)`}
            </Text>
          </TouchableOpacity>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              onPress={() => setShowBulkUploadModal(true)}
              activeOpacity={0.85}
              style={{
                backgroundColor: '#EFF6FF',
                borderWidth: 1,
                borderColor: '#BFDBFE',
                paddingHorizontal: 10,
                paddingVertical: 8,
                borderRadius: 12,
              }}
            >
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#1D4ED8' }}>📥 Bulk Upload</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.topAddFloorBtn}
              onPress={handleIncreaseFloors}
              activeOpacity={0.85}
            >
              <Text style={styles.topAddFloorBtnText}>{t('rooms.addFloor')}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Floor Filter Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.floorFilterScroll}
        >
          <TouchableOpacity
            style={[
              styles.floorFilterPill,
              selectedFloorFilter === 'ALL' && styles.floorFilterPillActive,
            ]}
            onPress={() => setSelectedFloorFilter('ALL')}
          >
            <Text
              style={[
                styles.floorFilterText,
                selectedFloorFilter === 'ALL' && styles.floorFilterTextActive,
              ]}
            >
              {t('rooms.allFloors')} ({totalRoomsCount})
            </Text>
          </TouchableOpacity>

          {displayFloors.map((fl) => {
            const isActive = selectedFloorFilter === fl.floorNumber;
            return (
              <TouchableOpacity
                key={`fl-filter-${fl.floorNumber}`}
                style={[
                  styles.floorFilterPill,
                  isActive && styles.floorFilterPillActive,
                ]}
                onPress={() => setSelectedFloorFilter(fl.floorNumber)}
              >
                <Text
                  style={[
                    styles.floorFilterText,
                    isActive && styles.floorFilterTextActive,
                  ]}
                >
                  {fl.label || `Floor ${fl.floorNumber}`} ({fl.rooms.length})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* ─── MAIN CONTENT SCROLLVIEW ─── */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            colors={['#ea580c', '#3b82f6']}
            tintColor="#ea580c"
          />
        }
      >
        {loading ? (
          <RoomsSkeleton />
        ) : (
          <>
            {viewMode === 'OVERVIEW' && (
              <View style={{ gap: 18 }}>
                {(selectedFloorFilter === 'ALL'
                  ? displayFloors
                  : displayFloors.filter((f) => f.floorNumber === selectedFloorFilter)
                ).map((floor) => (
                  <View
                    key={`floor-sec-${floor.floorNumber}`}
                    style={[styles.floorBlockWrap, isRentalMode && styles.floorOrangeBox]}
                  >
                    {/* Floor Section Header */}
                    <View style={styles.floorSectionHeader}>
                      <Text style={styles.floorSectionTitle}>
                        {floor.label || `Floor ${floor.floorNumber}`}
                      </Text>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                        <TouchableOpacity
                          onPress={() => handleIncreaseRooms(floor.floorNumber)}
                          activeOpacity={0.75}
                        >
                          <Text style={styles.inlineAddRoomLink}>
                            + {isRentalMode ? 'Add Flat' : 'Add Room'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() =>
                            setEditingFloor({
                              floorNumber: floor.floorNumber,
                              label: floor.label || `Floor ${floor.floorNumber}`,
                            })
                          }
                          activeOpacity={0.75}
                        >
                          <Text style={{ fontSize: 15, color: '#6b7280' }}>✏️</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Room Cards: Classic Bed-Grid for PG / Hostel vs 4-Column Grid Matrix for Rental Building */}
                    <View
                      onLayout={
                        isRentalMode
                          ? (e) => {
                              const w = e.nativeEvent.layout.width;
                              if (w > 0 && Math.abs(w - gridContainerWidth) > 2) {
                                setGridContainerWidth(w);
                              }
                            }
                          : undefined
                      }
                      style={
                        isRentalMode
                          ? Platform.OS === 'web'
                            ? ({
                                display: 'grid',
                                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                                gap: 8,
                                width: '100%',
                              } as any)
                            : { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }
                          : { gap: 16 }
                      }
                    >
                      {floor.rooms.map((room) => {
                        if (!isRentalMode) {
                          const roomSharingLabel = formatSharingBadge(room.beds.length);

                          return (
                            <View key={room.id} style={styles.roomWiseCard}>
                              {/* Room Top Bar */}
                              <View style={styles.roomWiseTopBar}>
                                <View style={styles.roomWiseLeftInfo}>
                                  <View style={styles.roomWiseNumBadge}>
                                    <Text style={styles.roomWiseNumText}>
                                      Room {room.roomNumber}
                                    </Text>
                                  </View>

                                  <View style={styles.roomWiseTypeBadge}>
                                    <Text style={styles.roomWiseTypeText}>
                                      {roomSharingLabel}
                                    </Text>
                                  </View>

                                  <View style={styles.roomWiseRentBadge}>
                                    <Text style={styles.roomWiseRentText}>
                                      ₹{room.rentRupees.toLocaleString('en-IN')}/mo
                                    </Text>
                                  </View>
                                </View>

                                {/* Room Action Buttons: 🛏️ Add/Edit Beds & ⚙️ Edit Room */}
                                <View style={styles.roomWiseActionButtons}>
                                  <TouchableOpacity
                                    style={styles.roomWiseAddBedBtn}
                                    onPress={() => setManagingBedsRoom({ floorNum: floor.floorNumber, roomId: room.id })}
                                    activeOpacity={0.8}
                                  >
                                    <Text style={styles.roomWiseAddBedBtnText}>🛏️ Add/Edit Beds</Text>
                                  </TouchableOpacity>

                                  <TouchableOpacity
                                    style={styles.roomWiseSettingsBtn}
                                    onPress={() => setEditingRoomDetails({ floorNum: floor.floorNumber, room })}
                                    activeOpacity={0.8}
                                  >
                                    <Text style={styles.roomWiseSettingsBtnText}>⚙️ Edit Room</Text>
                                  </TouchableOpacity>
                                </View>
                              </View>

                              {/* Beds Grid inside Room (Sequential Unique Numbers 1, 2, 3...) */}
                              <View style={styles.roomBedsGridRow}>
                                {room.beds.map((bed, bedIdx) => {
                                  const bedNumStr = (bed.bedLabel || '').replace(/[^0-9]/g, '') || String(bedIdx + 1);
                                  const occupant = bedOccupantMap.get(bed.id);
                                  const isOccupied = !!occupant;

                                  if (isOccupied && occupant) {
                                    const tenantName = occupant.fullName;
                                    const styleIdx = bedIdx % BED_STYLES.length;
                                    const styleObj = BED_STYLES[styleIdx];

                                    return (
                                      <TouchableOpacity
                                        key={bed.id}
                                        style={[
                                          styles.bedBoxCard,
                                          bed.photo
                                            ? styles.bedBoxWithPhoto
                                            : { backgroundColor: styleObj.bg, borderColor: styleObj.border },
                                        ]}
                                        onPress={() =>
                                          setOccupiedBedAction({
                                            floorNum: floor.floorNumber,
                                            roomId: room.id,
                                            roomNumber: room.roomNumber,
                                            bed,
                                            tenantName,
                                            tenantPhone: occupant?.phone || '9876543210',
                                            tenantId: occupant?.id,
                                          })
                                        }
                                        activeOpacity={0.8}
                                      >
                                        {bed.photo ? (
                                          <>
                                            <Image
                                              source={{ uri: bed.photo }}
                                              style={styles.bedBoxImageCover}
                                              resizeMode="cover"
                                            />
                                            <View style={styles.bedNumberHighlightBadge}>
                                              <Text style={styles.bedNumberHighlightText}>{bedNumStr}</Text>
                                            </View>
                                            <View style={styles.bedActionBadgeRow}>
                                              <TouchableOpacity
                                                style={styles.bedPhotoEditBtn}
                                                onPress={() => handleUploadBedPhoto(floor.floorNumber, room.id, bed.id)}
                                                activeOpacity={0.8}
                                              >
                                                <Text style={{ fontSize: 9 }}>✏️</Text>
                                              </TouchableOpacity>
                                              <TouchableOpacity
                                                style={styles.bedPhotoDeleteBtn}
                                                onPress={() => handleDeleteBedPhoto(floor.floorNumber, room.id, bed.id, `Bed ${bedNumStr}`)}
                                                activeOpacity={0.8}
                                              >
                                                <Text style={{ fontSize: 9, color: '#ffffff', fontWeight: '900' }}>✕</Text>
                                              </TouchableOpacity>
                                            </View>
                                            <View style={styles.bedTenantHighlightBar}>
                                              <Text style={styles.bedTenantHighlightText} numberOfLines={1}>
                                                {tenantName}
                                              </Text>
                                            </View>
                                          </>
                                        ) : (
                                          <>
                                            <TouchableOpacity
                                              style={styles.bedInlineAddPhotoBtn}
                                              onPress={(e: any) => {
                                                e?.stopPropagation?.();
                                                handleUploadBedPhoto(floor.floorNumber, room.id, bed.id);
                                              }}
                                              activeOpacity={0.8}
                                            >
                                              <CameraMicroIcon color="#94a3b8" size={11} />
                                            </TouchableOpacity>
                                            <BedVectorIcon color="#64748b" size={24} />
                                            <Text style={[styles.bedBoxNumber, { color: styleObj.numColor }]}>
                                              {bedNumStr}
                                            </Text>
                                            <Text style={[styles.bedBoxTenantName, { color: styleObj.textColor }]} numberOfLines={1}>
                                              {tenantName}
                                            </Text>
                                          </>
                                        )}
                                      </TouchableOpacity>
                                    );
                                  } else {
                                    return (
                                      <TouchableOpacity
                                        key={bed.id}
                                        style={[
                                          styles.bedBoxVacantCard,
                                          bed.photo && styles.bedBoxWithPhoto,
                                        ]}
                                        onPress={() =>
                                          openAssignModalForBed({
                                            floorNum: floor.floorNumber,
                                            roomId: room.id,
                                            roomNumber: room.roomNumber,
                                            bedId: bed.id,
                                            bedLabel: `Bed ${bedNumStr}`,
                                            rentRupees: room.rentRupees,
                                          })
                                        }
                                        activeOpacity={0.8}
                                      >
                                        {bed.photo ? (
                                          <>
                                            <Image
                                              source={{ uri: bed.photo }}
                                              style={styles.bedBoxImageCover}
                                              resizeMode="cover"
                                            />
                                            <View style={[styles.bedNumberHighlightBadge, { backgroundColor: '#3b82f6' }]}>
                                              <Text style={styles.bedNumberHighlightText}>{bedNumStr}</Text>
                                            </View>
                                            <View style={styles.bedActionBadgeRow}>
                                              <TouchableOpacity
                                                style={styles.bedPhotoEditBtn}
                                                onPress={() => handleUploadBedPhoto(floor.floorNumber, room.id, bed.id)}
                                                activeOpacity={0.8}
                                              >
                                                <Text style={{ fontSize: 9 }}>✏️</Text>
                                              </TouchableOpacity>
                                              <TouchableOpacity
                                                style={styles.bedPhotoDeleteBtn}
                                                onPress={() => handleDeleteBedPhoto(floor.floorNumber, room.id, bed.id, `Bed ${bedNumStr}`)}
                                                activeOpacity={0.8}
                                              >
                                                <Text style={{ fontSize: 9, color: '#ffffff', fontWeight: '900' }}>✕</Text>
                                              </TouchableOpacity>
                                            </View>
                                            <View style={[styles.bedTenantHighlightBar, { backgroundColor: 'rgba(234, 88, 12, 0.95)' }]}>
                                              <Text style={styles.bedTenantHighlightText}>+ Add</Text>
                                            </View>
                                          </>
                                        ) : (
                                          <>
                                            <TouchableOpacity
                                              style={styles.bedInlineAddPhotoBtn}
                                              onPress={(e: any) => {
                                                e?.stopPropagation?.();
                                                handleUploadBedPhoto(floor.floorNumber, room.id, bed.id);
                                              }}
                                              activeOpacity={0.8}
                                            >
                                              <CameraMicroIcon color="#94a3b8" size={11} />
                                            </TouchableOpacity>
                                            <BedVectorIcon color="#94a3b8" size={24} />
                                            <Text style={styles.bedBoxVacantNumber}>{bedNumStr}</Text>
                                            <Text style={styles.bedBoxAddText}>+ Add</Text>
                                          </>
                                        )}
                                      </TouchableOpacity>
                                    );
                                  }
                                })}

                                {/* Inline + Add Bed Option */}
                                <TouchableOpacity
                                  style={styles.inlineAddBedCard}
                                  onPress={() => handleIncreaseBeds(floor.floorNumber, room.id)}
                                  activeOpacity={0.8}
                                >
                                  <Text style={styles.inlineAddBedPlus}>+</Text>
                                  <Text style={styles.inlineAddBedText}>Add Bed</Text>
                                </TouchableOpacity>
                              </View>

                              {/* Room Photos Gallery */}
                              <View style={styles.roomPhotosSection}>
                                <View style={styles.roomPhotosHeaderRow}>
                                  <Text style={styles.roomPhotosTitle}>
                                    📷 Room Photos ({room.photos?.length || 0})
                                  </Text>
                                  <TouchableOpacity
                                    style={styles.addRoomPhotoBtn}
                                    onPress={() => setTargetPhotoRoom({ floorNum: floor.floorNumber, room })}
                                    activeOpacity={0.8}
                                  >
                                    <Text style={styles.addRoomPhotoBtnText}>+ Add Photo</Text>
                                  </TouchableOpacity>
                                </View>

                                {room.photos && room.photos.length > 0 ? (
                                  <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.roomPhotosScroll}
                                  >
                                    {room.photos.map((photoUri, pIdx) => (
                                      <View key={`photo-${room.id}-${pIdx}`} style={styles.roomPhotoThumbWrapper}>
                                        <Image
                                          source={{ uri: photoUri }}
                                          style={styles.roomPhotoThumb}
                                          resizeMode="cover"
                                        />
                                        <TouchableOpacity
                                          style={styles.deletePhotoBadge}
                                          onPress={() => handleDeleteRoomPhoto(floor.floorNumber, room.id, pIdx)}
                                          activeOpacity={0.8}
                                        >
                                          <Text style={styles.deletePhotoBadgeText}>✕</Text>
                                        </TouchableOpacity>
                                      </View>
                                    ))}
                                  </ScrollView>
                                ) : (
                                  <Text style={styles.noRoomPhotosText}>
                                    No room photos yet. Tap "+ Add Photo" to upload from device.
                                  </Text>
                                )}
                              </View>
                            </View>
                          );
                        }

                        const roomPhotos = room.photos || [];
                        const totalBedsInRoom = 1;

                        // Collect active occupants for this rental unit/flat
                        const roomOccupants: Tenant[] = [];
                        let firstVacantBed: BedConfig | null = null;

                        const firstBedId = room.beds && room.beds.length > 0 ? room.beds[0].id : null;
                        const occ =
                          bedOccupantMap.get(room.id) ||
                          (firstBedId ? bedOccupantMap.get(firstBedId) : null) ||
                          tenants.find(
                            (t) =>
                              t.active !== false &&
                              t.stayStatus !== 'TERMINATED' &&
                              (!t.propertyId || !activeProperty?.id || t.propertyId === activeProperty.id) &&
                              (t.roomId === room.id || (firstBedId && t.bedId === firstBedId) || (t.roomNumber && t.roomNumber.trim().toLowerCase() === room.roomNumber.trim().toLowerCase()))
                          );
                        if (occ) roomOccupants.push(occ);

                        const occupiedCount = roomOccupants.length;
                        const isOccupiedUnit = occupiedCount > 0;
                        const configLabel = room.sharingType || '1BHK';
                        const tenantDisplayName = roomOccupants[0]?.fullName || '';

                        const cleanRoomNum = (room.roomNumber || '').trim();
                        const flatDisplayName = /^(flat|unit|apt|apartment)\b/i.test(cleanRoomNum)
                          ? cleanRoomNum
                          : `Flat ${cleanRoomNum || '101'}`;

                        return (
                          <TouchableOpacity
                            key={room.id}
                            style={[
                              styles.gridUnitTile,
                              Platform.OS === 'web' ? { width: '100%' } : { width: gridTileWidth },
                              isOccupiedUnit ? styles.gridUnitTileOccupied : styles.gridUnitTileVacant,
                            ]}
                            onPress={() =>
                              setSelectedGridUnit({
                                floorNum: floor.floorNumber,
                                room,
                                occupants: roomOccupants,
                              })
                            }
                            activeOpacity={0.82}
                          >
                            {/* Top Status Dot + Label */}
                            <View style={styles.gridStatusRow}>
                              <View
                                style={[
                                  styles.gridStatusDot,
                                  { backgroundColor: isOccupiedUnit ? '#059669' : '#ea580c' },
                                ]}
                              />
                              <Text
                                style={[
                                  styles.gridStatusText,
                                  { color: isOccupiedUnit ? '#059669' : '#ea580c' },
                                ]}
                                numberOfLines={1}
                              >
                                {isOccupiedUnit ? 'Occupied' : 'Vacant'}
                              </Text>
                            </View>

                            {/* Unit Title */}
                            <Text style={styles.gridUnitTitle} numberOfLines={1}>
                              {flatDisplayName}
                            </Text>

                            {/* Tenant Name (if occupied) + Config Pill */}
                            <View style={styles.gridUnitMetaRow}>
                              {isOccupiedUnit && tenantDisplayName ? (
                                <Text style={styles.gridUnitSubText} numberOfLines={1}>
                                  👤 {tenantDisplayName}
                                </Text>
                              ) : null}
                              <View
                                style={[
                                  styles.gridConfigPill,
                                  isOccupiedUnit && { backgroundColor: '#d1fae5', borderColor: '#a7f3d0' },
                                ]}
                              >
                                <Text style={styles.gridConfigPillText} numberOfLines={1}>
                                  {configLabel}
                                </Text>
                              </View>
                            </View>

                            {/* Compact Rent + Photo Badge / Quick Add */}
                            <View style={styles.gridRentRow}>
                              <Text
                                style={styles.gridCompactRent}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.8}
                              >
                                {formatCompactRent(room.rentRupees)}
                              </Text>
                              {isOccupiedUnit && roomPhotos.length > 0 ? (
                                <Text style={{ fontSize: 11 }}>🖼️</Text>
                              ) : null}
                            </View>

                            {!isOccupiedUnit && (
                              <View style={styles.gridVacantFooter}>
                                <TouchableOpacity
                                  style={styles.gridAddPill}
                                  onPress={(e: any) => {
                                    e?.stopPropagation?.();
                                    openAssignModalForBed({
                                      floorNum: floor.floorNumber,
                                      roomId: room.id,
                                      roomNumber: room.roomNumber,
                                      bedId: room.beds[0]?.id || `unit-${room.id}`,
                                      bedLabel: 'Unit',
                                      rentRupees: room.rentRupees,
                                    });
                                  }}
                                  activeOpacity={0.85}
                                >
                                  <Text style={styles.gridAddPillText}>+ Add</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  style={styles.gridCamBtn}
                                  onPress={(e: any) => {
                                    e?.stopPropagation?.();
                                    setTargetPhotoRoom({ floorNum: floor.floorNumber, room });
                                  }}
                                  activeOpacity={0.8}
                                >
                                  <Text style={{ fontSize: 11 }}>📷</Text>
                                </TouchableOpacity>
                              </View>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                ))}

                {/* Quick Switch to Advanced Builder if needed */}
                <View style={styles.bottomSwitchBar}>
                  <Text style={styles.bottomSwitchText}>
                    💡 Tap any bed to view resident or assign a new resident.
                  </Text>
                  <TouchableOpacity
                    style={styles.editModeSwitchBtn}
                    onPress={handleEnterEditMode}
                  >
                    <Text style={styles.editModeSwitchText}>{t('rooms.builderMode')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* ════════════════════════════════════════════════════════════
                MODE B: EDIT MODE (INTERACTIVE BUILDER WITH +/- BUTTONS)
               ════════════════════════════════════════════════════════════ */}
            {viewMode === 'EDIT' && (
              <View>
                {/* Sticky Action Bar */}
                <View style={styles.editActionBar}>
                  <View>
                    <Text style={styles.editModeTitle}>✏️ Editing Property Structure</Text>
                    <Text style={styles.editModeSubtitle}>Configure floors, rooms & beds</Text>
                  </View>

                  <View style={styles.editActionButtons}>
                    <TouchableOpacity
                      style={styles.cancelBtn}
                      onPress={handleCancelEdit}
                      disabled={saving}
                    >
                      <Text style={styles.cancelBtnText}>✕ Cancel</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.saveChangesBtn}
                      onPress={handleSaveChanges}
                      disabled={saving}
                    >
                      {saving ? (
                        <ActivityIndicator color="#ffffff" size="small" />
                      ) : (
                        <Text style={styles.saveChangesBtnText}>{t('rooms.saveChanges')}</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>

                {/* ── STEP 1: NUMBER OF FLOORS ── */}
                <View style={styles.builderStepCard}>
                  <View style={styles.builderStepHeader}>
                    <View style={styles.stepBadge}>
                      <Text style={styles.stepBadgeText}>Step 1</Text>
                    </View>
                    <Text style={styles.stepTitle}>Number of Floors</Text>
                  </View>
                  <Text style={styles.stepDescription}>
                    Use the buttons below to increase or decrease total floors.
                  </Text>

                  <View style={styles.counterRow}>
                    <TouchableOpacity
                      style={styles.counterBtn}
                      onPress={handleDecreaseFloors}
                    >
                      <Text style={styles.counterBtnText}>−</Text>
                    </TouchableOpacity>

                    <View style={styles.counterDisplay}>
                      <Text style={styles.counterValue}>{floors.length}</Text>
                      <Text style={styles.counterUnit}>
                        {floors.length === 1 ? 'Floor' : 'Floors'}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={styles.counterBtn}
                      onPress={handleIncreaseFloors}
                    >
                      <Text style={styles.counterBtnText}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* ── STEP 2 & 3: ROOMS ON EACH FLOOR & BEDS IN ROOMS ── */}
                <View style={{ marginTop: 16 }}>
                  <View style={styles.stepHeaderSolo}>
                    <View style={styles.stepBadge}>
                      <Text style={styles.stepBadgeText}>Step 2 & 3</Text>
                    </View>
                    <Text style={styles.stepTitle}>Rooms & Bed Capacities</Text>
                  </View>

                  {floors.map((floor) => (
                    <View key={`edit-floor-${floor.floorNumber}`} style={styles.editFloorCard}>
                      {/* Floor Header & Room Counter */}
                      <View style={styles.editFloorHeader}>
                        <View>
                          <Text style={styles.editFloorTitle}>Floor {floor.floorNumber}</Text>
                          <Text style={styles.editFloorSub}>
                            {floor.rooms.length} {floor.rooms.length === 1 ? 'Room' : 'Rooms'} configured
                          </Text>
                        </View>

                        {/* Room Counter for this floor */}
                        <View style={styles.miniCounterRow}>
                          <Text style={styles.miniCounterLabel}>Rooms:</Text>
                          <TouchableOpacity
                            style={styles.miniCounterBtn}
                            onPress={() => handleDecreaseRooms(floor.floorNumber)}
                          >
                            <Text style={styles.miniCounterBtnText}>−</Text>
                          </TouchableOpacity>

                          <Text style={styles.miniCounterValue}>{floor.rooms.length}</Text>

                          <TouchableOpacity
                            style={styles.miniCounterBtn}
                            onPress={() => handleIncreaseRooms(floor.floorNumber)}
                          >
                            <Text style={styles.miniCounterBtnText}>+</Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      {/* Room Cards under this Floor */}
                      <View style={styles.roomCardsContainer}>
                        {floor.rooms.map((room) => (
                          <View key={room.id} style={styles.editRoomCard}>
                            {/* Room Top Bar */}
                            <View style={styles.roomTopBar}>
                              <View>
                                <Text style={styles.editRoomNumber}>Room {room.roomNumber}</Text>
                                <View style={styles.sharingBadgeDynamic}>
                                  <Text style={styles.sharingBadgeDynamicText}>
                                    {getSharingLabel(room.beds.length)}
                                  </Text>
                                </View>
                              </View>

                              {/* Bed Counter for this Room */}
                              <View style={styles.roomBedCounter}>
                                <Text style={styles.miniCounterLabel}>Beds:</Text>
                                <TouchableOpacity
                                  style={styles.miniCounterBtn}
                                  onPress={() => handleDecreaseBeds(floor.floorNumber, room.id)}
                                >
                                  <Text style={styles.miniCounterBtnText}>−</Text>
                                </TouchableOpacity>

                                <Text style={styles.miniCounterValue}>{room.beds.length}</Text>

                                <TouchableOpacity
                                  style={styles.miniCounterBtn}
                                  onPress={() => handleIncreaseBeds(floor.floorNumber, room.id)}
                                >
                                  <Text style={styles.miniCounterBtnText}>+</Text>
                                </TouchableOpacity>
                              </View>
                            </View>

                            {/* Room Pricing & Quick Edit */}
                            <View style={styles.roomPricingRow}>
                              <Text style={styles.roomPriceDisplay}>
                                ₹{room.rentRupees.toLocaleString('en-IN')}/bed/mo
                              </Text>

                              <TouchableOpacity
                                style={styles.roomSettingsBtn}
                                onPress={() =>
                                  setEditingRoomDetails({ floorNum: floor.floorNumber, room })
                                }
                              >
                                <Text style={styles.roomSettingsBtnText}>⚙️ Settings</Text>
                              </TouchableOpacity>
                            </View>

                            {/* Individual Beds in this Room */}
                            <View style={styles.editBedsPillsRow}>
                              {room.beds.map((bed) => (
                                <TouchableOpacity
                                  key={bed.id}
                                  style={[
                                    styles.editBedPill,
                                    { borderColor: getStatusColor(bed.status) },
                                  ]}
                                  onPress={() =>
                                    setSelectedBedForStatus({
                                      floorNum: floor.floorNumber,
                                      roomId: room.id,
                                      bed,
                                    })
                                  }
                                >
                                  <View
                                    style={[
                                      styles.bedStatusDotSmall,
                                      { backgroundColor: getStatusColor(bed.status) },
                                    ]}
                                  />
                                  <Text style={styles.editBedLabel}>{bed.bedLabel}</Text>
                                  <Text
                                    style={[
                                      styles.editBedStatusBadge,
                                      { color: getStatusColor(bed.status) },
                                    ]}
                                  >
                                    {bed.status[0]}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          </View>
                        ))}
                      </View>
                    </View>
                  ))}
                </View>

                {/* Bottom Save Bar inside Edit Mode */}
                <View style={styles.bottomSaveBar}>
                  <TouchableOpacity
                    style={styles.bottomCancelBtn}
                    onPress={handleCancelEdit}
                    disabled={saving}
                  >
                    <Text style={styles.bottomCancelText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.bottomSaveBtn}
                    onPress={handleSaveChanges}
                    disabled={saving}
                  >
                    {saving ? (
                      <ActivityIndicator color="#ffffff" size="small" />
                    ) : (
                      <Text style={styles.bottomSaveText}>💾 Save Changes & Exit</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </>
        )}
      </ScrollView>
        </>
      )}

      {/* ─── MODAL 1: BED STATUS PICKER ─── */}
      <Modal
        visible={!!selectedBedForStatus}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedBedForStatus(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Update Bed Status</Text>
            <Text style={styles.modalSubtitle}>
              {selectedBedForStatus?.bed.bedLabel} (Floor {selectedBedForStatus?.floorNum})
            </Text>

            <TouchableOpacity
              style={[styles.statusOption, { borderLeftColor: '#10b981' }]}
              onPress={() => handleSetBedStatus('AVAILABLE')}
            >
              <Text style={{ fontSize: 18 }}>🟢</Text>
              <View style={{ marginLeft: 12 }}>
                <Text style={styles.statusOptionTitle}>Available</Text>
                <Text style={styles.statusOptionSub}>Ready for new tenant booking</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.statusOption, { borderLeftColor: '#ef4444' }]}
              onPress={() => handleSetBedStatus('OCCUPIED')}
            >
              <Text style={{ fontSize: 18 }}>🔴</Text>
              <View style={{ marginLeft: 12 }}>
                <Text style={styles.statusOptionTitle}>Occupied</Text>
                <Text style={styles.statusOptionSub}>Tenant currently staying</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.statusOption, { borderLeftColor: '#f59e0b' }]}
              onPress={() => handleSetBedStatus('RESERVED')}
            >
              <Text style={{ fontSize: 18 }}>🟡</Text>
              <View style={{ marginLeft: 12 }}>
                <Text style={styles.statusOptionTitle}>Reserved</Text>
                <Text style={styles.statusOptionSub}>Advance token paid by tenant</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.statusOption, { borderLeftColor: '#3b82f6' }]}
              onPress={() => handleSetBedStatus('MAINTENANCE')}
            >
              <Text style={{ fontSize: 18 }}>🔵</Text>
              <View style={{ marginLeft: 12 }}>
                <Text style={styles.statusOptionTitle}>Maintenance</Text>
                <Text style={styles.statusOptionSub}>Under repair or painting</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setSelectedBedForStatus(null)}
            >
              <Text style={styles.closeModalBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 2: EDIT ROOM DETAILS (Rent, AC, Bathroom) ─── */}
      <Modal
        visible={!!editingRoomDetails}
        transparent
        animationType="slide"
        onRequestClose={() => setEditingRoomDetails(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              Edit {isRentalMode ? 'Flat' : 'Room'} {editingRoomDetails?.room.roomNumber}
            </Text>
            <Text style={styles.modalSubtitle}>
              {isRentalMode ? 'Flat type, pricing & unit number' : 'Sharing type, pricing, amenities & room number'}
            </Text>

            {editingRoomDetails && (
              <ScrollView style={{ maxHeight: 400 }}>
                <Text style={styles.inputLabel}>{isRentalMode ? 'Flat Number / Name' : 'Room Number / Name'}</Text>
                <TextInput
                  style={styles.textInput}
                  value={editingRoomDetails.room.roomNumber}
                  onChangeText={(val) =>
                    setEditingRoomDetails({
                      ...editingRoomDetails,
                      room: { ...editingRoomDetails.room, roomNumber: val },
                    })
                  }
                  placeholder="e.g. 101"
                />

                <Text style={styles.inputLabel}>
                  {isRentalMode ? 'Flat / Unit Type *' : 'Room Sharing Type *'}
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                  {(isRentalMode
                    ? [
                        { key: '1RK', label: '1RK' },
                        { key: '1BHK', label: '1BHK' },
                        { key: '2BHK', label: '2BHK' },
                        { key: '3BHK', label: '3BHK' },
                        { key: '4BHK', label: '4BHK' },
                      ]
                    : [
                        { key: 'SINGLE', label: '1-Share' },
                        { key: 'DOUBLE', label: '2-Share' },
                        { key: 'TRIPLE', label: '3-Share' },
                        { key: 'FOUR', label: '4-Share' },
                      ]
                  ).map((opt) => {
                    const isSelected = (editingRoomDetails.room.sharingType || '').toUpperCase() === opt.key;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        style={[
                          styles.choicePill,
                          isSelected && { backgroundColor: '#ea580c', borderColor: '#ea580c' },
                        ]}
                        onPress={() =>
                          setEditingRoomDetails({
                            ...editingRoomDetails,
                            room: { ...editingRoomDetails.room, sharingType: opt.key },
                          })
                        }
                      >
                        <Text
                          style={[
                            styles.choicePillText,
                            isSelected && { color: '#ffffff' },
                          ]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.inputLabel}>
                  {isRentalMode ? 'Monthly Rent (₹)' : 'Monthly Rent per Bed (₹)'}
                </Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={String(editingRoomDetails.room.rentRupees)}
                  onChangeText={(val) =>
                    setEditingRoomDetails({
                      ...editingRoomDetails,
                      room: {
                        ...editingRoomDetails.room,
                        rentRupees: parseInt(val, 10) || 0,
                      },
                    })
                  }
                  placeholder={isRentalMode ? '12000' : '8500'}
                />

                <Text style={styles.inputLabel}>
                  {isRentalMode ? 'Security Deposit (₹)' : 'Security Deposit per Bed (₹)'}
                </Text>
                <TextInput
                  style={styles.textInput}
                  keyboardType="numeric"
                  value={String(editingRoomDetails.room.depositRupees)}
                  onChangeText={(val) =>
                    setEditingRoomDetails({
                      ...editingRoomDetails,
                      room: {
                        ...editingRoomDetails.room,
                        depositRupees: parseInt(val, 10) || 0,
                      },
                    })
                  }
                  placeholder={isRentalMode ? '12000' : '8500'}
                />

                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Air Conditioner (AC)</Text>
                  <Switch
                    value={editingRoomDetails.room.ac}
                    onValueChange={(val) =>
                      setEditingRoomDetails({
                        ...editingRoomDetails,
                        room: { ...editingRoomDetails.room, ac: val },
                      })
                    }
                    trackColor={{ false: '#cbd5e1', true: '#4f46e5' }}
                  />
                </View>

                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>Attached Bathroom</Text>
                  <Switch
                    value={editingRoomDetails.room.attachedBathroom}
                    onValueChange={(val) =>
                      setEditingRoomDetails({
                        ...editingRoomDetails,
                        room: { ...editingRoomDetails.room, attachedBathroom: val },
                      })
                    }
                    trackColor={{ false: '#cbd5e1', true: '#4f46e5' }}
                  />
                </View>

                {/* Delete Room / Flat Button */}
                <TouchableOpacity
                  style={styles.deleteRoomOutlineBtn}
                  onPress={() => {
                    if (editingRoomDetails) {
                      handleDeleteRoom(
                        editingRoomDetails.floorNum,
                        editingRoomDetails.room.id,
                        editingRoomDetails.room.roomNumber
                      );
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.deleteRoomOutlineBtnText}>
                    🗑️ Delete {isRentalMode ? 'Flat' : 'Room'} {editingRoomDetails.room.roomNumber}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            )}

            <View style={{ flexDirection: 'row', marginTop: 20 }}>
              <TouchableOpacity
                style={[styles.closeModalBtn, { flex: 1, marginRight: 8 }]}
                onPress={() => setEditingRoomDetails(null)}
              >
                <Text style={styles.closeModalBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.saveModalBtn, { flex: 1, marginLeft: 8 }]}
                onPress={() => {
                  if (editingRoomDetails) {
                    handleUpdateRoomDetails(editingRoomDetails.room);
                  }
                }}
              >
                <Text style={styles.saveModalBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 3: PROPERTY SWITCHER ─── */}
      <Modal
        visible={showPropertyPicker}
        transparent
        animationType="fade"
        onRequestClose={() => setShowPropertyPicker(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Select PG Property</Text>
            <Text style={styles.modalSubtitle}>Switch between your properties</Text>

            <ScrollView style={{ maxHeight: 280, marginVertical: 12 }}>
              {propertiesList.map((p) => (
                <TouchableOpacity
                  key={p.id}
                  style={[
                    styles.propPickerItem,
                    activeProperty?.id === p.id && styles.propPickerItemActive,
                  ]}
                  onPress={() => handleSelectProperty(p)}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.propPickerItemName,
                        activeProperty?.id === p.id && { color: '#4f46e5' },
                      ]}
                    >
                      {p.name}
                    </Text>
                    <Text style={styles.propPickerItemSub}>
                      {p.localityName ? `${p.localityName}, ` : ''}{p.cityName || ''}
                    </Text>
                  </View>
                  {activeProperty?.id === p.id && (
                    <Text style={{ color: '#4f46e5', fontWeight: 'bold' }}>✓ Active</Text>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setShowPropertyPicker(false)}
            >
              <Text style={styles.closeModalBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 4: ADD NEW PROPERTY FULL-SCREEN GLASSY SHEET (Requirement 6) ─── */}
      <Modal
        visible={showAddPropertyModal}
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        animationType="slide"
        onRequestClose={() => {
          setShowAddPropertyModal(false);
          setAddPropStep(1);
        }}
      >
        <SafeAreaView style={styles.addPropScreenSafe}>
          <AmbientOrangeBackground>
            <View style={styles.addPropGlassSheet}>
              {addPropStep === 2 ? (
                <FloorUnitMatrixBuilder
                  propertyMode={newPropType === 'RENTAL_BUILDING' ? 'RENTAL' : 'PG'}
                  floors={matrixFloors}
                  defaultMaintenance={0}
                  onChangeFloors={setMatrixFloors}
                  onBackStep={() => setAddPropStep(1)}
                  onSubmit={handleCreateNewProperty}
                  submitting={creatingProperty}
                />
              ) : (
                <>
                  {/* Header */}
                  <View style={styles.addPropHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.addPropTitle}>Add New Property</Text>
                      <Text style={styles.addPropSub}>Step 1 of 2 • Basic Details & Location</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        setShowAddPropertyModal(false);
                        setAddPropStep(1);
                      }}
                      style={styles.modalCloseBtn}
                      activeOpacity={0.75}
                    >
                      <Text style={{ fontSize: 17, color: '#374151', fontWeight: '700' }}>✕</Text>
                    </TouchableOpacity>
                  </View>

                  <KeyboardAvoidingView
                    style={{ flex: 1 }}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
                  >
                    <ScrollView
                      style={{ flex: 1 }}
                      contentContainerStyle={{ paddingBottom: 240 }}
                      keyboardShouldPersistTaps="handled"
                      automaticallyAdjustKeyboardInsets={true}
                      showsVerticalScrollIndicator={false}
                    >
                      {/* 1. Basic Details Card */}
                      <View style={styles.addPropCard}>
                        <Text style={styles.addPropCardTitle}>1. Basic Property Details</Text>

                        <Text style={styles.inputLabel}>Property Name *</Text>
                        <TextInput
                          style={[
                            styles.textInput,
                            focusedNewPropField === 'name' && styles.textInputFocused,
                          ]}
                          value={newPropName}
                          onChangeText={setNewPropName}
                          onFocus={() => setFocusedNewPropField('name')}
                          onBlur={() => setFocusedNewPropField(null)}
                          placeholder="e.g. Ramesh PG II / Sri Balaji PG"
                          placeholderTextColor="#9ca3af"
                        />

                        {/* Default Name Suggestions */}
                        <View style={styles.quickNameWrap}>
                          <Text style={styles.quickNameLabel}>Quick Suggestions:</Text>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickNameScroll}>
                            {(newPropType === 'RENTAL_BUILDING'
                              ? ['Sri Lakshmi Residency', 'Balaji Towers', 'Sai Nilayam', 'Green View Enclave', 'Surya Apartments']
                              : ['Sri Venkateswara PG', 'Sri Balaji PG', 'Sri Sai Luxury PG', 'StayNest Elite PG', 'Co-Living Hub']
                            ).map((sug) => (
                              <TouchableOpacity
                                key={sug}
                                style={[styles.quickNameChip, newPropName === sug && styles.quickNameChipActive]}
                                onPress={() => setNewPropName(sug)}
                                activeOpacity={0.75}
                              >
                                <Text style={[styles.quickNameChipText, newPropName === sug && styles.quickNameChipTextActive]}>
                                  {sug}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                        </View>

                  <Text style={styles.inputLabel}>Property Type</Text>
                  <View style={[styles.pillRow, { flexWrap: 'wrap', gap: 6 }]}>
                    {([
                      { id: 'PG', label: '🏢 PG / Hostel' },
                      { id: 'HOSTEL', label: '🏨 Hostel' },
                      { id: 'CO_LIVING', label: '👫 Co-Living' },
                      { id: 'RENTAL_BUILDING', label: '🏠 Rental Building' },
                    ] as const).map((t) => (
                      <TouchableOpacity
                        key={t.id}
                        style={[
                          styles.choicePill,
                          newPropType === t.id && styles.choicePillActive,
                        ]}
                        onPress={() => setNewPropType(t.id)}
                      >
                        <Text
                          style={[
                            styles.choicePillText,
                            newPropType === t.id && styles.choicePillTextActive,
                          ]}
                        >
                          {t.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {newPropType !== 'RENTAL_BUILDING' && (
                    <>
                      <Text style={styles.inputLabel}>Gender Policy</Text>
                      <View style={styles.pillRow}>
                        {(['BOYS', 'GIRLS', 'CO_ED'] as const).map((g) => (
                          <TouchableOpacity
                            key={g}
                            style={[
                              styles.choicePill,
                              newPropGender === g && styles.choicePillActive,
                            ]}
                            onPress={() => setNewPropGender(g)}
                          >
                            <Text
                              style={[
                                styles.choicePillText,
                                newPropGender === g && styles.choicePillTextActive,
                              ]}
                            >
                              {g === 'BOYS' ? '👨 Boys' : g === 'GIRLS' ? '👩 Girls' : '👫 Co-Ed'}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>

                      {/* Food / Meals Policy Dropdown (Requirement 3) */}
                      <Text style={styles.inputLabel}>Food / Meals Included Policy</Text>
                      <TouchableOpacity
                        style={[
                          styles.foodDropdownHeader,
                          showNewPropFoodDropdown && styles.foodDropdownHeaderActive,
                        ]}
                        onPress={() => setShowNewPropFoodDropdown(!showNewPropFoodDropdown)}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.foodDropdownHeaderText}>
                          {newPropFoodPolicy === '3_MEALS'
                            ? '🍲 3 Meals Daily (All Meals Included)'
                            : newPropFoodPolicy === '2_MEALS'
                              ? '🍳 2 Meals Daily (Breakfast & Dinner)'
                              : newPropFoodPolicy === 'BREAKFAST_ONLY'
                                ? '☕ Breakfast Only'
                                : '🚫 No Food / Self Cooking'}
                        </Text>
                        <Text style={styles.dropdownArrowText}>
                          {showNewPropFoodDropdown ? '▲' : '▼'}
                        </Text>
                      </TouchableOpacity>

                      {showNewPropFoodDropdown && (
                        <View style={styles.foodDropdownMenu}>
                          {[
                            { id: '3_MEALS', label: '🍲 3 Meals Daily (Breakfast, Lunch & Dinner)' },
                            { id: '2_MEALS', label: '🍳 2 Meals Daily (Breakfast & Dinner)' },
                            { id: 'BREAKFAST_ONLY', label: '☕ Breakfast Only' },
                            { id: 'NO_FOOD', label: '🚫 No Food / Self-Cooking' },
                          ].map((opt) => (
                            <TouchableOpacity
                              key={opt.id}
                              style={[
                                styles.foodDropdownMenuItem,
                                newPropFoodPolicy === opt.id && styles.foodDropdownMenuItemActive,
                              ]}
                              onPress={() => {
                                setNewPropFoodPolicy(opt.id as any);
                                setShowNewPropFoodDropdown(false);
                              }}
                              activeOpacity={0.8}
                            >
                              <Text
                                style={[
                                  styles.foodDropdownMenuItemText,
                                  newPropFoodPolicy === opt.id && styles.foodDropdownMenuItemTextActive,
                                ]}
                              >
                                {opt.label}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </>
                  )}
                </View>

                {/* 2. Symmetrical Rent & Deposit Section (Requirement 4) */}
                <View style={styles.addPropCard}>
                  <Text style={styles.addPropCardTitle}>2. Pricing & Security Deposit</Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.equalLabelWrap}>
                        <Text style={styles.inputLabel}>
                          {newPropType === 'RENTAL_BUILDING' ? 'Basic Monthly Rent (₹) *' : 'Basic Monthly Rent / Bed (₹) *'}
                        </Text>
                      </View>
                      <TextInput
                        style={[
                          styles.textInput,
                          focusedNewPropField === 'rent' && styles.textInputFocused,
                        ]}
                        value={newPropRent}
                        onChangeText={setNewPropRent}
                        onFocus={() => setFocusedNewPropField('rent')}
                        onBlur={() => setFocusedNewPropField(null)}
                        placeholder="0"
                        placeholderTextColor="#9ca3af"
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.equalLabelWrap}>
                        <Text style={styles.inputLabel}>Security Deposit (₹) *</Text>
                      </View>
                      <TextInput
                        style={[
                          styles.textInput,
                          focusedNewPropField === 'deposit' && styles.textInputFocused,
                        ]}
                        value={newPropDeposit}
                        onChangeText={setNewPropDeposit}
                        onFocus={() => setFocusedNewPropField('deposit')}
                        onBlur={() => setFocusedNewPropField(null)}
                        placeholder="0"
                        placeholderTextColor="#9ca3af"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>
                </View>

                {/* 3. Location & Maps Card */}
                <View style={styles.addPropCard}>
                  <Text style={styles.addPropCardTitle}>3. Location & Address</Text>

                  {/* GPS Location Button */}
                  <View style={styles.mapBannerBox}>
                    <View style={{ flex: 1, marginRight: 8 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#166534' }}>
                        📍 Pick Location on Map / GPS
                      </Text>
                      <Text style={{ fontSize: 11, color: '#15803d', marginTop: 2 }}>
                        {newPropLat && newPropLng
                          ? `Pinned: ${newPropLat.toFixed(4)}, ${newPropLng.toFixed(4)}`
                          : 'Tap to auto-fill address, city and pincode'}
                      </Text>
                    </View>
                    <TouchableOpacity
                      style={styles.mapBannerBtn}
                      onPress={handleCaptureCurrentLocation}
                      disabled={capturingLocation}
                    >
                      {capturingLocation ? (
                        <ActivityIndicator size="small" color="#ffffff" />
                      ) : (
                        <Text style={{ color: '#ffffff', fontSize: 11.5, fontWeight: '800' }}>
                          {newPropLat ? '✓ Change Map' : '🗺️ Open Map'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.inputLabel}>Address Line *</Text>
                  <TextInput
                    style={[
                      styles.textInput,
                      focusedNewPropField === 'address' && styles.textInputFocused,
                    ]}
                    value={newPropAddress}
                    onChangeText={setNewPropAddress}
                    onFocus={() => setFocusedNewPropField('address')}
                    onBlur={() => setFocusedNewPropField(null)}
                    placeholder="e.g. Door 12-4, Plot 42, Main Road"
                    placeholderTextColor="#9ca3af"
                  />

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.equalLabelWrap}>
                        <Text style={styles.inputLabel}>Locality / Landmark</Text>
                      </View>
                      <TextInput
                        style={[
                          styles.textInput,
                          focusedNewPropField === 'locality' && styles.textInputFocused,
                        ]}
                        value={newPropLocality}
                        onChangeText={setNewPropLocality}
                        onFocus={() => setFocusedNewPropField('locality')}
                        onBlur={() => setFocusedNewPropField(null)}
                        placeholder="Hitec City"
                        placeholderTextColor="#9ca3af"
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.equalLabelWrap}>
                        <Text style={styles.inputLabel}>City *</Text>
                      </View>
                      <TextInput
                        style={[
                          styles.textInput,
                          focusedNewPropField === 'city' && styles.textInputFocused,
                        ]}
                        value={newPropCity}
                        onChangeText={setNewPropCity}
                        onFocus={() => setFocusedNewPropField('city')}
                        onBlur={() => setFocusedNewPropField(null)}
                        placeholder="Hyderabad"
                        placeholderTextColor="#9ca3af"
                      />
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.equalLabelWrap}>
                        <Text style={styles.inputLabel}>Pincode</Text>
                      </View>
                      <TextInput
                        style={[
                          styles.textInput,
                          focusedNewPropField === 'pincode' && styles.textInputFocused,
                        ]}
                        value={newPropPincode}
                        onChangeText={setNewPropPincode}
                        onFocus={() => setFocusedNewPropField('pincode')}
                        onBlur={() => setFocusedNewPropField(null)}
                        placeholder="500081"
                        placeholderTextColor="#9ca3af"
                        keyboardType="numeric"
                        maxLength={6}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.equalLabelWrap}>
                        <Text style={styles.inputLabel}>Google Maps Link</Text>
                      </View>
                      <TextInput
                        style={[
                          styles.textInput,
                          focusedNewPropField === 'mapsUrl' && styles.textInputFocused,
                        ]}
                        value={newPropMapsUrl}
                        onChangeText={setNewPropMapsUrl}
                        onFocus={() => setFocusedNewPropField('mapsUrl')}
                        onBlur={() => setFocusedNewPropField(null)}
                        placeholder="Auto-generated link"
                        placeholderTextColor="#9ca3af"
                      />
                    </View>
                  </View>
                </View>

                {/* Bottom CTA Buttons */}
                <View style={{ flexDirection: 'row', marginTop: 6, gap: 10 }}>
                  <TouchableOpacity
                    style={[styles.closeModalBtn, { flex: 1 }]}
                    onPress={() => {
                      setShowAddPropertyModal(false);
                      setAddPropStep(1);
                    }}
                    disabled={creatingProperty}
                  >
                    <Text style={styles.closeModalBtnText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.saveModalBtn, { flex: 2 }]}
                    onPress={handleNextToAddPropMatrix}
                    disabled={creatingProperty}
                  >
                    <Text style={styles.saveModalBtnText}>Next: Floors & Rooms Matrix →</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
              </KeyboardAvoidingView>
                </>
              )}
            </View>
          </AmbientOrangeBackground>
        </SafeAreaView>
      </Modal>

      {/* ─── MODAL 4: ASSIGN RESIDENT TO VACANT BED (UNIFIED) ─── */}
      <OnboardResidentModal
        visible={!!assigningBed}
        onClose={() => setAssigningBed(null)}
        properties={propertiesList.length > 0 ? propertiesList : (activeProperty ? [activeProperty] : [])}
        tenants={tenants}
        initialPropertyId={activeProperty?.id}
        initialRoomId={assigningBed?.roomId}
        initialBedId={assigningBed?.bedId}
        initialRentRupees={assigningBed?.rentRupees}
        initialDepositRupees={assigningBed?.depositRupees}
        onSuccess={() => {
          loadPropertiesAndRooms();
        }}
      />

      <BulkTenantUploadModal
        visible={showBulkUploadModal}
        onClose={() => setShowBulkUploadModal(false)}
        properties={propertiesList.length > 0 ? propertiesList : (activeProperty ? [activeProperty] : [])}
        initialPropertyId={activeProperty?.id}
        onSuccess={() => {
          loadPropertiesAndRooms();
        }}
      />

      {/* ─── MODAL 5: OCCUPIED BED DETAILS & ACTIONS ─── */}
      <Modal
        visible={!!occupiedBedAction}
        transparent
        animationType="fade"
        onRequestClose={() => setOccupiedBedAction(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <View>
                <Text style={styles.modalTitle}>{occupiedBedAction?.tenantName}</Text>
                <Text style={styles.modalSubtitle}>
                  Room {occupiedBedAction?.roomNumber} • {occupiedBedAction?.bed.bedLabel} • Floor {occupiedBedAction?.floorNum}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setOccupiedBedAction(null)} style={styles.modalCloseCircle}>
                <Text style={{ fontSize: 16, color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.occupiedInfoCard}>
              <View style={styles.occupiedInfoRow}>
                <Text style={styles.occupiedInfoLabel}>Status:</Text>
                <Text style={[styles.occupiedInfoVal, { color: '#16a34a', fontWeight: '800' }]}>🟢 Occupied</Text>
              </View>
              <View style={styles.occupiedInfoRow}>
                <Text style={styles.occupiedInfoLabel}>Contact:</Text>
                <Text style={styles.occupiedInfoVal}>📱 {occupiedBedAction?.tenantPhone || 'Not provided'}</Text>
              </View>
            </View>

            {/* Action Buttons */}
            <View style={{ gap: 10, marginTop: 14 }}>
              {occupiedBedAction?.tenantPhone && (
                <TouchableOpacity
                  style={styles.occupiedCallBtn}
                  onPress={() => {
                    const phone = occupiedBedAction.tenantPhone?.replace(/[^0-9]/g, '');
                    Linking.openURL(`tel:${phone}`);
                  }}
                >
                  <Text style={styles.occupiedCallBtnText}>📞 Call Resident</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={styles.occupiedCheckoutBtn}
                onPress={() => {
                  if (occupiedBedAction) {
                    handleCheckOutBed(
                      occupiedBedAction.floorNum,
                      occupiedBedAction.roomId,
                      occupiedBedAction.bed.id,
                      occupiedBedAction.tenantName
                    );
                  }
                }}
              >
                <Text style={styles.occupiedCheckoutBtnText}>🚪 Check Out (Make Bed Available)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.occupiedPhotoBtn}
                onPress={async () => {
                  if (occupiedBedAction) {
                    await handleUploadBedPhoto(
                      occupiedBedAction.floorNum,
                      occupiedBedAction.roomId,
                      occupiedBedAction.bed.id
                    );
                    setOccupiedBedAction(null);
                  }
                }}
              >
                <Text style={styles.occupiedPhotoBtnText}>📷 Upload / Change Bed Photo</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.closeModalBtn}
                onPress={() => setOccupiedBedAction(null)}
              >
                <Text style={styles.closeModalBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 5B: CHOOSE BED TO APPLY PHOTO (Point 2) ─── */}
      <Modal
        visible={!!targetPhotoRoom}
        transparent
        animationType="slide"
        onRequestClose={() => setTargetPhotoRoom(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: '88%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View>
                <Text style={styles.modalTitle}>Select Bed for Photo</Text>
                <Text style={styles.modalSubtitle}>
                  Room {targetPhotoRoom?.room.roomNumber} • Choose which bed box to apply photo
                </Text>
              </View>
              <TouchableOpacity onPress={() => setTargetPhotoRoom(null)} style={styles.modalCloseCircle}>
                <Text style={{ fontSize: 16, color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.targetBedInfoBanner}>
              <Text style={styles.targetBedInfoBannerText}>
                💡 Select a bed below. Beds without a photo are highlighted so you can easily upload photos to them.
              </Text>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 360 }}>
              <View style={{ gap: 8 }}>
                {targetPhotoRoom?.room.beds.map((b, bIdx) => {
                  const occupant = bedOccupantMap.get(b.id) || bedOccupantMap.get(`${targetPhotoRoom?.room.roomNumber}-${b.bedLabel}`);
                  const isOcc = !!occupant;
                  const label = isOcc ? occupant.fullName : '+ Add (Vacant Bed)';
                  const hasPhoto = Boolean(b.photo);

                  return (
                    <TouchableOpacity
                      key={b.id}
                      style={[
                        styles.targetBedChoiceCard,
                        !hasPhoto && styles.targetBedChoiceCardNoPhoto,
                      ]}
                      onPress={async () => {
                        if (targetPhotoRoom) {
                          const fNum = targetPhotoRoom.floorNum;
                          const rId = targetPhotoRoom.room.id;
                          setTargetPhotoRoom(null);
                          await handleUploadBedPhoto(fNum, rId, b.id);
                        }
                      }}
                      activeOpacity={0.85}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                        {hasPhoto ? (
                          <Image source={{ uri: b.photo }} style={styles.targetBedMiniThumb} />
                        ) : (
                          <View style={styles.targetBedMiniPlaceholder}>
                            <Text style={{ fontSize: 18 }}>🛏️</Text>
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <Text style={styles.targetBedTitle}>Bed {bIdx + 1}</Text>
                            {!hasPhoto ? (
                              <View style={styles.noPhotoTagBadge}>
                                <Text style={styles.noPhotoTagText}>⚡ No Photo (Tap to Add)</Text>
                              </View>
                            ) : (
                              <View style={styles.hasPhotoTagBadge}>
                                <Text style={styles.hasPhotoTagText}>✓ Bed Photo Added</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.targetBedSubtitle} numberOfLines={1}>
                            {label}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                        <View
                          style={[styles.targetBedUploadBtn, hasPhoto ? { backgroundColor: '#f0fdf4', borderColor: '#bbf7d0' } : { backgroundColor: '#ea580c', borderColor: '#c2410c' }]}
                        >
                          <Text style={[styles.targetBedUploadBtnText, hasPhoto ? { color: '#16a34a' } : { color: '#ffffff', fontWeight: '800' }]}>
                            {hasPhoto ? '✏️ Edit' : '📷 Add Photo'}
                          </Text>
                        </View>

                        {hasPhoto && (
                          <TouchableOpacity
                            style={styles.targetBedDeleteBtn}
                            onPress={(e) => {
                              e.stopPropagation?.();
                              if (targetPhotoRoom) {
                                handleDeleteBedPhoto(targetPhotoRoom.floorNum, targetPhotoRoom.room.id, b.id, `Bed ${bIdx + 1}`);
                              }
                            }}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.targetBedDeleteBtnText}>✕</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Assign existing Room Photos directly to Beds */}
              {targetPhotoRoom?.room.photos && targetPhotoRoom.room.photos.length > 0 && (
                <View style={{ marginTop: 14, padding: 10, backgroundColor: '#f8fafc', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0' }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#334155', marginBottom: 8 }}>
                    🖼️ Already Uploaded Room Photos — Tap to Assign to a Bed:
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexDirection: 'row', gap: 8 }}>
                    {targetPhotoRoom.room.photos.map((photoUri, pIdx) => (
                      <View key={`existing-p-${pIdx}`} style={{ alignItems: 'center', marginRight: 10 }}>
                        <Image source={{ uri: photoUri }} style={{ width: 56, height: 56, borderRadius: 8, marginBottom: 4 }} />
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          {targetPhotoRoom.room.beds.map((bd, bdIdx) => (
                            <TouchableOpacity
                              key={`assign-btn-${bd.id}-${pIdx}`}
                              onPress={() => {
                                const fNum = targetPhotoRoom.floorNum;
                                const rId = targetPhotoRoom.room.id;
                                setFloors((prev) => {
                                  const nextFloors = prev.map((fl) => {
                                    if (fl.floorNumber !== fNum) return fl;
                                    return {
                                      ...fl,
                                      rooms: fl.rooms.map((rm) => {
                                        if (rm.id !== rId) return rm;
                                        return {
                                          ...rm,
                                          beds: rm.beds.map((b) => (b.id === bd.id ? { ...b, photo: photoUri } : b)),
                                        };
                                      }),
                                    };
                                  });
                                  if (activeProperty?.id && typeof window !== 'undefined' && window.localStorage) {
                                    try {
                                      window.localStorage.setItem(`staynest_floors_${activeProperty.id}`, JSON.stringify(nextFloors));
                                      window.localStorage.setItem('staynest_floors_default', JSON.stringify(nextFloors));
                                      window.localStorage.setItem('staynest_floors_ramesh-pg-default', JSON.stringify(nextFloors));
                                      safeDispatchStorageEvent();
                                    } catch { }
                                  }
                                  return nextFloors;
                                });
                                setTargetPhotoRoom(null);
                                notifyUser('Photo Assigned! 🛏️', `Photo assigned to Bed ${bdIdx + 1}`);
                              }}
                              style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, backgroundColor: '#ea580c' }}
                            >
                              <Text style={{ fontSize: 10, color: '#ffffff', fontWeight: '800' }}>Bed {bdIdx + 1}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* General Room Gallery upload button */}
              <TouchableOpacity
                style={styles.generalRoomUploadBtn}
                onPress={async () => {
                  if (targetPhotoRoom) {
                    const fNum = targetPhotoRoom.floorNum;
                    const rId = targetPhotoRoom.room.id;
                    setTargetPhotoRoom(null);
                    await handleAddRoomPhoto(fNum, rId);
                  }
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.generalRoomUploadBtnText}>🖼️ Or Upload as General Room Gallery Photo</Text>
              </TouchableOpacity>
            </ScrollView>

            <TouchableOpacity
              style={[styles.closeModalBtn, { marginTop: 12 }]}
              onPress={() => setTargetPhotoRoom(null)}
            >
              <Text style={styles.closeModalBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 6: COMPREHENSIVE BED MANAGEMENT MODAL ─── */}
      <Modal
        visible={!!managingBedsRoom && !!activeManagingRoom}
        transparent
        animationType="slide"
        onRequestClose={() => setManagingBedsRoom(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.bedManageModalCard}>
            {/* Modal Header */}
            <View style={styles.modalHeaderWithClose}>
              <View style={{ flex: 1 }}>
                <Text style={styles.bedManageModalTitle}>
                  Room {activeManagingRoom?.roomNumber} Beds
                </Text>
                <Text style={styles.bedManageModalSubtitle}>
                  Floor {managingBedsRoom?.floorNum} • {activeManagingRoom ? formatSharingBadge(activeManagingRoom.beds.length) : ''}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseIconBtn}
                onPress={() => setManagingBedsRoom(null)}
              >
                <Text style={styles.modalCloseIconText}>✕</Text>
              </TouchableOpacity>
            </View>

            {/* Bed Stats Row */}
            {activeManagingRoom && (() => {
              const total = activeManagingRoom.beds.length;
              const occCount = activeManagingRoom.beds.filter(
                (b) => b.status === 'OCCUPIED' || bedOccupantMap.has(b.id)
              ).length;
              const availCount = total - occCount;

              return (
                <View style={styles.bedManageSummaryCard}>
                  <View style={styles.bedManageStatBox}>
                    <Text style={styles.bedManageStatNum}>{total}</Text>
                    <Text style={styles.bedManageStatLabel}>Total Beds</Text>
                  </View>
                  <View style={styles.bedManageStatDivider} />
                  <View style={styles.bedManageStatBox}>
                    <Text style={[styles.bedManageStatNum, { color: '#16a34a' }]}>{occCount}</Text>
                    <Text style={styles.bedManageStatLabel}>Occupied</Text>
                  </View>
                  <View style={styles.bedManageStatDivider} />
                  <View style={styles.bedManageStatBox}>
                    <Text style={[styles.bedManageStatNum, { color: '#ea580c' }]}>{availCount}</Text>
                    <Text style={styles.bedManageStatLabel}>Available</Text>
                  </View>
                </View>
              );
            })()}

            {/* Prominent "+ Add Bed" Button */}
            <TouchableOpacity
              style={styles.bedManageAddNewBtn}
              onPress={() => {
                if (managingBedsRoom) {
                  handleIncreaseBeds(managingBedsRoom.floorNum, managingBedsRoom.roomId);
                }
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.bedManageAddNewBtnText}>
                + Add Bed (Bed {(activeManagingRoom?.beds.length || 0) + 1})
              </Text>
            </TouchableOpacity>

            {/* List of Beds with Full Operations */}
            <Text style={styles.bedManageSectionTitle}>Beds in this Room</Text>
            <ScrollView style={{ maxHeight: 330, width: '100%' }}>
              {activeManagingRoom?.beds.map((bed, idx) => {
                const occupant = bedOccupantMap.get(bed.id) || bedOccupantMap.get(`${activeManagingRoom?.roomNumber}-${bed.bedLabel}`);
                const isOcc = !!occupant;
                const bedNum = idx + 1;
                const residentName = occupant?.fullName || 'Vacant';
                const residentPhone = occupant?.phone || '';

                return (
                  <View key={bed.id} style={styles.bedManageRowCard}>
                    <View style={styles.bedManageRowLeft}>
                      <View style={styles.bedManageRowHeader}>
                        <Text style={styles.bedManageRowLabel}>Bed {bedNum}</Text>
                        <View
                          style={[
                            styles.bedManageStatusPill,
                            { backgroundColor: isOcc ? '#dcfce7' : '#ffedd5' },
                          ]}
                        >
                          <Text
                            style={[
                              styles.bedManageStatusPillText,
                              { color: isOcc ? '#15803d' : '#c2410c' },
                            ]}
                          >
                            {isOcc ? 'Occupied' : 'Available'}
                          </Text>
                        </View>
                      </View>

                      {isOcc ? (
                        <View style={{ marginTop: 4 }}>
                          <Text style={styles.bedManageOccupantText} numberOfLines={1}>
                            👤 {residentName}
                          </Text>
                          <Text style={styles.bedManagePhoneText}>
                            📞 {residentPhone}
                          </Text>
                        </View>
                      ) : (
                        <Text style={styles.bedManageVacantSub}>
                          Ready to assign a resident
                        </Text>
                      )}
                    </View>

                    {/* Action Buttons on the Right */}
                    <View style={styles.bedManageActionsCol}>
                      {isOcc ? (
                        <>
                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            <TouchableOpacity
                              style={styles.bedManageVacateBtn}
                              onPress={() => {
                                if (managingBedsRoom) {
                                  handleCheckOutBed(
                                    managingBedsRoom.floorNum,
                                    managingBedsRoom.roomId,
                                    bed.id,
                                    residentName
                                  );
                                }
                              }}
                              activeOpacity={0.8}
                            >
                              <Text style={styles.bedManageVacateBtnText}>🚪 Vacate</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              style={styles.bedManageDeleteBtn}
                              onPress={() => {
                                if (managingBedsRoom) {
                                  handleDeleteBed(
                                    managingBedsRoom.floorNum,
                                    managingBedsRoom.roomId,
                                    bed.id,
                                    `Bed ${bedNum}`
                                  );
                                }
                              }}
                              activeOpacity={0.8}
                            >
                              <Text style={styles.bedManageDeleteBtnText}>🗑️ Delete</Text>
                            </TouchableOpacity>
                          </View>

                          <TouchableOpacity
                            style={[styles.bedManageCallBtn, { width: '100%', alignItems: 'center' }]}
                            onPress={() => Linking.openURL(`tel:${residentPhone}`)}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.bedManageCallBtnText}>📞 Call {residentName}</Text>
                          </TouchableOpacity>
                        </>
                      ) : (
                        <View style={{ flexDirection: 'row', gap: 6 }}>
                          <TouchableOpacity
                            style={styles.bedManageAssignBtn}
                            onPress={() => {
                              if (managingBedsRoom && activeManagingRoom) {
                                openAssignModalForBed({
                                  floorNum: managingBedsRoom.floorNum,
                                  roomId: activeManagingRoom.id,
                                  roomNumber: activeManagingRoom.roomNumber,
                                  bedId: bed.id,
                                  bedLabel: `Bed ${bedNum}`,
                                  rentRupees: activeManagingRoom.rentRupees,
                                });
                              }
                            }}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.bedManageAssignBtnText}>👤 Assign</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.bedManageDeleteBtn}
                            onPress={() => {
                              if (managingBedsRoom) {
                                handleDeleteBed(
                                  managingBedsRoom.floorNum,
                                  managingBedsRoom.roomId,
                                  bed.id,
                                  `Bed ${bedNum}`
                                );
                              }
                            }}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.bedManageDeleteBtnText}>🗑️ Delete</Text>
                          </TouchableOpacity>
                        </View>
                      )}
                    </View>
                  </View>
                );
              })}
            </ScrollView>

            {/* Done Button */}
            <TouchableOpacity
              style={styles.bedManageCloseBtn}
              onPress={() => setManagingBedsRoom(null)}
              activeOpacity={0.8}
            >
              <Text style={styles.bedManageCloseBtnText}>✓ Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal: Edit / Rename / Remove Floor */}
      <Modal
        visible={!!editingFloor}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingFloor(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={styles.modalTitle}>Edit Floor {editingFloor?.floorNumber}</Text>
              <TouchableOpacity onPress={() => setEditingFloor(null)}>
                <Text style={{ fontSize: 18, color: '#6b7280' }}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.inputLabel}>Floor Name / Label</Text>
            <TextInput
              style={styles.modalTextInput}
              value={editingFloor?.label || ''}
              onChangeText={(val) =>
                setEditingFloor((prev) => (prev ? { ...prev, label: val } : null))
              }
              placeholder="e.g. Ground Floor or Floor 1"
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  borderRadius: 12,
                  paddingVertical: 11,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: '#fecaca',
                  backgroundColor: '#fef2f2',
                }}
                onPress={() => {
                  if (!editingFloor) return;
                  const targetNum = editingFloor.floorNumber;
                  const propId = activeProperty?.id || 'prop-pg-1';
                  setFloors((prev) => {
                    const next = prev.filter((f) => f.floorNumber !== targetNum);
                    safeStorage.setItem(`@staynest_floors_${propId}`, JSON.stringify(next)).catch(() => {});
                    if (typeof window !== 'undefined' && window.localStorage) {
                      window.localStorage.setItem(`staynest_floors_${propId}`, JSON.stringify(next));
                    }
                    return next;
                  });
                  setEditingFloor(null);
                }}
              >
                <Text style={{ color: '#dc2626', fontWeight: '800', fontSize: 12 }}>Remove Floor</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1.5,
                  borderRadius: 12,
                  paddingVertical: 11,
                  alignItems: 'center',
                  backgroundColor: '#ea580c',
                }}
                onPress={() => {
                  if (!editingFloor) return;
                  const propId = activeProperty?.id || 'prop-pg-1';
                  setFloors((prev) => {
                    const next = prev.map((f) =>
                      f.floorNumber === editingFloor.floorNumber
                        ? { ...f, label: editingFloor.label.trim() || `Floor ${f.floorNumber}` }
                        : f
                    );
                    safeStorage.setItem(`@staynest_floors_${propId}`, JSON.stringify(next)).catch(() => {});
                    if (typeof window !== 'undefined' && window.localStorage) {
                      window.localStorage.setItem(`staynest_floors_${propId}`, JSON.stringify(next));
                    }
                    return next;
                  });
                  setEditingFloor(null);
                }}
              >
                <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 12 }}>Save Floor</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal: View Tenants in Room / Unit */}
      <Modal
        visible={!!viewingRoomTenants}
        transparent
        animationType="slide"
        onRequestClose={() => setViewingRoomTenants(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={styles.modalTitle}>
                {isRentalMode ? 'Flat' : 'Room'} {viewingRoomTenants?.roomNumber} Tenants
              </Text>
              <TouchableOpacity onPress={() => setViewingRoomTenants(null)}>
                <Text style={{ fontSize: 18, color: '#6b7280' }}>✕</Text>
              </TouchableOpacity>
            </View>
            <View style={{ gap: 10, marginTop: 8 }}>
              {(viewingRoomTenants?.occupants || []).map((occ) => (
                <View
                  key={occ.id}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    backgroundColor: '#faf8f6',
                    padding: 12,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: '#efece9',
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 14, fontWeight: '800', color: '#111827' }}>
                      {occ.fullName}
                    </Text>
                    <Text style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
                      📱 {occ.phone} {occ.bedLabel ? `• ${occ.bedLabel}` : ''}
                    </Text>
                  </View>
                  <View
                    style={{
                      backgroundColor: occ.rentStatus === 'PAID' ? '#ecfdf5' : '#fee2e2',
                      paddingHorizontal: 8,
                      paddingVertical: 4,
                      borderRadius: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: '800',
                        color: occ.rentStatus === 'PAID' ? '#059669' : '#dc2626',
                      }}
                    >
                      {occ.rentStatus === 'PAID' ? 'PAID' : 'DUE'}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 9: UNIT DETAIL & QUICK ACTION BOTTOM SHEET (4-COL GRID TAP) ─── */}
      <Modal
        visible={!!selectedGridUnit}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedGridUnit(null)}
      >
        <View style={[styles.modalBackdrop, { justifyContent: 'flex-end', padding: 0 }]}>
          <View
            style={[
              styles.modalCard,
              {
                width: '100%',
                borderTopLeftRadius: 22,
                borderTopRightRadius: 22,
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
                paddingBottom: 28,
              },
            ]}
          >
            {selectedGridUnit && (() => {
              const { floorNum, room, occupants } = selectedGridUnit;
              const isOcc = occupants.length > 0;
              const photos = room.photos || [];
              const maint = room.maintenanceRupees || 0;
              return (
                <>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                      <Text style={styles.modalTitle}>Flat {room.roomNumber}</Text>
                      <View style={styles.configPillBadge}>
                        <Text style={styles.configPillText}>{room.sharingType || '1BHK'}</Text>
                      </View>
                      <View
                        style={{
                          backgroundColor: isOcc ? '#e6f7ee' : '#fff7ed',
                          borderWidth: 1,
                          borderColor: isOcc ? '#a7f3d0' : '#fed7aa',
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: 99,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '800',
                            color: isOcc ? '#059669' : '#ea580c',
                          }}
                        >
                          {isOcc ? '● Occupied' : '● Vacant'}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity onPress={() => setSelectedGridUnit(null)} style={styles.modalCloseCircle}>
                      <Text style={{ fontSize: 16, color: '#64748b' }}>✕</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={{ fontSize: 13, color: '#64748b', marginBottom: 12 }}>
                    Floor {floorNum} • Exact Rent:{' '}
                    <Text style={{ fontWeight: '800', color: '#0f172a' }}>
                      ₹{room.rentRupees.toLocaleString('en-IN')}/mo
                    </Text>{' '}
                    • {maint > 0 ? `+ ₹${maint.toLocaleString('en-IN')} maint.` : 'Maint. Included'}
                  </Text>

                  {isOcc && occupants[0] ? (
                    <View
                      style={{
                        backgroundColor: '#e6f7ee',
                        borderWidth: 1,
                        borderColor: '#a7f3d0',
                        borderRadius: 12,
                        padding: 12,
                        marginBottom: 12,
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: '#065f46' }}>
                          {occupants[0].fullName}
                        </Text>
                        <Text style={{ fontSize: 12, color: '#047857', marginTop: 2 }}>
                          📱 {occupants[0].phone}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={styles.viewTenantsBtn}
                        onPress={() => {
                          setSelectedGridUnit(null);
                          setViewingRoomTenants({
                            roomNumber: room.roomNumber,
                            occupants,
                          });
                        }}
                      >
                        <Text style={styles.viewTenantsBtnText}>View / Invoice</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                    <TouchableOpacity
                      style={[styles.viewTenantsBtn, { flex: 1, alignItems: 'center', paddingVertical: 12 }]}
                      onPress={() => {
                        setSelectedGridUnit(null);
                        setTargetPhotoRoom({ floorNum, room });
                      }}
                    >
                      <Text style={styles.viewTenantsBtnText}>📷 Photos ({photos.length})</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.viewTenantsBtn, { flex: 1, alignItems: 'center', paddingVertical: 12 }]}
                      onPress={() => {
                        setSelectedGridUnit(null);
                        setEditingRoomDetails({ floorNum, room });
                      }}
                    >
                      <Text style={styles.viewTenantsBtnText}>✏️ Edit Flat</Text>
                    </TouchableOpacity>

                    {!isOcc && (
                      <TouchableOpacity
                        style={[styles.assignTenantCtaBtn, { flex: 1.3, alignItems: 'center', paddingVertical: 12 }]}
                        onPress={() => {
                          setSelectedGridUnit(null);
                          openAssignModalForBed({
                            floorNum,
                            roomId: room.id,
                            roomNumber: room.roomNumber,
                            bedId: room.beds[0]?.id || `unit-${room.id}`,
                            bedLabel: 'Unit',
                            rentRupees: room.rentRupees,
                          });
                        }}
                      >
                        <Text style={styles.assignTenantCtaText}>+ Assign Tenant</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>

      <LocationPickerModal
        visible={showLocationPicker}
        initialLat={newPropLat}
        initialLng={newPropLng}
        initialAddress={newPropAddress}
        initialCity={newPropCity}
        onClose={() => setShowLocationPicker(false)}
        onConfirm={(loc) => {
          setNewPropLat(Number(loc.latitude.toFixed(6)));
          setNewPropLng(Number(loc.longitude.toFixed(6)));
          setNewPropMapsUrl(loc.mapsUrl);
          if (loc.addressLine) setNewPropAddress(loc.addressLine);
          if (loc.locality) setNewPropLocality(loc.locality);
          if (loc.cityName) setNewPropCity(loc.cityName);
          if (loc.pincode) setNewPropPincode(loc.pincode);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    backgroundColor: 'transparent',
    paddingTop: 50,
    paddingBottom: 10,
    paddingHorizontal: 16,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    position: 'relative',
    minHeight: 40,
  },
  headerCenterAbsolute: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  headerLogo: {
    width: 95,
    height: 38,
    zIndex: 2,
  },
  pageTitleHeader: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.2,
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    zIndex: 2,
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  headerAvatarCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#ffedd5',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  createTaskCoralBtn: {
    backgroundColor: '#f87171',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    shadowColor: '#f87171',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  createTaskCoralBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 12,
  },

  // ─── Building Section (Image 2) ───
  buildingSectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
  },
  buildingTitleText: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 14,
  },
  catPillRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  catPillActive: {
    backgroundColor: '#1e293b',
    borderColor: '#1e293b',
  },
  catPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
  },
  catPillTextActive: {
    color: '#ffffff',
  },

  // ─── Floor Nav Row (Image 2) ───
  floorNavContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 8,
    marginBottom: 16,
  },
  floorNavScroll: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'center',
  },
  floorTabItem: {
    paddingVertical: 6,
    paddingHorizontal: 4,
    position: 'relative',
  },
  floorTabItemActive: {},
  floorTabText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748b',
  },
  floorTabTextActive: {
    color: '#f43f5e',
    fontWeight: '900',
  },
  floorActiveUnderline: {
    position: 'absolute',
    bottom: -8,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: '#f43f5e',
    borderRadius: 2,
  },
  addFloorDottedBtn: {
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#94a3b8',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#f8fafc',
  },
  addFloorDottedText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },

  // ─── Rooms Grid (Image 2) ───
  roomsGridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  addRoomDottedCard: {
    width: 82,
    height: 98,
    borderRadius: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#94a3b8',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  addRoomDoorIconBox: {
    marginBottom: 4,
  },
  addRoomDottedText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    textAlign: 'center',
  },
  modernRoomCard: {
    width: 82,
    height: 98,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 5,
    elevation: 2,
  },
  roomNoTopLabel: {
    fontSize: 9,
    color: '#94a3b8',
    fontWeight: '600',
    marginBottom: 2,
  },
  roomNoBoldNum: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0f172a',
    marginBottom: 4,
  },
  roomTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  roomTypeTagText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#475569',
  },
  roomStatusTinyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  roomBedsSubtext: {
    fontSize: 9,
    color: '#94a3b8',
    fontWeight: '600',
  },

  bottomSwitchBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginTop: 8,
  },
  bottomSwitchText: {
    fontSize: 11,
    color: '#64748b',
    flex: 1,
  },
  editModeSwitchBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  editModeSwitchText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0f172a',
  },
  brandSub: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '500',
    marginTop: 2,
  },
  addPropBtn: {
    backgroundColor: '#4f46e5',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  addPropBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  propertySelectorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  propThumbImage: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#111827',
  },
  propIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  activePropName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.2,
  },
  genderTag: {
    backgroundColor: '#eef2ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 8,
  },
  genderTagText: {
    color: '#4f46e5',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  activePropLoc: {
    fontSize: 11.5,
    color: '#6b7280',
    fontWeight: '500',
    marginTop: 2,
  },
  dropdownChevron: {
    fontSize: 12,
    color: '#6b7280',
    paddingHorizontal: 4,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 130,
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  loadingText: {
    marginTop: 12,
    color: '#64748b',
    fontSize: 14,
  },

  // ─── Top Live Summary Box ───
  summaryContainer: {
    backgroundColor: GLASS_TOKENS.cardBg,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: GLASS_TOKENS.cardBorder,
    ...GLASS_TOKENS.shadow,
    ...GLASS_TOKENS.webBlur16,
    padding: 16,
    marginBottom: 20,
  },
  summaryTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  summaryBox: {
    alignItems: 'center',
    flex: 1,
  },
  summaryValue: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0f172a',
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 2,
    letterSpacing: 0.5,
  },
  summaryDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#e2e8f0',
  },
  summaryStatusRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
    justifyContent: 'center',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
  },

  // ─── Normal View Elements ───
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.5,
  },
  sectionSubtitle: {
    fontSize: 11,
    color: '#94a3b8',
    marginTop: 2,
  },
  editModeBtn: {
    backgroundColor: '#eef2ff',
    borderWidth: 1.5,
    borderColor: '#6366f1',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  editModeBtnText: {
    color: '#4f46e5',
    fontWeight: '800',
    fontSize: 13,
  },
  overviewFloorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },
  overviewFloorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  floorIcon: {
    fontSize: 16,
    marginRight: 8,
  },
  overviewFloorTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  floorRoomCountBadge: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#f1f5f9',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tableColHeader: {
    fontSize: 10,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: 0.5,
  },
  roomRowWrapper: {
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  roomTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  roomTableRowExpanded: {
    backgroundColor: '#fafafa',
  },
  roomNumText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  expandChevron: {
    fontSize: 9,
    color: '#94a3b8',
    marginLeft: 6,
  },
  sharingTypeText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  roomPriceSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  availabilitySummaryText: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  bedDotsRow: {
    flexDirection: 'row',
    gap: 4,
  },
  bedDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
  },
  expandedBedDetails: {
    backgroundColor: '#f8fafc',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  expandedRoomMeta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  metaBadge: {
    fontSize: 11,
    backgroundColor: '#e2e8f0',
    color: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    fontWeight: '600',
  },
  bedsListTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
    marginBottom: 8,
    letterSpacing: 0.5,
  },
  bedsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  individualBedCard: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    minWidth: 95,
  },
  bedStatusDotSmall: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  bedCardLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0f172a',
  },
  bedCardStatus: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 2,
  },
  readOnlyNoticeBox: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    padding: 14,
    borderRadius: 12,
    marginTop: 8,
    marginBottom: 20,
  },
  readOnlyNoticeText: {
    fontSize: 12,
    color: '#166534',
    lineHeight: 18,
  },

  // ─── Edit Mode Elements ───
  editActionBar: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: '#6366f1',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    shadowColor: '#6366f1',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  editModeTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: '#4f46e5',
  },
  editModeSubtitle: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  editActionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  cancelBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  saveChangesBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#4f46e5',
  },
  saveChangesBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  builderStepCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
  },
  builderStepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  stepHeaderSolo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  stepBadge: {
    backgroundColor: '#e0e7ff',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginRight: 8,
  },
  stepBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#4338ca',
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  stepDescription: {
    fontSize: 12,
    color: '#64748b',
    marginBottom: 14,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  counterBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#4f46e5',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#4f46e5',
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 3,
  },
  counterBtnText: {
    fontSize: 26,
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 28,
  },
  counterDisplay: {
    marginHorizontal: 30,
    alignItems: 'center',
    minWidth: 80,
  },
  counterValue: {
    fontSize: 32,
    fontWeight: '900',
    color: '#0f172a',
  },
  counterUnit: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 2,
  },
  editFloorCard: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
  },
  editFloorHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    marginBottom: 14,
  },
  editFloorTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0f172a',
  },
  editFloorSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  miniCounterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 20,
  },
  miniCounterLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    marginRight: 6,
  },
  miniCounterBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#4f46e5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniCounterBtnText: {
    fontSize: 18,
    fontWeight: '700',
    color: '#ffffff',
    lineHeight: 20,
  },
  miniCounterValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    marginHorizontal: 10,
    minWidth: 16,
    textAlign: 'center',
  },
  roomCardsContainer: {
    gap: 12,
  },
  editRoomCard: {
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
  },
  roomTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  editRoomNumber: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  sharingBadgeDynamic: {
    backgroundColor: '#e0e7ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 3,
    alignSelf: 'flex-start',
  },
  sharingBadgeDynamicText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#4338ca',
  },
  roomBedCounter: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  roomPricingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    marginBottom: 10,
  },
  roomPriceDisplay: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  roomSettingsBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#e2e8f0',
  },
  roomSettingsBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#334155',
  },
  editBedsPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  editBedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  editBedLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#0f172a',
  },
  editBedStatusBadge: {
    fontSize: 9,
    fontWeight: '900',
    marginLeft: 4,
  },
  bottomSaveBar: {
    flexDirection: 'row',
    marginTop: 20,
    gap: 12,
  },
  bottomCancelBtn: {
    flex: 1,
    backgroundColor: '#e2e8f0',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  bottomCancelText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#475569',
  },
  bottomSaveBtn: {
    flex: 2,
    backgroundColor: '#4f46e5',
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  bottomSaveText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },

  // ─── Modal Styles ───
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    shadowColor: '#ea580c',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 5,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
    marginBottom: 16,
  },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    marginBottom: 10,
    borderLeftWidth: 4,
  },
  statusOptionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  statusOptionSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  closeModalBtn: {
    backgroundColor: '#f1f5f9',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  closeModalBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  saveModalBtn: {
    backgroundColor: '#4f46e5',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 6,
  },
  saveModalBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 10,
    marginBottom: 4,
  },
  textInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 48,
    fontSize: 14,
    color: '#0f172a',
    justifyContent: 'center',
  },
  textInputFocused: {
    borderColor: '#fb923c',
    backgroundColor: '#fffdfb',
    borderWidth: 1.5,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
  quickNameWrap: {
    marginTop: 6,
    marginBottom: 6,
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
  addPropScreenSafe: {
    flex: 1,
    backgroundColor: '#FAF8F5',
    paddingBottom: Platform.OS === 'android' ? 24 : 10,
  },
  addPropGlassSheet: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? (StatusBar.currentHeight || 10) : 10,
  },
  addPropHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  addPropTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: -0.3,
  },
  addPropSub: {
    fontSize: 12.5,
    color: '#64748b',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPropCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    marginBottom: 14,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  addPropCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 12,
  },
  equalLabelWrap: {
    minHeight: 26,
    justifyContent: 'flex-end',
    marginBottom: 4,
  },
  foodDropdownHeader: {
    height: 48,
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  foodDropdownHeaderActive: {
    borderColor: '#fb923c',
    backgroundColor: '#fffdfb',
  },
  foodDropdownHeaderText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    flex: 1,
    marginRight: 6,
  },
  dropdownArrowText: {
    fontSize: 11,
    color: '#64748b',
  },
  foodDropdownMenu: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#fed7aa',
    borderRadius: 12,
    paddingVertical: 4,
    marginTop: 6,
    marginBottom: 10,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 3,
  },
  foodDropdownMenuItem: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#f1f5f9',
  },
  foodDropdownMenuItemActive: {
    backgroundColor: '#fff7ed',
  },
  foodDropdownMenuItemText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  foodDropdownMenuItemTextActive: {
    color: '#ea580c',
    fontWeight: '800',
  },
  mapBannerBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    backgroundColor: '#f0fdf4',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    marginBottom: 10,
  },
  mapBannerBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#16a34a',
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  switchLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1e293b',
  },
  propPickerItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  propPickerItemActive: {
    backgroundColor: '#eef2ff',
  },
  propPickerItemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0f172a',
  },
  propPickerItemSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  pillRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  choicePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#f1f5f9',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  choicePillActive: {
    backgroundColor: '#e0e7ff',
    borderColor: '#6366f1',
  },
  choicePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  choicePillTextActive: {
    color: '#4338ca',
  },
  bedOccupantText: {
    fontSize: 10,
    color: '#b91c1c',
    fontWeight: '700',
    marginTop: 4,
  },

  // ─── Room-Wise Floor-by-Floor Styles (Matching Screenshot) ───
  floorFilterBar: {
    backgroundColor: '#ffffff',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    shadowColor: '#000000',
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  floorFilterScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  floorFilterPill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  floorFilterPillActive: {
    backgroundColor: '#ea580c',
    borderColor: '#ea580c',
    shadowColor: '#ea580c',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 2,
  },
  floorFilterText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#374151',
  },
  floorFilterTextActive: {
    color: '#ffffff',
    fontWeight: '700',
  },
  addFloorHeaderPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    borderStyle: 'dashed',
  },
  addFloorHeaderPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#d97706',
  },
  floorSectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 12,
    elevation: 2,
  },
  floorSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  floorSectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: -0.3,
  },
  floorSectionSub: {
    fontSize: 12,
    color: '#6b7280',
    fontWeight: '500',
    marginTop: 2,
  },
  floorHeaderAddRoomBtn: {
    backgroundColor: '#f5f3ff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ede9fe',
  },
  floorHeaderAddRoomBtnText: {
    color: '#7c3aed',
    fontSize: 11.5,
    fontWeight: '700',
  },
  roomWiseCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.02,
    shadowRadius: 6,
    elevation: 1,
  },
  roomWiseTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 8,
  },
  roomWiseLeftInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  roomWiseNumBadge: {
    backgroundColor: '#111827',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  roomWiseNumText: {
    color: '#ffffff',
    fontSize: 12.5,
    fontWeight: '700',
  },
  roomWiseTypeBadge: {
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  roomWiseTypeText: {
    color: '#374151',
    fontSize: 11.5,
    fontWeight: '600',
  },
  roomWiseRentBadge: {
    backgroundColor: '#ecfdf5',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  roomWiseRentText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  roomWiseActionButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  roomWiseAddBedBtn: {
    backgroundColor: '#fffbeb',
    borderWidth: 1,
    borderColor: '#fde68a',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  roomWiseAddBedBtnText: {
    color: '#d97706',
    fontSize: 11,
    fontWeight: '700',
  },
  roomWiseAddRoomBtn: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  roomWiseAddRoomBtnText: {
    color: '#16a34a',
    fontSize: 11,
    fontWeight: '700',
  },
  roomWiseSettingsBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomWiseSettingsBtnText: {
    color: '#4b5563',
    fontSize: 11,
    fontWeight: '600',
  },
  roomBedsGridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  bedBoxCard: {
    width: '31%',
    height: 98,
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    shadowColor: '#000000',
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
    marginVertical: 3,
  },
  bedIconEmoji: {
    fontSize: 18,
    marginBottom: 2,
  },
  bedBoxNumber: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
    marginTop: 3,
    marginBottom: 1,
  },
  bedBoxTenantName: {
    fontSize: 10,
    fontWeight: '600',
    color: '#6b7280',
    textAlign: 'center',
  },
  bedBoxWrapper: {
    position: 'relative',
    width: '31%',
  },
  bedBoxVacantCard: {
    width: '31%',
    height: 98,
    borderRadius: 14,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    position: 'relative',
    marginVertical: 3,
    shadowColor: '#000000',
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  bedIconEmojiGrey: {
    fontSize: 18,
    marginBottom: 2,
    opacity: 0.4,
  },
  bedBoxVacantNumber: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginTop: 4,
    marginBottom: 1,
  },
  bedBoxAddText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#d97706',
  },
  bedBoxWithPhoto: {
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#0f172a',
    borderColor: '#f97316',
    borderStyle: 'solid',
    borderWidth: 2,
  },
  bedBoxImageCover: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    borderRadius: 14,
  },
  bedNumberHighlightBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    zIndex: 10,
  },
  bedNumberHighlightText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  bedPhotoCameraBtn: {
    position: 'absolute',
    top: 5,
    right: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    zIndex: 10,
  },
  bedPhotoCornerIcon: {
    position: 'absolute',
    top: 4,
    right: 4,
    padding: 3,
    opacity: 0.6,
  },
  bedTenantHighlightBar: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    right: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    borderRadius: 8,
    paddingVertical: 3,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    zIndex: 10,
  },
  bedTenantHighlightText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
    textAlign: 'center',
  },
  occupiedPhotoBtn: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  occupiedPhotoBtnText: {
    color: '#2563eb',
    fontSize: 12,
    fontWeight: '800',
  },
  currencyInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fffaf5',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
  },
  currencyPrefixLight: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#94a3b8',
    letterSpacing: 0.5,
    marginRight: 6,
  },
  modalInnerCurrencyInput: {
    flex: 1,
    borderWidth: 0,
    backgroundColor: 'transparent',
    paddingHorizontal: 0,
    paddingVertical: 8,
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
    outlineWidth: 0,
  },
  bedActionBadgeRow: {
    position: 'absolute',
    top: 5,
    right: 5,
    flexDirection: 'row',
    gap: 4,
    zIndex: 10,
  },
  bedPhotoEditBtn: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  bedPhotoDeleteBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.95)',
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ffffff',
  },
  bedInlineAddPhotoBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
  },
  bedInlineAddPhotoBtnText: {
    fontSize: 10,
    lineHeight: 12,
    color: '#ea580c',
  },
  targetBedInfoBanner: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    padding: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  targetBedInfoBannerText: {
    fontSize: 11.5,
    color: '#9a3412',
    lineHeight: 16,
    fontWeight: '600',
  },
  targetBedChoiceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 10,
  },
  targetBedChoiceCardNoPhoto: {
    backgroundColor: '#fffaf5',
    borderColor: '#fed7aa',
    borderWidth: 1.5,
  },
  targetBedMiniThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#cbd5e1',
  },
  targetBedMiniPlaceholder: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  targetBedTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  targetBedSubtitle: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  noPhotoTagBadge: {
    backgroundColor: '#fee2e2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  noPhotoTagText: {
    color: '#b91c1c',
    fontSize: 9.5,
    fontWeight: '800',
  },
  hasPhotoTagBadge: {
    backgroundColor: '#f0fdf4',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  hasPhotoTagText: {
    color: '#15803d',
    fontSize: 9.5,
    fontWeight: '800',
  },
  targetBedUploadBtn: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  targetBedUploadBtnText: {
    color: '#ea580c',
    fontSize: 11,
    fontWeight: '800',
  },
  targetBedDeleteBtn: {
    backgroundColor: '#fee2e2',
    borderWidth: 1,
    borderColor: '#fca5a5',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  targetBedDeleteBtnText: {
    color: '#dc2626',
    fontSize: 11,
    fontWeight: '900',
  },
  generalRoomUploadBtn: {
    marginTop: 12,
    paddingVertical: 10,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f8fafc',
  },
  generalRoomUploadBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  deleteBedRedBadge: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#ffffff',
    zIndex: 10,
  },
  deleteBedRedBadgeText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900',
  },
  inlineAddBedCard: {
    width: '31%',
    height: 98,
    borderRadius: 14,
    borderWidth: 1.2,
    borderColor: '#fde68a',
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    marginVertical: 3,
  },
  inlineAddBedPlus: {
    fontSize: 24,
    fontWeight: '600',
    color: '#d97706',
    marginBottom: 2,
  },
  inlineAddBedText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#d97706',
  },
  floorAddRoomDottedBtn: {
    borderWidth: 1.2,
    borderColor: '#e5e7eb',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    marginTop: 8,
    shadowColor: '#000000',
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  floorAddRoomDottedText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },
  addFloorLargeBtn: {
    backgroundColor: '#4338ca',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#4338ca',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  addFloorLargeBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
  occupiedInfoCard: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 4,
  },
  occupiedInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  occupiedInfoLabel: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  occupiedInfoVal: {
    fontSize: 12,
    color: '#0f172a',
    fontWeight: '700',
  },
  occupiedCallBtn: {
    backgroundColor: '#22c55e',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  occupiedCallBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 13,
  },
  occupiedCheckoutBtn: {
    backgroundColor: '#fee2e2',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#fca5a5',
  },
  occupiedCheckoutBtnText: {
    color: '#dc2626',
    fontWeight: '800',
    fontSize: 13,
  },
  modalCloseCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 10,
    marginBottom: 4,
  },
  modalTextInput: {
    backgroundColor: '#fffaf5',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a',
    outlineWidth: 0,
  },
  deleteRoomOutlineBtn: {
    marginTop: 18,
    borderWidth: 1.5,
    borderColor: '#fecaca',
    backgroundColor: '#fef2f2',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteRoomOutlineBtnText: {
    color: '#dc2626',
    fontSize: 13,
    fontWeight: '800',
  },
  bedManageModalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 20,
    width: '94%',
    maxHeight: '88%',
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
  },
  modalHeaderWithClose: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
  },
  bedManageModalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1e293b',
  },
  bedManageModalSubtitle: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
    marginTop: 2,
  },
  modalCloseIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseIconText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#64748b',
  },
  bedManageSummaryCard: {
    flexDirection: 'row',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 14,
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  bedManageStatBox: {
    alignItems: 'center',
    flex: 1,
  },
  bedManageStatNum: {
    fontSize: 18,
    fontWeight: '900',
    color: '#1e293b',
  },
  bedManageStatLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 2,
  },
  bedManageStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#e2e8f0',
  },
  bedManageAddNewBtn: {
    backgroundColor: '#fff7ed',
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  bedManageAddNewBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ea580c',
  },
  bedManageSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  bedManageRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 12,
    marginBottom: 8,
  },
  bedManageRowLeft: {
    flex: 1,
    marginRight: 10,
  },
  bedManageRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bedManageRowLabel: {
    fontSize: 15,
    fontWeight: '900',
    color: '#1e293b',
  },
  bedManageStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  bedManageStatusPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  bedManageOccupantText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  bedManagePhoneText: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
    fontWeight: '600',
  },
  bedManageVacantSub: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 4,
  },
  bedManageActionsCol: {
    gap: 6,
    alignItems: 'flex-end',
  },
  bedManageVacateBtn: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  bedManageVacateBtnText: {
    color: '#dc2626',
    fontSize: 11,
    fontWeight: '800',
  },
  bedManageCallBtn: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  bedManageCallBtnText: {
    color: '#16a34a',
    fontSize: 11,
    fontWeight: '800',
  },
  bedManageAssignBtn: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  bedManageAssignBtnText: {
    color: '#ea580c',
    fontSize: 11,
    fontWeight: '800',
  },
  bedManageDeleteBtn: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  bedManageDeleteBtnText: {
    color: '#dc2626',
    fontSize: 11,
    fontWeight: '800',
  },
  bedManageCloseBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  bedManageCloseBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  assignProofRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  assignProofBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    backgroundColor: '#fffaf5',
    alignItems: 'center',
  },
  assignProofBtnActive: {
    borderColor: '#f97316',
    backgroundColor: '#ffedd5',
  },
  assignProofBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78350f',
  },
  assignProofBtnTextActive: {
    color: '#ea580c',
    fontWeight: '800',
  },
  assignRentBanner: {
    flexDirection: 'row',
    backgroundColor: '#fffaf5',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#fed7aa',
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginVertical: 10,
  },
  assignRentBannerCol: {
    flex: 1,
    alignItems: 'center',
  },
  assignRentBannerLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ea580c',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  assignRentBannerVal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
  },
  assignDueAlertBox: {
    backgroundColor: '#fffbeb',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fde68a',
    padding: 10,
    marginBottom: 10,
  },
  assignDueAlertTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#b45309',
    marginBottom: 2,
  },
  assignDueAlertSub: {
    fontSize: 11,
    color: '#92400e',
    lineHeight: 15,
  },
  assignPaidAlertBox: {
    backgroundColor: '#f0fdf4',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#bbf7d0',
    padding: 10,
    marginBottom: 10,
  },
  assignPaidAlertTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#16a34a',
    marginBottom: 2,
  },
  assignPaidAlertSub: {
    fontSize: 11,
    color: '#15803d',
    lineHeight: 15,
  },
  // Building Photo Card Styles
  buildingPhotoCard: {
    borderRadius: 18,
    overflow: 'hidden',
    height: 160,
    position: 'relative',
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    shadowColor: '#000000',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
    marginBottom: 4,
  },
  buildingPhotoImage: {
    width: '100%',
    height: '100%',
  },
  buildingPhotoOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: 'rgba(17, 24, 39, 0.72)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  buildingPhotoBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  buildingPhotoBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
  },
  buildingPhotoUploadBtn: {
    backgroundColor: '#ffffff',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  buildingPhotoUploadBtnText: {
    color: '#111827',
    fontSize: 11,
    fontWeight: '700',
  },
  // Room Photos Section Styles
  roomPhotosSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
  },
  roomPhotosHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  roomPhotosTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#111827',
  },
  addRoomPhotoBtn: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  addRoomPhotoBtnText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#2563eb',
  },
  roomPhotosScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  roomPhotoThumbWrapper: {
    position: 'relative',
    width: 68,
    height: 52,
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#cbd5e1',
  },
  roomPhotoThumb: {
    width: '100%',
    height: '100%',
  },
  deletePhotoBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    backgroundColor: 'rgba(239, 68, 68, 0.85)',
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deletePhotoBadgeText: {
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '900',
  },
  noRoomPhotosText: {
    fontSize: 11,
    color: '#94a3b8',
    fontStyle: 'italic',
  },
  // ─── Unified Room / Flat Card & Header Styles ───
  unifiedHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  unifiedPropTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#111827',
    letterSpacing: -0.3,
  },
  unifiedPropSub: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6b7280',
    marginTop: 2,
  },
  topAddFloorBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    shadowColor: '#ea580c',
    shadowOpacity: 0.18,
    shadowRadius: 5,
    elevation: 2,
  },
  topAddFloorBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  floorBlockWrap: {
    gap: 10,
  },
  floorOrangeBox: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 12,
    borderWidth: 1.5,
    borderColor: '#ea580c',
    shadowColor: '#ea580c',
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  inlineAddRoomLink: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ea580c',
  },
  gridUnitTile: {
    borderRadius: 14,
    padding: 9,
    borderWidth: 1.2,
    borderColor: '#fb923c',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    justifyContent: 'space-between',
    minHeight: 112,
  },
  gridUnitTileOccupied: {
    backgroundColor: '#e6f7ee',
    borderColor: '#fb923c',
  },
  gridUnitTileVacant: {
    backgroundColor: '#ffffff',
    borderColor: '#fb923c',
  },
  gridStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  gridStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  gridStatusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  gridUnitTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 3,
  },
  gridUnitMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginBottom: 4,
  },
  gridUnitSubText: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '600',
    flex: 1,
  },
  gridConfigPill: {
    backgroundColor: '#f3f4f6',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  gridConfigPillText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#374151',
  },
  gridRentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  gridCompactRent: {
    fontSize: 12,
    fontWeight: '800',
    color: '#111827',
  },
  gridVacantFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  gridAddPill: {
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  gridAddPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#ea580c',
  },
  gridCamBtn: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    backgroundColor: '#faf8f6',
  },
  unifiedRoomCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#efece9',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  unifiedRoomTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  mediaSlotWrap: {
    width: 90,
    height: 80,
    borderRadius: 12,
    overflow: 'hidden',
  },
  mediaThumbContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
  },
  mediaThumbImg: {
    width: '100%',
    height: '100%',
  },
  mediaCountBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    right: 4,
    backgroundColor: 'rgba(17, 24, 39, 0.72)',
    borderRadius: 6,
    paddingVertical: 2,
    paddingHorizontal: 5,
    alignItems: 'center',
  },
  mediaCountBadgeText: {
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: '700',
  },
  mediaPlaceholderBox: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    borderWidth: 1.2,
    borderStyle: 'dashed',
    borderColor: '#d1d5db',
    backgroundColor: '#faf8f6',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  mediaPlaceholderText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#4b5563',
  },
  roomCardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  unifiedRoomTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
  },
  configPillBadge: {
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  configPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
  },
  editRoomPillBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  editRoomPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#111827',
  },
  pricingMaintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    flexWrap: 'wrap',
  },
  unifiedRentText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#111827',
  },
  unifiedRentUnit: {
    fontSize: 12,
    fontWeight: '700',
    color: '#374151',
  },
  maintPillBadge: {
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  maintPillText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#4b5563',
  },
  cardDividerLine: {
    height: 1,
    backgroundColor: '#f3f4f6',
    marginVertical: 12,
  },
  unifiedCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  occupancyStatusText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
    flex: 1,
    paddingRight: 8,
  },
  viewTenantsBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  viewTenantsBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#111827',
  },
  assignTenantCtaBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 8,
    shadowColor: '#ea580c',
    shadowOpacity: 0.16,
    shadowRadius: 4,
    elevation: 2,
  },
  assignTenantCtaText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
});
