import { Alert, Linking, Platform } from 'react-native';
import { apiClient } from '../api/client';
import { emitDataChanged } from '../utils/appEvents';
import { safeStorage } from '../utils/safeStorage';
import { logActivity } from './activityLogService';
import { fastDataCache } from './dataCache';
import { getAllMonthlyBills, getMonthlyBill, saveMonthlyBill } from './monthlyBillService';
import { PaymentReceiptData, Tenant } from '../types';

export interface OwnerPayoutDetails {
  upiId: string;
  upiVerified: boolean;
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
}

export interface UpiProofItem {
  id: string;
  token: string;
  tenantId: string;
  propertyId?: string;
  propertyName: string;
  tenantName: string;
  tenantPhone?: string;
  roomLabel: string;
  billingMonth: string;
  amountPaise: number;
  amountRupees: number;
  utrNumber: string;
  payerUpiApp: string;
  screenshotData?: string | null;
  hasScreenshot?: boolean;
  tenantNote?: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  rejectionReason?: string | null;
  receiptNumber?: string | null;
  submittedAt?: string | null;
  reviewedAt?: string | null;
}

export interface PayLinkResult {
  token: string;
  payUrl: string;
  upiUri: string;
  upiId: string;
  ownerName: string;
  propertyName: string;
  tenantName: string;
  roomLabel: string;
  billingMonth: string;
  amountPaise: number;
  amountRupees: number;
  breakdown?: string;
  status: string;
}

export interface WhatsAppPayLinkDispatchResult {
  token: string;
  payUrl: string;
  deliveredViaGateway: boolean;
  gatewayNote?: string;
  shareMessage: string;
  whatsappDeepLink: string;
}

const PAYOUT_STORAGE_KEY = '@staynest_owner_payout_details';
const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

export const validateUpiId = (upiId: string): boolean => {
  return UPI_REGEX.test(upiId.trim());
};

/**
 * Strips spaces/dashes, takes last 10 digits, and prepends '91' for wa.me links.
 */
export const normalizeIndianPhone = (phone: string): string => {
  const digits = (phone || '').replace(/\D/g, '');
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  return last10.length === 10 ? `91${last10}` : digits;
};

export const getOwnerPayoutDetails = async (): Promise<OwnerPayoutDetails> => {
  const fallback: OwnerPayoutDetails = {
    upiId: '',
    upiVerified: false,
    accountHolderName: '',
    bankName: '',
    accountNumber: '',
    ifscCode: '',
  };

  try {
    const raw = await safeStorage.getItem(PAYOUT_STORAGE_KEY);
    if (raw) {
      return { ...fallback, ...JSON.parse(raw) };
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      const webRaw = window.localStorage.getItem('staynest_owner_payout_details');
      if (webRaw) {
        return { ...fallback, ...JSON.parse(webRaw) };
      }
    }
  } catch {
    // ignore
  }
  return fallback;
};

export const saveOwnerPayoutDetails = async (details: OwnerPayoutDetails): Promise<void> => {
  const serialized = JSON.stringify(details);
  await safeStorage.setItem(PAYOUT_STORAGE_KEY, serialized);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem('staynest_owner_payout_details', serialized);
    } catch {}
  }
};

export const syncOwnerPayoutFromBackend = async (): Promise<OwnerPayoutDetails> => {
  const local = await getOwnerPayoutDetails();
  try {
    const remote = await apiClient<{
      upiId?: string;
      businessName?: string;
      bankAccountNumber?: string;
      bankIfsc?: string;
    }>('/owner/payout-profile');

    const remoteUpi = (remote?.upiId || '').trim();
    if (remoteUpi) {
      const merged: OwnerPayoutDetails = {
        ...local,
        upiId: remoteUpi,
        upiVerified: validateUpiId(remoteUpi),
        accountHolderName: remote?.businessName || local.accountHolderName,
        accountNumber: remote?.bankAccountNumber || local.accountNumber,
        ifscCode: remote?.bankIfsc || local.ifscCode,
      };
      await saveOwnerPayoutDetails(merged);
      return merged;
    }

    // Backfill DB if owner previously saved UPI locally before backend sync existed
    if (local.upiId && validateUpiId(local.upiId)) {
      apiClient('/owner/payout-profile', {
        method: 'PUT',
        body: JSON.stringify({ upiId: local.upiId.trim() }),
      }).catch(() => {});
    }
  } catch {
    // fallback cleanly to local storage when offline
  }
  return local;
};

export const persistOwnerPayoutProfile = async (details: OwnerPayoutDetails): Promise<OwnerPayoutDetails> => {
  const cleaned: OwnerPayoutDetails = {
    ...details,
    upiId: details.upiId.trim(),
    upiVerified: validateUpiId(details.upiId),
  };
  await saveOwnerPayoutDetails(cleaned);
  await apiClient('/owner/payout-profile', {
    method: 'PUT',
    body: JSON.stringify({
      upiId: cleaned.upiId,
      businessName: cleaned.accountHolderName,
      bankAccountNumber: cleaned.accountNumber,
      bankIfsc: cleaned.ifscCode,
    }),
  });
  return cleaned;
};

