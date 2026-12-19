import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Linking,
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
import { Bed, Tenant } from '../../types';
import { GooglePayLogo, PhonePeLogo } from '../PaymentLogos';
import { pickImageFromDevice } from '../../utils/imagePicker';
import { validateVerhoeffAadhaar } from '../../utils/aadhaar';
import { apiClient } from '../../api/client';
import { getAllMonthlyBills } from '../../services/monthlyBillService';
import { normalizeIndianPhone } from '../../services/upiPaymentService';

export interface TenantMonthSummary {
  totalRent: number;
  paidRent: number;
  dueRent: number;
  baseRent?: number;
  electricityAmt?: number;
  isPaidFull: boolean;
}

export type CollectionModeOption = 'CASH' | 'GPAY' | 'PHONEPE' | 'NETBANKING';

interface PaymentHistoryRow {
  id: string;
  amountRupees: number;
  paymentDate: string;
  paymentMethod: string;
  notes?: string;
  billingMonth?: string;
}

interface TenantDetailsFlowModalProps {
  visible: boolean;
  tenant: Tenant | null;
  monthLabel: string;
  summary: TenantMonthSummary;
  onClose: () => void;
  onWhatsApp?: (tenant: Tenant) => void;
  onSendReminder: (tenant: Tenant) => void;
  onSendPayLink?: (tenant: Tenant) => void;
  onOpenInvoice: (tenant: Tenant) => void;
  onOpenAgreement: (tenant: Tenant) => void;
  onCheckout: (tenant: Tenant) => void;
  onDelete: (tenant: Tenant) => void;
  deletingTenant?: boolean;
  // Record payment
  manualPayAmount: string;
  setManualPayAmount: (val: string) => void;
  manualPayMode: 'UPI' | 'CASH' | 'BANK_TRANSFER';
  setManualPayMode: (mode: 'UPI' | 'CASH' | 'BANK_TRANSFER') => void;
  recordingPayment: boolean;
  onRecordPayment: () => Promise<void> | void;
  // Shift room/bed
  availableBeds: { bed: Bed; roomNumber: string; roomId: string; rentPaise?: number }[];
  shiftSelectedBedId: string;
  setShiftSelectedBedId: (id: string) => void;
  shiftNewRent: string;
  setShiftNewRent: (val: string) => void;
  shiftDate?: string;
  setShiftDate?: (val: string) => void;
  shiftingBed: boolean;
  onConfirmShift: () => Promise<void> | void;
  // Edit profile
  editTenantName: string;
  setEditTenantName: (val: string) => void;
  editTenantPhone: string;
  setEditTenantPhone: (val: string) => void;
  editMonthlyRent: string;
  setEditMonthlyRent: (val: string) => void;
  editEmergencyContact: string;
  setEditEmergencyContact: (val: string) => void;
  editIdProofType: 'AADHAAR' | 'PAN';
  setEditIdProofType: (t: 'AADHAAR' | 'PAN') => void;
  editIdProofNumber: string;
  setEditIdProofNumber: (val: string) => void;
  editFatherName?: string;
  setEditFatherName?: (val: string) => void;
  editAlternatePhone?: string;
  setEditAlternatePhone?: (val: string) => void;
  editAadhaarFrontPhoto?: string;
  setEditAadhaarFrontPhoto?: (val: string) => void;
  editAadhaarBackPhoto?: string;
  setEditAadhaarBackPhoto?: (val: string) => void;
  onOpenKycVerify?: (tenant: Tenant) => void;
  savingEdit: boolean;
  onSaveEdit: () => Promise<void> | void;
}

