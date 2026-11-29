import { Linking, Platform } from 'react-native';
import { PaymentReceiptData } from '../types';
import { normalizeIndianPhone } from './upiPaymentService';

export const formatCurrency = (paise: number): string => {
  const rupees = Math.round((paise || 0) / 100);
  return `₹${rupees.toLocaleString('en-IN')}`;
};

export const generateReceiptNumber = (tenantId: string, timestamp?: number): string => {
  const ts = (timestamp || Date.now()).toString();
  const suffix = ts.slice(-4);
  const prefix = (tenantId || 'T').replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
  return `REC-${prefix}-${suffix}`;
};

export const buildReceiptWhatsAppMessage = (data: PaymentReceiptData): string => {
  const amountStr = formatCurrency(data.amountPaise);
  const remainingStr = data.outstandingBalancePaise > 0
    ? `${formatCurrency(data.outstandingBalancePaise)} (Pending)`
    : '₹0 (Fully Paid ✓)';

  const lines = [
    '━━━━━━━━━━━━━━━━━━━━',
    '🧾 *RENT PAYMENT RECEIPT*',
    '🏠 *StayNest Property Management*',
    '━━━━━━━━━━━━━━━━━━━━',
    `*Receipt No:* ${data.receiptNumber}`,
    `*Date:* ${data.paymentDate}`,
    `*Tenant:* ${data.tenantName}`,
    `*Property:* ${data.propertyName}${data.roomNumber ? ` (Room ${data.roomNumber})` : ''}`,
    `*Rent Month:* ${data.rentMonth}`,
    '────────────────────',
    `*Amount Received:* ${amountStr}`,
    `*Payment Mode:* ${data.paymentMethod || 'UPI / Cash'}`,
    `*Balance Due:* ${remainingStr}`,
    '────────────────────',
    data.ownerName ? `*Issued By:* ${data.ownerName}` : '',
    data.ownerPhone ? `*Contact:* ${data.ownerPhone}` : '',
    '────────────────────',
    'Thank you for your prompt payment! 🙏',
    'Keep this message as your official payment acknowledgment.',
  ].filter(Boolean);

  return lines.join('\n');
};

export const shareReceiptViaWhatsApp = async (
  tenantPhone: string,
  data: PaymentReceiptData
): Promise<boolean> => {
  try {
    const message = buildReceiptWhatsAppMessage(data);
    const encoded = encodeURIComponent(message);
    const cleanPhone = normalizeIndianPhone(tenantPhone);

    const waUrl = cleanPhone.length >= 10
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(waUrl, '_blank');
      return true;
    }

    const nativeUrl = cleanPhone.length >= 10
      ? `whatsapp://send?phone=${cleanPhone}&text=${encoded}`
      : `whatsapp://send?text=${encoded}`;

    const canOpen = await Linking.canOpenURL(nativeUrl);
    if (canOpen) {
      await Linking.openURL(nativeUrl);
    } else {
      await Linking.openURL(waUrl);
    }
    return true;
  } catch (error) {
    console.error('Error sharing receipt via WhatsApp:', error);
    return false;
  }
};
