import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { PaymentReceiptData } from '../../types';
import {
  shareReceiptViaWhatsApp,
  shareReceiptPdfViaWhatsApp,
  downloadReceiptPdf,
  formatCurrency,
  buildReceiptWhatsAppMessage,
} from '../../services/receiptService';

interface PaymentReceiptModalProps {
  visible: boolean;
  onClose: () => void;
  receiptData: PaymentReceiptData | null;
}

export const PaymentReceiptModal: React.FC<PaymentReceiptModalProps> = ({
  visible,
  onClose,
  receiptData,
}) => {
  const [sharing, setSharing] = useState(false);

  if (!receiptData) return null;

  const handleShareWhatsApp = async () => {
    setSharing(true);
    try {
      const ok = await shareReceiptViaWhatsApp(receiptData.tenantPhone, receiptData);
      if (!ok) {
        Alert.alert('Notice', 'Unable to open WhatsApp directly.');
      }
    } catch {
      Alert.alert('Error', 'Failed to share receipt via WhatsApp');
    } finally {
      setSharing(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.dialog}>
          {/* Top Success Badge */}
          <View style={styles.iconCircle}>
            <Text style={{ fontSize: 28 }}>🧾</Text>
          </View>

          <Text style={styles.successTitle}>Payment Recorded!</Text>
          <Text style={styles.successSub}>
            Payment has been logged and the tenant ledger updated.
          </Text>

          {/* Receipt Voucher Card */}
          <View style={styles.voucher}>
            <View style={styles.voucherHeader}>
              <Text style={styles.voucherHeaderTitle}>PAYMENT RECEIPT</Text>
              <Text style={styles.voucherRef}>{receiptData.receiptNumber}</Text>
            </View>

            <View style={styles.voucherRow}>
              <Text style={styles.label}>Tenant</Text>
              <Text style={styles.valueBold}>{receiptData.tenantName}</Text>
            </View>

            <View style={styles.voucherRow}>
              <Text style={styles.label}>Property / Room</Text>
              <Text style={styles.value}>
                {receiptData.propertyName}
                {receiptData.roomNumber ? ` (Room ${receiptData.roomNumber})` : ''}
              </Text>
            </View>

            <View style={styles.voucherRow}>
              <Text style={styles.label}>Rent Month</Text>
              <Text style={styles.value}>{receiptData.rentMonth}</Text>
            </View>

            <View style={styles.voucherRow}>
              <Text style={styles.label}>Payment Mode</Text>
              <Text style={styles.value}>{receiptData.paymentMethod || 'UPI / Cash'}</Text>
            </View>

            <View style={styles.voucherDivider} />

            <View style={styles.amountRow}>
              <Text style={styles.amountLabel}>Amount Paid</Text>
              <Text style={styles.amountValue}>{formatCurrency(receiptData.amountPaise)}</Text>
            </View>

            <View style={styles.voucherRow}>
              <Text style={styles.label}>Balance Due</Text>
              <Text
                style={[
                  styles.valueBold,
                  receiptData.outstandingBalancePaise > 0
                    ? { color: '#ea580c' }
                    : { color: '#16a34a' },
                ]}
              >
                {receiptData.outstandingBalancePaise > 0
                  ? `${formatCurrency(receiptData.outstandingBalancePaise)} (Pending)`
                  : '₹0 (Fully Paid ✓)'}
              </Text>
            </View>
          </View>

          {/* Buttons */}
          <TouchableOpacity
            style={[styles.whatsAppBtn, { backgroundColor: '#0F172A', marginBottom: 8 }]}
            onPress={() => downloadReceiptPdf(receiptData)}
            activeOpacity={0.85}
          >
            <Text style={styles.whatsAppBtnText}>📄 Download / Save Receipt PDF</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.whatsAppBtn}
            onPress={async () => {
              setSharing(true);
              try {
                await shareReceiptPdfViaWhatsApp(receiptData.tenantPhone, receiptData);
              } finally {
                setSharing(false);
              }
            }}
            activeOpacity={0.85}
            disabled={sharing}
          >
            <Text style={styles.whatsAppBtnText}>
              {sharing ? 'Preparing PDF & WhatsApp...' : '📲 Save PDF & Share on WhatsApp'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.doneBtn, { marginBottom: 4 }]}
            onPress={handleShareWhatsApp}
            activeOpacity={0.7}
            disabled={sharing}
          >
            <Text style={[styles.doneBtnText, { color: '#16A34A' }]}>Send Quick Text Summary</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.doneBtn} onPress={onClose} activeOpacity={0.7}>
            <Text style={styles.doneBtnText}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#ecfdf5',
    borderWidth: 1.5,
    borderColor: '#a7f3d0',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 4,
  },
  successSub: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 16,
  },
  voucher: {
    width: '100%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginBottom: 20,
  },
  voucherHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  voucherHeaderTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#0369a1',
    letterSpacing: 0.5,
  },
  voucherRef: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94a3b8',
  },
  voucherRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  voucherDivider: {
    height: 1,
    backgroundColor: '#e2e8f0',
    marginVertical: 8,
  },
  label: {
    fontSize: 12,
    color: '#64748b',
  },
  value: {
    fontSize: 12,
    color: '#1e293b',
  },
  valueBold: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
  },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  amountLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0f172a',
  },
  amountValue: {
    fontSize: 18,
    fontWeight: '900',
    color: '#16a34a',
  },
  whatsAppBtn: {
    width: '100%',
    paddingVertical: 13,
    backgroundColor: '#16a34a',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  whatsAppBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#ffffff',
  },
  doneBtn: {
    width: '100%',
    paddingVertical: 12,
    backgroundColor: '#f1f5f9',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
});
