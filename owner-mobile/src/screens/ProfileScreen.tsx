import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Image,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Modal,
  Platform,
  ActivityIndicator,
  Linking,
  SafeAreaView,
  RefreshControl,
  KeyboardAvoidingView,
  StatusBar as RNStatusBar,
} from 'react-native';
import { safeStorage } from '../utils/safeStorage';
import { fastDataCache } from '../services/dataCache';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { GLASS_TOKENS } from '../components/glass/GlassCard';
import { showGlassSuccess } from '../components/glass/GlassSuccessModal';
import { apiClient } from '../api/client';
import { onScrollToTop } from '../utils/appEvents';
import { Property } from '../types';
import { getInitialFloorsForProperty, isValidUuid } from '../services/propertyDataService';
import { GooglePayLogo, PhonePeLogo, PaytmLogo, CardPaymentLogo } from '../components/PaymentLogos';
import { pickImageFromDevice, pickMultipleImagesFromDevice } from '../utils/imagePicker';
import { validateVerhoeffAadhaar } from '../utils/aadhaar';
import {
  getOwnerPayoutDetails,
  persistOwnerPayoutProfile,
  saveOwnerPayoutDetails,
  syncOwnerPayoutFromBackend,
  validateUpiId,
} from '../services/upiPaymentService';
import {
  cancelProAutoPay,
  fetchSubscriptionTransactions,
  formatDisplayDate,
  getSubscriptionState,
  syncSubscriptionFromServer,
  isProActive,
  SubscriptionState,
  SubscriptionTransaction,
} from '../services/subscriptionService';
import { SubscriptionPaywallModal } from '../components/modals/SubscriptionPaywallModal';
import { emitDataChanged, onDataChanged } from '../utils/appEvents';
import Svg, { Path, Circle, Rect } from 'react-native-svg';