export const createOwnerPayLink = async (payload: {
  tenantId: string;
  tenantName: string;
  tenantPhone?: string;
  propertyId?: string;
  propertyName: string;
  ownerName?: string;
  roomLabel: string;
  billingMonth: string;
  amountRupees: number;
  breakdown?: string;
  upiId?: string;
}): Promise<PayLinkResult> => {
  return apiClient<PayLinkResult>('/owner/upi-pay-links', {
    method: 'POST',
    body: JSON.stringify({
      ...payload,
      amountPaise: Math.max(100, Math.round(payload.amountRupees * 100)),
    }),
  });
};

export const dispatchOwnerPayLinkWhatsApp = async (
  token: string,
  phone: string
): Promise<WhatsAppPayLinkDispatchResult> => {
  return apiClient<WhatsAppPayLinkDispatchResult>(`/owner/upi-pay-links/${encodeURIComponent(token)}/send-whatsapp`, {
    method: 'POST',
    body: JSON.stringify({ phone }),
  });
};

export const listOwnerUpiProofs = async (
  status: 'ALL' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' = 'ALL'
): Promise<{ pendingCount: number; proofs: UpiProofItem[] }> => {
  try {
    const res = await apiClient<{ pendingCount?: number; proofs?: UpiProofItem[] }>(
      `/owner/upi-proofs?status=${encodeURIComponent(status)}`
    );
    return {
      pendingCount: typeof res?.pendingCount === 'number' ? res.pendingCount : 0,
      proofs: Array.isArray(res?.proofs) ? res.proofs : [],
    };
  } catch {
    return { pendingCount: 0, proofs: [] };
  }
};

export const approveOwnerUpiProof = async (
  proofId: string,
  amountPaidPaise?: number
): Promise<{ approved: boolean; receiptNumber: string; proof: UpiProofItem }> => {
  return apiClient(`/owner/upi-proofs/${encodeURIComponent(proofId)}/approve`, {
    method: 'POST',
    body: JSON.stringify(amountPaidPaise ? { amountPaidPaise } : {}),
  });
};

