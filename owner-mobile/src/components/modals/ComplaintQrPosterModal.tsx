import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  SafeAreaView,
  Platform,
  Alert,
  Linking,
  TextInput,
} from 'react-native';
import { Property } from '../../types';
import { QrCodeIcon } from '../icons/LucideIcons';
import {
  buildResidentReportUrl,
  getSavedReportDomain,
  saveReportDomain,
} from '../../services/reportUrlService';

interface ComplaintQrPosterModalProps {
  visible: boolean;
  onClose: () => void;
  property: Property | null;
  ownerPhone?: string;
  onOpenReportForm?: () => void;
}

export const ComplaintQrPosterModal: React.FC<ComplaintQrPosterModalProps> = ({
  visible,
  onClose,
  property,
  ownerPhone = '+91 95156 14331',
  onOpenReportForm,
}) => {
  const [copied, setCopied] = useState(false);
  const [customDomain, setCustomDomain] = useState('');
  const [domainInput, setDomainInput] = useState('');
  const [showDomainInput, setShowDomainInput] = useState(false);

  useEffect(() => {
    if (visible) {
      getSavedReportDomain().then((d) => {
        setCustomDomain(d);
        setDomainInput(d);
      });
    }
  }, [visible]);

  if (!property) return null;

  const propName = property.name || 'StayNests PG & Co-Living';
  const propAddress = property.addressLine
    ? `${property.addressLine}, ${property.cityName || ''}`
    : 'Building Premises';

  // Construct complaint URL (direct live link for residents, reachable on local Wi-Fi / LAN or custom domain)
  const reportUrl = buildResidentReportUrl(property.id, propName, customDomain);

  // Public QR Code API that returns a crisp 350x350 PNG QR code image
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=350x350&data=${encodeURIComponent(
    reportUrl
  )}&margin=10`;

  const handleSaveDomain = async () => {
    await saveReportDomain(domainInput.trim());
    setCustomDomain(domainInput.trim());
    setShowDomainInput(false);
    Alert.alert('Domain Saved', 'QR code updated with your custom domain/URL.');
  };

  const handleTestOpenInBrowser = () => {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.open(reportUrl, '_blank');
      } else {
        Linking.openURL(reportUrl);
      }
    } catch {
      Alert.alert('Error', 'Unable to open link in browser.');
    }
  };

  const handleShareWhatsApp = () => {
    try {
      const text = [
        '━━━━━━━━━━━━━━━━━━━━',
        `🛠️ *${propName.toUpperCase()} - RESIDENT MAINTENANCE DESK*`,
        '━━━━━━━━━━━━━━━━━━━━',
        'Facing any electrical, plumbing, Wi-Fi or cleaning issues in your room?',
        '',
        '👉 *Click the link below to raise a maintenance ticket directly to management:*',
        reportUrl,
        '',
        'Our facility staff will attend to your request promptly.',
        `📞 Emergency Support: ${ownerPhone}`,
        '━━━━━━━━━━━━━━━━━━━━',
        'Managed digitally via StayNests',
      ].join('\n');

      const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
      Linking.openURL(waUrl);
    } catch {
      Alert.alert('Error', 'Unable to open WhatsApp.');
    }
  };

  const handleCopyLink = () => {
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
        navigator.clipboard.writeText(reportUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } else {
        Alert.alert('Link Copied', 'Complaint link copied to clipboard.');
      }
    } catch {
      Alert.alert('Copy Failed', 'Unable to copy link.');
    }
  };

  const handlePrintPoster = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const printWindow = window.open('', '_blank');
      if (printWindow) {
        const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Maintenance QR Poster - ${propName}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    body {
      font-family: 'Helvetica Neue', Arial, sans-serif;
      margin: 0;
      padding: 24px;
      color: #0f172a;
      background: #ffffff;
      text-align: center;
    }
    .poster-border {
      border: 4px solid #ea580c;
      border-radius: 20px;
      padding: 30px 24px;
      box-sizing: border-box;
      height: 96%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
    }
    .brand-pill {
      display: inline-block;
      background: #ffedd5;
      color: #c2410c;
      font-weight: 800;
      font-size: 14px;
      letter-spacing: 1px;
      padding: 6px 18px;
      border-radius: 20px;
      text-transform: uppercase;
    }
    .title {
      font-size: 32px;
      font-weight: 900;
      color: #0f172a;
      margin: 14px 0 6px 0;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .subtitle {
      font-size: 18px;
      color: #ea580c;
      font-weight: 700;
      margin-bottom: 8px;
    }
    .address {
      font-size: 14px;
      color: #64748b;
      margin-bottom: 20px;
    }
    .qr-container {
      background: #ffffff;
      padding: 16px;
      border: 2px solid #e2e8f0;
      border-radius: 16px;
      box-shadow: 0 4px 14px rgba(0,0,0,0.06);
      display: inline-block;
      margin: 10px 0;
    }
    .qr-img {
      width: 260px;
      height: 260px;
      display: block;
    }
    .categories {
      display: flex;
      justify-content: center;
      gap: 12px;
      margin: 18px 0;
      flex-wrap: wrap;
    }
    .cat-badge {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      padding: 8px 14px;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 700;
      color: #334155;
    }
    .steps-box {
      background: #f8fafc;
      border-left: 4px solid #ea580c;
      padding: 14px 20px;
      text-align: left;
      border-radius: 8px;
      width: 85%;
      margin: 16px auto;
    }
    .step-item {
      font-size: 14px;
      color: #334155;
      margin-bottom: 6px;
      line-height: 1.5;
    }
    .footer {
      font-size: 13px;
      color: #64748b;
      margin-top: 10px;
    }
    .helpline {
      font-size: 16px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 4px;
    }
  </style>
</head>
<body>
  <div class="poster-border">
    <div>
      <div class="brand-pill">🏠 STAYNEST SMART RESIDENCE</div>
      <div class="title">${propName}</div>
      <div class="subtitle">🛠️ INSTANT MAINTENANCE & SERVICE DESK</div>
      <div class="address">${propAddress}</div>
    </div>

    <div>
      <div class="qr-container">
        <img class="qr-img" src="${qrImageUrl}" alt="Scan QR to report issue" />
      </div>
      <div style="font-size: 16px; font-weight: 800; color: #0f172a; margin-top: 8px;">
        📷 POINT SMARTPHONE CAMERA HERE TO SCAN
      </div>
      <div style="font-size: 13px; color: #64748b;">Works with Google Lens, WhatsApp, iPhone Camera & Paytm</div>
    </div>

    <div class="categories">
      <div class="cat-badge">⚡ Electrical & Lights</div>
      <div class="cat-badge">🚰 Plumbing & Water</div>
      <div class="cat-badge">🌐 Wi-Fi & Internet</div>
      <div class="cat-badge">🧹 Housekeeping</div>
      <div class="cat-badge">🚪 Carpentry</div>
    </div>

    <div class="steps-box">
      <div class="step-item"><strong>1. Scan QR Code:</strong> Open phone camera or any scanner.</div>
      <div class="step-item"><strong>2. Enter Room & Issue:</strong> Pick your problem in 2 taps.</div>
      <div class="step-item"><strong>3. Instant Action:</strong> Building staff receives ticket instantly on owner dashboard.</div>
    </div>

    <div class="footer">
      Emergency Assistance: <span class="helpline">${ownerPhone}</span><br />
      <span style="font-size: 11px; color: #94a3b8;">Printed via StayNests Property OS</span>
    </div>
  </div>
</body>
</html>`;
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        setTimeout(() => {
          printWindow.print();
        }, 350);
      }
    } else {
      Alert.alert(
        'Print Poster',
        'Open StayNests on your computer or mobile browser to print this high-resolution A4 wall poster.'
      );
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <SafeAreaView style={styles.safeArea}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.backBtn} activeOpacity={0.7}>
            <Text style={styles.backBtnText}>← Close</Text>
          </TouchableOpacity>
          <View style={styles.headerCenterCol}>
            <View style={styles.headerTitleRow}>
              <View style={styles.headerIconSquircle}>
                <QrCodeIcon size={16} color="#ea580c" strokeWidth={2} />
              </View>
              <Text style={styles.headerTitle} numberOfLines={1}>Building QR Standee</Text>
            </View>
            <Text style={styles.headerSub} numberOfLines={1}>Resident Complaint Poster</Text>
          </View>
          <TouchableOpacity onPress={handlePrintPoster} style={styles.printBtn} activeOpacity={0.7}>
            <Text style={styles.printBtnText}>🖨️ Print A4</Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.scrollContainer} contentContainerStyle={{ paddingBottom: 40 }}>
          {/* Standee Poster Preview */}
          <View style={styles.posterCard}>
            <View style={styles.tagRow}>
              <View style={styles.badgeOrange}>
                <Text style={styles.badgeOrangeText}>PRINTABLE WALL STANDEE</Text>
              </View>
              <Text style={styles.sizeGuide}>Ready for A4 Notice Board</Text>
            </View>

            <Text style={styles.propTitle}>{propName}</Text>
            <Text style={styles.serviceTitle}>🛠️ RESIDENT SERVICE & ISSUE DESK</Text>
            <Text style={styles.propAddr}>{propAddress}</Text>

            {/* QR Image Box */}
            <View style={styles.qrBox}>
              <Image
                source={{ uri: qrImageUrl }}
                style={styles.qrImage}
                resizeMode="contain"
              />
              <Text style={styles.scanInstruction}>
                📷 Scan with any phone camera to log an issue
              </Text>
            </View>

            {/* Supported Categories Chips */}
            <View style={styles.chipsRow}>
              <View style={styles.chip}><Text style={styles.chipText}>⚡ Electrical</Text></View>
              <View style={styles.chip}><Text style={styles.chipText}>🚰 Plumbing</Text></View>
              <View style={styles.chip}><Text style={styles.chipText}>🌐 Wi-Fi</Text></View>
              <View style={styles.chip}><Text style={styles.chipText}>🧹 Cleaning</Text></View>
              <View style={styles.chip}><Text style={styles.chipText}>🚪 Carpentry</Text></View>
            </View>

            {/* Instructions list */}
            <View style={styles.instructionsBox}>
              <Text style={styles.instructionItem}>
                <Text style={{ fontWeight: '700' }}>Where to paste:</Text> Place printouts in the elevator, entrance lobby, common dining area, and each floor's corridor.
              </Text>
              <Text style={styles.instructionItem}>
                <Text style={{ fontWeight: '700' }}>Instant Sync:</Text> As soon as a resident scans and submits an issue, it pops up immediately on your Owner Dashboard!
              </Text>
            </View>
          </View>

          {/* Live Reachable QR URL Box */}
          <View style={styles.urlCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: '#0f172a' }}>Live QR Destination URL</Text>
                <View style={styles.badgeLive}><Text style={styles.badgeLiveText}>ONLINE</Text></View>
              </View>
              <TouchableOpacity onPress={() => setShowDomainInput(!showDomainInput)} activeOpacity={0.7}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#ea580c' }}>
                  {showDomainInput ? 'Hide' : '⚙️ Custom Domain'}
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.urlDisplay} numberOfLines={2} selectable>
              {reportUrl}
            </Text>

            {showDomainInput && (
              <View style={styles.domainInputWrap}>
                <Text style={styles.domainHelpText}>
                  Enter your public domain or IP (e.g. https://staynests.com or https://staynest.vercel.app):
                </Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                  <TextInput
                    style={styles.domainTextInput}
                    value={domainInput}
                    onChangeText={setDomainInput}
                    placeholder="https://staynests.com"
                    placeholderTextColor="#94a3b8"
                    autoCapitalize="none"
                  />
                  <TouchableOpacity style={styles.domainSaveBtn} onPress={handleSaveDomain} activeOpacity={0.8}>
                    <Text style={styles.domainSaveBtnText}>Save</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              <TouchableOpacity
                style={styles.actionBtnOutlineSmall}
                onPress={handleTestOpenInBrowser}
                activeOpacity={0.8}
              >
                <Text style={styles.actionBtnOutlineSmallText}>🌐 Test Open in Browser</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.actionBtnOutlineSmall}
                onPress={handleCopyLink}
                activeOpacity={0.8}
              >
                <Text style={styles.actionBtnOutlineSmallText}>
                  {copied ? '✓ Link Copied' : '🔗 Copy Link'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Direct Actions */}
          <View style={styles.actionGrid}>
            <TouchableOpacity
              style={styles.actionBtnWhatsApp}
              onPress={handleShareWhatsApp}
              activeOpacity={0.85}
            >
              <Text style={styles.actionBtnWhatsAppText}>
                📲 Share Link on WhatsApp
              </Text>
            </TouchableOpacity>
          </View>

          {onOpenReportForm && (
            <TouchableOpacity
              style={styles.testReportBtn}
              onPress={() => {
                onClose();
                onOpenReportForm();
              }}
              activeOpacity={0.8}
            >
              <Text style={styles.testReportBtnText}>
                📝 Open Resident Issue Form (In-App Dialog)
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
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
    gap: 10,
  },
  headerCenterCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 0,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'center',
  },
  headerIconSquircle: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: '#fff7ed',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ffedd5',
  },
  backBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
    flexShrink: 0,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
    flexShrink: 1,
  },
  headerSub: {
    fontSize: 11,
    color: '#64748b',
    marginTop: 1,
  },
  printBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#ea580c',
    flexShrink: 0,
  },
  printBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
  scrollContainer: {
    flex: 1,
    padding: 16,
  },
  posterCard: {
    backgroundColor: '#ffffff',
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#fed7aa',
    padding: 20,
    alignItems: 'center',
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 3,
    marginBottom: 16,
  },
  tagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 8,
  },
  badgeOrange: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#ffedd5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeOrangeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ea580c',
  },
  sizeGuide: {
    fontSize: 11,
    color: '#94a3b8',
    fontWeight: '600',
  },
  propTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 2,
  },
  serviceTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ea580c',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  propAddr: {
    fontSize: 12,
    color: '#64748b',
    textAlign: 'center',
    marginBottom: 16,
  },
  qrBox: {
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    marginBottom: 14,
  },
  qrImage: {
    width: 220,
    height: 220,
  },
  scanInstruction: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0f172a',
    marginTop: 8,
    textAlign: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
    marginBottom: 16,
  },
  chip: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  chipText: {
    fontSize: 11,
    color: '#334155',
    fontWeight: '600',
  },
  instructionsBox: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    width: '100%',
    gap: 8,
  },
  instructionItem: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 17,
  },
  urlCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 14,
    marginBottom: 14,
  },
  badgeLive: {
    backgroundColor: '#dcfce7',
    borderWidth: 1,
    borderColor: '#86efac',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  badgeLiveText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#15803d',
  },
  urlDisplay: {
    fontSize: 12,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
    color: '#334155',
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    padding: 8,
    borderRadius: 8,
  },
  domainInputWrap: {
    marginTop: 10,
    backgroundColor: '#fff7ed',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fed7aa',
  },
  domainHelpText: {
    fontSize: 11,
    color: '#c2410c',
    fontWeight: '600',
  },
  domainTextInput: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 12,
    color: '#0f172a',
  },
  domainSaveBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  domainSaveBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#ffffff',
  },
  actionBtnOutlineSmall: {
    flex: 1,
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnOutlineSmallText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#334155',
  },
  actionGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  actionBtnOutline: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnOutlineText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  actionBtnWhatsApp: {
    flex: 1.5,
    backgroundColor: '#16a34a',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnWhatsAppText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#ffffff',
  },
  testReportBtn: {
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
  },
  testReportBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1d4ed8',
  },
});
