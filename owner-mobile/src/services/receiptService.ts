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
    '🏠 *StayNests Property Management*',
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

export const buildReceiptHtml = (data: PaymentReceiptData): string => {
  const amountStr = formatCurrency(data.amountPaise);
  const remainingStr =
    data.outstandingBalancePaise > 0
      ? `${formatCurrency(data.outstandingBalancePaise)} (Pending)`
      : '₹0 (Fully Paid)';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Rent Receipt - ${data.receiptNumber}</title>
  <style>
    @page { size: A4 portrait; margin: 16mm; }
    body { font-family: 'Helvetica Neue', Arial, sans-serif; color: #0f172a; background: #fff; margin: 0; padding: 24px; }
    .card { max-width: 640px; margin: 0 auto; border: 2px solid #cbd5e1; border-radius: 16px; padding: 28px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 22px; font-weight: 900; color: #ea580c; letter-spacing: 0.5px; }
    .doc-title { font-size: 13px; font-weight: 800; color: #64748b; text-transform: uppercase; letter-spacing: 1px; margin-top: 4px; }
    .rec-no { text-align: right; font-size: 13px; color: #334155; }
    .rec-no strong { display: block; font-size: 16px; color: #0f172a; }
    .grid { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    .grid td { padding: 9px 4px; border-bottom: 1px solid #f1f5f9; font-size: 14px; }
    .grid td.lbl { color: #64748b; width: 42%; font-weight: 600; }
    .grid td.val { color: #0f172a; font-weight: 700; text-align: right; }
    .amount-box { background: #f0fdf4; border: 1.5px solid #86efac; border-radius: 12px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px; }
    .amount-box .lbl { font-size: 14px; font-weight: 700; color: #166534; }
    .amount-box .val { font-size: 22px; font-weight: 900; color: #15803d; }
    .footer { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 28px; padding-top: 16px; border-top: 1px dashed #cbd5e1; font-size: 12px; color: #64748b; }
    .sig { text-align: right; }
    .sig-line { font-weight: 800; color: #0f172a; font-size: 14px; margin-bottom: 4px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top">
      <div>
        <div class="brand">${data.propertyName}</div>
        <div class="doc-title">Official Rent Payment Receipt</div>
      </div>
      <div class="rec-no">
        <strong>${data.receiptNumber}</strong>
        Date: ${data.paymentDate}
      </div>
    </div>
    <table class="grid">
      <tr><td class="lbl">Resident / Tenant Name</td><td class="val">${data.tenantName}</td></tr>
      <tr><td class="lbl">Phone Number</td><td class="val">${data.tenantPhone || '--'}</td></tr>
      <tr><td class="lbl">Room / Flat Number</td><td class="val">${data.roomNumber || '--'}</td></tr>
      <tr><td class="lbl">Billing Month</td><td class="val">${data.rentMonth}</td></tr>
      <tr><td class="lbl">Payment Mode</td><td class="val">${data.paymentMethod || 'UPI'}</td></tr>
      <tr><td class="lbl">Remaining Balance Due</td><td class="val" style="color:${data.outstandingBalancePaise > 0 ? '#ea580c' : '#16a34a'}">${remainingStr}</td></tr>
    </table>
    <div class="amount-box">
      <div class="lbl">Total Amount Received</div>
      <div class="val">${amountStr}</div>
    </div>
    <div class="footer">
      <div>Generated digitally via StayNests Property OS.<br/>Valid without physical stamp.</div>
      <div class="sig">
        <div class="sig-line">${data.ownerName || 'Property Manager'}</div>
        ${data.ownerPhone ? `Ph: ${data.ownerPhone}` : ''}
      </div>
    </div>
  </div>
</body>
</html>`;
};

export const downloadReceiptPdf = (data: PaymentReceiptData): boolean => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const printWin = window.open('', '_blank');
    if (printWin) {
      printWin.document.write(buildReceiptHtml(data));
      printWin.document.close();
      printWin.focus();
      setTimeout(() => {
        printWin.print();
      }, 300);
      return true;
    }
  }
  return false;
};

export const shareReceiptPdfViaWhatsApp = async (
  tenantPhone: string,
  data: PaymentReceiptData
): Promise<boolean> => {
  downloadReceiptPdf(data);
  const cleanPhone = normalizeIndianPhone(tenantPhone);
  const note = encodeURIComponent(
    `Hi ${data.tenantName}, please find attached your Rent Receipt PDF (${data.receiptNumber}) for ${data.rentMonth} — Amount Paid: ${formatCurrency(data.amountPaise)}.`
  );
  const waUrl =
    cleanPhone.length >= 10
      ? `https://wa.me/${cleanPhone}?text=${note}`
      : `https://wa.me/?text=${note}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    setTimeout(() => {
      window.open(waUrl, '_blank');
    }, 500);
    return true;
  }
  await Linking.openURL(waUrl);
  return true;
};