export const rejectOwnerUpiProof = async (
  proofId: string,
  reason: string
): Promise<{ rejected: boolean; reason: string; proof: UpiProofItem }> => {
  return apiClient(`/owner/upi-proofs/${encodeURIComponent(proofId)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  });
};

/**
 * Reconciles an approved UPI proof across local AsyncStorage/localStorage monthly bills,
 * paid caches, activity log, and cross-screen state, returning the updated Tenant list & receipt.
 */
export const reconcileApprovedUpiProofLocally = async ({
  proof,
  receiptNumber,
  tenants,
  selectedMonth,
  monthLabel,
  ownerName,
  ownerPhone,
}: {
  proof: UpiProofItem;
  receiptNumber: string;
  tenants: Tenant[];
  selectedMonth: string;
  monthLabel?: string;
  ownerName?: string;
  ownerPhone?: string;
}): Promise<{
  updatedTenants: Tenant[];
  receiptData: PaymentReceiptData;
}> => {
  const payRupees = Math.max(1, Math.round((proof.amountPaise || 0) / 100));
  const matchedTenant = tenants.find(
    (t) =>
      t.id === proof.tenantId ||
      (proof.tenantPhone && t.phone && normalizeIndianPhone(t.phone) === normalizeIndianPhone(proof.tenantPhone))
  );

  const targetId = matchedTenant?.id || proof.tenantId;
  const targetPhone = matchedTenant?.phone || proof.tenantPhone || '';
  const cleanPhone = targetPhone.replace(/[^0-9]/g, '');
  const totalRent = matchedTenant?.monthlyRentPaise
    ? Math.round(matchedTenant.monthlyRentPaise / 100)
    : payRupees;
  const currentDue = matchedTenant
    ? typeof matchedTenant.outstandingPaise === 'number'
      ? Math.round(matchedTenant.outstandingPaise / 100)
      : matchedTenant.rentStatus === 'PAID'
        ? 0
        : totalRent
    : payRupees;
  const remainingDue = Math.max(0, currentDue - payRupees);
  const newStatus: 'PAID' | 'PARTIALLY_PAID' = remainingDue === 0 ? 'PAID' : 'PARTIALLY_PAID';

  const existingBills = await getAllMonthlyBills().catch(() => []);
  const existingBill = getMonthlyBill(existingBills, targetId, selectedMonth);
  const billTotal = existingBill?.totalPayable ?? totalRent;
  const billPaid = Math.min(billTotal, (existingBill?.paidAmount ?? Math.max(0, totalRent - currentDue)) + payRupees);
  await saveMonthlyBill({
    id: existingBill?.id || `bill-${targetId}-${selectedMonth}`,
    tenancyId: targetId,
    propertyId: matchedTenant?.propertyId || proof.propertyId,
    billingMonth: selectedMonth,
    prevReading: existingBill?.prevReading ?? 0,
    currReading: existingBill?.currReading ?? 0,
    units: existingBill?.units ?? 0,
    ratePerUnit: existingBill?.ratePerUnit ?? 8,
    electricityAmount: existingBill?.electricityAmount ?? 0,
    electricityPaid: existingBill?.electricityPaid ?? 0,
    baseRent: existingBill?.baseRent ?? totalRent,
    maintenanceAmount: existingBill?.maintenanceAmount ?? 0,
    totalPayable: billTotal,
    paidAmount: billPaid,
    status: billPaid >= billTotal ? 'PAID' : 'PARTIALLY_PAID',
    isDirectAmount: existingBill?.isDirectAmount ?? true,
    updatedAt: new Date().toISOString(),
  }).catch(() => {});

  const updatedTenants: Tenant[] = tenants.map((t) => {
    if (t.id !== targetId) return t;
    return {
      ...t,
      outstandingPaise: remainingDue * 100,
      rentStatus: newStatus,
      _localPaymentUpdatedAt: Date.now(),
    } as any;
  });

  try {
    if (remainingDue === 0) {
      await safeStorage.setItem(`@staynest_paid_${targetId}`, 'PAID');
      if (cleanPhone) await safeStorage.setItem(`@staynest_paid_${cleanPhone}`, 'PAID');
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('staynest_cached_tenants', JSON.stringify(updatedTenants));
      if (remainingDue === 0) {
        window.localStorage.setItem(`staynest_paid_${targetId}`, 'PAID');
        if (cleanPhone) window.localStorage.setItem(`staynest_paid_${cleanPhone}`, 'PAID');
      }
    }
    const storedCustomStr = await safeStorage.getItem('@staynest_custom_tenants');
    const customList: Tenant[] = storedCustomStr ? JSON.parse(storedCustomStr) : [];
    const updatedTarget = updatedTenants.find((t) => t.id === targetId);
    if (updatedTarget) {
      await safeStorage.setItem(
        '@staynest_custom_tenants',
        JSON.stringify([updatedTarget, ...customList.filter((ct) => ct.id !== targetId)])
      );
    }
  } catch {}

  await logActivity({
    propertyId: matchedTenant?.propertyId || proof.propertyId,
    type: 'RENT_PAID',
    title: `UPI verified from ${proof.tenantName}`,
    subtitle: `${proof.roomLabel || 'Room'} • ${proof.payerUpiApp || 'UPI'} (UTR ${proof.utrNumber})`,
    amountRupees: payRupees,
  }).catch(() => {});

  fastDataCache.invalidateAll();
  emitDataChanged();

  const receiptData: PaymentReceiptData = {
    receiptNumber: receiptNumber || `REC-UPI-${proof.utrNumber.slice(-4)}`,
    tenantName: proof.tenantName,
    tenantPhone: targetPhone,
    propertyName: proof.propertyName || matchedTenant?.propertyName || 'StayNests PG',
    roomNumber: matchedTenant?.roomNumber || proof.roomLabel,
    amountPaise: payRupees * 100,
    paymentMethod: `${proof.payerUpiApp || 'UPI'} (UTR ${proof.utrNumber})`,
    paymentDate: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
    rentMonth: monthLabel || proof.billingMonth || selectedMonth,
    outstandingBalancePaise: remainingDue * 100,
    ownerName: ownerName || 'Property Manager',
    ownerPhone: ownerPhone || '',
  };

  return { updatedTenants, receiptData };
};

/**
 * Generates a real tracked StayNests Pay Link (/pay/<token>) and delivers/shares via WhatsApp.
 */
export const shareRentPayLinkWorkflow = async ({
  tenant,
  propertyName,
  ownerName,
  billingMonthLabel,
  dueRupees,
  breakdown,
  onMissingUpi,
}: {
  tenant: Tenant;
  propertyName: string;
  ownerName: string;
  billingMonthLabel: string;
  dueRupees: number;
  breakdown?: string;
  onMissingUpi?: () => void;
}): Promise<WhatsAppPayLinkDispatchResult | null> => {
  if (dueRupees <= 0) {
    Alert.alert('✓ No Pending Due', `${tenant.fullName} has ₹0 pending due.`);
    return null;
  }

  const payout = await syncOwnerPayoutFromBackend();
  const upiId = (payout.upiId || '').trim();
  if (!upiId || !validateUpiId(upiId)) {
    Alert.alert(
      'Add Your UPI ID First',
      'To receive 0%-fee direct UPI rent with UTR tracking, save your PhonePe / GPay / Paytm UPI ID in Profile -> Payout Settings.',
      [
        { text: 'Cancel', style: 'cancel' },
        ...(onMissingUpi ? [{ text: 'Add UPI ID', onPress: onMissingUpi }] : []),
      ]
    );
    return null;
  }

  const roomLabel = tenant.bedLabel === 'Unit'
    ? `Flat ${tenant.roomNumber || '101'}`
    : `Room ${tenant.roomNumber || '101'}${tenant.bedLabel ? ` (${tenant.bedLabel})` : ''}`;

  const linkRes = await createOwnerPayLink({
    tenantId: tenant.id,
    tenantName: tenant.fullName,
    tenantPhone: tenant.phone,
    propertyId: tenant.propertyId,
    propertyName,
    ownerName,
    roomLabel,
    billingMonth: billingMonthLabel,
    amountRupees: dueRupees,
    breakdown: breakdown || `Rent ₹${dueRupees.toLocaleString('en-IN')}`,
    upiId,
  });

  const dispatchRes = await dispatchOwnerPayLinkWhatsApp(linkRes.token, tenant.phone || '');

  const openNativeWhatsApp = async () => {
    const waPhone = normalizeIndianPhone(tenant.phone || '');
    const encoded = encodeURIComponent(dispatchRes.shareMessage);
    const nativeUrl = waPhone.length >= 10
      ? `whatsapp://send?phone=${waPhone}&text=${encoded}`
      : `whatsapp://send?text=${encoded}`;

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(dispatchRes.whatsappDeepLink, '_blank');
      return;
    }
    const canOpen = await Linking.canOpenURL(nativeUrl).catch(() => false);
    await Linking.openURL(canOpen ? nativeUrl : dispatchRes.whatsappDeepLink).catch(() => {
      Alert.alert('Pay Link Ready', `${dispatchRes.payUrl}\n\nShare this link with ${tenant.fullName}.`);
    });
  };

  if (dispatchRes.deliveredViaGateway) {
    Alert.alert(
      '₹0-Fee UPI Pay Link Sent! ✓',
      `WhatsApp pay link sent to ${tenant.fullName}:\n${dispatchRes.payUrl}\n\nResident pays directly to ${upiId} and uploads their 12-digit UTR for your 1-tap verification.`,
      [
        { text: 'OK' },
        { text: 'Share in WhatsApp App', onPress: () => void openNativeWhatsApp() },
      ]
    );
  } else {
    await openNativeWhatsApp();
  }

  return dispatchRes;
};

