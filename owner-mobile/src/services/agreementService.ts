import { Linking, Platform } from 'react-native';
import { RentalAgreementData } from '../types';
import { normalizeIndianPhone } from './upiPaymentService';
import { formatCurrency } from './receiptService';

export const generateAgreementNumber = (tenantId: string): string => {
  const ts = Date.now().toString().slice(-4);
  const cleanId = (tenantId || 'AGR').replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
  return `AGR-${cleanId}-${ts}`;
};

export const buildAgreementWhatsAppSummary = (data: RentalAgreementData): string => {
  const rentStr = formatCurrency(data.monthlyRentPaise);
  const depositStr = formatCurrency(data.depositPaise);

  const lines = [
    '━━━━━━━━━━━━━━━━━━━━',
    '📄 *DIGITAL RENTAL AGREEMENT*',
    '🏠 *StayNests Co-living & PG*',
    '━━━━━━━━━━━━━━━━━━━━',
    `*Agreement Ref:* ${data.agreementNumber}`,
    `*Date of Issue:* ${data.createdAt}`,
    '────────────────────',
    `*Tenant Name:* ${data.tenantName}`,
    `*Contact:* ${data.tenantPhone}`,
    data.tenantAadhaar ? `*Aadhaar / ID:* ${data.tenantAadhaar}` : '*KYC Status:* Pending Verification',
    '────────────────────',
    `*Property:* ${data.propertyName}`,
    `*Address:* ${data.propertyAddress}`,
    `*Room / Bed:* ${data.roomNumber}${data.bedLabel ? ` (${data.bedLabel})` : ''}`,
    `*Commencement Date:* ${data.startDate}`,
    `*Tenure:* ${data.tenureMonths || 11} Months`,
    '────────────────────',
    `*Monthly Rent:* ${rentStr}`,
    `*Security Deposit:* ${depositStr}`,
    `*Notice Period:* ${data.noticePeriodDays || 30} Days`,
    '────────────────────',
    '*KEY TERMS & CONDITIONS:*',
    '1. Rent must be cleared on or before the 5th of each calendar month.',
    '2. 30 days mandatory notice required prior to vacating the room.',
    '3. Security deposit is refundable upon handover of room in original condition.',
    '4. Subletting or transferring the bed/room to any other person is strictly prohibited.',
    '5. Residents must maintain quiet hours between 10:00 PM and 6:00 AM.',
    '────────────────────',
    `*Landlord / Owner:* ${data.ownerName}`,
    `*Contact:* ${data.ownerPhone}`,
    '━━━━━━━━━━━━━━━━━━━━',
    'This digital agreement is officially acknowledged and recorded via StayNests.',
  ];

  return lines.join('\n');
};