interface ProfileScreenProps {
  onBackToDashboard: () => void;
  onNavigateTab?: (tab: 'dashboard' | 'properties' | 'tenants' | 'management') => void;
  selectedPropertyId?: string | null;
  onActivePropertyChange?: (property: Property) => void;
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  onBackToDashboard,
  onNavigateTab,
  selectedPropertyId,
  onActivePropertyChange,
}) => {
  const mainScrollRef = useRef<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  useEffect(() => onScrollToTop('profile', () => mainScrollRef.current?.scrollTo({ y: 0, animated: true })), []);
  const { user, updateProfile, logout } = useAuth();
  const { language, setLanguage, t, languageOptions } = useLanguage();
  const [isLanguageModalOpen, setIsLanguageModalOpen] = useState(false);
  const [policyModalType, setPolicyModalType] = useState<'PRIVACY' | 'TERMS' | 'REFUND' | 'PRICING' | 'ABOUT' | null>(null);
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Profile data
  const [fullName, setFullName] = useState(user?.fullName || 'Saikrishna Naraharisetti');
  const [email, setEmail] = useState(user?.email || 'saikrishnakrishna235@gmail.com');
  const [phone, setPhone] = useState(user?.phone || '9866250918');
  const [location, setLocation] = useState('Bengaluru, Karnataka');
  const [pgName, setPgName] = useState('Ramesh PG');
  const [properties, setProperties] = useState<Property[]>([]);
  const [propStats, setPropStats] = useState({ floors: 3, rooms: 6, beds: 18 });

  // Custom Editable Images (empty by default so new owners see clean uploaders)
  const defaultPgPhoto = '';

  const [avatarUrl, setAvatarUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');

  // Edit Profile Modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editName, setEditName] = useState(fullName);
  const [editEmail, setEditEmail] = useState(email);
  const [editPhone, setEditPhone] = useState(phone);
  const [editLocation, setEditLocation] = useState(location);
  const [editAvatarUrl, setEditAvatarUrl] = useState(avatarUrl);
  const [editBannerUrl, setEditBannerUrl] = useState(bannerUrl);
  const [savingProfile, setSavingProfile] = useState(false);

  // Subscription Modal & Auto-Pay State
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);
  const [selectedPlanPeriod, setSelectedPlanPeriod] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [selectedPlanTier, setSelectedPlanTier] = useState<'PRO_149' | 'PRO_399'>('PRO_149');
  const [autoPayMethod, setAutoPayMethod] = useState<'GPAY' | 'PHONEPE' | 'PAYTM' | 'CARD'>('GPAY');
  const [subscribing, setSubscribing] = useState(false);
  const [isSubscriptionActive, setIsSubscriptionActive] = useState(false);
  const [subState, setSubState] = useState<SubscriptionState | null>(null);
  const [subTransactions, setSubTransactions] = useState<SubscriptionTransaction[]>([]);
  const [showProPaywall, setShowProPaywall] = useState(false);

  // Owner Aadhaar KYC State
  const [kycStatus, setKycStatus] = useState<'PENDING' | 'VERIFIED' | 'REJECTED'>('PENDING');
  const [kycRejectionReason, setKycRejectionReason] = useState<string | null>(null);
  const [kycAadhaarMasked, setKycAadhaarMasked] = useState<string>('');
  const [isKycModalOpen, setIsKycModalOpen] = useState(false);
  const [kycAadhaarInput, setKycAadhaarInput] = useState('');
  const [kycBusinessName, setKycBusinessName] = useState('');
  const [kycFrontImg, setKycFrontImg] = useState('');
  const [kycBackImg, setKycBackImg] = useState('');
  const [submittingKyc, setSubmittingKyc] = useState(false);

  const loadOwnerKyc = async () => {
    try {
      const res = await apiClient<{
        kycStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED';
        rejectionReason?: string | null;
        aadhaarMasked?: string;
        businessName?: string;
      }>('/owner/kyc');
      if (res) {
        if (res.kycStatus) setKycStatus(res.kycStatus);
        setKycRejectionReason(res.rejectionReason || null);
        if (res.aadhaarMasked) setKycAadhaarMasked(res.aadhaarMasked);
        if (res.businessName) setKycBusinessName(res.businessName);
      }
    } catch {}
  };

  useEffect(() => {
    void loadOwnerKyc();
  }, []);

  const handleSubmitOwnerKyc = async () => {
    const cleanAadhaar = kycAadhaarInput.replace(/\D/g, '');
    const aadhaarCheck = validateVerhoeffAadhaar(cleanAadhaar);
    if (!/^\d{12}$/.test(cleanAadhaar) || !aadhaarCheck.isValid) {
      Alert.alert(
        'Invalid Aadhaar Number',
        aadhaarCheck.message || 'Please enter a valid 12-digit Aadhaar number (Verhoeff checksum failed).'
      );
      return;
    }
    if (!kycFrontImg || !kycBackImg) {
      Alert.alert('Required', 'Please upload both Aadhaar Front Side and Back Side photos.');
      return;
    }
    setSubmittingKyc(true);
    try {
      const res = await apiClient<{ kycStatus: 'PENDING'; aadhaarMasked: string; message: string }>('/owner/kyc', {
        method: 'POST',
        body: JSON.stringify({
          aadhaarNumber: cleanAadhaar,
          aadhaarFrontImage: kycFrontImg,
          aadhaarBackImage: kycBackImg,
          businessName: kycBusinessName.trim(),
        }),
      });
      setKycStatus(res.kycStatus || 'PENDING');
      setKycAadhaarMasked(res.aadhaarMasked || '');
      setKycRejectionReason(null);
      setIsKycModalOpen(false);
      showGlassSuccess({
        title: 'KYC Submitted — Pending Approval',
        message: 'Your Aadhaar KYC details are now PENDING Admin review. Once approved from the Admin Portal, your status will change to APPROVED.',
      });
    } catch (err: any) {
      Alert.alert('Submission Failed', err?.message || 'Could not submit KYC.');
    } finally {
      setSubmittingKyc(false);
    }
  };

  const [propertyGalleries, setPropertyGalleries] = useState<
    Record<string, Array<{ id?: string; photoUrl: string; caption?: string; primary?: boolean }>>
  >({});
  const [uploadingGalleryPropId, setUploadingGalleryPropId] = useState<string | null>(null);

  const persistPropertyGalleryCache = async (
    prop: Property,
    items: Array<{ id?: string; photoUrl: string; caption?: string; primary?: boolean }>,
    nextPrimaryUrl?: string
  ) => {
    const resolvedPrimary =
      nextPrimaryUrl ||
      items.find((it) => it.primary)?.photoUrl ||
      items[0]?.photoUrl ||
      '';
    const updatedProp: Property = {
      ...prop,
      primaryPhotoUrl: resolvedPrimary || undefined,
      photos: items.map((it) => it.photoUrl),
    };
    setProperties((prev) => prev.map((p) => (p.id === prop.id ? updatedProp : p)));
    if (activeProperty?.id === prop.id) {
      onActivePropertyChange?.(updatedProp);
    }
    try {
      await safeStorage.setItem(`@staynest_property_gallery_${prop.id}`, JSON.stringify(items));
      if (resolvedPrimary) {
        await safeStorage.setItem(`staynest_building_photo_${prop.id}`, resolvedPrimary);
      } else {
        await safeStorage.removeItem(`staynest_building_photo_${prop.id}`);
      }
      const savedRaw = await safeStorage.getItem('@staynest_custom_properties');
      if (savedRaw) {
        const list = JSON.parse(savedRaw);
        if (Array.isArray(list)) {
          await safeStorage.setItem(
            '@staynest_custom_properties',
            JSON.stringify(
              list.map((p: any) =>
                p.id === prop.id
                  ? { ...p, primaryPhotoUrl: resolvedPrimary || undefined, photos: items.map((it) => it.photoUrl) }
                  : p
              )
            )
          );
        }
      }
    } catch {}
    emitDataChanged();
  };

  const handleUploadBuildingPhoto = async (prop: Property) => {
    const pickedList = await pickMultipleImagesFromDevice();
    if (!pickedList || pickedList.length === 0) return;
    setUploadingGalleryPropId(prop.id);
    try {
      const existing = propertyGalleries[prop.id] || (prop.primaryPhotoUrl ? [{ photoUrl: prop.primaryPhotoUrl, caption: `${prop.name} Photo`, primary: true }] : []);
      const uploaded: Array<{ id?: string; photoUrl: string; caption?: string; primary?: boolean }> = [...existing];
      let hasPrimary = uploaded.some((u) => u.primary);

      for (let i = 0; i < pickedList.length; i++) {
        const uri = pickedList[i];
        const shouldBePrimary = !hasPrimary && i === 0;
        if (shouldBePrimary) hasPrimary = true;
        let serverRecord: any = null;
        if (isValidUuid(prop.id)) {
          try {
            serverRecord = await apiClient<any>(`/owner/properties/${prop.id}/photos`, {
              method: 'POST',
              body: JSON.stringify({
                photoUrl: uri,
                caption: `${prop.name} Photo ${uploaded.length + 1}`,
                isPrimary: shouldBePrimary,
                displayOrder: uploaded.length,
              }),
            });
          } catch {}
        }
        uploaded.push({
          id: serverRecord?.id,
          photoUrl: serverRecord?.photoUrl || uri,
          caption: serverRecord?.caption || `${prop.name} Photo ${uploaded.length + 1}`,
          primary: Boolean(serverRecord?.primary ?? serverRecord?.isPrimary ?? shouldBePrimary),
        });
      }

      setPropertyGalleries((prev) => ({ ...prev, [prop.id]: uploaded }));
      await persistPropertyGalleryCache(prop, uploaded);
      showGlassSuccess({
        title: pickedList.length > 1 ? `${pickedList.length} Photos Added` : 'Photo Added',
        message: 'All uploaded photos will now show in the PG Gallery when users click your PG in StayNests Search.',
      });
    } finally {
      setUploadingGalleryPropId(null);
    }
  };

  const handleSetPropertyCoverPhoto = async (prop: Property, photoIndex: number) => {
    const current = propertyGalleries[prop.id] || [];
    const target = current[photoIndex];
    if (!target) return;
    let nextList = current.map((item, idx) => ({ ...item, primary: idx === photoIndex }));
    if (isValidUuid(prop.id) && target.id) {
      try {
        const serverRows = await apiClient<any[]>(
          `/owner/properties/${prop.id}/photos/${target.id}/primary`,
          { method: 'PATCH' }
        );
        if (Array.isArray(serverRows) && serverRows.length > 0) {
          nextList = serverRows.map((r) => ({
            id: r.id,
            photoUrl: r.photoUrl,
            caption: r.caption,
            primary: Boolean(r.primary ?? r.isPrimary),
          }));
        }
      } catch {}
    }
    setPropertyGalleries((prev) => ({ ...prev, [prop.id]: nextList }));
    await persistPropertyGalleryCache(prop, nextList, target.photoUrl);
    showGlassSuccess({
      title: 'Cover Photo Updated',
      message: 'This photo will appear as your PG thumbnail on StayNests Search.',
    });
  };

  const handleDeletePropertyGalleryPhoto = async (prop: Property, photoIndex: number) => {
    const current = propertyGalleries[prop.id] || [];
    const target = current[photoIndex];
    if (!target) return;

    const runDelete = async () => {
      let nextList = current.filter((_, idx) => idx !== photoIndex);
      if (target.primary && nextList.length > 0 && !nextList.some((x) => x.primary)) {
        nextList[0] = { ...nextList[0], primary: true };
      }
      if (isValidUuid(prop.id) && target.id) {
        try {
          const serverRows = await apiClient<any[]>(
            `/owner/properties/${prop.id}/photos/${target.id}`,
            { method: 'DELETE' }
          );
          if (Array.isArray(serverRows)) {
            nextList = serverRows.map((r) => ({
              id: r.id,
              photoUrl: r.photoUrl,
              caption: r.caption,
              primary: Boolean(r.primary ?? r.isPrimary),
            }));
          }
        } catch {}
      }
      setPropertyGalleries((prev) => ({ ...prev, [prop.id]: nextList }));
      await persistPropertyGalleryCache(prop, nextList);
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm('Remove this photo from your PG gallery?')) {
        void runDelete();
      }
    } else {
      Alert.alert('Remove Photo', 'Remove this photo from your PG gallery?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => void runDelete() },
      ]);
    }
  };

  useEffect(() => {
    const syncSub = () => {
      getSubscriptionState().then((s) => {
        setSubState(s);
        setIsSubscriptionActive(isProActive(s));
      }).catch(() => {});
    };
    syncSub();
    syncSubscriptionFromServer().then((s) => {
      setSubState(s);
      setIsSubscriptionActive(isProActive(s));
    }).catch(() => {});
    fetchSubscriptionTransactions().then(setSubTransactions).catch(() => {});
    return onDataChanged(syncSub);
  }, []);

  // Bank & UPI Payout Details State
  const [upiId, setUpiId] = useState('');
  const [upiVerified, setUpiVerified] = useState(false);
  const [accountHolderName, setAccountHolderName] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [upiError, setUpiError] = useState('');
  const [savingPayout, setSavingPayout] = useState(false);
  const [isEditingUpi, setIsEditingUpi] = useState(false);
  const [showContactSupportModal, setShowContactSupportModal] = useState(false);

  // Load custom profile, banner & live properties from safeStorage / API
  const loadSavedProfileAndProperties = async () => {
    try {
      const savedData = await safeStorage.getItem('@staynest_owner_custom_profile');
      if (savedData) {
        const parsed = JSON.parse(savedData);
        if (parsed.fullName) setFullName(parsed.fullName);
        if (parsed.email) setEmail(parsed.email);
        if (parsed.phone) setPhone(parsed.phone);
        if (parsed.location) setLocation(parsed.location);
        if (parsed.avatarUrl) setAvatarUrl(parsed.avatarUrl);
        if (parsed.bannerUrl) setBannerUrl(parsed.bannerUrl);
      }
      // Always hydrate avatar & banner from backend so photos persist across logout/login
      try {
        const remotePhotos = await apiClient<{ avatarUrl?: string; bannerUrl?: string }>('/owner/profile-photos');
        if (remotePhotos?.avatarUrl) setAvatarUrl(remotePhotos.avatarUrl);
        if (remotePhotos?.bannerUrl) setBannerUrl(remotePhotos.bannerUrl);
      } catch {}
      const savedPayout = await syncOwnerPayoutFromBackend();
      if (savedPayout.upiId) {
        setUpiId(savedPayout.upiId);
        setUpiVerified(savedPayout.upiVerified);
      }
      if (savedPayout.accountHolderName) setAccountHolderName(savedPayout.accountHolderName);
      if (savedPayout.bankName) setBankName(savedPayout.bankName);
      if (savedPayout.accountNumber) setAccountNumber(savedPayout.accountNumber);
      if (savedPayout.ifscCode) setIfscCode(savedPayout.ifscCode);
    } catch (e) {
      console.log('Error loading saved profile:', e);
    }

    try {
      const propRes = await apiClient<{ content: Property[] }>('/owner/properties?size=100').catch(() => ({ content: [] }));
      let loadedProps: Property[] = propRes.content || [];

      // Merge custom properties saved in safeStorage / localStorage
      try {
        const customPropsRaw = await safeStorage.getItem('@staynest_custom_properties');
        if (customPropsRaw) {
          const parsedCustom: Property[] = JSON.parse(customPropsRaw);
          if (Array.isArray(parsedCustom) && parsedCustom.length > 0) {
            const currentOwnerId = user?.id;
            const seenIds = new Set(loadedProps.map((p) => p.id));
            const uniqueCustom = parsedCustom.filter(
              (p) =>
                p?.id &&
                !seenIds.has(p.id) &&
                ((currentOwnerId && p.ownerId === currentOwnerId) || (!p.ownerId && !isValidUuid(p.id)))
            );
            loadedProps = [...loadedProps, ...uniqueCustom];
          }
        }
      } catch {}

      setProperties(loadedProps);

      // Hydrate multi-photo galleries for every property from backend + local backup
      const galleryEntries = await Promise.all(
        loadedProps.map(async (p) => {
          let items: Array<{ id?: string; photoUrl: string; caption?: string; primary?: boolean }> = [];
          if (isValidUuid(p.id)) {
            try {
              const remoteRows = await apiClient<any[]>(`/owner/properties/${p.id}/photos`);
              if (Array.isArray(remoteRows) && remoteRows.length > 0) {
                items = remoteRows.map((r) => ({
                  id: r.id,
                  photoUrl: r.photoUrl,
                  caption: r.caption,
                  primary: Boolean(r.primary ?? r.isPrimary),
                }));
              }
            } catch {}
          }
          if (items.length === 0) {
            try {
              const cachedRaw = await safeStorage.getItem(`@staynest_property_gallery_${p.id}`);
              if (cachedRaw) {
                const parsed = JSON.parse(cachedRaw);
                if (Array.isArray(parsed)) items = parsed;
              }
            } catch {}
          }
          if (items.length === 0 && p.primaryPhotoUrl) {
            items = [{ photoUrl: p.primaryPhotoUrl, caption: `${p.name} Photo`, primary: true }];
          }
          return [p.id, items] as const;
        })
      );
      const nextMap: Record<string, Array<{ id?: string; photoUrl: string; caption?: string; primary?: boolean }>> = {};
      galleryEntries.forEach(([pid, list]) => {
        nextMap[pid] = list;
      });
      setPropertyGalleries(nextMap);

      const activeId =
        selectedPropertyId ||
        (typeof window !== 'undefined' && window.localStorage
          ? window.localStorage.getItem('staynest_active_property_id')
          : '') ||
        loadedProps[0]?.id;
      const activeProp = loadedProps.find((p) => p.id === activeId) || loadedProps[0];
      if (activeProp) {
        setPgName(activeProp.name);
        const floors = getInitialFloorsForProperty(activeProp.id);
        const roomsCount = floors.reduce((s, f) => s + f.rooms.length, 0);
        const bedsCount = floors.reduce(
          (s, f) => s + f.rooms.reduce((rs, r) => rs + r.beds.length, 0),
          0
        );
        setPropStats({ floors: floors.length, rooms: roomsCount, beds: bedsCount });
      }
    } catch {}
  };

  useEffect(() => {
    void loadSavedProfileAndProperties();
  }, [selectedPropertyId]);

  const handlePullRefresh = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        syncSubscriptionFromServer()
          .then((s) => {
            setSubState(s);
            setIsSubscriptionActive(isProActive(s));
          })
          .catch(() => {}),
        fetchSubscriptionTransactions().then(setSubTransactions).catch(() => {}),
        loadOwnerKyc(),
        loadSavedProfileAndProperties(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const activeProp = properties.find((p) => p.id === selectedPropertyId) || properties[0];
    if (activeProp) {
      setPgName(activeProp.name);
      const floors = getInitialFloorsForProperty(activeProp.id);
      const roomsCount = floors.reduce((s, f) => s + f.rooms.length, 0);
      const bedsCount = floors.reduce(
        (s, f) => s + f.rooms.reduce((rs, r) => rs + r.beds.length, 0),
        0
      );
      setPropStats({ floors: floors.length, rooms: roomsCount, beds: bedsCount });
    }
  }, [selectedPropertyId, properties]);

  // Save Profile Changes
  const handleSaveProfile = async () => {
    if (!editName.trim()) {
      Alert.alert('Required', 'Please enter your full name');
      return;
    }

    setSavingProfile(true);
    try {
      setFullName(editName.trim());
      setEmail(editEmail.trim());
      setPhone(editPhone.trim());
      setLocation(editLocation.trim());
      setAvatarUrl(editAvatarUrl.trim());
      setBannerUrl(editBannerUrl.trim());

      const profilePayload = {
        fullName: editName.trim(),
        email: editEmail.trim(),
        phone: editPhone.trim(),
        location: editLocation.trim(),
        avatarUrl: editAvatarUrl.trim(),
        bannerUrl: editBannerUrl.trim(),
      };

      await safeStorage.setItem('@staynest_owner_custom_profile', JSON.stringify(profilePayload));
      await updateProfile(editName.trim(), editEmail.trim());
      await apiClient('/owner/profile-photos', {
        method: 'POST',
        body: JSON.stringify({
          avatarUrl: editAvatarUrl.trim(),
          bannerUrl: editBannerUrl.trim(),
        }),
      }).catch(() => {});

      setIsEditModalOpen(false);
      showGlassSuccess({
        title: 'Profile Updated',
        message: 'Your profile details and custom photos have been saved successfully.',
        buttonText: 'Done',
      });
    } catch {
      setIsEditModalOpen(false);
    } finally {
      setSavingProfile(false);
    }
  };

  // Upload Avatar directly from local machine or device camera (Point 10)
  const handleUploadAvatarFromDevice = async () => {
    try {
      const picked = await pickImageFromDevice();
      if (picked) {
        setAvatarUrl(picked);
        setEditAvatarUrl(picked);
        const savedData = await safeStorage.getItem('@staynest_owner_custom_profile');
        const parsed = savedData ? JSON.parse(savedData) : {};
        await safeStorage.setItem(
          '@staynest_owner_custom_profile',
          JSON.stringify({ ...parsed, avatarUrl: picked })
        );
        await apiClient('/owner/profile-photos', {
          method: 'POST',
          body: JSON.stringify({ avatarUrl: picked }),
        }).catch(() => {});
        showGlassSuccess({
          title: 'Photo Updated',
          message: 'Your avatar has been updated from your local machine.',
          buttonText: 'Done',
        });
      }
    } catch (err) {
      console.log('Error uploading avatar:', err);
    }
  };

  // Upload Heritage / Background Banner directly from local machine (Point 10)
  const handleUploadBannerFromDevice = async () => {
    try {
      const picked = await pickImageFromDevice();
      if (picked) {
        setBannerUrl(picked);
        setEditBannerUrl(picked);
        const savedData = await safeStorage.getItem('@staynest_owner_custom_profile');
        const parsed = savedData ? JSON.parse(savedData) : {};
        await safeStorage.setItem(
          '@staynest_owner_custom_profile',
          JSON.stringify({ ...parsed, bannerUrl: picked })
        );
        await apiClient('/owner/profile-photos', {
          method: 'POST',
          body: JSON.stringify({ bannerUrl: picked }),
        }).catch(() => {});
        showGlassSuccess({
          title: 'Banner Updated',
          message: 'Your profile banner has been updated from your local machine.',
          buttonText: 'Done',
        });
      }
    } catch (err) {
      console.log('Error uploading banner:', err);
    }
  };

  // Confirm Auto-Pay Mandate (Direct to payment app, no WhatsApp message)
  const handleConfirmAutoPay = async () => {
    setSubscribing(true);
    try {
      const planName = selectedPlanPeriod === 'MONTHLY' ? 'Monthly Plan (₹149/mo)' : 'Annual Plan (₹1,099/yr)';
      setIsSubscriptionActive(true);
      setIsSubscriptionModalOpen(false);

      // Deep link to direct internal payment application if available
      const upiId = 'staynest.subscription@okaxis';
      const payeeName = encodeURIComponent('StayNests Technologies');
      const note = encodeURIComponent(`StayNests AutoPay ${planName}`);
      let targetUrl = `upi://pay?pa=${upiId}&pn=${payeeName}&am=0&cu=INR&tn=${note}`;

      if (autoPayMethod === 'PHONEPE') {
        targetUrl = `phonepe://pay?pa=${upiId}&pn=${payeeName}&am=0&cu=INR&tn=${note}`;
      } else if (autoPayMethod === 'GPAY') {
        targetUrl = `gpay://upi/pay?pa=${upiId}&pn=${payeeName}&am=0&cu=INR&tn=${note}`;
      } else if (autoPayMethod === 'PAYTM') {
        targetUrl = `paytmmp://pay?pa=${upiId}&pn=${payeeName}&am=0&cu=INR&tn=${note}`;
      }

      try {
        const canOpen = await Linking.canOpenURL(targetUrl);
        if (canOpen) {
          await Linking.openURL(targetUrl);
        } else {
          const genericUpi = `upi://pay?pa=${upiId}&pn=${payeeName}&am=0&cu=INR&tn=${note}`;
          const canUpi = await Linking.canOpenURL(genericUpi);
          if (canUpi) {
            await Linking.openURL(genericUpi);
          } else if (Platform.OS === 'web' && typeof window !== 'undefined') {
            window.location.href = genericUpi;
          }
        }
      } catch (e) {
        console.log('Payment app open error:', e);
      }

      const appLabel = autoPayMethod === 'PHONEPE' ? 'PhonePe' : autoPayMethod === 'GPAY' ? 'Google Pay' : autoPayMethod === 'PAYTM' ? 'Paytm' : 'Payment Gateway';
      Alert.alert(
        'Redirecting to ' + appLabel + ' 💳',
        `Opening ${appLabel} to authorize ₹0 Auto-Pay for ${planName}!\n\nYour StayNests Unlimited Plan will activate instantly upon authorization.`
      );
    } finally {
      setSubscribing(false);
    }
  };

  // Logout confirmation
  const handleLogout = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm('Are you sure you want to log out from StayNests?')) {
        logout();
      }
    } else {
      Alert.alert('Confirm Logout', 'Are you sure you want to log out from StayNests?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', style: 'destructive', onPress: logout },
      ]);
    }
  };

  const activeProperty = properties.find((p) => p.id === selectedPropertyId) || properties[0];
  const propLocation =
    activeProperty?.cityName || activeProperty?.addressLine || location;
  const propPhotoUrl = activeProperty?.primaryPhotoUrl || defaultPgPhoto;

  return (
    <View style={styles.container}>
      <ScrollView
        ref={mainScrollRef}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handlePullRefresh}
            colors={['#ea580c']}
            tintColor="#ea580c"
          />
        }
      >
        {/* ─── 1. TOP APP BAR ─── */}
        <View style={styles.topBar}>
          <Image
            source={require('../../assets/logo.png')}
            style={styles.logoImage}
            resizeMode="contain"
          />

          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => {
              setEditName(fullName);
              setEditEmail(email);
              setEditPhone(phone);
              setEditLocation(location);
              setEditAvatarUrl(avatarUrl);
              setEditBannerUrl(bannerUrl);
              setIsEditModalOpen(true);
            }}
            activeOpacity={0.7}
          >
            <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
              <Circle cx="12" cy="8" r="4" stroke="#374151" strokeWidth="1.8" />
              <Path
                d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6"
                stroke="#374151"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </Svg>
          </TouchableOpacity>
        </View>

        {/* ─── 2. HERO PROFILE CARD (MATCHING FIRST PHOTO) ─── */}
        <View style={styles.profileHeroCard}>
          {/* Background Banner (Empty State vs Uploaded Banner) */}
          <View style={styles.bannerWrapper}>
            {bannerUrl ? (
              <>
                <Image
                  source={{ uri: bannerUrl }}
                  style={styles.bannerImage}
                  resizeMode="cover"
                />
                <TouchableOpacity
                  style={styles.editBannerPill}
                  onPress={handleUploadBannerFromDevice}
                  activeOpacity={0.85}
                >
                  <Text style={styles.editBannerPillText}>🖼️ Change Banner</Text>
                </TouchableOpacity>
              </>
            ) : (
              <TouchableOpacity
                style={{
                  width: '100%',
                  height: 140,
                  backgroundColor: '#f5efe6',
                  justifyContent: 'center',
                  alignItems: 'center',
                  gap: 6,
                }}
                onPress={handleUploadBannerFromDevice}
                activeOpacity={0.85}
              >
                <Text style={{ fontSize: 22 }}>📷</Text>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#78716c' }}>
                  + Add Cover Banner
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Profile Foreground Row */}
          <View style={styles.profileContentRow}>
            <TouchableOpacity
              style={styles.avatarWrapper}
              onPress={handleUploadAvatarFromDevice}
              activeOpacity={0.85}
            >
              {avatarUrl ? (
                <Image
                  source={{ uri: avatarUrl }}
                  style={styles.avatarImage}
                />
              ) : (
                <View
                  style={{
                    width: 84,
                    height: 84,
                    borderRadius: 42,
                    backgroundColor: '#e7ddd0',
                    borderWidth: 3,
                    borderColor: '#ffffff',
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <Svg width={36} height={36} viewBox="0 0 24 24" fill="none">
                    <Circle cx="12" cy="8.5" r="4" stroke="#78716c" strokeWidth="1.8" />
                    <Path
                      d="M4.5 19.5c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6"
                      stroke="#78716c"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </Svg>
                  <View
                    style={{
                      position: 'absolute',
                      top: -2,
                      right: -2,
                      width: 24,
                      height: 24,
                      borderRadius: 12,
                      backgroundColor: '#ea580c',
                      borderWidth: 2,
                      borderColor: '#ffffff',
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '900', lineHeight: 15 }}>+</Text>
                  </View>
                </View>
              )}
            </TouchableOpacity>

            <View style={styles.profileDetailsCol}>
              {/* Name + Edit Profile Pill */}
              <View style={styles.nameAndEditRow}>
                <Text style={styles.profileName} numberOfLines={2}>
                  {fullName}
                </Text>
                <TouchableOpacity
                  style={styles.editProfileBtn}
                  onPress={() => {
                    setEditName(fullName);
                    setEditEmail(email);
                    setEditPhone(phone);
                    setEditLocation(location);
                    setEditAvatarUrl(avatarUrl);
                    setEditBannerUrl(bannerUrl);
                    setIsEditModalOpen(true);
                  }}
                  activeOpacity={0.85}
                >
                  <Text style={styles.editProfileBtnText}>✏️ Edit Profile</Text>
                </TouchableOpacity>
              </View>

              {/* Contact Info */}
              <View style={styles.contactStack}>
                <Text style={styles.profileContactText}>📞 +91 {phone}</Text>
                <View style={styles.emailRow}>
                  <Text style={[styles.profileContactText, { flex: 1 }]} numberOfLines={1} ellipsizeMode="tail">
                    ✉️ {email}
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
                        navigator.clipboard.writeText(email).catch(() => {});
                      }
                      Alert.alert('Copied', `${email} copied to clipboard.`);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={{ fontSize: 12, color: '#6b7280', marginLeft: 6 }}>📋</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.profileContactText}>📍 {location}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* ─── 3. MY PROPERTIES CARD (MATCHING FIRST PHOTO) ─── */}
        <View style={styles.sectionCard}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <Text style={[styles.sectionCardTitle, { marginBottom: 0 }]}>
              My Properties ({properties.length || 1})
            </Text>
            <TouchableOpacity
              style={{
                backgroundColor: '#fff7ed',
                borderWidth: 1,
                borderColor: '#fdba74',
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 99,
              }}
              onPress={() => onNavigateTab && onNavigateTab('properties')}
              activeOpacity={0.8}
            >
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#ea580c' }}>
                Properties Page →
              </Text>
            </TouchableOpacity>
          </View>

          {(properties.length > 0 ? properties : activeProperty ? [activeProperty] : []).map((prop, idx) => {
            const isPropActive = activeProperty ? prop.id === activeProperty.id : idx === 0;
            const isRental = prop.propertyType === 'RENTAL_BUILDING';
            const propFl = getInitialFloorsForProperty(prop.id);
            const roomsCount = propFl.reduce((s, f) => s + f.rooms.length, 0);
            const bedsCount = propFl.reduce(
              (s, f) => s + f.rooms.reduce((rs, r) => rs + r.beds.length, 0),
              0
            );
            const pLoc = prop.cityName || prop.addressLine || location;
            const propGallery = propertyGalleries[prop.id] || [];
            const pPhoto = propGallery.find((g) => g.primary)?.photoUrl || propGallery[0]?.photoUrl || prop.primaryPhotoUrl || defaultPgPhoto;

            return (
              <View
                key={prop.id}
                style={{
                  marginTop: idx > 0 ? 14 : 0,
                  paddingTop: idx > 0 ? 14 : 0,
                  borderTopWidth: idx > 0 ? 1 : 0,
                  borderTopColor: '#f1f5f9',
                }}
              >
                <TouchableOpacity
                  style={styles.propertyPreviewRow}
                  onPress={() => onActivePropertyChange?.(prop)}
                  activeOpacity={0.8}
                >
                  {pPhoto ? (
                    <Image
                      source={{ uri: pPhoto }}
                      style={styles.propertyThumb}
                      resizeMode="cover"
                    />
                  ) : (
                    <View
                      style={[
                        styles.propertyThumb,
                        {
                          backgroundColor: '#fff7ed',
                          borderWidth: 1,
                          borderColor: '#fed7aa',
                          borderRadius: 14,
                          alignItems: 'center',
                          justifyContent: 'center',
                        },
                      ]}
                    >
                      <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                        <Path d="M4 21V6.5C4 5.4 4.9 4.5 6 4.5H13C14.1 4.5 15 5.4 15 6.5V21" stroke="#ea580c" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                        <Path d="M15 10.5H18.5C19.6 10.5 20.5 11.4 20.5 12.5V21" stroke="#f97316" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                        <Path d="M2.5 21H21.5" stroke="#ea580c" strokeWidth={2} strokeLinecap="round" />
                        <Path d="M8 9H11M8 13H11M9.5 17V21" stroke="#ea580c" strokeWidth={1.8} strokeLinecap="round" />
                      </Svg>
                    </View>
                  )}
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.propertyTitleRow}>
                      <Text style={[styles.pgCardName, { flex: 1, flexShrink: 1 }]} numberOfLines={1}>
                        {prop.name}
                      </Text>
                      {isPropActive ? (
                        <View style={[styles.activeGreenBadge, { flexShrink: 0 }]}>
                          <Text style={styles.activeGreenBadgeText}>Active</Text>
                        </View>
                      ) : (
                        <View style={[styles.activeGreenBadge, { flexShrink: 0, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fed7aa' }]}>
                          <Text style={[styles.activeGreenBadgeText, { color: '#ea580c' }]}>Select</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.pgCardLocation} numberOfLines={1}>
                      📍 {pLoc}
                    </Text>
                    <TouchableOpacity
                      onPress={() => void handleUploadBuildingPhoto(prop)}
                      disabled={uploadingGalleryPropId === prop.id}
                      activeOpacity={0.8}
                      style={{
                        marginTop: 6,
                        alignSelf: 'flex-start',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 5,
                        backgroundColor: '#fff7ed',
                        borderWidth: 1,
                        borderColor: '#fdba74',
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 99,
                        opacity: uploadingGalleryPropId === prop.id ? 0.65 : 1,
                      }}
                    >
                      <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                        <Rect x={3} y={6} width={18} height={13} rx={3} stroke="#ea580c" strokeWidth={2} />
                        <Circle cx={12} cy={12.5} r={3} stroke="#ea580c" strokeWidth={2} />
                      </Svg>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#ea580c' }}>
                        {uploadingGalleryPropId === prop.id
                          ? 'Uploading Photos...'
                          : propGallery.length > 0
                            ? `+ Add More Photos (${propGallery.length})`
                            : '+ Add Multiple Photos'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>

                {propGallery.length > 0 && (
                  <View style={{ marginTop: 10 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748b', marginBottom: 6 }}>
                      PG Search Gallery ({propGallery.length} {propGallery.length === 1 ? 'photo' : 'photos'}) • Tap to set cover
                    </Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 2 }}>
                        {propGallery.map((gPhoto, gIdx) => (
                          <View
                            key={`${prop.id}-gal-${gPhoto.id || gIdx}`}
                            style={{
                              position: 'relative',
                              width: 72,
                              height: 58,
                              borderRadius: 12,
                              overflow: 'hidden',
                              borderWidth: gPhoto.primary ? 2 : 1,
                              borderColor: gPhoto.primary ? '#ea580c' : '#e2e8f0',
                            }}
                          >
                            <TouchableOpacity
                              onPress={() => void handleSetPropertyCoverPhoto(prop, gIdx)}
                              activeOpacity={0.85}
                              style={{ width: '100%', height: '100%' }}
                            >
                              <Image source={{ uri: gPhoto.photoUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
                              {gPhoto.primary && (
                                <View style={{ position: 'absolute', bottom: 3, left: 3, backgroundColor: '#ea580c', paddingHorizontal: 5, paddingVertical: 1, borderRadius: 5 }}>
                                  <Text style={{ fontSize: 8.5, fontWeight: '800', color: '#ffffff' }}>COVER</Text>
                                </View>
                              )}
                            </TouchableOpacity>
                            <TouchableOpacity
                              onPress={() => void handleDeletePropertyGalleryPhoto(prop, gIdx)}
                              style={{
                                position: 'absolute',
                                top: 3,
                                right: 3,
                                width: 18,
                                height: 18,
                                borderRadius: 9,
                                backgroundColor: 'rgba(15,23,42,0.78)',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Text style={{ color: '#ffffff', fontSize: 9, fontWeight: '900' }}>✕</Text>
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                    </ScrollView>
                  </View>
                )}

                <View style={styles.propertyStatsSummary}>
                  <Text style={styles.propertyStatsBold}>
                    {isRental
                      ? `${propFl.length} Floors • ${roomsCount} Flats`
                      : `${propFl.length} Floors • ${roomsCount} Rooms • ${bedsCount} Beds`}
                  </Text>
                  <Text style={styles.propertyStatsSub}>
                    {isRental ? '(Rental Building / Flats)' : '(PG / Hostel Sharing)'}
                  </Text>
                </View>

                {isPropActive && (
                  <View style={styles.amenityGridRow}>
                    {[
                      { icon: '🏢', label: 'Floors' },
                      { icon: '🚪', label: isRental ? 'Flats' : 'Rooms' },
                      { icon: isRental ? '🏠' : '🛏️', label: isRental ? 'Units' : 'Beds' },
                      { icon: '📶', label: 'Wi-Fi' },
                      { icon: '❄️', label: 'AC' },
                      { icon: '🍽️', label: isRental ? 'Maint.' : 'Food' },
                    ].map((item) => (
                      <View key={item.label} style={styles.amenityTile}>
                        <Text style={{ fontSize: 16 }}>{item.icon}</Text>
                        <Text style={styles.amenityTileLabel}>{item.label}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <TouchableOpacity
                  style={[
                    styles.managePropertyBtn,
                    !isPropActive && { backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fdba74' },
                  ]}
                  onPress={() => {
                    onActivePropertyChange?.(prop);
                    onNavigateTab && onNavigateTab('properties');
                  }}
                  activeOpacity={0.85}
                >
                  <Text
                    style={[
                      styles.managePropertyBtnText,
                      !isPropActive && { color: '#ea580c' },
                    ]}
                  >
                    Manage Property →
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>

        {/* ─── 3B. SIMPLIFIED UPI PAYMENT ID CARD (DISPLAY MODE VS EDIT MODE) ─── */}
        <View style={styles.sectionCard}>
          {upiId.trim().length > 0 && upiVerified && !isEditingUpi ? (
            /* State A: Display Mode (Save button & input hidden) */
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748b', marginBottom: 3 }}>
                  UPI Payment ID
                </Text>
                <Text style={{ fontSize: 15, fontWeight: '800', color: '#0f172a' }} numberOfLines={1}>
                  {upiId}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View
                  style={{
                    backgroundColor: '#dcfce7',
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 99,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#15803d' }}>
                    ✓ Verified
                  </Text>
                </View>

                <TouchableOpacity
                  style={{
                    backgroundColor: '#faf8f6',
                    borderWidth: 1,
                    borderColor: '#e2e8f0',
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 8,
                  }}
                  onPress={() => setIsEditingUpi(true)}
                  activeOpacity={0.8}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>✏️ Edit</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            /* State B: Edit / Empty Mode */
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={[styles.sectionCardTitle, { marginBottom: 0 }]}>
                  💳 UPI Payment ID
                </Text>
                {upiVerified && upiId.trim() ? (
                  <TouchableOpacity onPress={() => { setIsEditingUpi(false); setUpiError(''); }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#64748b' }}>Cancel</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 12 }}>
                Auto-included with a quick PhonePe / GPay / Paytm pay link in tenant WhatsApp rent reminders.
              </Text>

              <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>
                OWNER UPI ID *
              </Text>
              <TextInput
                style={{
                  backgroundColor: upiError ? '#fef2f2' : '#faf8f6',
                  borderWidth: 1,
                  borderColor: upiError ? '#dc2626' : '#e2e8f0',
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 10,
                  fontSize: 14,
                  letterSpacing: 0,
                  color: '#0f172a',
                  marginBottom: upiError ? 4 : 12,
                }}
                value={upiId}
                onChangeText={(val) => {
                  setUpiId(val);
                  if (upiError) setUpiError('');
                }}
                placeholder="Enter UPI ID (e.g., name@okaxis)"
                placeholderTextColor="#94a3b8"
                autoCapitalize="none"
              />
              {upiError ? (
                <Text style={{ color: '#dc2626', fontSize: 11, fontWeight: '700', marginBottom: 12 }}>
                  ⚠️ {upiError}
                </Text>
              ) : null}

              <TouchableOpacity
                style={[styles.managePropertyBtn, savingPayout && { opacity: 0.6 }]}
                disabled={savingPayout}
                onPress={async () => {
                  const trimmedUpi = upiId.trim();
                  if (!trimmedUpi || !validateUpiId(trimmedUpi)) {
                    setUpiError('Enter a valid UPI ID (e.g., name@okaxis or owner@ybl)');
                    return;
                  }
                  setUpiError('');
                  setSavingPayout(true);
                  try {
                    await persistOwnerPayoutProfile({
                      upiId: trimmedUpi,
                      upiVerified: true,
                      accountHolderName: fullName,
                      bankName: '',
                      accountNumber: '',
                      ifscCode: '',
                    });
                    apiClient('/users/profile', {
                      method: 'PATCH',
                      body: JSON.stringify({ upiId: trimmedUpi }),
                    }).catch(() => {});
                    setUpiId(trimmedUpi);
                    setUpiVerified(true);
                    setIsEditingUpi(false);
                    showGlassSuccess({
                      title: 'UPI ID Saved',
                      message: `${trimmedUpi} will now be used in 0%-fee Rent Pay Links & WhatsApp reminders.`,
                      buttonText: 'Done',
                    });
                  } catch (err: any) {
                    Alert.alert('Save Error', err?.message || 'Could not sync UPI ID to server right now.');
                  } finally {
                    setSavingPayout(false);
                  }
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.managePropertyBtnText}>
                  {savingPayout ? 'Saving...' : 'Save UPI ID'}
                </Text>
              </TouchableOpacity>
            </>
          )}

          {/* Payment & Mandate Tracking History */}
          {subTransactions.length > 0 && (
            <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 12 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#475569', marginBottom: 8 }}>
                PAYMENT & AUTOPAY TRACKING
              </Text>
              {subTransactions.slice(0, 5).map((tx) => {
                const isOk = tx.status === 'SUCCESS';
                return (
                  <View
                    key={tx.id}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingVertical: 6,
                      borderBottomWidth: 1,
                      borderBottomColor: '#f1f5f9',
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a' }}>
                        {tx.planName} • ₹{Math.round((tx.amountPaise || 0) / 100)}
                      </Text>
                      <Text style={{ fontSize: 11, color: '#64748b' }}>
                        {tx.paymentMethod} • {tx.billingMonth ? `${tx.billingMonth} • ` : ''}{formatDisplayDate(tx.createdAt)}
                      </Text>
                      {tx.razorpayOrderId || tx.gatewayTxnId ? (
                        <Text style={{ fontSize: 10, color: '#94a3b8' }} numberOfLines={1}>
                          Order/Txn: {tx.razorpayOrderId || tx.gatewayTxnId}
                        </Text>
                      ) : null}
                      {tx.failureReason ? (
                        <Text style={{ fontSize: 10.5, color: '#dc2626' }} numberOfLines={1}>
                          {tx.failureReason}
                        </Text>
                      ) : null}
                    </View>
                    <View
                      style={{
                        backgroundColor: isOk ? '#dcfce7' : '#fef2f2',
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 99,
                      }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: '800', color: isOk ? '#15803d' : '#dc2626' }}>
                        {tx.status}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* ─── 3C. SUBSCRIPTION & AUTOPAY TRACKING CARD ─── */}
        <View style={styles.sectionCard}>
          {subState && (subState.lastPaymentStatus === 'FAILED' || subState.autopayStatus === 'FAILED' || (subState.lastPaymentStatus === 'CANCELLED' && !subState.paymentActivated)) ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={[styles.sectionCardTitle, { marginBottom: 0 }]}>
                  StayNests Plan
                </Text>
                <View style={{ backgroundColor: '#fef2f2', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99, borderWidth: 1, borderColor: '#fecaca' }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#dc2626' }}>
                    PLAN NOT ACTIVATED
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 12.5, color: '#dc2626', fontWeight: '600', marginBottom: 6 }}>
                {subState.lastPaymentError || 'Your last Razorpay payment failed or was cancelled. Plan was not activated.'}
              </Text>
              {subState.paymentMethod ? (
                <Text style={{ fontSize: 11.5, color: '#64748b', marginBottom: 10 }}>
                  Attempted Method: {subState.paymentMethod} • Status: {subState.lastPaymentStatus}
                </Text>
              ) : null}
              <TouchableOpacity
                style={styles.managePropertyBtn}
                onPress={() => setShowProPaywall(true)}
                activeOpacity={0.85}
              >
                <Text style={styles.managePropertyBtnText}>Retry Payment / Choose Plan →</Text>
              </TouchableOpacity>
            </>
          ) : subState && isProActive(subState) ? (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={[styles.sectionCardTitle, { marginBottom: 0 }]}>
                  {subState.planCode === 'PRO_399' ? 'Pro Plus Plan' : 'Pro Plan'} •{' '}
                  {subState.autopayStatus === 'CANCELLED'
                    ? 'AutoPay Cancelled'
                    : subState.autopayStatus === 'ACTIVE'
                    ? 'AutoPay Active'
                    : 'Free Trial'}
                </Text>
                <View style={{ backgroundColor: subState.autopayStatus === 'CANCELLED' ? '#fef3c7' : '#dcfce7', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: subState.autopayStatus === 'CANCELLED' ? '#92400e' : '#15803d' }}>
                    {subState.autopayStatus === 'CANCELLED' ? 'CANCELLED' : subState.plan === 'PRO_TRIAL' ? 'PRO TRIAL' : 'PRO ACTIVE'}
                  </Text>
                </View>
              </View>

              {/* Complete Plan & Next AutoPay Tracking Box */}
              <View style={{ backgroundColor: '#f8fafc', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 12, gap: 5 }}>
                <Text style={{ fontSize: 12.5, color: '#0f172a', fontWeight: '800' }}>
                  Plan: {subState.planName || (subState.planCode === 'PRO_399' ? 'StayNests Pro Plus' : 'StayNests Pro')} — ₹
                  {subState.amountRupees || (subState.planCode === 'PRO_399' ? 399 : 149)}/mo
                </Text>
                {subState.startDate ? (
                  <Text style={{ fontSize: 12, color: '#475569' }}>
                    Activated On: {formatDisplayDate(subState.startDate)}
                  </Text>
                ) : null}
                {subState.plan === 'PRO_TRIAL' && subState.trialEndDate ? (
                  <>
                    <Text style={{ fontSize: 12, color: '#0369a1', fontWeight: '700' }}>
                      Free Trial Ends On: {formatDisplayDate(subState.trialEndDate)}
                    </Text>
                    <Text style={{ fontSize: 12, color: '#0f172a', fontWeight: '700' }}>
                      Actual Plan Starts From: {formatDisplayDate(subState.planBillingStartDate || subState.trialEndDate)}
                    </Text>
                  </>
                ) : null}
                {subState.paymentMethod ? (
                  <Text style={{ fontSize: 12, color: '#475569' }}>
                    Payment Method: {subState.paymentMethod}
                  </Text>
                ) : null}
                <Text style={{ fontSize: 12, color: '#475569' }}>
                  {subState.autopayStatus === 'CANCELLED'
                    ? `No future auto-debit • Access active until ${formatDisplayDate(subState.nextBillingDate)}`
                    : subState.autopayStatus === 'ACTIVE'
                    ? `Next AutoPay Debit: ₹${subState.amountRupees || (subState.planCode === 'PRO_399' ? 399 : 149)} on ${formatDisplayDate(subState.nextBillingDate)}`
                    : `30-day free trial active until ${formatDisplayDate(subState.nextBillingDate)}`}
                </Text>
                {subState.subscriptionId ? (
                  <Text style={{ fontSize: 11, color: '#94a3b8' }}>
                    Mandate ID: {subState.subscriptionId}
                  </Text>
                ) : null}
              </View>

              {subState.autopayStatus === 'ACTIVE' ? (
                <View style={{ gap: 8 }}>
                  {subState.planCode !== 'PRO_399' && (
                    <TouchableOpacity
                      style={styles.managePropertyBtn}
                      onPress={() => setShowProPaywall(true)}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.managePropertyBtnText}>Upgrade Plan (Pro Plus ₹399/mo) →</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    style={{
                      backgroundColor: '#fef2f2',
                      borderWidth: 1,
                      borderColor: '#fecaca',
                      borderRadius: 10,
                      paddingVertical: 10,
                      alignItems: 'center',
                    }}
                    onPress={() => {
                      const priceLabel = subState.planCode === 'PRO_399' ? '₹399/mo' : '₹149/mo';
                      const doCancel = async () => {
                        const updated = await cancelProAutoPay();
                        setSubState(updated);
                        fetchSubscriptionTransactions().then(setSubTransactions).catch(() => {});
                        Alert.alert('AutoPay Cancelled', `You won't be charged ${priceLabel}. Pro stays active until ${formatDisplayDate(updated.nextBillingDate)}.`);
                      };
                      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
                        if (window.confirm(`Cancel ${priceLabel} UPI AutoPay?`)) doCancel();
                      } else {
                        Alert.alert('Cancel AutoPay', `Stop recurring ${priceLabel} auto-debit? Your Pro access continues until the end of the current period.`, [
                          { text: 'Keep Pro', style: 'cancel' },
                          { text: 'Cancel AutoPay', style: 'destructive', onPress: doCancel },
                        ]);
                      }
                    }}
                    activeOpacity={0.8}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#dc2626' }}>Cancel AutoPay</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.managePropertyBtn}
                  onPress={() => setShowProPaywall(true)}
                  activeOpacity={0.85}
                >
                  <Text style={styles.managePropertyBtnText}>
                    {subState.autopayStatus === 'CANCELLED' ? 'Setup New AutoPay / Upgrade Plan →' : 'Upgrade Plan →'}
                  </Text>
                </TouchableOpacity>
              )}
            </>
          ) : (
            <>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={[styles.sectionCardTitle, { marginBottom: 0 }]}>
                  StayNests Plan
                </Text>
                <View style={{ backgroundColor: subState?.trialExpired ? '#fef2f2' : '#f1f5f9', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: subState?.trialExpired ? '#dc2626' : '#475569' }}>
                    {subState?.trialExpired ? 'TRIAL ENDED' : 'FREE PLAN'}
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 12, color: '#64748b', marginBottom: 10, lineHeight: 17 }}>
                {subState?.trialExpired
                  ? 'Your 30-day free trial has ended. Renew with Pro (₹149/mo: up to 2 properties, 50 WhatsApp reminders/mo, Unlimited 1-Tap Calls) or Pro Plus (₹399/mo: Unlimited properties & WhatsApp).'
                  : 'Pro (₹149/mo): up to 2 properties, 50 WhatsApp reminders/mo & Unlimited 1-Tap Calls • Pro Plus (₹399/mo): Unlimited properties & WhatsApp. First 30 days free.'}
              </Text>
              <Text style={{ fontSize: 11, color: '#94a3b8', marginBottom: 12 }}>
                By subscribing, you agree to StayNests{' '}
                <Text style={{ color: '#ea580c', fontWeight: '700', textDecorationLine: 'underline' }} onPress={() => setPolicyModalType('TERMS')}>
                  Terms
                </Text>
                ,{' '}
                <Text style={{ color: '#ea580c', fontWeight: '700', textDecorationLine: 'underline' }} onPress={() => setPolicyModalType('PRIVACY')}>
                  Privacy
                </Text>
                {' '}and{' '}
                <Text style={{ color: '#ea580c', fontWeight: '700', textDecorationLine: 'underline' }} onPress={() => setPolicyModalType('REFUND')}>
                  Refund Conditions
                </Text>
                .
              </Text>
              <TouchableOpacity
                style={styles.managePropertyBtn}
                onPress={() => setShowProPaywall(true)}
                activeOpacity={0.85}
              >
                <Text style={styles.managePropertyBtnText}>
                  {subState?.trialExpired ? 'Renew StayNests Plan →' : 'Start 1-Month Free Trial (₹0 Today)'}
                </Text>
              </TouchableOpacity>
            </>
          )}

          {/* Payment & Mandate Tracking History */}
          {subTransactions.length > 0 && (
            <View style={{ marginTop: 14, borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 12 }}>
              <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#475569', marginBottom: 8 }}>
                PAYMENT & AUTOPAY TRACKING
              </Text>
              {subTransactions.slice(0, 5).map((tx) => {
                const isOk = tx.status === 'SUCCESS';
                return (
                  <View
                    key={tx.id}
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingVertical: 6,
                      borderBottomWidth: 1,
                      borderBottomColor: '#f1f5f9',
                    }}
                  >
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#0f172a' }}>
                        {tx.planName} • ₹{Math.round((tx.amountPaise || 0) / 100)}
                      </Text>
                      <Text style={{ fontSize: 11, color: '#64748b' }}>
                        {tx.paymentMethod} • {tx.billingMonth ? `${tx.billingMonth} • ` : ''}{formatDisplayDate(tx.createdAt)}
                      </Text>
                      {tx.razorpayOrderId || tx.gatewayTxnId ? (
                        <Text style={{ fontSize: 10, color: '#94a3b8' }} numberOfLines={1}>
                          Order/Txn: {tx.razorpayOrderId || tx.gatewayTxnId}
                        </Text>
                      ) : null}
                      {tx.failureReason ? (
                        <Text style={{ fontSize: 10.5, color: '#dc2626' }} numberOfLines={1}>
                          {tx.failureReason}
                        </Text>
                      ) : null}
                    </View>
                    <View
                      style={{
                        backgroundColor: isOk ? '#dcfce7' : '#fef2f2',
                        paddingHorizontal: 8,
                        paddingVertical: 3,
                        borderRadius: 99,
                      }}
                    >
                      <Text style={{ fontSize: 10, fontWeight: '800', color: isOk ? '#15803d' : '#dc2626' }}>
                        {tx.status}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* ─── 4. SETTINGS & ACCOUNT ACTIONS CARD (MATCHING FIRST PHOTO) ─── */}
        {/* ─── APP LANGUAGE SECTION ─── */}
        <Text style={[styles.sectionCardTitle, { marginHorizontal: 16, marginTop: 12, marginBottom: 8 }]}>
          {t('profile.languageSection')}
        </Text>
        <View style={styles.settingsCard}>
          <TouchableOpacity
            style={[styles.settingsRow, { borderBottomWidth: 0 }]}
            onPress={() => setIsLanguageModalOpen(true)}
            activeOpacity={0.7}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.settingsRowText}>{t('profile.language')}</Text>
              <Text style={{ fontSize: 12, color: '#ea580c', fontWeight: '700', marginTop: 2 }}>
                {languageOptions.find((l) => l.code === language)?.nativeName || 'English'}
              </Text>
            </View>
            <Text style={styles.settingsChevron}>›</Text>
          </TouchableOpacity>
        </View>

        {/* ─── GROUP 2: SUPPORT & BUSINESS DETAILS ─── */}
        <Text style={[styles.sectionCardTitle, { marginHorizontal: 16, marginTop: 14, marginBottom: 8 }]}>
          Contact Us &amp; Business Info
        </Text>
        <View style={styles.settingsCard}>
          <TouchableOpacity
            style={styles.settingsRow}
            onPress={() => setIsKycModalOpen(true)}
            activeOpacity={0.7}
          >
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#FFF4ED', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Rect x={2} y={5} width={20} height={14} rx={2.5} stroke="#FF6B00" strokeWidth={2} />
                <Circle cx={8.5} cy={11.5} r={2} stroke="#FF6B00" strokeWidth={1.8} />
                <Path d="M13 10h5M13 14h4" stroke="#FF6B00" strokeWidth={1.8} strokeLinecap="round" />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingsRowText}>Owner KYC &amp; Aadhaar Verification</Text>
              <Text style={{ fontSize: 12, color: kycStatus === 'VERIFIED' ? '#059669' : kycStatus === 'REJECTED' ? '#dc2626' : '#d97706', marginTop: 2, fontWeight: '700' }}>
                Status: {kycStatus === 'VERIFIED' ? 'APPROVED' : kycStatus}{kycAadhaarMasked ? ` • ${kycAadhaarMasked}` : ' • Tap to upload Aadhaar'}
              </Text>
            </View>
            <Text style={styles.settingsChevron}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.settingsRow}
            onPress={() => setPolicyModalType('ABOUT')}
            activeOpacity={0.7}
          >
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 10h2a2 2 0 0 1 2 2v9M2 21h20" stroke="#2563EB" strokeWidth={2} strokeLinecap="round" />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingsRowText}>About StayNests</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Business details, services &amp; grievance contact</Text>
            </View>
            <Text style={styles.settingsChevron}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.settingsRow}
            onPress={() => setShowContactSupportModal(true)}
            activeOpacity={0.7}
          >
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#ECFDF5', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
                <Path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92Z" stroke="#16A34A" strokeWidth={2} />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingsRowText}>Contact Support</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Call or WhatsApp StayNests Business Support</Text>
            </View>
            <Text style={styles.settingsChevron}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.settingsRow, { borderBottomWidth: 0 }]}
            onPress={() => Linking.openURL('mailto:support@staynests.com').catch(() => {})}
            activeOpacity={0.7}
          >
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#F3E8FF', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Rect x={2} y={4} width={20} height={16} rx={3} stroke="#7C3AED" strokeWidth={2} />
                <Path d="m22 7-10 6L2 7" stroke="#7C3AED" strokeWidth={2} strokeLinecap="round" />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingsRowText}>{t('profile.emailSupport')}</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>support@staynests.com</Text>
            </View>
            <Text style={styles.settingsChevron}>›</Text>
          </TouchableOpacity>
        </View>

        {/* ─── GROUP 3: POLICIES & LEGAL (PLAY STORE & RAZORPAY) ─── */}
        <Text style={[styles.sectionCardTitle, { marginHorizontal: 16, marginTop: 14, marginBottom: 8 }]}>
          Policies &amp; Legal
        </Text>
        <View style={styles.settingsCard}>
          <TouchableOpacity
            style={styles.settingsRow}
            onPress={() => setPolicyModalType('PRIVACY')}
            activeOpacity={0.7}
          >
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" stroke="#16A34A" strokeWidth={2} />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingsRowText}>Privacy Policy</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Data collection, KYC security &amp; deletion rights</Text>
            </View>
            <Text style={styles.settingsChevron}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.settingsRow}
            onPress={() => setPolicyModalType('TERMS')}
            activeOpacity={0.7}
          >
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#FFF4ED', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" stroke="#FF6B00" strokeWidth={2} />
                <Path d="M14 2v6h6M8 13h8M8 17h5" stroke="#FF6B00" strokeWidth={2} strokeLinecap="round" />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingsRowText}>Terms &amp; Conditions</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Platform usage rules &amp; owner responsibilities</Text>
            </View>
            <Text style={styles.settingsChevron}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.settingsRow}
            onPress={() => setPolicyModalType('REFUND')}
            activeOpacity={0.7}
          >
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Path d="M3 12a9 9 0 1 0 3-6.7L3 8" stroke="#D97706" strokeWidth={2} strokeLinecap="round" />
                <Path d="M3 3v5h5" stroke="#D97706" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingsRowText}>Refund &amp; Cancellation Policy</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>AutoPay cancellation &amp; booking refund terms</Text>
            </View>
            <Text style={styles.settingsChevron}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.settingsRow, { borderBottomWidth: 0 }]}
            onPress={() => setPolicyModalType('PRICING')}
            activeOpacity={0.7}
          >
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                <Rect x={2} y={5} width={20} height={14} rx={2.5} stroke="#2563EB" strokeWidth={2} />
                <Path d="M2 10h20" stroke="#2563EB" strokeWidth={2} />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.settingsRowText}>Pricing &amp; Billing Transparency</Text>
              <Text style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Free 30-day trial, ₹149/mo Pro &amp; ₹399/mo Pro Plus</Text>
            </View>
            <Text style={styles.settingsChevron}>›</Text>
          </TouchableOpacity>
        </View>

        {/* ─── GROUP 5: ACCOUNT & SECURITY (PLAY STORE ACCOUNT DELETION) ─── */}
        <Text style={[styles.sectionCardTitle, { marginHorizontal: 16, marginTop: 12, marginBottom: 8 }]}>
          Account & Security
        </Text>
        <View style={styles.settingsCard}>
          <TouchableOpacity
            style={[styles.settingsRow, { borderBottomWidth: 0 }]}
            disabled={deletingAccount}
            onPress={() => {
              const performDelete = async () => {
                setDeletingAccount(true);
                try {
                  await apiClient('/users/me', { method: 'DELETE' });
                } catch (err: any) {
                  const msg = String(err?.message || '').toLowerCase();
                  if (!msg.includes('401') && !msg.includes('404') && !msg.includes('not found') && !msg.includes('unauthorized')) {
                    setDeletingAccount(false);
                    Alert.alert('Delete Failed', err?.message || 'Could not delete your account from the server. Please try again.');
                    return;
                  }
                }
                try {
                  await Promise.all([
                    safeStorage.removeItem('@staynest_owner_custom_profile'),
                    safeStorage.removeItem('@staynest_custom_properties'),
                    safeStorage.removeItem('@staynest_custom_tenants'),
                    safeStorage.removeItem('@staynest_active_property_id'),
                  ]);
                  fastDataCache.invalidateAll();
                } catch {}
                setDeletingAccount(false);
                await logout();
              };

              if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
                if (window.confirm('Delete your StayNests account and personal data permanently? This cannot be undone.')) {
                  void performDelete();
                }
              } else {
                Alert.alert(
                  'Delete Account Permanently?',
                  'This will deactivate your StayNests Owner account and remove your personal profile details (name, email, phone). This action cannot be undone.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: deletingAccount ? 'Deleting...' : 'Delete Account', style: 'destructive', onPress: () => { void performDelete(); } },
                  ]
                );
              }
            }}
            activeOpacity={0.7}
          >
            <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#FEE2E2', alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
              <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
                <Path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" stroke="#DC2626" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.settingsRowText, { color: '#dc2626' }]}>
                {deletingAccount ? 'Deleting Account...' : 'Delete Account & Personal Data'}
              </Text>
              <Text style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>
                Permanently remove your profile and deactivate access
              </Text>
            </View>
            <Text style={[styles.settingsChevron, { color: '#dc2626' }]}>›</Text>
          </TouchableOpacity>
        </View>

        {/* ─── SEPARATE HIGHLIGHTED LOGOUT BUTTON (CENTERED BELOW) ─── */}
        <View style={styles.logoutBtnContainer}>
          <TouchableOpacity
            style={styles.logoutHighlightBtn}
            onPress={handleLogout}
            activeOpacity={0.8}
          >
            <Text style={styles.logoutHighlightBtnText}>🚪 {t('profile.logout')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* ─── LANGUAGE SELECTOR MODAL ─── */}
      <Modal
        visible={isLanguageModalOpen}
        transparent
        animationType="slide"
        statusBarTranslucent={false}
        onRequestClose={() => setIsLanguageModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>{t('profile.chooseLanguage')}</Text>
                <Text style={styles.modalSub}>English • తెలుగు • हिन्दी • தமிழ் • ಕನ್ನಡ</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsLanguageModalOpen(false)}
                style={{ padding: 6 }}
              >
                <Text style={{ fontSize: 16, color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <View style={{ gap: 8, marginTop: 12 }}>
              {languageOptions.map((opt) => {
                const isSelected = language === opt.code;
                return (
                  <TouchableOpacity
                    key={opt.code}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingVertical: 12,
                      paddingHorizontal: 14,
                      borderRadius: 12,
                      backgroundColor: isSelected ? '#fff7ed' : '#f8fafc',
                      borderWidth: isSelected ? 1.5 : 1,
                      borderColor: isSelected ? '#ea580c' : '#e2e8f0',
                    }}
                    onPress={async () => {
                      await setLanguage(opt.code);
                      setIsLanguageModalOpen(false);
                    }}
                    activeOpacity={0.75}
                  >
                    <View>
                      <Text style={{ fontSize: 15, fontWeight: '800', color: isSelected ? '#ea580c' : '#0f172a' }}>
                        {opt.nativeName}
                      </Text>
                      <Text style={{ fontSize: 12, color: '#64748b', marginTop: 1 }}>{opt.name}</Text>
                    </View>
                    {isSelected && <Text style={{ fontSize: 16, fontWeight: '900', color: '#ea580c' }}>✓</Text>}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 1: EDIT PROFILE, PHOTO & BACKGROUND BANNER (REQUIREMENT 9) ─── */}
      <Modal
        visible={isEditModalOpen}
        transparent
        animationType="slide"
        statusBarTranslucent={false}
        onRequestClose={() => setIsEditModalOpen(false)}
      >
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior="padding">
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>Edit Owner Profile</Text>
                <Text style={styles.modalSub}>Update your personal details, profile photo & banner</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsEditModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={{ fontSize: 16, color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Profile Photo with Local Machine Upload Button */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 4 }}>
                <Text style={styles.fieldLabel}>PROFILE PHOTO</Text>
                <TouchableOpacity
                  onPress={async () => {
                    const picked = await pickImageFromDevice();
                    if (picked) setEditAvatarUrl(picked);
                  }}
                  style={styles.pickDeviceBtn}
                  activeOpacity={0.8}
                >
                  <Text style={styles.pickDeviceBtnText}>📁 Upload from Device</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.inputField}
                value={editAvatarUrl}
                onChangeText={setEditAvatarUrl}
                placeholder="Image URL or local file path"
                placeholderTextColor="#94a3b8"
              />

              {/* Background Banner with Local Machine Upload Button */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10, marginBottom: 4 }}>
                <Text style={styles.fieldLabel}>BACKGROUND BANNER</Text>
                <TouchableOpacity
                  onPress={async () => {
                    const picked = await pickImageFromDevice();
                    if (picked) setEditBannerUrl(picked);
                  }}
                  style={styles.pickDeviceBtn}
                  activeOpacity={0.8}
                >
                  <Text style={styles.pickDeviceBtnText}>📁 Upload from Device</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.inputField}
                value={editBannerUrl}
                onChangeText={setEditBannerUrl}
                placeholder="Image URL or local file path"
                placeholderTextColor="#94a3b8"
              />

              {/* Full Name */}
              <Text style={styles.fieldLabel}>FULL NAME</Text>
              <TextInput
                style={styles.inputField}
                value={editName}
                onChangeText={setEditName}
                placeholder="Ramesh Kumar"
                placeholderTextColor="#94a3b8"
              />

              {/* Email Address */}
              <Text style={styles.fieldLabel}>EMAIL ADDRESS</Text>
              <TextInput
                style={styles.inputField}
                value={editEmail}
                onChangeText={setEditEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                placeholder="ramesh@example.com"
                placeholderTextColor="#94a3b8"
              />

              {/* Phone Number */}
              <Text style={styles.fieldLabel}>PHONE NUMBER</Text>
              <TextInput
                style={styles.inputField}
                value={editPhone}
                onChangeText={setEditPhone}
                keyboardType="number-pad"
                placeholder="9876543210"
                placeholderTextColor="#94a3b8"
              />

              {/* City / Location */}
              <Text style={styles.fieldLabel}>CITY / LOCATION</Text>
              <TextInput
                style={styles.inputField}
                value={editLocation}
                onChangeText={setEditLocation}
                placeholder="Bengaluru, Karnataka"
                placeholderTextColor="#94a3b8"
              />

              <TouchableOpacity
                style={[styles.saveModalBtn, savingProfile && styles.btnDisabled]}
                onPress={handleSaveProfile}
                disabled={savingProfile}
              >
                {savingProfile ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveModalBtnText}>Save Profile & Photos</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ─── MODAL 2: SUBSCRIPTION & ₹0 AUTO-PAY SETUP (REQUIREMENTS 6, 7, 8) ─── */}
      <Modal
        visible={isSubscriptionModalOpen}
        transparent
        animationType="slide"
        statusBarTranslucent={false}
        onRequestClose={() => setIsSubscriptionModalOpen(false)}
      >
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior="padding">
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>Setup Auto-Pay Subscription</Text>
                <Text style={styles.modalSub}>First 30 days are 100% free • Cancel anytime</Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsSubscriptionModalOpen(false)}
                style={styles.modalCloseBtn}
              >
                <Text style={{ fontSize: 16, color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {/* Billing Cycle Toggle */}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                <TouchableOpacity
                  style={[
                    styles.methodPill,
                    { flex: 1, justifyContent: 'center' },
                    selectedPlanPeriod === 'MONTHLY' && styles.methodPillActive,
                  ]}
                  onPress={() => setSelectedPlanPeriod('MONTHLY')}
                >
                  <Text style={[styles.methodPillText, selectedPlanPeriod === 'MONTHLY' && styles.methodPillTextActive]}>
                    Monthly
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.methodPill,
                    { flex: 1, justifyContent: 'center' },
                    selectedPlanPeriod === 'YEARLY' && styles.methodPillActive,
                  ]}
                  onPress={() => setSelectedPlanPeriod('YEARLY')}
                >
                  <Text style={[styles.methodPillText, selectedPlanPeriod === 'YEARLY' && styles.methodPillTextActive]}>
                    Yearly (10% Off)
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Plan Cards */}
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
                <TouchableOpacity
                  style={[
                    styles.modalPlanCard,
                    selectedPlanTier === 'PRO_149' && styles.modalPlanCardSelected,
                  ]}
                  onPress={() => setSelectedPlanTier('PRO_149')}
                >
                  <View style={styles.modalPlanTopRow}>
                    <Text style={styles.modalPlanTitle}>Pro (≤2 Props)</Text>
                    <Text style={styles.modalPlanTag}>₹149 / MO</Text>
                  </View>
                  <Text style={styles.modalPlanPrice}>
                    {selectedPlanPeriod === 'MONTHLY' ? '₹149' : '₹1,609'} <Text style={{ fontSize: 12, color: '#64748b' }}>{selectedPlanPeriod === 'MONTHLY' ? '/ mo' : '/ yr'}</Text>
                  </Text>
                  <Text style={styles.modalPlanSub}>Up to 2 properties • 10% off yearly</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.modalPlanCard,
                    selectedPlanTier === 'PRO_399' && styles.modalPlanCardSelected,
                  ]}
                  onPress={() => setSelectedPlanTier('PRO_399')}
                >
                  <View style={styles.modalPlanTopRow}>
                    <Text style={styles.modalPlanTitle}>Pro Plus (&gt;2)</Text>
                    <Text style={[styles.modalPlanTag, { backgroundColor: '#dcfce7', color: '#15803d' }]}>₹399 / MO</Text>
                  </View>
                  <Text style={styles.modalPlanPrice}>
                    {selectedPlanPeriod === 'MONTHLY' ? '₹399' : '₹4,309'} <Text style={{ fontSize: 12, color: '#64748b' }}>{selectedPlanPeriod === 'MONTHLY' ? '/ mo' : '/ yr'}</Text>
                  </Text>
                  <Text style={styles.modalPlanSub}>Unlimited properties (&gt;2) • Yearly 10% off</Text>
                </TouchableOpacity>
              </View>

              {/* Mandate Summary */}
              <View style={styles.mandateSummary}>
                <View style={styles.mandateRow}>
                  <Text style={styles.mandateKey}>Selected Plan:</Text>
                  <Text style={styles.mandateVal}>
                    {selectedPlanTier === 'PRO_149' ? 'Pro (Up to 2 Properties)' : 'Pro Plus (Unlimited)'} • {selectedPlanPeriod === 'MONTHLY' ? 'Monthly' : 'Yearly (10% Off)'}
                  </Text>
                </View>
                <View style={styles.mandateRow}>
                  <Text style={styles.mandateKey}>Initial Charge Today:</Text>
                  <Text style={[styles.mandateVal, { color: '#16a34a', fontWeight: '900' }]}>₹0 (FREE TRIAL)</Text>
                </View>
                <View style={styles.mandateRow}>
                  <Text style={styles.mandateKey}>Auto-Pay Recurring:</Text>
                  <Text style={styles.mandateVal}>
                    {selectedPlanTier === 'PRO_149'
                      ? (selectedPlanPeriod === 'MONTHLY' ? '₹149 / month' : '₹1,609 / year')
                      : (selectedPlanPeriod === 'MONTHLY' ? '₹399 / month' : '₹4,309 / year')}
                  </Text>
                </View>
                <View style={styles.mandateRow}>
                  <Text style={styles.mandateKey}>First Deduction Date:</Text>
                  <Text style={styles.mandateVal}>15 Dec 2026</Text>
                </View>
                <View style={styles.mandateRow}>
                  <Text style={styles.mandateKey}>Included Services:</Text>
                  <Text style={styles.mandateVal}>
                    {selectedPlanTier === 'PRO_149'
                      ? '50 WhatsApp/mo + Unlimited Calls + Reports'
                      : 'Unlimited WhatsApp + Calls + Reports'}
                  </Text>
                </View>
              </View>

              {/* Auto-Pay UPI Options with Actual Brand SVG Logos */}
              <Text style={styles.fieldLabel}>SELECT AUTO-PAY PAYMENT METHOD</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
                {[
                  { id: 'GPAY', label: 'Google Pay', logo: <GooglePayLogo size={20} /> },
                  { id: 'PHONEPE', label: 'PhonePe', logo: <PhonePeLogo size={20} /> },
                  { id: 'PAYTM', label: 'Paytm UPI', logo: <PaytmLogo size={20} /> },
                  { id: 'CARD', label: 'Debit / Credit Card', logo: <CardPaymentLogo size={20} /> },
                ].map((m) => (
                  <TouchableOpacity
                    key={m.id}
                    style={[
                      styles.methodPill,
                      autoPayMethod === m.id && styles.methodPillActive,
                    ]}
                    onPress={() => setAutoPayMethod(m.id as any)}
                    activeOpacity={0.8}
                  >
                    <View style={{ marginRight: 2 }}>{m.logo}</View>
                    <Text
                      style={[
                        styles.methodPillText,
                        autoPayMethod === m.id && styles.methodPillTextActive,
                      ]}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[styles.saveModalBtn, subscribing && styles.btnDisabled]}
                onPress={handleConfirmAutoPay}
                disabled={subscribing}
              >
                {subscribing ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveModalBtnText}>
                    Authorize ₹0 Auto-Pay & Activate Unlimited Plan
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <SubscriptionPaywallModal
        visible={showProPaywall}
        reason={subState?.trialExpired && !isSubscriptionActive ? 'TRIAL_EXPIRED' : 'UPGRADE'}
        trialExpired={Boolean(subState?.trialExpired && !isSubscriptionActive)}
        onClose={() => setShowProPaywall(false)}
        onActivated={(nextSub) => {
          setSubState(nextSub);
          setIsSubscriptionActive(isProActive(nextSub));
        }}
      />

      {/* ─── OWNER AADHAAR KYC UPLOAD MODAL ─── */}
      <Modal
        visible={isKycModalOpen}
        transparent
        animationType="slide"
        statusBarTranslucent={false}
        onRequestClose={() => setIsKycModalOpen(false)}
      >
        <KeyboardAvoidingView style={styles.modalBackdrop} behavior="padding">
          <View style={[styles.modalCard, { maxHeight: '88%' }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                <TouchableOpacity
                  onPress={() => setIsKycModalOpen(false)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: '#f1f5f9',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                  activeOpacity={0.75}
                >
                  <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a' }}>←</Text>
                </TouchableOpacity>
                <Text style={styles.modalTitle}>Owner Aadhaar KYC</Text>
              </View>
              <TouchableOpacity onPress={() => setIsKycModalOpen(false)} style={styles.modalCloseBtn}>
                <Text style={{ fontSize: 16, color: '#64748b' }}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 18 }}>
              {(() => {
                const isKycApproved = kycStatus === 'VERIFIED';
                return (
                  <>
                    <View style={{ padding: 10, borderRadius: 10, backgroundColor: isKycApproved ? '#ecfdf5' : kycStatus === 'REJECTED' ? '#fef2f2' : '#fffbeb', marginBottom: 12 }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: isKycApproved ? '#065f46' : kycStatus === 'REJECTED' ? '#991b1b' : '#92400e' }}>
                        Verification Status: {isKycApproved ? 'APPROVED' : kycStatus}
                      </Text>
                      {isKycApproved ? (
                        <Text style={{ fontSize: 11, color: '#047857', marginTop: 4 }}>
                          ✓ Your KYC is approved by StayNests Admin. Details are locked and cannot be edited.
                        </Text>
                      ) : kycStatus === 'PENDING' && kycAadhaarMasked ? (
                        <Text style={{ fontSize: 11, color: '#92400e', marginTop: 4 }}>
                          ⏳ Submitted ({kycAadhaarMasked}). Waiting for Admin Portal approval.
                        </Text>
                      ) : null}
                      {kycRejectionReason ? (
                        <Text style={{ fontSize: 11, color: '#b91c1c', marginTop: 4 }}>Reason: {kycRejectionReason}</Text>
                      ) : null}
                    </View>

                    <Text style={styles.fieldLabel}>BUSINESS / PG GROUP NAME (OPTIONAL)</Text>
                    <TextInput
                      style={[styles.inputField, isKycApproved && { backgroundColor: '#f1f5f9', color: '#64748b' }]}
                      value={kycBusinessName}
                      onChangeText={setKycBusinessName}
                      editable={!isKycApproved}
                      placeholder="e.g. Sri Sai Nest Homes"
                    />

                    <Text style={styles.fieldLabel}>12-DIGIT AADHAAR NUMBER *</Text>
                    <TextInput
                      style={[styles.inputField, isKycApproved && { backgroundColor: '#f1f5f9', color: '#64748b' }]}
                      value={isKycApproved && kycAadhaarMasked ? kycAadhaarMasked : kycAadhaarInput}
                      onChangeText={(v) => setKycAadhaarInput(v.replace(/\D/g, '').slice(0, 12))}
                      keyboardType="numeric"
                      maxLength={12}
                      editable={!isKycApproved}
                      placeholder="Enter 12-digit Aadhaar number"
                    />
                    {!isKycApproved && kycAadhaarInput.length > 0 && (() => {
                      const check = validateVerhoeffAadhaar(kycAadhaarInput);
                      return (
                        <Text
                          style={{
                            fontSize: 11,
                            fontWeight: '700',
                            marginTop: -6,
                            marginBottom: 10,
                            color: check.isValid ? '#059669' : '#dc2626',
                          }}
                        >
                          {check.isValid ? '✓ Valid Aadhaar number (Verhoeff verified)' : `✗ ${check.message}`}
                        </Text>
                      );
                    })()}

                    <Text style={styles.fieldLabel}>AADHAAR FRONT SIDE PHOTO *</Text>
                    <TouchableOpacity
                      disabled={isKycApproved}
                      style={[styles.inputField, { alignItems: 'center', justifyContent: 'center', minHeight: 90, borderStyle: 'dashed', opacity: isKycApproved ? 0.7 : 1 }]}
                      onPress={async () => {
                        const img = await pickImageFromDevice();
                        if (img) setKycFrontImg(img);
                      }}
                    >
                      {kycFrontImg ? (
                        <Image source={{ uri: kycFrontImg }} style={{ width: '100%', height: 110, borderRadius: 8 }} resizeMode="contain" />
                      ) : (
                        <Text style={{ fontSize: 12, color: isKycApproved ? '#64748b' : '#ea580c', fontWeight: '700' }}>
                          {isKycApproved ? '✓ Aadhaar Front Side Verified' : '📷 Tap to Upload Aadhaar Front Side'}
                        </Text>
                      )}
                    </TouchableOpacity>

                    <Text style={styles.fieldLabel}>AADHAAR BACK SIDE PHOTO *</Text>
                    <TouchableOpacity
                      disabled={isKycApproved}
                      style={[styles.inputField, { alignItems: 'center', justifyContent: 'center', minHeight: 90, borderStyle: 'dashed', opacity: isKycApproved ? 0.7 : 1 }]}
                      onPress={async () => {
                        const img = await pickImageFromDevice();
                        if (img) setKycBackImg(img);
                      }}
                    >
                      {kycBackImg ? (
                        <Image source={{ uri: kycBackImg }} style={{ width: '100%', height: 110, borderRadius: 8 }} resizeMode="contain" />
                      ) : (
                        <Text style={{ fontSize: 12, color: isKycApproved ? '#64748b' : '#ea580c', fontWeight: '700' }}>
                          {isKycApproved ? '✓ Aadhaar Back Side Verified' : '📷 Tap to Upload Aadhaar Back Side'}
                        </Text>
                      )}
                    </TouchableOpacity>

                    {!isKycApproved && (
                      <TouchableOpacity
                        style={[styles.saveModalBtn, submittingKyc && styles.btnDisabled]}
                        onPress={handleSubmitOwnerKyc}
                        disabled={submittingKyc}
                      >
                        {submittingKyc ? (
                          <ActivityIndicator color="#fff" />
                        ) : (
                          <Text style={styles.saveModalBtnText}>Submit Aadhaar KYC for Verification</Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </>
                );
              })()}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ─── FULL-PAGE LEGAL & POLICIES SCREEN (PLAY STORE & RAZORPAY COMPLIANT) ─── */}
      <Modal
        visible={!!policyModalType}
        transparent={false}
        animationType="slide"
        statusBarTranslucent={false}
        onRequestClose={() => setPolicyModalType(null)}
      >
        <SafeAreaView
          style={{
            flex: 1,
            backgroundColor: '#FFFFFF',
            paddingTop: Platform.OS === 'android' ? Math.max((RNStatusBar.currentHeight || 0) + 6, 18) : 0,
            paddingBottom: Platform.OS === 'android' ? 20 : 0,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: 16,
              paddingVertical: 12,
              backgroundColor: '#FFFFFF',
              borderBottomWidth: 1,
              borderBottomColor: '#E5E7EB',
            }}
          >
            <TouchableOpacity
              onPress={() => setPolicyModalType(null)}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: '#F3F4F6',
                alignItems: 'center',
                justifyContent: 'center',
              }}
              activeOpacity={0.75}
            >
              <Text style={{ fontSize: 22, color: '#111827', fontWeight: '600', lineHeight: 24 }}>‹</Text>
            </TouchableOpacity>
            <Text style={{ fontSize: 17, fontWeight: '800', color: '#111827' }} numberOfLines={1}>
              {policyModalType === 'PRIVACY'
                ? 'Privacy Policy'
                : policyModalType === 'TERMS'
                ? 'Terms & Conditions'
                : policyModalType === 'REFUND'
                ? 'Refund & Cancellation'
                : policyModalType === 'PRICING'
                ? 'Pricing & Billing'
                : 'About StayNests'}
            </Text>
            <View style={{ width: 36 }} />
          </View>

          <ScrollView
            style={{ flex: 1, backgroundColor: '#F8F9FA' }}
            contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
            showsVerticalScrollIndicator={false}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                backgroundColor: '#FFF4ED',
                borderRadius: 16,
                padding: 14,
                borderWidth: 1,
                borderColor: '#FFEDD5',
                marginBottom: 14,
              }}
            >
              <Image source={require('../../assets/logo.png')} style={{ width: 36, height: 36, borderRadius: 10 }} resizeMode="contain" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: '#111827' }}>StayNests India</Text>
                <Text style={{ fontSize: 11.5, color: '#6B7280', marginTop: 1 }}>
                  Effective Date: December 2026 • Last Updated: December 2026
                </Text>
              </View>
            </View>

            <View
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: 16,
                padding: 18,
                borderWidth: 1,
                borderColor: '#E5E7EB',
              }}
            >
              <Text style={{ fontSize: 14, color: '#334155', lineHeight: 22 }}>
                {policyModalType === 'PRIVACY'
                  ? 'StayNests India – Privacy Policy\nApplication: StayNests – Property Management & PG Discovery Platform\n\n1. Introduction\nStayNest (“StayNests”, “we”, “our” or “us”) respects your privacy and is committed to protecting personal information collected through our mobile applications, websites and related services. StayNests is a SaaS property-management platform. We do not accept accommodation bookings or collect accommodation rent or security deposits from guests; accommodation payments are handled directly between the property owner and resident.\n\n2. Information We Collect\n• Account & Contact: Full name, mobile number, email address, login credentials, business details, and support communications.\n• Property Information: Property name, address, map coordinates, property type, rooms/beds, property photos, amenities, and owner-approved contact info.\n• Tenant & Resident Records (entered by owners): Resident name, contact details, emergency contact, move-in/move-out dates, room/bed allocation, rent/deposit records, maintenance tickets, and verification records where applicable.\n• Identity & KYC Information: PAN-related or Aadhaar-related information processed only where legally permitted and necessary, plus verification status. We do not collect biometric data.\n• Subscription & Payment Info: Plan, duration, amount, gateway transaction ID, invoice details, and GST details via Razorpay. StayNests never stores full card numbers, CVV, or UPI PINs.\n• Device & Technical Info: Device type, OS, app version, IP address, login timestamps, crash diagnostics, and security logs.\n\n3. How We Use Your Information\nWe use information to manage accounts, operate property/room/rent/expense tools, publish owner-approved listings, process StayNests subscriptions via Razorpay, send OTPs and requested reminders, support KYC review where applicable, prevent fraud, maintain backups, and meet legal obligations. We never use tenant data to advertise unrelated products.\n\n4. Permissions Used by the App\n• Camera & Photo Library: Used only when you upload property photos, verification documents, issue photos, or your profile picture.\n• Location (Approximate or Precise): Used only when you pin a property location or address on the map (no continuous background tracking).\n• Notifications: Used for OTPs, account updates, subscription notices, and reminders.\n\n5. Property Listings & Public Information\nOwners may publish property name, general address, photos, amenities, and approved contact info. Private tenant records, identity documents, rent invoices, and credentials are never displayed publicly.\n\n6. Data Sharing & Third-Party Services\nWe never sell or rent personal information to advertisers. We share necessary data only with Razorpay (subscription payments), SMS/OTP and WhatsApp messaging providers (where enabled), and cloud hosting/security providers under contractual safeguards, or when required by law.\n\n7. Payment Security\nSubscription fees are processed via Razorpay under PCI-DSS standards. StayNests staff never ask for your UPI PIN, card PIN, OTP, or CVV.\n\n8. Data Security\nWe use HTTPS/TLS encryption in transit, role-based access controls, authentication safeguards, audit logs, and backup procedures.\n\n9. Data Retention\nWe retain personal information only as long as reasonably necessary for service delivery, account management, tax/accounting compliance, security, and dispute resolution, after which data is deleted or anonymised.\n\n10. Account Deletion & Personal Data Requests\nRequest deletion anytime via:\n• In-app: Profile → Account & Security → Delete Account & Personal Data\n• Email: support@staynests.com\nDeletion deactivates your account, unpublishes public listings, revokes sessions, and removes or anonymises eligible personal data (subject to statutory tax/legal retention).\n\n11. Your Privacy Rights\nSubject to applicable law, you may request access, correction, contact updates, deletion, consent withdrawal, or raise a privacy grievance via Section 17.\n\n12. WhatsApp, SMS, Email & Notifications\nUsed for login OTPs, security alerts, subscription invoices/renewals, and owner-requested reminders.\n\n13. Children’s Privacy\nStayNest owner services are intended strictly for adults aged 18+. Owners must not upload children’s personal information without lawful authority.\n\n14. Cookies & Similar Technologies\nOur web apps use essential cookies/local storage for login sessions, security, and preferences.\n\n15. Third-Party Websites & Services\nExternal links (maps, payment pages, WhatsApp) operate under their own privacy policies.\n\n16. Changes to This Policy\nUpdates will be published in-app and on our website with a revised Last Updated date.\n\n17. Grievance Officer & Privacy Contact\nGrievance Officer: Saikrishna Naraharisetti\nEmail: support@staynests.com\nPhone: +91 90199 92684\n\n18. Governing Law\nThis Privacy Policy is governed by the laws of India.'
                  : policyModalType === 'TERMS'
                  ? '1. Acceptance of Terms\nBy accessing or using StayNests, you agree to be bound by these Terms & Conditions and our Privacy Policy.\n\n2. Eligibility & Account Accuracy\nYou must be 18 years or older to register as a property owner. You agree to provide accurate identity (Aadhaar KYC) and property details.\n\n3. Owner Responsibilities\nProperty owners are solely responsible for obtaining tenant consent before recording tenant details, maintaining accurate rent receipts, and complying with local police/rental verification laws.\n\n4. Subscriptions & AutoPay\nNew owners receive a 30-day free trial (₹0 initial charge). Paid Pro (₹149/mo) and Pro Plus (₹399/mo) plans renew automatically via Razorpay UPI AutoPay unless cancelled before the renewal date.\n\n5. Termination\nWe may suspend or terminate accounts that violate these terms, submit fraudulent KYC documents, or misuse platform services. You may delete your account anytime from Profile settings.\n\n6. Governing Law & Jurisdiction\nThese terms are governed by the laws of India, with exclusive jurisdiction of the courts in India.'
                  : policyModalType === 'REFUND'
                  ? '1. 30-Day Free Trial & 1-Tap Cancellation\nAll new StayNests owners start with a 30-day free trial at ₹0. You may cancel UPI AutoPay anytime before your billing date under Profile → StayNests Plan with zero cancellation fee.\n\n2. Subscription Refund Policy\nIf you are charged after a verified cancellation or experience a duplicate payment, a 100% refund is initiated within 5–7 business days to your original UPI/bank account.\n\n3. Tenant Rent & Deposit Refunds\nTenant rent and security deposit refunds are governed directly by the property owner’s rental agreement displayed prior to onboarding.\n\n4. Refund Support\nFor billing or refund queries, contact support@staynests.com or +91 90199 92684 with your transaction ID.'
                  : policyModalType === 'PRICING'
                  ? '1. StayNests Pro (Up to 2 Properties)\n• Monthly: ₹149/month\n• Yearly (10% Off): ₹1,609/year\nIncludes 50 WhatsApp Due Reminders/month, Unlimited 1-Tap Resident Calls, automated rent invoices, Aadhaar verification, and financial reports for up to 2 properties.\n\n2. StayNests Pro Plus (Unlimited Properties)\n• Monthly: ₹399/month\n• Yearly (10% Off): ₹4,309/year\nIncludes unlimited properties (>2 buildings), unlimited WhatsApp Due Reminders, Unlimited 1-Tap Resident Calls, rooms, beds, and staff management.\n\n3. Transparent Billing\nNo hidden fees. First 30 days free for new owners.'
                  : 'StayNests Smart PG & Rental Management\n\nStayNest empowers PG, hostel, and rental building owners to digitize property inventory, Aadhaar KYC, rent invoicing, electricity billing, and maintenance tracking.\n\n• Grievance & Support Officer: Saikrishna Naraharisetti\n• Support Phone & WhatsApp: +91 90199 92684\n• Support Email: support@staynests.com\n• Support Hours: Mon–Sat, 9:00 AM – 7:00 PM IST'}
              </Text>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ─── CONTACT SUPPORT OPTIONS MODAL (CALL OR WHATSAPP) ─── */}
      <Modal
        visible={showContactSupportModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowContactSupportModal(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.65)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
          <View style={{ width: '100%', maxWidth: 380, backgroundColor: '#ffffff', borderRadius: 22, padding: 20 }}>
            <Text style={{ fontSize: 18, fontWeight: '900', color: '#0f172a' }}>Contact StayNests Support</Text>
            <Text style={{ fontSize: 12.5, color: '#64748b', marginTop: 4, marginBottom: 16 }}>
              Choose how you would like to reach our support team (Mon–Sat, 9 AM – 7 PM IST).
            </Text>

            <TouchableOpacity
              style={{ backgroundColor: '#ea580c', borderRadius: 14, paddingVertical: 13, alignItems: 'center', marginBottom: 10 }}
              onPress={() => {
                setShowContactSupportModal(false);
                Linking.openURL('tel:+919019992684').catch(() => {});
              }}
              activeOpacity={0.85}
            >
              <Text style={{ fontSize: 14, fontWeight: '800', color: '#ffffff' }}>📞 Call Support</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ backgroundColor: '#16a34a', borderRadius: 14, paddingVertical: 13, alignItems: 'center', marginBottom: 10 }}
              onPress={() => {
                setShowContactSupportModal(false);
                const msg = encodeURIComponent('Hello StayNests Support, I need assistance with my account.');
                const waNative = `whatsapp://send?phone=919019992684&text=${msg}`;
                const waWeb = `https://wa.me/919019992684?text=${msg}`;
                Linking.canOpenURL(waNative)
                  .then((ok) => Linking.openURL(ok ? waNative : waWeb))
                  .catch(() => Linking.openURL(waWeb).catch(() => {}));
              }}
              activeOpacity={0.85}
            >
              <Text style={{ fontSize: 14, fontWeight: '800', color: '#ffffff' }}>💬 Message on WhatsApp</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={{ backgroundColor: '#f1f5f9', borderRadius: 14, paddingVertical: 11, alignItems: 'center' }}
              onPress={() => setShowContactSupportModal(false)}
              activeOpacity={0.8}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: '#475569' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  scrollContent: {
    paddingBottom: 130,
  },

  // ─── Top App Bar ───
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'android' ? 42 : 12,
    paddingBottom: 12,
    backgroundColor: 'transparent',
  },
  logoImage: {
    height: 34,
    width: 128,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#efece9',
    shadowColor: '#000',
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 1,
  },

  // ─── Hero Profile Card with Banner ───
  profileHeroCard: {
    backgroundColor: '#ffffff',
    marginHorizontal: 16,
    marginTop: 6,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#efece9',
  },
  bannerWrapper: {
    height: 115,
    width: '100%',
    position: 'relative',
    backgroundColor: '#fef3c7',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  editBannerPill: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 16,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  editBannerPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#111827',
  },
  profileContentRow: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 10,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  avatarWrapper: {
    position: 'relative',
    marginTop: -42,
  },
  avatarImage: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 3.5,
    borderColor: '#ffffff',
    backgroundColor: '#e5e7eb',
  },
  nameAndEditRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  contactStack: {
    marginTop: 8,
    gap: 4,
  },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  // ─── My Properties Card ───
  sectionCard: {
    backgroundColor: '#ffffff',
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#efece9',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  sectionCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
  },
  propertyPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  propertyThumb: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
  },
  propertyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  propertyStatsSummary: {
    marginTop: 12,
  },
  propertyStatsBold: {
    fontSize: 13,
    fontWeight: '700',
    color: '#111827',
  },
  propertyStatsSub: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
  },
  amenityGridRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 12,
  },
  amenityTile: {
    flex: 1,
    backgroundColor: '#f3f4f6',
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  amenityTileLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#374151',
  },
  managePropertyBtn: {
    backgroundColor: '#d96b27',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
  },
  managePropertyBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },

  // ─── Settings & Account Actions Card ───
  settingsCard: {
    backgroundColor: GLASS_TOKENS.cardBg,
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 20,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: GLASS_TOKENS.cardBorder,
    ...GLASS_TOKENS.shadow,
    ...GLASS_TOKENS.webBlur16,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  settingsRowText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
  },
  settingsChevron: {
    fontSize: 18,
    color: '#6b7280',
    fontWeight: '600',
  },
  logoutRowText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#991b1b',
  },
  logoutBtnContainer: {
    marginTop: 18,
    marginHorizontal: 16,
  },
  logoutHighlightBtn: {
    width: '100%',
    paddingVertical: 15,
    paddingHorizontal: 20,
    borderRadius: 20,
    backgroundColor: 'rgba(254, 226, 226, 0.88)',
    borderWidth: 1.5,
    borderColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 3,
  },
  logoutHighlightBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#dc2626',
    textAlign: 'center',
  },
  crownBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#fef08a',
    borderRadius: 12,
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  onlineDot: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: '#22c55e',
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    borderColor: '#ffffff',
  },
  avatarCameraBadge: {
    position: 'absolute',
    bottom: 2,
    left: 2,
    backgroundColor: '#3b82f6',
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ffffff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    elevation: 2,
  },
  pickDeviceBtn: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  pickDeviceBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ea580c',
  },
  profileDetailsCol: {
    flex: 1,
    marginLeft: 12,
  },
  profileName: {
    flex: 1,
    fontSize: 17,
    fontWeight: '800',
    color: '#111827',
    letterSpacing: -0.2,
  },
  ownerTagRow: {
    flexDirection: 'row',
    marginTop: 4,
    marginBottom: 6,
  },
  ownerTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: '#ffedd5',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
    marginTop: 5,
  },
  ownerTagText: {
    color: '#9a3412',
    fontSize: 11,
    fontWeight: '800',
  },
  profileContactText: {
    fontSize: 12,
    color: '#374151',
    marginTop: 1,
    fontWeight: '500',
  },
  profileLocationText: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 2,
    fontWeight: '500',
  },
  editProfileBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  editProfileBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#111827',
  },

  // ─── 4 Stat Pills ───
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 14,
  },
  statPill: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#f97316',
    shadowColor: '#ea580c',
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  statIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  statNumber: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 1,
  },

  // ─── Middle & Lower Cards Row ───
  cardsRow: {
    flexDirection: Platform.OS === 'web' ? 'row' : 'column',
    gap: 12,
    marginHorizontal: 16,
    marginTop: 14,
  },
  halfCard: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#f97316',
    shadowColor: '#ea580c',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeaderNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardHeaderTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#0f172a',
  },
  chevronIcon: {
    fontSize: 20,
    fontWeight: '700',
    color: '#64748b',
  },

  // Card A: PG Details
  pgPhotoContainer: {
    height: 120,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 10,
  },
  pgPhotoImage: {
    width: '100%',
    height: '100%',
  },
  pgInfoBox: {
    marginTop: 2,
  },
  pgCardName: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  activeGreenBadge: {
    backgroundColor: '#dcfce7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  activeGreenBadgeText: {
    color: '#15803d',
    fontSize: 10,
    fontWeight: '800',
  },
  pgCardLocation: {
    fontSize: 11,
    color: '#64748b',
    marginBottom: 6,
    fontWeight: '600',
  },
  pgCardFeature: {
    fontSize: 11,
    color: '#334155',
    marginBottom: 3,
    fontWeight: '600',
  },
  viewPropertyBtn: {
    backgroundColor: '#e0f2fe',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  viewPropertyBtnText: {
    color: '#0284c7',
    fontSize: 12,
    fontWeight: '800',
  },

  // Card B: Subscription Plan
  subPlanCardContent: {
    position: 'relative',
  },
  starBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fef3c7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  starBadgeText: {
    color: '#b45309',
    fontSize: 11,
    fontWeight: '900',
  },
  subPriceWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginVertical: 10,
  },
  subPriceBig: {
    fontSize: 28,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: -0.5,
  },
  subPricePerMonth: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
  },
  subCrownWatermark: {
    fontSize: 36,
    opacity: 0.25,
  },
  subFeatureList: {
    marginBottom: 8,
  },
  subFeatureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  subGreenCheck: {
    color: '#16a34a',
    fontSize: 12,
    fontWeight: '900',
  },
  subFeatureItemText: {
    fontSize: 11,
    color: '#334155',
    fontWeight: '600',
  },
  nextBillingText: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 4,
    marginBottom: 10,
    fontWeight: '600',
  },
  manageSubBtn: {
    backgroundColor: '#0f172a',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  manageSubBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },

  // Card C: My Tenants
  tenantsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  tenantPillCol: {
    alignItems: 'center',
    width: '23%',
  },
  tenantAvatarThumb: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#cbd5e1',
    marginBottom: 4,
  },
  tenantThumbName: {
    fontSize: 10,
    fontWeight: '800',
    color: '#0f172a',
    textAlign: 'center',
  },
  tenantThumbRoom: {
    fontSize: 9,
    color: '#64748b',
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 3,
  },
  statusSmallBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  statusPaidBg: {
    backgroundColor: '#dcfce7',
  },
  statusDueBg: {
    backgroundColor: '#fef3c7',
  },
  statusSmallText: {
    fontSize: 9,
    fontWeight: '800',
  },
  statusPaidText: {
    color: '#15803d',
  },
  statusDueText: {
    color: '#b45309',
  },

  // Card D: Quick Actions (2x2 Grid)
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  quickActionTile: {
    width: '48%',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  quickTileIcon: {
    fontSize: 18,
    color: '#2563eb',
    marginBottom: 4,
  },
  quickTileLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0f172a',
  },
  quickActionsCardWarm: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#f97316',
  },
  quickActionsIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#ffedd5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionsCardTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: '#9a3412',
  },
  quickActionTileWarm: {
    width: '48%',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#f97316',
    shadowColor: '#ea580c',
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  quickTileIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  quickTileIconWarm: {
    fontSize: 15,
    fontWeight: '900',
  },
  quickTileLabelWarm: {
    fontSize: 11,
    fontWeight: '800',
    color: '#7c2d12',
  },

  // ─── Modal Styles ───
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    paddingTop: Platform.OS === 'android' ? Math.max((RNStatusBar.currentHeight || 0) + 12, 24) : 16,
    paddingBottom: Platform.OS === 'android' ? 28 : 16,
  },
  modalCard: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    width: '100%',
    maxWidth: 480,
    padding: 22,
    shadowColor: '#ea580c',
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 8,
    borderWidth: 1.5,
    borderColor: '#f97316',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingBottom: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  modalSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fieldLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  inputField: {
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0f172a',
    marginBottom: 12,
  },
  saveModalBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 6,
  },
  saveModalBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0,
    lineHeight: 18,
  },
  btnDisabled: {
    opacity: 0.6,
  },

  // Modal Plan Switcher
  modalPlanCard: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 14,
    padding: 10,
  },
  modalPlanCardSelected: {
    borderColor: '#4f46e5',
    backgroundColor: '#eef2ff',
  },
  modalPlanTopRow: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 4,
    marginBottom: 6,
  },
  modalPlanTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  modalPlanTag: {
    fontSize: 9,
    fontWeight: '900',
    color: '#4f46e5',
    backgroundColor: '#e0e7ff',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  modalPlanPrice: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
  },
  modalPlanSub: {
    fontSize: 9,
    color: '#64748b',
    marginTop: 2,
  },
  mandateSummary: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  mandateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  mandateKey: {
    fontSize: 11,
    color: '#64748b',
    fontWeight: '600',
  },
  mandateVal: {
    fontSize: 11,
    color: '#0f172a',
    fontWeight: '800',
  },
  methodPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#ffffff',
  },
  methodPillActive: {
    borderColor: '#10b981',
    backgroundColor: '#ecfdf5',
  },
  methodPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  methodPillTextActive: {
    color: '#047857',
  },
});
