import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { UpiProofItem } from '../services/upiPaymentService';
import { GlassCard } from './GlassCard';
import { ScalePressable } from './ScalePressable';

interface UpiProofVerificationSectionProps {
  proofs: UpiProofItem[];
  onApprove: (proof: UpiProofItem) => Promise<void>;
  onReject: (proof: UpiProofItem, reason: string) => Promise<void>;
}

const REJECT_PRESETS = [
  'Amount not credited in UPI app yet',
  'Wrong 12-digit UTR number',
  'Paid amount does not match bill',
];

export const UpiProofVerificationSection: React.FC<UpiProofVerificationSectionProps> = ({
  proofs,
  onApprove,
  onReject,
}) => {
  const [busyProofId, setBusyProofId] = useState<string | null>(null);
  const [previewScreenshot, setPreviewScreenshot] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<UpiProofItem | null>(null);
  const [rejectReason, setRejectReason] = useState(REJECT_PRESETS[0]);

  if (!proofs || proofs.length === 0) return null;

  const handleApprovePress = async (proof: UpiProofItem) => {
    setBusyProofId(proof.id);
    try {
      await onApprove(proof);
    } finally {
      setBusyProofId(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectTarget) return;
    const target = rejectTarget;
    const reasonText = rejectReason.trim() || REJECT_PRESETS[0];
    setRejectTarget(null);
    setBusyProofId(target.id);
    try {
      await onReject(target, reasonText);
    } finally {
      setBusyProofId(null);
    }
  };

  return (
    <>
      <GlassCard borderRadius={24} padding={16} style={styles.outerCard}>
        <View style={styles.headerRow}>
          <View style={styles.titleCluster}>
            <Text style={styles.title}>UPI Payment Proofs</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{proofs.length}</Text>
            </View>
          </View>
          <View style={styles.zeroFeeBadge}>
            <Text style={styles.zeroFeeBadgeText}>₹0 Fee Direct</Text>
          </View>
        </View>

        <Text style={styles.subtitle}>
          Residents submitted these UTR numbers after paying directly to your UPI. Check your UPI app & confirm in 1 tap.
        </Text>

        <View style={{ gap: 10 }}>
          {proofs.map((proof) => {
            const isBusy = busyProofId === proof.id;
            const amountRs = Math.round((proof.amountPaise || 0) / 100);
            const submittedLabel = proof.submittedAt
              ? new Date(proof.submittedAt).toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Just now';

            return (
              <View key={proof.id} style={styles.proofCard}>
                <View style={styles.topRow}>
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Text style={styles.tenantName} numberOfLines={1}>
                      {proof.tenantName}
                    </Text>
                    <Text style={styles.metaText} numberOfLines={1}>
                      {proof.propertyName ? `${proof.propertyName} • ` : ''}
                      {proof.roomLabel || 'Room'} • {proof.billingMonth || ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.amountText}>₹{amountRs.toLocaleString('en-IN')}</Text>
                    <View style={styles.appChip}>
                      <Text style={styles.appChipText}>{proof.payerUpiApp || 'UPI'}</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.utrBox}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.utrLabel}>UTR / UPI REF NO.</Text>
                    <Text style={styles.utrValue} selectable>
                      {proof.utrNumber}
                    </Text>
                  </View>
                  <Text style={styles.timeText}>{submittedLabel}</Text>
                </View>

                {proof.tenantNote ? (
                  <Text style={styles.noteText}>Note: {proof.tenantNote}</Text>
                ) : null}

                {proof.screenshotData ? (
                  <TouchableOpacity
                    style={styles.screenshotBtn}
                    onPress={() => setPreviewScreenshot(proof.screenshotData || null)}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.screenshotBtnText}>🖼 View Payment Screenshot</Text>
                  </TouchableOpacity>
                ) : null}

                <View style={styles.btnRow}>
                  <ScalePressable
                    style={[styles.rejectBtn, isBusy && { opacity: 0.6 }]}
                    disabled={isBusy}
                    onPress={() => {
                      setRejectReason(REJECT_PRESETS[0]);
                      setRejectTarget(proof);
                    }}
                    scaleTo={0.97}
                  >
                    <Text style={styles.rejectBtnText}>✕ Not Received</Text>
                  </ScalePressable>

                  <ScalePressable
                    style={[styles.approveBtn, isBusy && { opacity: 0.7 }]}
                    disabled={isBusy}
                    onPress={() => void handleApprovePress(proof)}
                    scaleTo={0.97}
                  >
                    {isBusy ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Text style={styles.approveBtnText}>✓ Verify & Mark Paid</Text>
                    )}
                  </ScalePressable>
                </View>
              </View>
            );
          })}
        </View>
      </GlassCard>

      {/* Fullscreen Screenshot Preview Modal */}
      <Modal
        visible={!!previewScreenshot}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewScreenshot(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.screenshotModalCard}>
            <View style={styles.modalTopRow}>
              <Text style={styles.modalTitle}>Resident Payment Screenshot</Text>
              <TouchableOpacity onPress={() => setPreviewScreenshot(null)} style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
            {previewScreenshot ? (
              <Image
                source={{ uri: previewScreenshot }}
                style={styles.screenshotFullImg}
                resizeMode="contain"
              />
            ) : null}
          </View>
        </View>
      </Modal>

      {/* Cross-Platform Reject Reason Modal */}
      <Modal
        visible={!!rejectTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setRejectTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.rejectModalCard}>
            <Text style={styles.modalTitle}>Payment Not Received?</Text>
            <Text style={styles.rejectSub}>
              {rejectTarget?.tenantName} (UTR: {rejectTarget?.utrNumber}) will be notified to recheck and submit the correct UTR.
            </Text>

            <View style={{ gap: 6, marginTop: 10 }}>
              {REJECT_PRESETS.map((preset) => (
                <TouchableOpacity
                  key={preset}
                  style={[
                    styles.presetChip,
                    rejectReason === preset && styles.presetChipActive,
                  ]}
                  onPress={() => setRejectReason(preset)}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      rejectReason === preset && styles.presetChipTextActive,
                    ]}
                  >
                    {preset}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.reasonInput}
              value={rejectReason}
              onChangeText={setRejectReason}
              placeholder="Or type custom reason..."
              placeholderTextColor="#94a3b8"
            />

            <View style={styles.btnRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setRejectTarget(null)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalRejectConfirmBtn}
                onPress={() => void handleConfirmReject()}
              >
                <Text style={styles.modalRejectConfirmText}>Mark Not Received</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  outerCard: {
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  titleCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '900',
    color: '#0f172a',
  },
  countBadge: {
    backgroundColor: '#ea580c',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  zeroFeeBadge: {
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  zeroFeeBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#059669',
  },
  subtitle: {
    fontSize: 11.5,
    color: '#475569',
    marginBottom: 12,
    lineHeight: 16,
  },
  proofCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 13,
    gap: 9,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  tenantName: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0f172a',
  },
  metaText: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 2,
  },
  amountText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#16a34a',
  },
  appChip: {
    marginTop: 3,
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  appChipText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#334155',
  },
  utrBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  utrLabel: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#9a3412',
    letterSpacing: 0.4,
  },
  utrValue: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#0f172a',
    marginTop: 1,
  },
  timeText: {
    fontSize: 10.5,
    color: '#64748b',
    fontWeight: '600',
  },
  noteText: {
    fontSize: 11.5,
    color: '#475569',
    fontStyle: 'italic',
  },
  screenshotBtn: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 10,
    paddingVertical: 7,
    alignItems: 'center',
  },
  screenshotBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#1d4ed8',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  rejectBtn: {
    flex: 1,
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#dc2626',
  },
  approveBtn: {
    flex: 1.4,
    backgroundColor: '#16a34a',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveBtnText: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#ffffff',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  screenshotModalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 16,
  },
  modalTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#0f172a',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#334155',
  },
  screenshotFullImg: {
    width: '100%',
    height: 380,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
  },
  rejectModalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 20,
    padding: 18,
  },
  rejectSub: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
    lineHeight: 17,
  },
  presetChip: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    backgroundColor: '#f8fafc',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  presetChipActive: {
    borderColor: '#ea580c',
    backgroundColor: '#fff7ed',
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  presetChipTextActive: {
    color: '#c2410c',
  },
  reasonInput: {
    marginTop: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 12.5,
    color: '#0f172a',
  },
  modalCancelBtn: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  modalCancelText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#475569',
  },
  modalRejectConfirmBtn: {
    flex: 1.4,
    backgroundColor: '#dc2626',
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  modalRejectConfirmText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#ffffff',
  },
});
