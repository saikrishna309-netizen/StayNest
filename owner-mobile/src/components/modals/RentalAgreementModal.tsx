import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Platform,
  Alert,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Tenant, Property, RentalAgreementData } from '../../types';
import {
  generateAgreementNumber,
  buildAgreementWhatsAppSummary,
  shareAgreementViaWhatsApp,
  printOrSaveAgreement,
} from '../../services/agreementService';
import { formatCurrency } from '../../services/receiptService';

interface RentalAgreementModalProps {
  visible: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  property?: Property | null;
  ownerName?: string;
  ownerPhone?: string;
}

export const RentalAgreementModal: React.FC<RentalAgreementModalProps> = ({
  visible,
  onClose,
  tenant,
  property,
  ownerName = 'Property Manager',
  ownerPhone = '+91 95156 14331',
}) => {
  const [copied, setCopied] = useState(false);
  const [sharing, setSharing] = useState(false);

  if (!tenant) return null;

  const rentPaise = tenant.monthlyRentPaise || 850000;
  const depositPaise = tenant.securityDepositPaise || rentPaise * 2;
  const roomLabel = tenant.roomNumber ? `Room ${tenant.roomNumber}` : 'Allocated Unit';
  const propName = property?.name || tenant.propertyName || 'StayNests Co-living';
  const propAddress = property?.addressLine
    ? `${property.addressLine}, ${property.cityName || ''}`
    : 'StayNests Resident Premises';

  const agreementData: RentalAgreementData = {
    agreementNumber: generateAgreementNumber(tenant.id),
    propertyId: property?.id || tenant.propertyId || '',
    propertyName: propName,
    propertyAddress: propAddress,
    propertyType: property?.propertyType || 'PG / Co-Living',
    ownerName,
    ownerPhone,
    tenantName: tenant.fullName,
    tenantPhone: tenant.phone || '',
    tenantAadhaar: tenant.idProofNumber || undefined,
    roomNumber: tenant.roomNumber || '101',
    bedLabel: tenant.bedLabel,
    startDate: (tenant as any).checkIn || (tenant as any).checkInDate || new Date().toISOString().split('T')[0],
    tenureMonths: 11,
    monthlyRentPaise: rentPaise,
    depositPaise,
    noticePeriodDays: property?.noticePeriodDays || 30,
    createdAt: new Date().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
  };

  const handleShareWhatsApp = async () => {
    setSharing(true);
    try {
      await shareAgreementViaWhatsApp(tenant.phone || '', agreementData);
    } catch {
      Alert.alert('Error', 'Could not open WhatsApp');
    } finally {
      setSharing(false);
    }
  };

  const handleCopy = () => {
    try {
      const summary = buildAgreementWhatsAppSummary(agreementData);
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(summary);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } else {
        Alert.alert('Agreement Copied', 'Agreement summary copied to clipboard.');
      }
    } catch {
      Alert.alert('Copy Failed', 'Unable to copy agreement text.');
    }
  };

  const handlePrint = () => {
    printOrSaveAgreement(agreementData);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backCircleBtn} activeOpacity={0.75}>
            <Text style={styles.backCircleText}>‹</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 8 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Digital Rental Agreement
            </Text>
            <Text style={styles.headerSub} numberOfLines={1}>
              Standard 11-Month Tenancy
            </Text>
          </View>
          <TouchableOpacity onPress={handlePrint} style={styles.printBtn} activeOpacity={0.75}>
            <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
              <Path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" stroke="#FF6B00" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
              <Rect x={6} y={14} width={12} height={8} stroke="#FF6B00" strokeWidth={2} strokeLinejoin="round" />
            </Svg>
            <Text style={styles.printBtnText}>PDF</Text>
          </TouchableOpacity>
        </View>

        {/* Document Body */}
        <ScrollView style={styles.scrollContainer} contentContainerStyle={{ paddingBottom: 40 }}>
          <View style={styles.documentCard}>
            {/* Top Badge */}
            <View style={styles.badgeRow}>
              <View style={styles.legalBadge}>
                <Text style={styles.legalBadgeText}>STANDARD 11-MONTH LEASE</Text>
              </View>
              <Text style={styles.refText}>Ref: {agreementData.agreementNumber}</Text>
            </View>

            {/* Document Title */}
            <Text style={styles.docTitle}>RESIDENTIAL TENANCY AGREEMENT</Text>
            <Text style={styles.docSubtitle}>
              Executed on {agreementData.createdAt} between Landlord and Resident
            </Text>

            <View style={styles.divider} />

            {/* Key Information Table */}
            <Text style={styles.sectionHeading}>1. Tenancy Particulars</Text>
            <View style={styles.table}>
              <View style={styles.tableRow}>
                <Text style={styles.tableLabel}>Resident Name</Text>
                <Text style={styles.tableValBold}>{agreementData.tenantName}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={styles.tableLabel}>Resident Phone</Text>
                <Text style={styles.tableVal}>{agreementData.tenantPhone}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={styles.tableLabel}>Aadhaar / ID Proof</Text>
                <Text style={styles.tableVal}>
                  {agreementData.tenantAadhaar || 'Self-attested ID Pending Verification'}
                </Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={styles.tableLabel}>Property</Text>
                <Text style={styles.tableValBold}>{agreementData.propertyName}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={styles.tableLabel}>Premises Address</Text>
                <Text style={styles.tableVal}>{agreementData.propertyAddress}</Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={styles.tableLabel}>Allocated Unit</Text>
                <Text style={styles.tableValBold}>
                  {roomLabel} {agreementData.bedLabel ? `(${agreementData.bedLabel})` : ''}
                </Text>
              </View>
              <View style={styles.tableRow}>
                <Text style={styles.tableLabel}>Commencement Date</Text>
                <Text style={styles.tableVal}>{agreementData.startDate}</Text>
              </View>
            </View>

            {/* Commercial Terms */}
            <Text style={styles.sectionHeading}>2. Financial Terms</Text>
            <View style={styles.financialGrid}>
              <View style={styles.financialCard}>
                <Text style={styles.finLabel}>Monthly Rent</Text>
                <Text style={styles.finVal}>{formatCurrency(agreementData.monthlyRentPaise)}</Text>
                <Text style={styles.finSub}>Due on or before 5th</Text>
              </View>
              <View style={styles.financialCard}>
                <Text style={styles.finLabel}>Security Deposit</Text>
                <Text style={styles.finVal}>{formatCurrency(agreementData.depositPaise)}</Text>
                <Text style={styles.finSub}>Refundable upon move-out</Text>
              </View>
              <View style={styles.financialCard}>
                <Text style={styles.finLabel}>Notice Period</Text>
                <Text style={styles.finVal}>{agreementData.noticePeriodDays} Days</Text>
                <Text style={styles.finSub}>Prior written notice</Text>
              </View>
            </View>

            {/* Terms and Conditions */}
            <Text style={styles.sectionHeading}>3. Standard Terms & Rules</Text>
            <View style={styles.rulesList}>
              <Text style={styles.ruleItem}>
                • <Text style={{ fontWeight: '700' }}>Rent Timeline:</Text> Rent must be remitted by the 5th of every month. Late payments beyond grace period may attract standard late fee.
              </Text>
              <Text style={styles.ruleItem}>
                • <Text style={{ fontWeight: '700' }}>Deposit Refund:</Text> Security deposit will be refunded within 7 days of moving out, net of any electricity arrears or damage deductions.
              </Text>
              <Text style={styles.ruleItem}>
                • <Text style={{ fontWeight: '700' }}>30-Day Notice:</Text> Tenant must provide 30 days mandatory advance notice prior to vacating to be eligible for deposit refund.
              </Text>
              <Text style={styles.ruleItem}>
                • <Text style={{ fontWeight: '700' }}>Subletting:</Text> Subletting or transferring accommodation to any third party is strictly prohibited and results in immediate forfeiture.
              </Text>
              <Text style={styles.ruleItem}>
                • <Text style={{ fontWeight: '700' }}>Quiet Hours:</Text> Strict quiet hours are observed between 10:00 PM and 6:00 AM for peaceful coexistence.
              </Text>
            </View>

            {/* Signatures */}
            <View style={styles.signatureRow}>
              <View style={styles.sigBox}>
                <Text style={styles.sigRole}>Landlord / Owner</Text>
                <Text style={styles.sigName}>{agreementData.ownerName}</Text>
                <Text style={styles.sigContact}>{agreementData.ownerPhone}</Text>
              </View>
              <View style={styles.sigBox}>
                <Text style={styles.sigRole}>Tenant / Resident</Text>
                <Text style={styles.sigName}>{agreementData.tenantName}</Text>
                <Text style={styles.sigContact}>{agreementData.tenantPhone}</Text>
              </View>
            </View>
          </View>
        </ScrollView>

        {/* Action Bottom Bar */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={styles.copyBtn}
            onPress={handleCopy}
            activeOpacity={0.8}
          >
            <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
              <Rect x={9} y={9} width={13} height={13} rx={2} stroke="#111827" strokeWidth={2} />
              <Path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" stroke="#111827" strokeWidth={2} />
            </Svg>
            <Text style={styles.copyBtnText}>{copied ? 'Copied' : 'Copy Text'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.whatsAppBtn}
            onPress={handleShareWhatsApp}
            activeOpacity={0.85}
            disabled={sharing}
          >
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 2a10 10 0 0 0-8.66 15l-1.15 4.2 4.3-1.13A10 10 0 1 0 12 2Z"
                stroke="#FFFFFF"
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
            <Text style={styles.whatsAppBtnText}>
              {sharing ? 'Opening...' : 'Send via WhatsApp'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backCircleText: {
    fontSize: 22,
    fontWeight: '600',
    color: '#111827',
    lineHeight: 24,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    textAlign: 'center',
  },
  headerSub: {
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
    textAlign: 'center',
  },
  printBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 10,
    backgroundColor: '#FFF4ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  printBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FF6B00',
  },
  scrollContainer: {
    flex: 1,
    padding: 16,
  },
  documentCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  legalBadge: {
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  legalBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#15803d',
    letterSpacing: 0.5,
  },
  refText: {
    fontSize: 11,
    color: '#94a3b8',
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  docTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0f172a',
    letterSpacing: 0.5,
    textAlign: 'center',
    marginTop: 4,
  },
  docSubtitle: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 4,
  },
  divider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 16,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0369a1',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginTop: 8,
  },
  table: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 16,
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  tableLabel: {
    width: '40%',
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  tableVal: {
    flex: 1,
    fontSize: 12,
    color: '#1e293b',
  },
  tableValBold: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  financialGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  financialCard: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
  },
  finLabel: {
    fontSize: 10,
    color: '#64748b',
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  finVal: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    marginVertical: 4,
  },
  finSub: {
    fontSize: 9,
    color: '#94a3b8',
    textAlign: 'center',
  },
  rulesList: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 8,
    padding: 12,
    marginBottom: 20,
    gap: 8,
  },
  ruleItem: {
    fontSize: 12,
    color: '#334155',
    lineHeight: 18,
  },
  signatureRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 16,
  },
  sigBox: {
    flex: 1,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
  },
  sigRole: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginBottom: 4,
  },
  sigName: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
  },
  sigContact: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 2,
  },
  footer: {
    flexDirection: 'row',
    padding: 16,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 12,
  },
  copyBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 7,
    paddingVertical: 13,
    borderRadius: 99,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  whatsAppBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 99,
    backgroundColor: '#16A34A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  whatsAppBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
});