/* ─── CRISP VECTOR SVG ICONS ─── */
const BuildingIcon = ({ size = 18, color = '#FF6B00' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 10h2a2 2 0 0 1 2 2v9M2 21h20" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M8 7h2M12 7h1M8 11h2M12 11h1M8 15h2M12 15h1" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const PhoneIcon = ({ size = 16, color = '#111827' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92Z"
      stroke={color}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const WhatsAppSvgIcon = ({ size = 18, color = '#FFFFFF' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 2a10 10 0 0 0-8.66 15l-1.15 4.2 4.3-1.13A10 10 0 1 0 12 2Z"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M9.4 8.8c-.2-.45-.4-.46-.6-.47h-.5c-.17 0-.45.06-.69.32-.23.26-.9.88-.9 2.14s.92 2.48 1.05 2.65c.13.17 1.78 2.84 4.39 3.87 2.17.85 2.61.68 3.08.64.47-.04 1.52-.62 1.73-1.22.21-.6.21-1.12.15-1.22-.06-.1-.23-.17-.49-.3-.26-.13-1.52-.75-1.75-.84-.23-.09-.4-.13-.57.13-.17.26-.66.84-.81 1.01-.15.17-.3.19-.55.06-.26-.13-1.08-.4-2.06-1.27-.76-.68-1.27-1.52-1.42-1.78-.15-.26-.02-.4.11-.53.12-.12.26-.3.39-.45.13-.15.17-.26.26-.43.09-.17.04-.32-.02-.45-.06-.13-.54-1.35-.76-1.84Z"
      fill={color}
    />
  </Svg>
);

const CalendarSvgIcon = ({ size = 16, color = '#111827' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={3} y={4} width={18} height={18} rx={3} stroke={color} strokeWidth={2} />
    <Path d="M16 2v4M8 2v4M3 10h18" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const SendPlaneIcon = ({ size = 15, color = '#FFFFFF' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7Z" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const SwapSvgIcon = ({ size = 18, color = '#374151' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M16 3l4 4-4 4M20 7H4M8 21l-4-4 4-4M4 17h16" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const UserProfileSvgIcon = ({ size = 18, color = '#374151' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={8} r={4} stroke={color} strokeWidth={2} />
    <Path d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const CashNoteSvgIcon = ({ size = 22 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={2} y={6} width={20} height={12} rx={2.5} fill="#DCFCE7" stroke="#16A34A" strokeWidth={1.8} />
    <Circle cx={12} cy={12} r={2.5} fill="#16A34A" />
  </Svg>
);

const BankSvgIcon = ({ size = 22, color = '#374151' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M2 20h20M12 3l9 5H3l9-5Z" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const UploadSvgIcon = ({ size = 18, color = '#FF6B00' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const ReceiptDocIcon = ({ size = 16, color = '#DC2626' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Path d="M6 2h9l5 5v15l-3-2-3 2-3-2-3 2-2-2V2Z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    <Path d="M9 10h6M9 14h4" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
  </Svg>
);

const CheckCircleIcon = ({ size = 16, color = '#16A34A' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={2} />
    <Path d="m8.5 12.5 2.5 2.5 4.5-5" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const CardIcon = ({ size = 16, color = '#2563EB' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Rect x={2} y={5} width={20} height={14} rx={2.5} stroke={color} strokeWidth={1.8} />
    <Path d="M2 10h20" stroke={color} strokeWidth={1.8} />
  </Svg>
);

const ShareNodesIcon = ({ size = 14, color = '#EA580C' }: { size?: number; color?: string }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <Circle cx={18} cy={5} r={3} stroke={color} strokeWidth={2} />
    <Circle cx={6} cy={12} r={3} stroke={color} strokeWidth={2} />
    <Circle cx={18} cy={19} r={3} stroke={color} strokeWidth={2} />
    <Path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" stroke={color} strokeWidth={2} />
  </Svg>
);

const getInitials = (name?: string) => {
  const parts = (name || 'TN').trim().split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0]?.slice(0, 2) || 'TN').toUpperCase();
};

const formatTodayShort = () => {
  const d = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(d.getDate()).padStart(2, '0');
  return `${day} ${months[d.getMonth()]} ${d.getFullYear()}`;
};

export const TenantDetailsFlowModal: React.FC<TenantDetailsFlowModalProps> = ({
  visible,
  tenant,
  monthLabel,
  summary,
  onClose,
  onSendReminder,
  onSendPayLink,
  onOpenInvoice,
  onOpenAgreement,
  onCheckout,
  onDelete,
  deletingTenant = false,
  manualPayAmount,
  setManualPayAmount,
  setManualPayMode,
  recordingPayment,
  onRecordPayment,
  availableBeds,
  shiftSelectedBedId,
  setShiftSelectedBedId,
  shiftNewRent,
  setShiftNewRent,
  shiftDate,
  setShiftDate,
  shiftingBed,
  onConfirmShift,
  editTenantName,
  setEditTenantName,
  editTenantPhone,
  setEditTenantPhone,
  editMonthlyRent,
  setEditMonthlyRent,
  editEmergencyContact,
  setEditEmergencyContact,
  editIdProofType,
  setEditIdProofType,
  editIdProofNumber,
  setEditIdProofNumber,
  editFatherName = '',
  setEditFatherName,
  editAlternatePhone = '',
  setEditAlternatePhone,
  editAadhaarFrontPhoto = '',
  setEditAadhaarFrontPhoto,
  editAadhaarBackPhoto = '',
  setEditAadhaarBackPhoto,
  onOpenKycVerify,
  savingEdit,
  onSaveEdit,
}) => {
  const [screen, setScreen] = useState<'PROFILE' | 'RECORD_PAYMENT'>('PROFILE');
  const [activeTab, setActiveTab] = useState<'Overview' | 'Payments' | 'About' | 'Activity' | 'Agreement'>('Overview');
  const [paymentSubTab, setPaymentSubTab] = useState<'DUES' | 'COLLECTED' | 'DEPOSIT'>('COLLECTED');
  const [activityFilter, setActivityFilter] = useState<'ALL' | 'PAYMENTS' | 'STAY'>('ALL');
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [showEditPanel, setShowEditPanel] = useState(false);
  const [collectionMode, setCollectionMode] = useState<CollectionModeOption>('GPAY');
  const [showBreakup, setShowBreakup] = useState(false);
  const [attachmentUri, setAttachmentUri] = useState<string>('');
  const [previewDocUri, setPreviewDocUri] = useState<string | null>(null);
  const [paymentHistory, setPaymentHistory] = useState<PaymentHistoryRow[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadPaymentHistory = async (targetTenant: Tenant) => {
    setLoadingHistory(true);
    try {
      const merged: PaymentHistoryRow[] = [];
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetTenant.id);
      if (isUuid) {
        try {
          const rows = await apiClient<any[]>(`/owner/tenants/${targetTenant.id}/payments`);
          if (Array.isArray(rows)) {
            rows.forEach((r) => {
              merged.push({
                id: String(r.id || Math.random()),
                amountRupees: Math.round(Number(r.amountPaidPaise || 0) / 100),
                paymentDate: String(r.paymentDate || '').slice(0, 10) || formatTodayShort(),
                paymentMethod: String(r.paymentMethod || 'UPI'),
                notes: r.notes ? String(r.notes) : '',
                billingMonth: r.billingMonth ? String(r.billingMonth) : '',
              });
            });
          }
        } catch {}
      }

      try {
        const bills = await getAllMonthlyBills();
        bills
          .filter((b) => b.tenancyId === targetTenant.id && (b.paidAmount || 0) > 0)
          .forEach((b) => {
            const existsForMonth = merged.some((m) => m.billingMonth === b.billingMonth);
            if (!existsForMonth) {
              merged.push({
                id: `bill-${b.billingMonth}-${b.tenancyId}`,
                amountRupees: b.paidAmount,
                paymentDate: (b.updatedAt || new Date().toISOString()).slice(0, 10),
                paymentMethod: 'UPI',
                notes: `Rent & Utility (${b.billingMonth})`,
                billingMonth: b.billingMonth,
              });
            }
          });
      } catch {}

      merged.sort((a, b) => (b.paymentDate || '').localeCompare(a.paymentDate || ''));
      setPaymentHistory(merged);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    if (visible && tenant) {
      setScreen('PROFILE');
      setActiveTab('Overview');
      setPaymentSubTab(summary.dueRent > 0 ? 'DUES' : 'COLLECTED');
      setActivityFilter('ALL');
      setShowShiftModal(false);
      setShowEditPanel(false);
      setShowBreakup(false);
      setAttachmentUri('');
      void loadPaymentHistory(tenant);
    }
  }, [visible, tenant?.id]);

  if (!tenant) return null;

  const isActive = tenant.active !== false && tenant.stayStatus !== 'TERMINATED';
  const initials = getInitials(tenant.fullName);
  const unitLabel = `Room/Flat ${tenant.roomNumber || '101'} • ${tenant.bedLabel || 'Bed 1'}`;
  const subLabel = `${unitLabel} • ${tenant.propertyName || 'StayNests PG'}`;
  const baseRent = summary.baseRent ?? (tenant.monthlyRentPaise ? Math.round(tenant.monthlyRentPaise / 100) : summary.totalRent);
  const elecAmt = summary.electricityAmt ?? 0;

  const depositExpected = Math.round(((tenant as any).expectedDepositPaise ?? tenant.securityDepositPaise ?? 0) / 100);
  const depositHeld = Math.round(((tenant as any).depositPaidPaise ?? tenant.securityDepositPaise ?? 0) / 100);
  const depositPending = Math.round(((tenant as any).depositDuePaise ?? Math.max(0, depositExpected - depositHeld)) / 100);

  const totalCollectedAll =
    paymentHistory.length > 0
      ? paymentHistory.reduce((acc, r) => acc + r.amountRupees, 0)
      : summary.paidRent;

  const openDirectWhatsAppChat = () => {
    const clean91Phone = normalizeIndianPhone(tenant.phone);
    const greet = `Hello ${tenant.fullName}, reaching out from ${tenant.propertyName || 'StayNests PG'} (${unitLabel}).`;
    const waUrl = `https://wa.me/${clean91Phone}?text=${encodeURIComponent(greet)}`;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(waUrl, '_blank');
    } else {
      Linking.openURL(waUrl).catch(() => {});
    }
  };

  const openPhoneDialer = () => {
    const clean = tenant.phone.replace(/[^0-9+]/g, '');
    Linking.openURL(`tel:${clean}`).catch(() => {});
  };

  const handleSelectCollectionMode = (mode: CollectionModeOption) => {
    setCollectionMode(mode);
    if (mode === 'CASH') setManualPayMode('CASH');
    else if (mode === 'NETBANKING') setManualPayMode('BANK_TRANSFER');
    else setManualPayMode('UPI');
  };

  const receivingNum = Number(manualPayAmount.replace(/\D/g, '') || 0);
  const paymentStatusLabel =
    summary.dueRent <= 0 || receivingNum >= summary.dueRent ? 'Fully paid' : 'Partially paid';

  // Build Timeline events for Activity Tab
  const timelineEvents = [
    ...paymentHistory.map((p) => ({
      id: `pay-${p.id}`,
      type: 'PAYMENTS' as const,
      title: 'Payment recorded',
      subtitle: `₹${p.amountRupees.toLocaleString('en-IN')} collected via ${p.paymentMethod}`,
      date: p.paymentDate,
      tone: 'GREEN' as const,
    })),
    ...(summary.dueRent > 0
      ? [
          {
            id: 'due-cur',
            type: 'PAYMENTS' as const,
            title: 'Due added',
            subtitle: `Rent (${monthLabel}) — ₹${summary.dueRent.toLocaleString('en-IN')} pending`,
            date: formatTodayShort(),
            tone: 'GREEN' as const,
          },
        ]
      : []),
    {
      id: 'joined',
      type: 'STAY' as const,
      title: 'Tenant joined',
      subtitle: `${tenant.fullName} moved into ${unitLabel}`,
      date: tenant.checkIn || formatTodayShort(),
      tone: 'PEACH' as const,
    },
  ].filter((ev) => activityFilter === 'ALL' || ev.type === activityFilter);

  return (
    <Modal visible={visible} animationType="slide" transparent={false} statusBarTranslucent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.safeRoot}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior="padding"
          keyboardVerticalOffset={Platform.OS === 'ios' ? 20 : 0}
        >
          {screen === 'PROFILE' ? (
            /* ═══════════════════════════════════════════════════════════
             * SCREEN 1: TENANT PROFILE & OVERVIEW SCREEN
             * ═══════════════════════════════════════════════════════════ */
            <ScrollView
              style={styles.scrollBody}
              contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
            >
              {/* 1. Top Navigation Bar */}
              <View style={styles.topNavRow}>
                <TouchableOpacity onPress={onClose} style={styles.backCircleBtn} activeOpacity={0.75}>
                  <Text style={styles.backCircleText}>‹</Text>
                </TouchableOpacity>
              </View>

              {/* 2. Tenant Profile Header */}
              <View style={styles.profileHeaderRow}>
                <View style={styles.avatarCircle}>
                  <Text style={styles.avatarInitials}>{initials}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <Text style={styles.tenantName} numberOfLines={1}>
                      {tenant.fullName}
                    </Text>
                    <View
                      style={[
                        styles.statusPill,
                        summary.isPaidFull ? styles.statusPillGreen : styles.statusPillRed,
                      ]}
                    >
                      <View
                        style={[
                          styles.statusDot,
                          { backgroundColor: summary.isPaidFull ? '#16A34A' : '#DC2626' },
                        ]}
                      />
                      <Text
                        style={[
                          styles.statusPillText,
                          { color: summary.isPaidFull ? '#15803D' : '#B91C1C' },
                        ]}
                      >
                        {summary.isPaidFull ? 'Paid in Full' : `Due ₹${summary.dueRent.toLocaleString('en-IN')}`}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.tenantSubtitle} numberOfLines={2}>
                    {subLabel}
                  </Text>
                </View>
              </View>

              {/* 3. Unit & Contact Card */}
              <View style={styles.peachUnitBanner}>
                <View style={styles.unitIconBox}>
                  <BuildingIcon size={18} color="#FF6B00" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.unitTitle} numberOfLines={1}>
                    {unitLabel}
                  </Text>
                  <Text style={styles.unitPhone}>{tenant.phone}</Text>
                </View>
                {isActive && (
                  <TouchableOpacity
                    onPress={() => setShowShiftModal(true)}
                    style={styles.switchBtn}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.switchBtnText}>Switch ▾</Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* 4. Quick Communication Row (Crisp Vector Call & WhatsApp Icons) */}
              <View style={styles.commRow}>
                <TouchableOpacity style={styles.callBtn} onPress={openPhoneDialer} activeOpacity={0.8}>
                  <PhoneIcon size={16} color="#111827" />
                  <Text style={styles.callBtnText}>Call</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.whatsappBtn} onPress={openDirectWhatsAppChat} activeOpacity={0.85}>
                  <WhatsAppSvgIcon size={17} color="#FFFFFF" />
                  <Text style={styles.whatsappBtnText}>WhatsApp</Text>
                </TouchableOpacity>
              </View>

              {/* 5. Horizontal Navigation Tabs (About right after Payments!) */}
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.tabBarScroll}
                contentContainerStyle={styles.tabBar}
              >
                {(['Overview', 'Payments', 'About', 'Activity', 'Agreement'] as const).map((tab) => {
                  const isSel = activeTab === tab;
                  return (
                    <TouchableOpacity
                      key={tab}
                      onPress={() => setActiveTab(tab)}
                      style={styles.tabItem}
                      activeOpacity={0.75}
                    >
                      <Text style={[styles.tabText, isSel && styles.tabTextActive]}>{tab}</Text>
                      {isSel && <View style={styles.tabIndicator} />}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              {/* ══════════════════ TAB 1: OVERVIEW ══════════════════ */}
              {activeTab === 'Overview' && (
                <>
                  {/* Digital Rental Agreement Card */}
                  <View style={styles.peachAgreementCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                      <CalendarSvgIcon size={17} color="#111827" />
                      <Text style={styles.agreementTitle}>11-Month Digital Rental Agreement</Text>
                    </View>
                    <View style={styles.twoColBtns}>
                      {isActive && (
                        <TouchableOpacity
                          style={styles.outlineDangerBtn}
                          onPress={() => onCheckout(tenant)}
                          activeOpacity={0.8}
                        >
                          <Text style={styles.outlineDangerBtnText}>Exit / Check Out</Text>
                        </TouchableOpacity>
                      )}
                      <TouchableOpacity
                        style={[styles.solidOrangeBtn, !isActive && { flex: 1 }]}
                        onPress={() => onOpenAgreement(tenant)}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.solidOrangeBtnText}>View / Share PDF</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Monthly Rent & Payment Card (Hides Record Payment when ₹0 due!) */}
                  <View style={styles.rentCard}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <Text style={styles.rentCardHeader}>Monthly Rent ({monthLabel})</Text>
                      <View
                        style={[
                          styles.statusPill,
                          summary.isPaidFull ? styles.statusPillGreen : styles.statusPillRed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            { color: summary.isPaidFull ? '#15803D' : '#B91C1C' },
                          ]}
                        >
                          {summary.isPaidFull ? 'Paid in Full' : 'Due Pending'}
                        </Text>
                      </View>
                    </View>

                    <Text style={styles.rentBigAmount}>₹{summary.totalRent.toLocaleString('en-IN')}</Text>
                    <Text style={styles.rentSubBreakdown}>
                      Paid So Far: ₹{summary.paidRent.toLocaleString('en-IN')} • Pending: ₹{summary.dueRent.toLocaleString('en-IN')}
                      {elecAmt > 0 ? ` (incl. Elec ₹${elecAmt.toLocaleString('en-IN')})` : ''}
                    </Text>

                    {summary.dueRent > 0 ? (
                      <>
                        <View style={styles.twoColBtns}>
                          <TouchableOpacity
                            style={styles.outlineOrangeBtn}
                            onPress={() => {
                              setManualPayAmount(String(summary.dueRent));
                              setScreen('RECORD_PAYMENT');
                            }}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.outlineOrangeBtnText}>Record payment</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.solidOrangeBtn}
                            onPress={() => onSendReminder(tenant)}
                            activeOpacity={0.85}
                          >
                            <SendPlaneIcon size={14} color="#FFFFFF" />
                            <Text style={styles.solidOrangeBtnText}>Send reminder</Text>
                          </TouchableOpacity>
                        </View>
                        {onSendPayLink ? (
                          <TouchableOpacity
                            style={[
                              styles.outlineOrangeBtn,
                              {
                                marginTop: 10,
                                borderColor: '#16A34A',
                                backgroundColor: '#ECFDF5',
                                flex: 0,
                                flexDirection: 'row',
                                gap: 6,
                              },
                            ]}
                            onPress={() => onSendPayLink(tenant)}
                            activeOpacity={0.85}
                          >
                            <Text style={[styles.outlineOrangeBtnText, { color: '#15803D' }]}>
                              🔗 Share ₹0-Fee UPI Pay Link (UTR Tracking)
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </>
                    ) : (
                      <TouchableOpacity
                        style={[styles.solidOrangeBtn, { backgroundColor: '#16A34A', flex: 0 }]}
                        onPress={() => onOpenInvoice(tenant)}
                        activeOpacity={0.85}
                      >
                        <CheckCircleIcon size={16} color="#FFFFFF" />
                        <Text style={styles.solidOrangeBtnText}>Payment Received • View Receipt</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  {/* Premium Manage Tenant Cards (same clean card aesthetic as Payments) */}
                  <Text style={styles.sectionHeading}>Manage tenant</Text>

                  <TouchableOpacity
                    style={styles.premiumListCard}
                    onPress={() => setActiveTab('About')}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.kpiIconBadge, { backgroundColor: '#FFF4ED' }]}>
                      <UserProfileSvgIcon size={18} color="#FF6B00" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.manageTitle}>Resident Profile &amp; Rent</Text>
                      <Text style={styles.manageSub}>
                        ₹{baseRent.toLocaleString('en-IN')}/mo • {tenant.aadhaarVerified ? 'KYC Verified' : 'KYC Pending'}
                      </Text>
                    </View>
                    <Text style={styles.chevron}>›</Text>
                  </TouchableOpacity>

                  {isActive && (
                    <TouchableOpacity
                      style={styles.premiumListCard}
                      onPress={() => setShowShiftModal(true)}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.kpiIconBadge, { backgroundColor: '#EFF6FF' }]}>
                        <SwapSvgIcon size={18} color="#2563EB" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.manageTitle}>Shift Room &amp; Bed</Text>
                        <Text style={styles.manageSub}>Transfer resident to another room/bed &amp; adjust rent</Text>
                      </View>
                      <Text style={styles.chevron}>›</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={styles.deleteLinkBtn}
                    onPress={() => onDelete(tenant)}
                    disabled={deletingTenant}
                  >
                    <Text style={styles.deleteLinkText}>
                      {deletingTenant ? 'Deleting...' : 'Delete Resident Record'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {/* ══════════════════ TAB 2: PAYMENTS (3 KPI CARDS + RECENT COLLECTIONS) ══════════════════ */}
              {activeTab === 'Payments' && (
                <>
                  {/* 3 Interactive Summary KPI Cards */}
                  <View style={styles.kpiRow}>
                    <TouchableOpacity
                      style={[
                        styles.kpiCard,
                        paymentSubTab === 'DUES' && { borderColor: '#DC2626', borderWidth: 1.5 },
                      ]}
                      onPress={() => setPaymentSubTab('DUES')}
                      activeOpacity={0.85}
                    >
                      <View style={[styles.kpiIconBadge, { backgroundColor: '#FEE2E2' }]}>
                        <ReceiptDocIcon size={16} color="#DC2626" />
                      </View>
                      <Text style={[styles.kpiValue, { color: '#DC2626' }]}>
                        ₹{summary.dueRent.toLocaleString('en-IN')}
                      </Text>
                      <Text style={styles.kpiLabel}>Tenant dues</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.kpiCard,
                        paymentSubTab === 'COLLECTED' && { borderColor: '#16A34A', borderWidth: 1.5 },
                      ]}
                      onPress={() => setPaymentSubTab('COLLECTED')}
                      activeOpacity={0.85}
                    >
                      <View style={[styles.kpiIconBadge, { backgroundColor: '#DCFCE7' }]}>
                        <CheckCircleIcon size={16} color="#16A34A" />
                      </View>
                      <Text style={[styles.kpiValue, { color: '#15803D' }]}>
                        ₹{totalCollectedAll.toLocaleString('en-IN')}
                      </Text>
                      <Text style={styles.kpiLabel}>Collected</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.kpiCard,
                        paymentSubTab === 'DEPOSIT' && { borderColor: '#2563EB', borderWidth: 1.5 },
                      ]}
                      onPress={() => setPaymentSubTab('DEPOSIT')}
                      activeOpacity={0.85}
                    >
                      <View style={[styles.kpiIconBadge, { backgroundColor: '#DBEAFE' }]}>
                        <CardIcon size={16} color="#2563EB" />
                      </View>
                      <Text style={[styles.kpiValue, { color: '#1D4ED8' }]}>
                        ₹{depositHeld.toLocaleString('en-IN')}
                      </Text>
                      <Text style={styles.kpiLabel}>Deposit</Text>
                    </TouchableOpacity>
                  </View>

                  {paymentSubTab === 'COLLECTED' && (
                    <>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                        <Text style={styles.sectionHeading}>Recent collections</Text>
                        <Text style={{ fontSize: 12, color: '#6B7280', fontWeight: '600' }}>
                          {paymentHistory.length} {paymentHistory.length === 1 ? 'record' : 'records'}
                        </Text>
                      </View>

                      {loadingHistory ? (
                        <ActivityIndicator color="#FF6B00" style={{ marginVertical: 20 }} />
                      ) : paymentHistory.length === 0 ? (
                        <View style={styles.collectionCard}>
                          <Text style={{ fontSize: 13, color: '#6B7280', textAlign: 'center', paddingVertical: 10 }}>
                            {summary.paidRent > 0
                              ? `₹${summary.paidRent.toLocaleString('en-IN')} collected for ${monthLabel}.`
                              : 'No collections recorded yet.'}
                          </Text>
                        </View>
                      ) : (
                        paymentHistory.map((item) => (
                          <View key={item.id} style={styles.collectionCard}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <View style={{ flex: 1, paddingRight: 10 }}>
                                <Text style={styles.collectionTitle}>
                                  {item.billingMonth ? `${item.billingMonth} Rent` : `${monthLabel} Rent`}
                                </Text>
                                <Text style={styles.collectionSub}>{tenant.propertyName || 'StayNests PG'}</Text>
                                <Text style={styles.collectionDate}>Paid {item.paymentDate}</Text>
                              </View>
                              <Text style={styles.collectionAmt}>
                                ₹{item.amountRupees.toLocaleString('en-IN')}
                              </Text>
                            </View>
                            <View style={styles.collectionFooter}>
                              <Text style={styles.collectionMethod}>{item.paymentMethod}</Text>
                              <TouchableOpacity
                                style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
                                onPress={() => onOpenInvoice(tenant)}
                                activeOpacity={0.8}
                              >
                                <ShareNodesIcon size={14} color="#EA580C" />
                                <Text style={{ fontSize: 12, fontWeight: '700', color: '#EA580C' }}>Share receipt</Text>
                              </TouchableOpacity>
                            </View>
                          </View>
                        ))
                      )}
                    </>
                  )}

                  {paymentSubTab === 'DUES' && (
                    <View style={styles.collectionCard}>
                      <Text style={styles.collectionTitle}>Pending Dues ({monthLabel})</Text>
                      <View style={{ marginTop: 12, gap: 9 }}>
                        <View style={styles.breakupRow}>
                          <Text style={styles.breakupLabel}>Monthly Rent</Text>
                          <Text style={styles.breakupVal}>₹{baseRent.toLocaleString('en-IN')}</Text>
                        </View>
                        {elecAmt > 0 && (
                          <View style={styles.breakupRow}>
                            <Text style={styles.breakupLabel}>Electricity Bill</Text>
                            <Text style={styles.breakupVal}>₹{elecAmt.toLocaleString('en-IN')}</Text>
                          </View>
                        )}
                        <View style={styles.breakupRow}>
                          <Text style={styles.breakupLabel}>Paid So Far</Text>
                          <Text style={[styles.breakupVal, { color: '#16A34A' }]}>
                            ₹{summary.paidRent.toLocaleString('en-IN')}
                          </Text>
                        </View>
                        <View style={[styles.breakupRow, { borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 8 }]}>
                          <Text style={[styles.breakupLabel, { fontWeight: '800', color: '#111827' }]}>Net Pending Due</Text>
                          <Text style={[styles.breakupVal, { fontWeight: '900', color: summary.dueRent > 0 ? '#DC2626' : '#16A34A' }]}>
                            {summary.dueRent > 0 ? `₹${summary.dueRent.toLocaleString('en-IN')}` : '₹0 (No Dues Pending)'}
                          </Text>
                        </View>
                      </View>
                      {summary.dueRent > 0 && (
                        <>
                          <View style={[styles.twoColBtns, { marginTop: 14 }]}>
                            <TouchableOpacity
                              style={styles.outlineOrangeBtn}
                              onPress={() => {
                                setManualPayAmount(String(summary.dueRent));
                                setScreen('RECORD_PAYMENT');
                              }}
                            >
                              <Text style={styles.outlineOrangeBtnText}>Record payment</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.solidOrangeBtn} onPress={() => onSendReminder(tenant)}>
                              <SendPlaneIcon size={14} color="#FFFFFF" />
                              <Text style={styles.solidOrangeBtnText}>Send reminder</Text>
                            </TouchableOpacity>
                          </View>
                          {onSendPayLink ? (
                            <TouchableOpacity
                              style={[
                                styles.outlineOrangeBtn,
                                {
                                  marginTop: 10,
                                  borderColor: '#16A34A',
                                  backgroundColor: '#ECFDF5',
                                  flex: 0,
                                },
                              ]}
                              onPress={() => onSendPayLink(tenant)}
                              activeOpacity={0.85}
                            >
                              <Text style={[styles.outlineOrangeBtnText, { color: '#15803D' }]}>
                                🔗 Share ₹0-Fee UPI Pay Link (UTR Tracking)
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                        </>
                      )}
                    </View>
                  )}

                  {paymentSubTab === 'DEPOSIT' && (
                    <View style={styles.collectionCard}>
                      <Text style={styles.collectionTitle}>Security Deposit Details</Text>
                      <View style={{ marginTop: 12, gap: 9 }}>
                        <View style={styles.breakupRow}>
                          <Text style={styles.breakupLabel}>Expected Security Deposit</Text>
                          <Text style={styles.breakupVal}>₹{depositExpected.toLocaleString('en-IN')}</Text>
                        </View>
                        <View style={styles.breakupRow}>
                          <Text style={styles.breakupLabel}>Deposit Paid / Held</Text>
                          <Text style={[styles.breakupVal, { color: '#1D4ED8', fontWeight: '800' }]}>
                            ₹{depositHeld.toLocaleString('en-IN')}
                          </Text>
                        </View>
                        <View style={[styles.breakupRow, { borderTopWidth: 1, borderTopColor: '#E5E7EB', paddingTop: 8 }]}>
                          <Text style={[styles.breakupLabel, { fontWeight: '800', color: '#111827' }]}>Deposit Pending</Text>
                          <Text style={[styles.breakupVal, { fontWeight: '900', color: depositPending > 0 ? '#DC2626' : '#16A34A' }]}>
                            {depositPending > 0 ? `₹${depositPending.toLocaleString('en-IN')}` : '₹0 (Settled)'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}
                </>
              )}

              {/* ══════════════════ TAB 3: ABOUT (RESIDENT PROFILE & RENT RIGHT AFTER PAYMENTS) ══════════════════ */}
              {activeTab === 'About' && (
                <View style={styles.collectionCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                    <Text style={styles.collectionTitle}>Resident Profile &amp; Rent</Text>
                    <TouchableOpacity onPress={() => setShowEditPanel((p) => !p)}>
                      <Text style={{ fontSize: 13, fontWeight: '700', color: '#FF6B00' }}>
                        {showEditPanel ? 'Cancel' : 'Edit Details'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {!showEditPanel ? (
                    <View style={{ gap: 10 }}>
                      <View style={styles.breakupRow}>
                        <Text style={styles.breakupLabel}>Full Name</Text>
                        <Text style={styles.breakupVal}>{tenant.fullName}</Text>
                      </View>
                      <View style={styles.breakupRow}>
                        <Text style={styles.breakupLabel}>Mobile Phone</Text>
                        <Text style={styles.breakupVal}>{tenant.phone}</Text>
                      </View>
                      <View style={styles.breakupRow}>
                        <Text style={styles.breakupLabel}>Father&apos;s Name</Text>
                        <Text style={styles.breakupVal}>{tenant.fatherName || 'Not added'}</Text>
                      </View>
                      <View style={styles.breakupRow}>
                        <Text style={styles.breakupLabel}>Alternate / Parent Phone</Text>
                        <Text style={styles.breakupVal}>
                          {tenant.alternatePhone || tenant.emergencyContact || 'Not added'}
                        </Text>
                      </View>
                      <View style={styles.breakupRow}>
                        <Text style={styles.breakupLabel}>Monthly Rent</Text>
                        <Text style={[styles.breakupVal, { color: '#FF6B00', fontWeight: '800' }]}>
                          ₹{baseRent.toLocaleString('en-IN')}/mo
                        </Text>
                      </View>
                      <View style={styles.breakupRow}>
                        <Text style={styles.breakupLabel}>Check-in Date</Text>
                        <Text style={styles.breakupVal}>{tenant.checkIn || 'Active Stay'}</Text>
                      </View>
                      <View style={styles.breakupRow}>
                        <Text style={styles.breakupLabel}>Aadhaar / ID Number</Text>
                        <Text style={styles.breakupVal}>
                          {tenant.idProofNumber || tenant.idProof || 'Not added'}
                        </Text>
                      </View>
                      <View style={styles.breakupRow}>
                        <Text style={styles.breakupLabel}>KYC Verification</Text>
                        <Text style={[styles.breakupVal, { color: tenant.aadhaarVerified ? '#16A34A' : '#D97706' }]}>
                          {tenant.aadhaarVerified ? '✓ Verified' : tenant.kycStatus || 'Pending'}
                        </Text>
                      </View>

                      {(() => {
                        const frontImg = tenant.aadhaarFrontPhoto || (tenant as any).aadhaarFrontUrl || '';
                        const backImg = tenant.aadhaarBackPhoto || (tenant as any).aadhaarBackUrl || '';
                        if (!frontImg && !backImg) return null;
                        return (
                          <View style={{ marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F3F4F6' }}>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#374151', marginBottom: 8 }}>
                              Aadhaar Photos (Tap to view)
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 10 }}>
                              {frontImg ? (
                                <TouchableOpacity
                                  style={{ flex: 1 }}
                                  onPress={() => setPreviewDocUri(frontImg)}
                                  activeOpacity={0.85}
                                >
                                  <Image
                                    source={{ uri: frontImg }}
                                    style={{ width: '100%', height: 96, borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB' }}
                                    resizeMode="cover"
                                  />
                                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#6B7280', marginTop: 4, textAlign: 'center' }}>
                                    Front Side
                                  </Text>
                                </TouchableOpacity>
                              ) : null}
                              {backImg ? (
                                <TouchableOpacity
                                  style={{ flex: 1 }}
                                  onPress={() => setPreviewDocUri(backImg)}
                                  activeOpacity={0.85}
                                >
                                  <Image
                                    source={{ uri: backImg }}
                                    style={{ width: '100%', height: 96, borderRadius: 10, borderWidth: 1, borderColor: '#E5E7EB' }}
                                    resizeMode="cover"
                                  />
                                  <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#6B7280', marginTop: 4, textAlign: 'center' }}>
                                    Back Side
                                  </Text>
                                </TouchableOpacity>
                              ) : null}
                            </View>
                          </View>
                        );
                      })()}

                      {onOpenKycVerify && (
                        <TouchableOpacity
                          style={[
                            styles.outlineOrangeBtn,
                            { marginTop: 10, flex: 0, borderColor: '#ea580c' },
                          ]}
                          onPress={() => onOpenKycVerify(tenant)}
                        >
                          <Text style={styles.outlineOrangeBtnText}>
                            ⚡ {tenant.aadhaarVerified ? 'Update Aadhaar / Photos' : 'Verify Aadhaar & Add Photos'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ) : (
                    <View>
                      <Text style={styles.fieldLabel}>FULL NAME</Text>
                      <TextInput style={styles.textInput} value={editTenantName} onChangeText={setEditTenantName} />
                      <Text style={styles.fieldLabel}>MOBILE PHONE</Text>
                      <TextInput style={styles.textInput} value={editTenantPhone} onChangeText={setEditTenantPhone} keyboardType="phone-pad" />
                      {setEditFatherName ? (
                        <>
                          <Text style={styles.fieldLabel}>FATHER&apos;S NAME (OPTIONAL)</Text>
                          <TextInput
                            style={styles.textInput}
                            value={editFatherName}
                            onChangeText={setEditFatherName}
                            placeholder="e.g. Suresh Kumar"
                          />
                        </>
                      ) : null}
                      {setEditAlternatePhone ? (
                        <>
                          <Text style={styles.fieldLabel}>ALTERNATE / PARENT PHONE (OPTIONAL)</Text>
                          <TextInput
                            style={styles.textInput}
                            value={editAlternatePhone}
                            onChangeText={setEditAlternatePhone}
                            keyboardType="phone-pad"
                            placeholder="e.g. 9876543210"
                          />
                        </>
                      ) : null}
                      <Text style={styles.fieldLabel}>MONTHLY RENT (₹)</Text>
                      <TextInput style={styles.textInput} value={editMonthlyRent} onChangeText={setEditMonthlyRent} keyboardType="numeric" />
                      <Text style={styles.fieldLabel}>EMERGENCY CONTACT</Text>
                      <TextInput style={styles.textInput} value={editEmergencyContact} onChangeText={setEditEmergencyContact} keyboardType="phone-pad" />

                      <Text style={styles.fieldLabel}>{editIdProofType === 'AADHAAR' ? 'AADHAAR (12 DIGITS)' : 'PAN (10 CHARS)'}</Text>
                      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
                        {(['AADHAAR', 'PAN'] as const).map((t) => (
                          <TouchableOpacity
                            key={t}
                            onPress={() => setEditIdProofType(t)}
                            style={[styles.bedChip, editIdProofType === t && styles.bedChipActive]}
                          >
                            <Text style={[styles.bedChipText, editIdProofType === t && { color: '#FF6B00' }]}>{t}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TextInput
                        style={styles.textInput}
                        value={editIdProofNumber}
                        onChangeText={(v) =>
                          setEditIdProofNumber(
                            editIdProofType === 'AADHAAR'
                              ? v.replace(/\D/g, '').slice(0, 12)
                              : v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10)
                          )
                        }
                      />
                      {editIdProofType === 'AADHAAR' && editIdProofNumber.length > 0 && (
                        <Text style={{ fontSize: 11, fontWeight: '700', color: validateVerhoeffAadhaar(editIdProofNumber).isValid ? '#16A34A' : '#DC2626', marginBottom: 6 }}>
                          {validateVerhoeffAadhaar(editIdProofNumber).isValid ? '✓ Valid Aadhaar' : validateVerhoeffAadhaar(editIdProofNumber).message}
                        </Text>
                      )}
                      {setEditAadhaarFrontPhoto && setEditAadhaarBackPhoto ? (
                        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8, marginBottom: 6 }}>
                          <TouchableOpacity
                            style={[styles.bedChip, { flex: 1, alignItems: 'center' }]}
                            onPress={async () => {
                              const img = await pickImageFromDevice();
                              if (img) setEditAadhaarFrontPhoto(img);
                            }}
                          >
                            <Text style={styles.bedChipText}>
                              {editAadhaarFrontPhoto ? '✓ Front Added (Change)' : '+ Aadhaar Front (Opt.)'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.bedChip, { flex: 1, alignItems: 'center' }]}
                            onPress={async () => {
                              const img = await pickImageFromDevice();
                              if (img) setEditAadhaarBackPhoto(img);
                            }}
                          >
                            <Text style={styles.bedChipText}>
                              {editAadhaarBackPhoto ? '✓ Back Added (Change)' : '+ Aadhaar Back (Opt.)'}
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ) : null}
                      <TouchableOpacity
                        style={[styles.solidOrangeBtn, { marginTop: 10, flex: 0 }, savingEdit && { opacity: 0.6 }]}
                        disabled={savingEdit}
                        onPress={async () => {
                          await onSaveEdit();
                          setShowEditPanel(false);
                        }}
                      >
                        <Text style={styles.solidOrangeBtnText}>{savingEdit ? 'Saving...' : 'Save Profile Changes'}</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}

              {/* ══════════════════ TAB 4: ACTIVITY (VERTICAL TIMELINE) ══════════════════ */}
              {activeTab === 'Activity' && (
                <>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#4B5563', letterSpacing: 0.6 }}>TIMELINE</Text>
                    <TouchableOpacity
                      onPress={() =>
                        setActivityFilter((prev) =>
                          prev === 'ALL' ? 'PAYMENTS' : prev === 'PAYMENTS' ? 'STAY' : 'ALL'
                        )
                      }
                      activeOpacity={0.75}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#EA580C' }}>
                        Filter: {activityFilter === 'ALL' ? 'All ▾' : activityFilter === 'PAYMENTS' ? 'Payments ▾' : 'Stay ▾'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <View style={styles.collectionCard}>
                    {timelineEvents.map((ev, idx) => {
                      const isLast = idx === timelineEvents.length - 1;
                      return (
                        <View key={ev.id} style={{ flexDirection: 'row', gap: 12 }}>
                          <View style={{ alignItems: 'center', width: 28 }}>
                            <View
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: 14,
                                backgroundColor: ev.tone === 'GREEN' ? '#DCFCE7' : '#FFF4ED',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              {ev.tone === 'GREEN' ? (
                                <CheckCircleIcon size={15} color="#16A34A" />
                              ) : (
                                <UserProfileSvgIcon size={14} color="#FF6B00" />
                              )}
                            </View>
                            {!isLast && (
                              <View style={{ width: 1.5, flex: 1, minHeight: 24, backgroundColor: '#E5E7EB', marginVertical: 4 }} />
                            )}
                          </View>
                          <View style={{ flex: 1, paddingBottom: isLast ? 2 : 16 }}>
                            <Text style={{ fontSize: 14, fontWeight: '700', color: '#111827' }}>{ev.title}</Text>
                            <Text style={{ fontSize: 12, color: '#4B5563', marginTop: 2 }}>{ev.subtitle}</Text>
                            <Text style={{ fontSize: 11, color: '#9CA3AF', marginTop: 2 }}>{ev.date}</Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </>
              )}

              {/* ══════════════════ TAB 5: AGREEMENT ══════════════════ */}
              {activeTab === 'Agreement' && (
                <View style={styles.peachAgreementCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <CalendarSvgIcon size={17} color="#111827" />
                    <Text style={styles.agreementTitle}>11-Month Digital Rental Agreement</Text>
                  </View>
                  <Text style={{ fontSize: 12, color: '#4B5563', marginBottom: 14 }}>
                    Preview, download PDF, or share the digital rental agreement directly with {tenant.fullName} on WhatsApp.
                  </Text>
                  <View style={styles.twoColBtns}>
                    {isActive && (
                      <TouchableOpacity style={styles.outlineDangerBtn} onPress={() => onCheckout(tenant)}>
                        <Text style={styles.outlineDangerBtnText}>Exit / Check Out</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity style={styles.solidOrangeBtn} onPress={() => onOpenAgreement(tenant)}>
                      <Text style={styles.solidOrangeBtnText}>View / Share PDF</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </ScrollView>
          ) : (
            /* ═══════════════════════════════════════════════════════════
             * SCREEN 2: RECORD PAYMENT SCREEN
             * ═══════════════════════════════════════════════════════════ */
            <View style={{ flex: 1, backgroundColor: '#F8F9FA' }}>
              <View style={styles.rpHeader}>
                <TouchableOpacity onPress={() => setScreen('PROFILE')} style={styles.rpBackBtn} activeOpacity={0.75}>
                  <Text style={{ fontSize: 22, color: '#111827', fontWeight: '600' }}>‹</Text>
                </TouchableOpacity>
                <Text style={styles.rpHeaderTitle}>Record Payment</Text>
                <View style={{ width: 36 }} />
              </View>

              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 16, paddingBottom: 100 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                <View style={styles.rpCard}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={styles.avatarCircle}>
                      <Text style={styles.avatarInitials}>{initials}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tenantName} numberOfLines={1}>{tenant.fullName}</Text>
                      <Text style={styles.tenantSubtitle} numberOfLines={1}>{subLabel}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.rpWhatsAppIconBtn}
                      onPress={openDirectWhatsAppChat}
                      activeOpacity={0.85}
                    >
                      <WhatsAppSvgIcon size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.rpCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <View>
                      <Text style={styles.rpRowTitle}>Monthly Rent ({monthLabel})</Text>
                      <Text style={styles.rpRowSub}>Paid: ₹{summary.paidRent.toLocaleString('en-IN')}</Text>
                    </View>
                    <Text style={styles.rpRowAmount}>₹{summary.totalRent.toLocaleString('en-IN')}</Text>
                  </View>
                  <View style={styles.rpDivider} />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={[styles.rpRowTitle, { fontWeight: '800' }]}>Net receivable</Text>
                    <Text style={[styles.rpRowAmount, { fontWeight: '900' }]}>
                      ₹{summary.dueRent.toLocaleString('en-IN')}
                    </Text>
                  </View>
                </View>

                <View style={styles.rpCard}>
                  <Text style={styles.rpCardHeading}>I&apos;m receiving</Text>
                  <View style={styles.dashedAmountBox}>
                    <Text style={styles.dashedRupee}>₹</Text>
                    <TextInput
                      style={styles.dashedAmountInput}
                      value={manualPayAmount}
                      onChangeText={(v) => setManualPayAmount(v.replace(/\D/g, ''))}
                      keyboardType="numeric"
                      placeholder={String(summary.dueRent > 0 ? summary.dueRent : summary.totalRent)}
                      placeholderTextColor="#9CA3AF"
                    />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: paymentStatusLabel === 'Fully paid' ? '#0D9488' : '#0284C7' }}>
                      {paymentStatusLabel}
                    </Text>
                    <TouchableOpacity onPress={() => setShowBreakup((p) => !p)}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#FF6B00' }}>
                        {showBreakup ? 'Hide breakup ▴' : 'View breakup ›'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {showBreakup && (
                    <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F3F4F6', gap: 4 }}>
                      <View style={styles.breakupRow}>
                        <Text style={styles.breakupLabel}>Monthly Rent</Text>
                        <Text style={styles.breakupVal}>₹{baseRent.toLocaleString('en-IN')}</Text>
                      </View>
                      {elecAmt > 0 && (
                        <View style={styles.breakupRow}>
                          <Text style={styles.breakupLabel}>Electricity Bill</Text>
                          <Text style={styles.breakupVal}>₹{elecAmt.toLocaleString('en-IN')}</Text>
                        </View>
                      )}
                      <View style={styles.breakupRow}>
                        <Text style={styles.breakupLabel}>Already Paid</Text>
                        <Text style={[styles.breakupVal, { color: '#16A34A' }]}>₹{summary.paidRent.toLocaleString('en-IN')}</Text>
                      </View>
                    </View>
                  )}

                  <View style={[styles.rpDivider, { marginVertical: 12 }]} />
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontSize: 13, color: '#4B5563', fontWeight: '600' }}>Collection date</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 13, color: '#111827', fontWeight: '700' }}>{formatTodayShort()}</Text>
                      <CalendarSvgIcon size={14} color="#6B7280" />
                    </View>
                  </View>
                </View>

                <View style={styles.rpCard}>
                  <Text style={styles.rpCardHeading}>Collection mode *</Text>
                  <View style={styles.modeGrid}>
                    {[
                      { id: 'CASH' as const, label: 'Cash', icon: <CashNoteSvgIcon size={22} /> },
                      { id: 'GPAY' as const, label: 'GPay', icon: <GooglePayLogo size={22} /> },
                      { id: 'PHONEPE' as const, label: 'PhonePe', icon: <PhonePeLogo size={22} /> },
                      { id: 'NETBANKING' as const, label: 'Netbanking', icon: <BankSvgIcon size={20} /> },
                    ].map((m) => {
                      const sel = collectionMode === m.id;
                      return (
                        <TouchableOpacity
                          key={m.id}
                          style={[styles.modeBox, sel && styles.modeBoxActive]}
                          onPress={() => handleSelectCollectionMode(m.id)}
                          activeOpacity={0.8}
                        >
                          <View style={styles.modeIconWrap}>{m.icon}</View>
                          <Text style={[styles.modeLabel, sel && { color: '#FF6B00', fontWeight: '800' }]} numberOfLines={1}>
                            {m.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.rpCard}
                  onPress={async () => {
                    const img = await pickImageFromDevice();
                    if (img) setAttachmentUri(img);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: '#111827' }}>
                      {attachmentUri ? '✓ Payment screenshot attached' : 'Upload attachments'}
                    </Text>
                    <UploadSvgIcon size={18} color="#FF6B00" />
                  </View>
                  {attachmentUri ? (
                    <Image source={{ uri: attachmentUri }} style={{ width: '100%', height: 90, borderRadius: 10, marginTop: 10 }} resizeMode="cover" />
                  ) : null}
                </TouchableOpacity>
              </ScrollView>

              <View style={styles.stickyFooter}>
                <TouchableOpacity
                  style={[styles.stickyCtaBtn, recordingPayment && { opacity: 0.7 }]}
                  disabled={recordingPayment}
                  onPress={async () => {
                    await onRecordPayment();
                    await loadPaymentHistory(tenant);
                    setScreen('PROFILE');
                  }}
                  activeOpacity={0.88}
                >
                  {recordingPayment ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.stickyCtaText}>Record payment</Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        </KeyboardAvoidingView>

        {/* ─── POPUP MODAL: SHIFT ROOM & BED ─── */}
        <Modal
          visible={showShiftModal}
          transparent
          statusBarTranslucent={false}
          animationType="fade"
          onRequestClose={() => setShowShiftModal(false)}
        >
          <KeyboardAvoidingView style={styles.popupBackdrop} behavior="padding">
            <View style={styles.popupCard}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <SwapSvgIcon size={18} color="#FF6B00" />
                  <Text style={{ fontSize: 16, fontWeight: '800', color: '#111827' }}>
                    Shift Room &amp; Bed
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setShowShiftModal(false)} style={styles.popupCloseBtn}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: '#4B5563' }}>✕</Text>
                </TouchableOpacity>
              </View>

              <Text style={{ fontSize: 12, color: '#6B7280', marginBottom: 12 }}>
                Transfer {tenant.fullName} to any vacant room or bed and update monthly rent.
              </Text>

              <Text style={styles.fieldLabel}>SELECT VACANT ROOM / BED</Text>
              {availableBeds.filter((b) => b.bed.id !== tenant.bedId).length === 0 ? (
                <Text style={{ fontSize: 12, color: '#DC2626', marginBottom: 10 }}>
                  No vacant beds available in this property.
                </Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                  {availableBeds
                    .filter((b) => b.bed.id !== tenant.bedId)
                    .map((b) => {
                      const sel = shiftSelectedBedId === b.bed.id;
                      return (
                        <TouchableOpacity
                          key={b.bed.id}
                          style={[styles.bedChip, sel && styles.bedChipActive]}
                          onPress={() => {
                            setShiftSelectedBedId(b.bed.id);
                            if (b.rentPaise) setShiftNewRent(String(b.rentPaise / 100));
                          }}
                        >
                          <Text style={[styles.bedChipText, sel && { color: '#FF6B00' }]}>
                            Room {b.roomNumber} • {b.bed.bedLabel}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                </ScrollView>
              )}

              <Text style={styles.fieldLabel}>MONTHLY RENT FOR NEW BED (₹)</Text>
              <TextInput
                style={styles.textInput}
                value={shiftNewRent}
                onChangeText={setShiftNewRent}
                keyboardType="numeric"
                placeholder="8500"
              />

              {setShiftDate && (
                <View style={{ marginTop: 12 }}>
                  <Text style={styles.fieldLabel}>RENT EFFECTIVE FROM DATE (YYYY-MM-DD)</Text>
                  <TextInput
                    style={styles.textInput}
                    value={shiftDate || ''}
                    onChangeText={setShiftDate}
                    placeholder="YYYY-MM-DD"
                  />
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                    <TouchableOpacity
                      onPress={() => setShiftDate(new Date().toISOString().split('T')[0])}
                      style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fed7aa' }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#ea580c' }}>Today</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => {
                        const d = new Date();
                        const nextMonthFirst = new Date(d.getFullYear(), d.getMonth() + 1, 1);
                        const yyyy = nextMonthFirst.getFullYear();
                        const mm = String(nextMonthFirst.getMonth() + 1).padStart(2, '0');
                        setShiftDate(`${yyyy}-${mm}-01`);
                      }}
                      style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0' }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569' }}>1st Next Month</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              <TouchableOpacity
                style={[styles.solidOrangeBtn, { marginTop: 14, flex: 0 }, (!shiftSelectedBedId || shiftingBed) && { opacity: 0.5 }]}
                disabled={!shiftSelectedBedId || shiftingBed}
                onPress={async () => {
                  await onConfirmShift();
                  setShowShiftModal(false);
                }}
              >
                <Text style={styles.solidOrangeBtnText}>
                  {shiftingBed ? 'Shifting...' : 'Confirm Bed Shift'}
                </Text>
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Fullscreen Document Photo Zoom Modal */}
        <Modal
          visible={!!previewDocUri}
          transparent
          animationType="fade"
          onRequestClose={() => setPreviewDocUri(null)}
        >
          <View style={styles.popupBackdrop}>
            <View style={[styles.popupCard, { padding: 14 }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={{ fontSize: 15, fontWeight: '800', color: '#111827' }}>Aadhaar Document Photo</Text>
                <TouchableOpacity onPress={() => setPreviewDocUri(null)} style={styles.popupCloseBtn}>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: '#4B5563' }}>✕</Text>
                </TouchableOpacity>
              </View>
              {previewDocUri ? (
                <Image
                  source={{ uri: previewDocUri }}
                  style={{ width: '100%', height: 320, borderRadius: 12, backgroundColor: '#F3F4F6' }}
                  resizeMode="contain"
                />
              ) : null}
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
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 34) + 6 : 0,
    paddingBottom: Platform.OS === 'android' ? 30 : 0,
  },
  scrollBody: { flex: 1, backgroundColor: '#FFFFFF' },
  topNavRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  backCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F8F9FA',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backCircleText: { fontSize: 22, color: '#111827', fontWeight: '600', lineHeight: 24 },
  profileHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
  avatarCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#FF6B00',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FED7AA',
  },
  avatarInitials: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  tenantName: { fontSize: 20, fontWeight: '800', color: '#111827' },
  tenantSubtitle: { fontSize: 13, color: '#6B7280', marginTop: 2, fontWeight: '500' },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  statusPillGreen: { backgroundColor: '#DCFCE7' },
  statusPillRed: { backgroundColor: '#FEE2E2' },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  peachUnitBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFF4ED',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FFEDD5',
    marginBottom: 12,
  },
  unitIconBox: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  unitTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  unitPhone: { fontSize: 12, color: '#6B7280', marginTop: 2, fontWeight: '500' },
  switchBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FDBA74' },
  switchBtnText: { fontSize: 12, fontWeight: '700', color: '#FF6B00' },
  commRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  callBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callBtnText: { fontSize: 14, fontWeight: '700', color: '#111827' },
  whatsappBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#16A34A',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whatsappBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  tabBarScroll: { borderBottomWidth: 1, borderBottomColor: '#E5E7EB', marginBottom: 16 },
  tabBar: { flexDirection: 'row', gap: 20 },
  tabItem: { paddingBottom: 10, position: 'relative' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#6B7280' },
  tabTextActive: { color: '#111827', fontWeight: '800' },
  tabIndicator: { position: 'absolute', bottom: -1, left: 0, right: 0, height: 3, backgroundColor: '#FF6B00', borderRadius: 2 },
  peachAgreementCard: {
    backgroundColor: '#FFF4ED',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FFEDD5',
    marginBottom: 14,
  },
  agreementTitle: { fontSize: 14, fontWeight: '700', color: '#111827', flex: 1 },
  twoColBtns: { flexDirection: 'row', gap: 10 },
  outlineDangerBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#EF4444',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineDangerBtnText: { fontSize: 13, fontWeight: '700', color: '#DC2626' },
  outlineOrangeBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#FF6B00',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outlineOrangeBtnText: { fontSize: 13, fontWeight: '700', color: '#FF6B00' },
  solidOrangeBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#FF6B00',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidOrangeBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  rentCard: { backgroundColor: '#F8F9FA', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 18 },
  rentCardHeader: { fontSize: 14, fontWeight: '700', color: '#111827' },
  rentBigAmount: { fontSize: 28, fontWeight: '900', color: '#111827', marginBottom: 4 },
  rentSubBreakdown: { fontSize: 12, color: '#4B5563', fontWeight: '600', marginBottom: 14 },
  sectionHeading: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 10 },
  premiumListCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    marginBottom: 10,
  },
  kpiRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  kpiCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 12,
  },
  kpiIconBadge: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  kpiValue: { fontSize: 17, fontWeight: '900', marginBottom: 2 },
  kpiLabel: { fontSize: 11, fontWeight: '600', color: '#6B7280' },
  collectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 16,
    marginBottom: 12,
  },
  collectionTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  collectionSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  collectionDate: { fontSize: 11, color: '#9CA3AF', marginTop: 3 },
  collectionAmt: { fontSize: 16, fontWeight: '900', color: '#16A34A' },
  collectionFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  collectionMethod: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  manageTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  manageSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  chevron: { fontSize: 22, color: '#9CA3AF', fontWeight: '600' },
  fieldLabel: { fontSize: 10, fontWeight: '800', color: '#6B7280', marginTop: 8, marginBottom: 4 },
  textInput: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 13, color: '#111827' },
  bedChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E7EB', marginRight: 8 },
  bedChipActive: { borderColor: '#FF6B00', backgroundColor: '#FFF4ED' },
  bedChipText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  deleteLinkBtn: { marginTop: 12, paddingVertical: 12, alignItems: 'center' },
  deleteLinkText: { fontSize: 14, fontWeight: '700', color: '#DC2626' },
  breakupRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  breakupLabel: { fontSize: 12, color: '#4B5563', fontWeight: '600' },
  breakupVal: { fontSize: 12, color: '#111827', fontWeight: '700' },
  rpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  rpBackBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  rpHeaderTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  rpCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E5E7EB', marginBottom: 12 },
  rpWhatsAppIconBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#16A34A', alignItems: 'center', justifyContent: 'center' },
  rpRowTitle: { fontSize: 14, fontWeight: '700', color: '#111827' },
  rpRowSub: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  rpRowAmount: { fontSize: 15, fontWeight: '700', color: '#111827' },
  rpDivider: { height: 1, backgroundColor: '#E5E7EB', marginVertical: 12 },
  rpCardHeading: { fontSize: 14, fontWeight: '800', color: '#111827', marginBottom: 12 },
  dashedAmountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#9CA3AF',
    borderRadius: 14,
    backgroundColor: '#F8F9FA',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  dashedRupee: { fontSize: 24, fontWeight: '800', color: '#111827', marginRight: 4 },
  dashedAmountInput: { fontSize: 26, fontWeight: '900', color: '#111827', minWidth: 90, textAlign: 'center', padding: 0 },
  modeGrid: { flexDirection: 'row', gap: 8 },
  modeBox: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modeBoxActive: { borderColor: '#FF6B00', backgroundColor: '#FFF4ED', borderWidth: 1.5 },
  modeIconWrap: { height: 26, justifyContent: 'center', alignItems: 'center' },
  modeLabel: { fontSize: 11, fontWeight: '700', color: '#374151' },
  stickyFooter: { backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#E5E7EB' },
  stickyCtaBtn: { backgroundColor: '#FF6B00', borderRadius: 99, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  stickyCtaText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  popupBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  popupCard: { width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: '#E5E7EB' },
  popupCloseBtn: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#F3F4F6', alignItems: 'center', justifyContent: 'center' },
});