export const buildAgreementHtml = (data: RentalAgreementData): string => {
  const rentStr = formatCurrency(data.monthlyRentPaise);
  const depositStr = formatCurrency(data.depositPaise);

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Rental Agreement - ${data.tenantName}</title>
  <style>
    body {
      font-family: 'Helvetica Neue', Arial, sans-serif;
      color: #1e293b;
      line-height: 1.6;
      margin: 40px;
      padding: 0;
      background: #fff;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 16px;
      margin-bottom: 24px;
    }
    .header h1 {
      margin: 0 0 6px 0;
      font-size: 24px;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: #0f172a;
    }
    .badge {
      display: inline-block;
      background: #f1f5f9;
      color: #475569;
      padding: 4px 12px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 600;
    }
    .section-title {
      font-size: 14px;
      font-weight: 700;
      text-transform: uppercase;
      color: #0369a1;
      margin-top: 24px;
      margin-bottom: 8px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 4px;
    }
    .details-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
    }
    .details-table td {
      padding: 6px 12px;
      border: 1px solid #cbd5e1;
      font-size: 13px;
    }
    .details-table td.label {
      background-color: #f8fafc;
      font-weight: 600;
      width: 32%;
      color: #334155;
    }
    ol {
      padding-left: 20px;
      font-size: 13px;
      color: #334155;
    }
    li {
      margin-bottom: 8px;
    }
    .signatures {
      margin-top: 48px;
      display: flex;
      justify-content: space-between;
      page-break-inside: avoid;
    }
    .sig-box {
      width: 42%;
      border-top: 1px solid #475569;
      padding-top: 8px;
      text-align: center;
      font-size: 13px;
      font-weight: 600;
    }
    @media print {
      body { margin: 20px; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>RESIDENTIAL LEASE / RENTAL AGREEMENT</h1>
    <div class="badge">Reference: ${data.agreementNumber} | Standard 11-Month Tenancy</div>
  </div>

  <p style="font-size: 13px;">
    This Residential Tenancy Agreement is entered into on <strong>${data.createdAt}</strong>, between the <strong>LANDLORD</strong> and the <strong>TENANT</strong> described below:
  </p>

  <div class="section-title">1. PARTIES TO THE AGREEMENT</div>
  <table class="details-table">
    <tr>
      <td class="label">Landlord / Owner</td>
      <td><strong>${data.ownerName}</strong> (Contact: ${data.ownerPhone})</td>
    </tr>
    <tr>
      <td class="label">Tenant / Resident</td>
      <td><strong>${data.tenantName}</strong> (Contact: ${data.tenantPhone})</td>
    </tr>
    <tr>
      <td class="label">Aadhaar / ID Verification</td>
      <td>${data.tenantAadhaar || 'Self-attested identification pending verification'}</td>
    </tr>
  </table>

  <div class="section-title">2. DEMISED PREMISES & TENANCY TERM</div>
  <table class="details-table">
    <tr>
      <td class="label">Property Name</td>
      <td>${data.propertyName} (${data.propertyType})</td>
    </tr>
    <tr>
      <td class="label">Property Address</td>
      <td>${data.propertyAddress}</td>
    </tr>
    <tr>
      <td class="label">Allocated Unit</td>
      <td>Room / Unit: <strong>${data.roomNumber}</strong>${data.bedLabel ? ` (Bed: ${data.bedLabel})` : ''}</td>
    </tr>
    <tr>
      <td class="label">Tenancy Duration</td>
      <td><strong>${data.tenureMonths || 11} Months</strong> starting from <strong>${data.startDate}</strong></td>
    </tr>
  </table>

  <div class="section-title">3. COMMERCIAL TERMS (RENT & DEPOSIT)</div>
  <table class="details-table">
    <tr>
      <td class="label">Monthly Rent</td>
      <td><strong>${rentStr}</strong> (Due on or before the 5th of each calendar month)</td>
    </tr>
    <tr>
      <td class="label">Security Deposit</td>
      <td><strong>${depositStr}</strong> (Interest-free, refundable at vacating subject to room inspection)</td>
    </tr>
    <tr>
      <td class="label">Mandatory Notice Period</td>
      <td><strong>${data.noticePeriodDays || 30} Days</strong> advance written notice prior to vacating</td>
    </tr>
  </table>

  <div class="section-title">4. STANDARD TERMS & COVENANTS</div>
  <ol>
    <li><strong>Payment of Rent:</strong> The Tenant agrees to pay the monthly rent promptly into the Landlord's designated bank account or UPI ID on or before the 5th of every month.</li>
    <li><strong>Security Deposit Refund:</strong> The security deposit shall be refunded upon tenant move-out after deducting pending electricity bills, utility dues, or any proven damages caused to the room/fixtures.</li>
    <li><strong>Notice Period:</strong> Either party must give at least ${data.noticePeriodDays || 30} days prior notice before terminating this agreement. Leaving without notice will forfeit one month's rent from the deposit.</li>
    <li><strong>Use of Premises:</strong> The allocated unit shall be used solely for lawful residential purposes. Subletting, assignment, or unauthorized hosting of outside guests overnight without prior approval is prohibited.</li>
    <li><strong>Quiet Hours & Community Living:</strong> Residents must respect fellow tenants by keeping noise levels low between 10:00 PM and 6:00 AM. Consumption of prohibited substances is strictly forbidden on premises.</li>
    <li><strong>Handover:</strong> At the expiration of tenancy, the Tenant shall hand over peaceful, vacant possession of the premises in clean condition.</li>
  </ol>

  <div class="signatures">
    <div class="sig-box">
      Signature of Landlord<br />
      <span style="font-weight: 400; font-size: 12px;">(${data.ownerName})</span>
    </div>
    <div class="sig-box">
      Signature of Tenant<br />
      <span style="font-weight: 400; font-size: 12px;">(${data.tenantName})</span>
    </div>
  </div>
</body>
</html>`;
};

export const shareAgreementViaWhatsApp = async (
  tenantPhone: string,
  data: RentalAgreementData
): Promise<boolean> => {
  try {
    const summary = buildAgreementWhatsAppSummary(data);
    const encoded = encodeURIComponent(summary);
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
    console.error('Error sharing agreement via WhatsApp:', error);
    return false;
  }
};

export const printOrSaveAgreement = (data: RentalAgreementData): void => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(buildAgreementHtml(data));
      printWindow.document.close();
      printWindow.focus();
      setTimeout(() => {
        printWindow.print();
      }, 350);
    }
  }
};
