import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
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
import { Tenant } from '../../types';
import { parseAadhaarQrPayload, validateVerhoeffAadhaar } from '../../utils/aadhaar';
import { pickImageFromDevice } from '../../utils/imagePicker';

export interface TenantAadhaarVerifyPayload {
  tenantId: string;
  aadhaarNumber: string;
  fatherName?: string;
  alternatePhone?: string;
  aadhaarFrontPhoto?: string;
  aadhaarBackPhoto?: string;
}

interface TenantAadhaarVerifyModalProps {
  visible: boolean;
  tenant: Tenant | null;
  saving?: boolean;
  onClose: () => void;
  onOpenQrScanner?: () => void;
  onVerifySave: (payload: TenantAadhaarVerifyPayload) => Promise<void>;
}

export const TenantAadhaarVerifyModal: React.FC<TenantAadhaarVerifyModalProps> = ({
  visible,
  tenant,
  saving = false,
  onClose,
  onOpenQrScanner,
  onVerifySave,
}) => {
  const [aadhaarInput, setAadhaarInput] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [frontPhoto, setFrontPhoto] = useState<string>('');
  const [backPhoto, setBackPhoto] = useState<string>('');
  const [showQrBox, setShowQrBox] = useState(false);
  const [qrRawInput, setQrRawInput] = useState('');

  useEffect(() => {
    if (visible && tenant) {
      setAadhaarInput(tenant.idProof || tenant.idProofNumber || '');
      setFatherName(tenant.fatherName || '');
      setAlternatePhone(tenant.alternatePhone || tenant.emergencyContact || '');
      setFrontPhoto(tenant.aadhaarFrontPhoto || (tenant as any).aadhaarFrontUrl || '');
      setBackPhoto(tenant.aadhaarBackPhoto || (tenant as any).aadhaarBackUrl || '');
      setShowQrBox(false);
      setQrRawInput('');
    }
  }, [visible, tenant?.id]);

  if (!tenant) return null;

  const cleanAadhaar = aadhaarInput.replace(/\s+/g, '');
  const verhoeff = cleanAadhaar ? validateVerhoeffAadhaar(cleanAadhaar) : null;
  const initials = (tenant.fullName || 'TN')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const handlePickPhoto = async (side: 'FRONT' | 'BACK') => {
    const picked = await pickImageFromDevice();
    if (!picked) return;
    if (side === 'FRONT') {
      setFrontPhoto(picked);
    } else {
      setBackPhoto(picked);
    }
  };

  const handleSubmit = async () => {
    Keyboard.dismiss();
    const check = validateVerhoeffAadhaar(cleanAadhaar);
    if (!check.isValid) {
      Alert.alert('Invalid Aadhaar Number', check.message || 'Please enter a valid 12-digit Aadhaar number.');
      return;
    }
    await onVerifySave({
      tenantId: tenant.id,
      aadhaarNumber: cleanAadhaar,
      fatherName: fatherName.trim() || undefined,
      alternatePhone: alternatePhone.trim() || undefined,
      aadhaarFrontPhoto: frontPhoto || undefined,
      aadhaarBackPhoto: backPhoto || undefined,
    });
  };

  return (
    <Modal
      visible={visible}
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      statusBarTranslucent={false}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safeArea}>
        {/* Full-Page Top Bar */}
        <View style={styles.headerBar}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} activeOpacity={0.75}>
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Resident Aadhaar Verification</Text>
            <Text style={styles.headerSub}>Verify ID &amp; save optional documents to profile</Text>
          </View>
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {/* Resident Summary Pill */}
            <View style={styles.residentCard}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.residentName}>{tenant.fullName}</Text>
                <Text style={styles.residentMeta}>
                  {tenant.roomNumber ? `Room ${tenant.roomNumber}` : 'Resident'}
                  {tenant.bedLabel ? ` (${tenant.bedLabel})` : ''} • 📱 {tenant.phone}
                </Text>
              </View>
              <View style={styles.kycPendingBadge}>
                <Text style={styles.kycPendingText}>
                  {tenant.aadhaarVerified ? 'Verified' : 'Pending KYC'}
                </Text>
              </View>
            </View>

            {/* Section 1: Aadhaar Number Verification */}
            <View style={styles.sectionCard}>
              <View style={styles.labelRow}>
                <Text style={styles.sectionHeading}>1. Aadhaar Verification *</Text>
                <TouchableOpacity
                  style={styles.qrBtn}
                  onPress={() => {
                    if (onOpenQrScanner) {
                      setShowQrBox((v) => !v);
                    } else {
                      setShowQrBox((v) => !v);
                    }
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={styles.qrBtnText}>
                    {showQrBox ? 'Hide QR Box' : '📷 Scan Aadhaar QR'}
                  </Text>
                </TouchableOpacity>
              </View>

              {showQrBox && (
                <View style={styles.qrBoxWrap}>
                  <Text style={styles.qrHelperText}>
                    Paste UIDAI Aadhaar QR data to auto-fill Aadhaar number &amp; father&apos;s name:
                  </Text>
                  <TextInput
                    style={[styles.textInput, { height: 76, textAlignVertical: 'top' }]}
                    multiline
                    value={qrRawInput}
                    onChangeText={setQrRawInput}
                    placeholder="<PrintLetterBarcodeData uid='...' name='...' co='...' />"
                    placeholderTextColor="#94a3b8"
                  />
                  <TouchableOpacity
                    style={styles.qrParseBtn}
                    onPress={() => {
                      const parsed = parseAadhaarQrPayload(qrRawInput);
                      if (!parsed || !parsed.uid) {
                        Alert.alert('Invalid QR Format', 'Could not extract Aadhaar UID from pasted QR string.');
                        return;
                      }
                      setAadhaarInput(parsed.uid.replace(/\D/g, '').slice(0, 12));
                      if (parsed.co && !fatherName.trim()) {
                        setFatherName(parsed.co.replace(/^(S\/O|D\/O|W\/O|C\/O)\s*[:\-]?\s*/i, '').trim());
                      }
                      setShowQrBox(false);
                      setQrRawInput('');
                    }}
                  >
                    <Text style={styles.qrParseBtnText}>⚡ Auto-Fill From QR</Text>
                  </TouchableOpacity>
                </View>
              )}

              <Text style={styles.fieldLabel}>12-Digit Aadhaar Number</Text>
              <TextInput
                style={styles.textInput}
                value={aadhaarInput}
                onChangeText={(v) => setAadhaarInput(v.replace(/\D/g, '').slice(0, 12))}
                keyboardType="numeric"
                maxLength={12}
                placeholder="e.g. 548912345678"
                placeholderTextColor="#94a3b8"
              />

              {verhoeff ? (
                <View
                  style={[
                    styles.statusPill,
                    verhoeff.isValid ? styles.statusValid : styles.statusInvalid,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
                      { color: verhoeff.isValid ? '#15803d' : '#dc2626' },
                    ]}
                  >
                    {verhoeff.isValid ? '✓ Valid UIDAI Aadhaar checksum' : verhoeff.message}
                  </Text>
                </View>
              ) : (
                <Text style={styles.helperText}>
                  Free UIDAI Verhoeff checksum validation with ₹0 verification fee.
                </Text>
              )}
            </View>

            {/* Section 2: Optional Family & Contact Info */}
            <View style={styles.sectionCard}>
              <View style={styles.labelRow}>
                <Text style={styles.sectionHeading}>2. Family &amp; Contact Details</Text>
                <View style={styles.optionalTag}>
                  <Text style={styles.optionalTagText}>Optional</Text>
                </View>
              </View>

              <Text style={styles.fieldLabel}>Father&apos;s Name (Optional)</Text>
              <TextInput
                style={styles.textInput}
                value={fatherName}
                onChangeText={setFatherName}
                placeholder="e.g. Suresh Kumar"
                placeholderTextColor="#94a3b8"
              />

              <Text style={styles.fieldLabel}>Alternate / Parent Phone Number (Optional)</Text>
              <TextInput
                style={styles.textInput}
                value={alternatePhone}
                onChangeText={(v) => setAlternatePhone(v.replace(/[^0-9+ ]/g, '').slice(0, 15))}
                keyboardType="phone-pad"
                placeholder="e.g. 9876543210"
                placeholderTextColor="#94a3b8"
              />
            </View>

            {/* Section 3: Optional Aadhaar Photos */}
            <View style={styles.sectionCard}>
              <View style={styles.labelRow}>
                <Text style={styles.sectionHeading}>3. Aadhaar Card Photos</Text>
                <View style={styles.optionalTag}>
                  <Text style={styles.optionalTagText}>Optional</Text>
                </View>
              </View>
              <Text style={[styles.helperText, { marginTop: 0, marginBottom: 12 }]}>
                Front &amp; back photos are optional and appear inside the resident&apos;s About profile tab.
              </Text>

              <View style={styles.photoPairRow}>
                {/* Front Photo */}
                <View style={styles.photoBoxWrap}>
                  <Text style={styles.photoSideLabel}>Front Photo (Optional)</Text>
                  {frontPhoto ? (
                    <View style={styles.photoPreviewBox}>
                      <Image source={{ uri: frontPhoto }} style={styles.photoImg} resizeMode="cover" />
                      <TouchableOpacity
                        style={styles.removePhotoBtn}
                        onPress={() => setFrontPhoto('')}
                      >
                        <Text style={styles.removePhotoText}>✕</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.changePhotoBar}
                        onPress={() => void handlePickPhoto('FRONT')}
                      >
                        <Text style={styles.changePhotoText}>Change</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.uploadBox}
                      onPress={() => void handlePickPhoto('FRONT')}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.uploadIcon}>🪪</Text>
                      <Text style={styles.uploadTitle}>Add Front</Text>
                      <Text style={styles.uploadSub}>Optional</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Back Photo */}
                <View style={styles.photoBoxWrap}>
                  <Text style={styles.photoSideLabel}>Back Photo (Optional)</Text>
                  {backPhoto ? (
                    <View style={styles.photoPreviewBox}>
                      <Image source={{ uri: backPhoto }} style={styles.photoImg} resizeMode="cover" />
                      <TouchableOpacity
                        style={styles.removePhotoBtn}
                        onPress={() => setBackPhoto('')}
                      >
                        <Text style={styles.removePhotoText}>✕</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.changePhotoBar}
                        onPress={() => void handlePickPhoto('BACK')}
                      >
                        <Text style={styles.changePhotoText}>Change</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      style={styles.uploadBox}
                      onPress={() => void handlePickPhoto('BACK')}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.uploadIcon}>📄</Text>
                      <Text style={styles.uploadTitle}>Add Back</Text>
                      <Text style={styles.uploadSub}>Optional</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Sticky Footer */}
          <View style={styles.footer}>
            <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={saving}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.saveBtn,
                (!cleanAadhaar || saving) && { opacity: 0.6 },
              ]}
              onPress={() => void handleSubmit()}
              disabled={!cleanAadhaar || saving}
              activeOpacity={0.85}
            >
              {saving ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.saveBtnText}>✓ Verify &amp; Save Profile</Text>
              )}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#FAF9F6',
    paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrow: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0f172a',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: '#0f172a',
  },
  headerSub: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
  },
  residentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#fed7aa',
    padding: 14,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffedd5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#ea580c',
  },
  residentName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  residentMeta: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  kycPendingBadge: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 99,
  },
  kycPendingText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#ea580c',
  },
  sectionCard: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionHeading: {
    fontSize: 14.5,
    fontWeight: '900',
    color: '#0f172a',
  },
  qrBtn: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  qrBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1d4ed8',
  },
  qrBoxWrap: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
  },
  qrHelperText: {
    fontSize: 11,
    color: '#475569',
    marginBottom: 6,
  },
  qrParseBtn: {
    marginTop: 6,
    backgroundColor: '#1d4ed8',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  qrParseBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  optionalTag: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  optionalTagText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#475569',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6,
    marginTop: 6,
  },
  textInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: '600',
    color: '#0f172a',
    marginBottom: 4,
  },
  statusPill: {
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  statusValid: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
  },
  statusInvalid: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '800',
  },
  helperText: {
    fontSize: 11.5,
    color: '#64748b',
    marginTop: 6,
  },
  photoPairRow: {
    flexDirection: 'row',
    gap: 12,
  },
  photoBoxWrap: {
    flex: 1,
  },
  photoSideLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 6,
  },
  uploadBox: {
    height: 124,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  uploadIcon: {
    fontSize: 24,
    marginBottom: 4,
  },
  uploadTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0f172a',
  },
  uploadSub: {
    fontSize: 10.5,
    color: '#64748b',
    marginTop: 2,
  },
  photoPreviewBox: {
    height: 124,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    position: 'relative',
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  removePhotoBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePhotoText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  changePhotoBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingVertical: 5,
    alignItems: 'center',
  },
  changePhotoText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  cancelBtn: {
    flex: 0.7,
    backgroundColor: '#f1f5f9',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#475569',
  },
  saveBtn: {
    flex: 1.5,
    backgroundColor: '#ea580c',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: '#ffffff',
  },
});