export const buildUpiPaymentLink = ({
  upiId,
  ownerName,
  amountRupees,
  monthYear,
  note,
}: {
  upiId: string;
  ownerName: string;
  amountRupees: number;
  monthYear: string;
  note?: string;
}): string => {
  const cleanUpi = upiId.trim();
  const amt = Math.max(1, Math.round(amountRupees));
  const tn = note || `Rent ${monthYear}`;
  return `upi://pay?pa=${cleanUpi}&pn=${encodeURIComponent(ownerName || 'StayNests Owner')}&am=${amt}&cu=INR&tn=${encodeURIComponent(tn)}`;
};

export const buildRentReminderMessage = ({
  tenantName,
  propertyName,
  roomLabel,
  monthYear,
  roomRent,
  units = 0,
  electricity = 0,
  maintenance = 0,
  totalDue,
  ownerUpiId,
  ownerName,
}: {
  tenantName: string;
  propertyName: string;
  roomLabel: string;
  monthYear: string;
  roomRent: number;
  units?: number;
  electricity?: number;
  maintenance?: number;
  totalDue: number;
  ownerUpiId?: string;
  ownerName: string;
}): string => {
  const hasValidUpi = Boolean(ownerUpiId && validateUpiId(ownerUpiId));
  const upiBlock = hasValidUpi
    ? `\n\nPay directly via UPI ID: *${ownerUpiId!.trim()}*\nQuick UPI Pay Link (PhonePe / GPay / Paytm):\n${buildUpiPaymentLink({
        upiId: ownerUpiId!,
        ownerName,
        amountRupees: totalDue,
        monthYear,
      })}`
    : '';

  return (
    `Hi ${tenantName},\n` +
    `Here is your rent & electricity bill for *${monthYear}* (${propertyName} - ${roomLabel}):\n\n` +
    `• Room Rent: ₹${roomRent.toLocaleString('en-IN')}\n` +
    `• Current Bill (${units} units): ₹${electricity.toLocaleString('en-IN')}\n` +
    `• Maintenance: ₹${maintenance.toLocaleString('en-IN')}\n` +
    `*Total Due: ₹${totalDue.toLocaleString('en-IN')}*` +
    upiBlock
  );
};
