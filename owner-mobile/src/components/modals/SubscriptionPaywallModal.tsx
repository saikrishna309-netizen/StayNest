import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
  AppState,
  Linking,
  SafeAreaView,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { safeStorage } from '../../utils/safeStorage';
import {
  AutoPayApp,
  BackendSubscriptionPlan,
  fetchActiveSubscriptionPlans,
  formatDisplayDate,
  startProTrialWithAutoPay,
  verifyAndSyncSubscription,
  SubscriptionState,
} from '../../services/subscriptionService';
import { GooglePayLogo, PhonePeLogo, PaytmLogo, CardPaymentLogo } from '../PaymentLogos';

const PENDING_AUTOPAY_KEY = '@staynest_pending_autopay_v1';

interface SubscriptionPaywallModalProps {
  visible: boolean;
  reason?: 'PROPERTY_LIMIT' | 'WHATSAPP_LIMIT' | 'UPGRADE' | 'TRIAL_EXPIRED';
  trialExpired?: boolean;
  onClose: () => void;
  onActivated?: (state: SubscriptionState) => void;
}

export const SubscriptionPaywallModal: React.FC<SubscriptionPaywallModalProps> = ({
  visible,
  reason = 'UPGRADE',
  trialExpired = false,
  onClose,
  onActivated,
}) => {
  const [selectedApp, setSelectedApp] = useState<AutoPayApp>('PHONEPE');
  const [plans, setPlans] = useState<BackendSubscriptionPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [billingCycle, setBillingCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [pendingSubscriptionId, setPendingSubscriptionId] = useState<string | null>(null);
  const [pendingShortUrl, setPendingShortUrl] = useState<string | null>(null);
  const appStateRef = useRef(AppState.currentState);
  const pollingInFlightRef = useRef(false);

  const persistPendingAutoPay = async (subscriptionId: string | null, shortUrl: string | null) => {
    try {
      if (!subscriptionId) {
        await safeStorage.removeItem(PENDING_AUTOPAY_KEY);
      } else {
        await safeStorage.setItem(
          PENDING_AUTOPAY_KEY,
          JSON.stringify({ subscriptionId, shortUrl, createdAt: Date.now() })
        );
      }
    } catch {}
  };

  useEffect(() => {
    if (!visible) return;
    void fetchActiveSubscriptionPlans().then((list) => {
      const sorted = [...list].sort((a, b) => (a.priceMonthlyPaise || 0) - (b.priceMonthlyPaise || 0));
      setPlans(sorted);
      if (sorted.length > 0) {
        const defaultProPlus =
          sorted.find((p) => p.planCode === 'PRO_399' || p.maxProperties > 2) ||
          sorted[sorted.length - 1];
        setSelectedPlanId(defaultProPlus.id);
      }
    });
    // Restore pending Razorpay session if user switched out to Chrome/UPI app and returned
    void safeStorage
      .getItem(PENDING_AUTOPAY_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed?.subscriptionId && (!parsed.createdAt || Date.now() - parsed.createdAt < 30 * 60_000)) {
          setPendingSubscriptionId((prev) => prev || parsed.subscriptionId);
          setPendingShortUrl((prev) => prev || parsed.shortUrl || null);
        } else {
          void safeStorage.removeItem(PENDING_AUTOPAY_KEY);
        }
      })
      .catch(() => {});
  }, [visible, reason]);

  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0] || null;
  const selectedMonthlyRupees = selectedPlan ? Math.round(selectedPlan.priceMonthlyPaise / 100) : 149;
  const selectedAnnualRupees = selectedPlan?.priceAnnualPaise && selectedPlan.priceAnnualPaise > 0
    ? Math.round(selectedPlan.priceAnnualPaise / 100)
    : Math.round(selectedMonthlyRupees * 12 * 0.9);
  const selectedPriceRupees = billingCycle === 'YEARLY' ? selectedAnnualRupees : selectedMonthlyRupees;

  const nextMonthDate = formatDisplayDate(
    new Date(Date.now() + 30 * 86_400_000).toISOString().split('T')[0]
  );

  const handleVerifyNow = async (
    subIdOverride?: string | null,
    silent = false,
    paymentId?: string,
    signature?: string,
    maxAttempts = 1
  ) => {
    const targetId = subIdOverride ?? pendingSubscriptionId;
    if (!targetId || pollingInFlightRef.current) return;
    pollingInFlightRef.current = true;
    setVerifying(true);
    setProcessingPayment(true);
    try {
      let lastResult: Awaited<ReturnType<typeof verifyAndSyncSubscription>> | null = null;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        if (attempt > 0) {
          await new Promise((r) => setTimeout(r, 2000));
        }
        const res = await verifyAndSyncSubscription(targetId, paymentId, signature);
        lastResult = res;
        if (res.verified || res.cancelled) {
          break;
        }
      }

      if (!lastResult) return;
      const { verified, cancelled, paymentReceived, state } = lastResult;

      if (verified) {
        setPendingSubscriptionId(null);
        setPendingShortUrl(null);
        await persistPendingAutoPay(null, null);
        onActivated?.(state);
        onClose();
        Alert.alert(
          paymentReceived ? '👑 Payment Received & Activated!' : '👑 Pro Trial Activated!',
          paymentReceived
            ? `Razorpay payment verified! Your StayNests plan is now active until ${formatDisplayDate(state.nextBillingDate)}.`
            : `UPI AutoPay confirmed! Your 1-Month Free Trial is active (₹0 today, ₹${selectedPriceRupees}/mo starting ${formatDisplayDate(state.nextBillingDate)}).`
        );
      } else if (cancelled) {
        setPendingSubscriptionId(null);
        setPendingShortUrl(null);
        await persistPendingAutoPay(null, null);
        onActivated?.(state);
        Alert.alert(
          'Plan Not Activated',
          state.lastPaymentError || 'Your Razorpay payment failed or was cancelled. No charges were made and your plan was not activated.'
        );
      } else if (!silent) {
        Alert.alert(
          'Payment Not Confirmed Yet',
          'We have not received payment confirmation from Razorpay yet. Please complete the payment in Razorpay or tap "Cancel / Payment Not Done".'
        );
      }
    } finally {
      pollingInFlightRef.current = false;
      setVerifying(false);
      setProcessingPayment(false);
    }
  };

  useEffect(() => {
    if (!visible || !pendingSubscriptionId) return;
    const sub = AppState.addEventListener('change', (nextAppState) => {
      const prev = appStateRef.current;
      appStateRef.current = nextAppState;
      // Poll Razorpay status cleanly up to 3 times when returning from Chrome / UPI app
      if ((prev === 'inactive' || prev === 'background') && nextAppState === 'active') {
        void handleVerifyNow(pendingSubscriptionId, false, undefined, undefined, 3);
      }
    });
    return () => sub.remove();
  }, [visible, pendingSubscriptionId]);

  const openWebRazorpayCheckout = async (keyId: string, subId: string): Promise<boolean> => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') {
      return false;
    }
    const ensureScript = () =>
      new Promise<boolean>((resolve) => {
        if ((window as any).Razorpay) {
          resolve(true);
          return;
        }
        const script = document.createElement('script');
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
      });

    const loaded = await ensureScript();
    if (!loaded || !(window as any).Razorpay) return false;

    const rzp = new (window as any).Razorpay({
      key: keyId,
      subscription_id: subId,
      name: 'StayNests',
      description: `${selectedPlan?.name || 'StayNests Plan'} (${billingCycle})`,
      theme: { color: '#ea580c' },
      handler: (response: { razorpay_payment_id?: string; razorpay_signature?: string }) => {
        void handleVerifyNow(subId, false, response?.razorpay_payment_id, response?.razorpay_signature);
      },
      modal: {
        ondismiss: () => {
          setPendingSubscriptionId(null);
          setPendingShortUrl(null);
          void persistPendingAutoPay(null, null);
          Alert.alert(
            'Plan Not Activated',
            'Razorpay checkout was closed without completing payment. Your plan was not activated.'
          );
        },
      },
    });
    rzp.open();
    return true;
  };

  const isExpired = trialExpired || reason === 'TRIAL_EXPIRED';

  const reasonBannerText =
    isExpired
      ? `Your free trial expired. Explore more features with plan upgradation — activate StayNests Pro (₹${selectedPriceRupees.toLocaleString('en-IN')}/${billingCycle === 'YEARLY' ? 'yr' : 'mo'}) now.`
      : reason === 'PROPERTY_LIMIT'
      ? 'Your ₹149/mo plan allows up to 2 properties. Upgrade to the ₹399/mo Pro Plus plan to add more than 2 properties.'
      : reason === 'WHATSAPP_LIMIT'
      ? "You've reached 5/5 free WhatsApp reminders this month. Upgrade to Pro for unlimited reminders."
      : 'Choose ₹149/mo (up to 2 properties) or ₹399/mo (more than 2 properties).';

  const handleStartTrial = async () => {
    setSubmitting(true);
    try {
      const isWeb = Platform.OS === 'web';
      const { state, launchedUpiApp, shortUrl, razorpayKeyId } = await startProTrialWithAutoPay(
        selectedApp,
        selectedPlan?.id,
        billingCycle,
        isWeb
      );
      const subId = state.subscriptionId || null;
      setPendingSubscriptionId(subId);
      setPendingShortUrl(shortUrl || null);
      await persistPendingAutoPay(subId, shortUrl || null);

      if (isWeb && razorpayKeyId && subId) {
        const openedInApp = await openWebRazorpayCheckout(razorpayKeyId, subId);
        if (openedInApp) return;
      }

      if (isWeb && shortUrl) {
        await Linking.openURL(shortUrl).catch(() => {});
        return;
      }

      if (!launchedUpiApp && !shortUrl) {
        Alert.alert(
          'Complete Razorpay Payment',
          'Could not open the payment app automatically. Please complete your Razorpay checkout and tap "Verify Payment & Activate".'
        );
      }
    } catch (err: any) {
      Alert.alert(
        'Could Not Start Razorpay',
        err?.message || 'Unable to create Razorpay payment mandate. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent={false} statusBarTranslucent={false} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.modalSafeArea}>
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Text style={{ fontSize: 16, color: '#0f172a', fontWeight: '800' }}>←</Text>
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <View style={styles.proPill}>
                <Text style={styles.proPillText}>
                  {isExpired ? '🔒 FREE TRIAL EXPIRED • PLAN UPGRADATION' : '👑 STAYNESTS PRO • 1-MONTH FREE TRIAL'}
                </Text>
              </View>
              <Text style={styles.title}>
                {isExpired ? 'Your Free Trial Expired' : 'Upgrade to StayNests Pro'}
              </Text>
            </View>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
            <View style={styles.reasonBox}>
              <Text style={styles.reasonText}>{reasonBannerText}</Text>
            </View>

            {/* Billing Cycle Toggle (Monthly vs Yearly 10% Off) */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              <TouchableOpacity
                onPress={() => setBillingCycle('MONTHLY')}
                style={[
                  styles.methodChip,
                  billingCycle === 'MONTHLY' && styles.methodChipActive,
                ]}
              >
                <Text style={[styles.methodChipText, billingCycle === 'MONTHLY' && styles.methodChipTextActive]}>
                  Monthly
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setBillingCycle('YEARLY')}
                style={[
                  styles.methodChip,
                  billingCycle === 'YEARLY' && styles.methodChipActive,
                ]}
              >
                <Text style={[styles.methodChipText, billingCycle === 'YEARLY' && styles.methodChipTextActive]}>
                  Yearly (Save 10%)
                </Text>
              </TouchableOpacity>
            </View>

            {/* Price Hero Highlighted First (₹0 Today + ₹5 Refundable Mandate Note) */}
            <View style={styles.priceCard}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                <Text style={styles.priceZero}>
                  {isExpired || billingCycle === 'YEARLY' ? `₹${selectedPriceRupees.toLocaleString('en-IN')}` : '₹0'}
                </Text>
                <Text style={styles.priceToday}>
                  {billingCycle === 'YEARLY' ? '/year (10% off)' : isExpired ? '/month' : 'Today'}
                </Text>
              </View>
              <Text style={styles.priceSub}>
                {isExpired ? (
                  <>
                    Instant full access via <Text style={{ fontWeight: '800', color: '#0f172a' }}>Razorpay UPI AutoPay</Text> • Cancel anytime in 1 tap
                  </>
                ) : (
                  <>
                    <Text style={{ fontWeight: '800', color: '#0f172a' }}>₹0 plan fee today</Text> (Razorpay may verify with a refundable ₹5 mandate check) • Then{' '}
                    <Text style={{ fontWeight: '800', color: '#0f172a' }}>₹{selectedPriceRupees}/month</Text> starting {nextMonthDate}
                  </>
                )}
              </Text>
            </View>

            {/* Live DB Plan Selector (₹149 listed first, ₹399 selected by default) */}
            {plans.length > 0 && (
              <View style={{ marginBottom: 14, gap: 8 }}>
                <Text style={styles.methodLabel}>CHOOSE YOUR PLAN</Text>
                {plans.map((pl) => {
                  const isSel = pl.id === selectedPlan?.id;
                  const monthly = Math.round(pl.priceMonthlyPaise / 100);
                  const annual = pl.priceAnnualPaise && pl.priceAnnualPaise > 0
                    ? Math.round(pl.priceAnnualPaise / 100)
                    : Math.round(monthly * 12 * 0.9);
                  const displayPrice = billingCycle === 'YEARLY' ? annual : monthly;
                  const propLabel = pl.maxProperties >= 100 ? 'More than 2 / Unlimited Properties' : `Up to ${pl.maxProperties} Properties`;
                  return (
                    <TouchableOpacity
                      key={pl.id}
                      onPress={() => setSelectedPlanId(pl.id)}
                      activeOpacity={0.85}
                      style={[
                        styles.compareCard,
                        {
                          marginBottom: 0,
                          borderWidth: isSel ? 2 : 1,
                          borderColor: isSel ? '#ea580c' : '#e2e8f0',
                          backgroundColor: isSel ? '#fff7ed' : '#ffffff',
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        },
                      ]}
                    >
                      <View style={{ flex: 1, paddingRight: 8 }}>
                        <Text style={{ fontSize: 14, fontWeight: '800', color: '#0f172a' }}>{pl.name}</Text>
                        <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>{propLabel} • All Features</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontSize: 17, fontWeight: '900', color: '#ea580c' }}>
                          ₹{displayPrice.toLocaleString('en-IN')}
                        </Text>
                        <Text style={{ fontSize: 10, color: '#64748b' }}>
                          {billingCycle === 'YEARLY' ? '/year (10% off)' : '/month'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {/* Plan Comparison */}
            <View style={styles.compareCard}>
              <View style={styles.compareRowHeader}>
                <Text style={[styles.compareColLabel, { flex: 1.4 }]}>Feature</Text>
                <Text style={[styles.compareColLabel, { flex: 0.8, textAlign: 'center' }]}>₹149</Text>
                <Text style={[styles.compareColLabel, { flex: 1, textAlign: 'center', color: '#ea580c' }]}>₹399</Text>
              </View>
              {[
                { name: 'Properties Allowed', free: 'Up to 2', pro: 'Unlimited (>2)' },
                { name: 'WhatsApp Reminders', free: '50 / month', pro: 'Unlimited' },
                { name: '1-Tap Resident Calls', free: 'Unlimited', pro: 'Unlimited' },
                { name: 'Rooms, Beds & Finance', free: 'Full Access', pro: 'Full Access' },
              ].map((row) => (
                <View key={row.name} style={styles.compareRow}>
                  <Text style={[styles.compareFeat, { flex: 1.4 }]}>{row.name}</Text>
                  <Text style={[styles.compareVal, { flex: 0.8, textAlign: 'center' }]}>{row.free}</Text>
                  <Text style={[styles.compareValPro, { flex: 1, textAlign: 'center' }]}>{row.pro}</Text>
                </View>
              ))}
            </View>

            {/* UPI AutoPay App Selector with Premium Brand Logos */}
            <Text style={styles.methodLabel}>SELECT UPI AUTOPAY APP</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              {(
                [
                  { id: 'PHONEPE', label: 'PhonePe', logo: <PhonePeLogo size={26} /> },
                  { id: 'GPAY', label: 'Google Pay', logo: <GooglePayLogo size={26} /> },
                  { id: 'PAYTM', label: 'Paytm', logo: <PaytmLogo size={26} /> },
                  { id: 'UPI', label: 'Any UPI / Card', logo: <CardPaymentLogo size={26} /> },
                ] as const
              ).map((app) => {
                const active = selectedApp === app.id;
                return (
                  <TouchableOpacity
                    key={app.id}
                    style={[
                      {
                        width: '48%',
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        paddingVertical: 11,
                        paddingHorizontal: 12,
                        borderRadius: 14,
                        borderWidth: active ? 2 : 1,
                        borderColor: active ? '#ea580c' : '#e2e8f0',
                        backgroundColor: active ? '#fff7ed' : '#ffffff',
                      },
                    ]}
                    onPress={() => setSelectedApp(app.id)}
                    activeOpacity={0.85}
                  >
                    <View
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: 10,
                        backgroundColor: '#f8fafc',
                        borderWidth: 1,
                        borderColor: '#e2e8f0',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {app.logo}
                    </View>
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: active ? '800' : '700',
                        color: active ? '#ea580c' : '#0f172a',
                        flex: 1,
                      }}
                      numberOfLines={1}
                    >
                      {app.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.footnote}>
              {isExpired
                ? `🔒 Razorpay UPI AutoPay • Immediate activation (₹${selectedPriceRupees.toLocaleString('en-IN')}/${billingCycle === 'YEARLY' ? 'year' : 'month'}) • Auto-renews ${billingCycle === 'YEARLY' ? 'yearly' : 'monthly'} until cancelled.`
                : `🔒 UPI AutoPay Mandate • ₹5 verification hold (if charged) is 100% refunded by Razorpay • Auto-debits ₹${selectedPriceRupees.toLocaleString('en-IN')}${billingCycle === 'YEARLY' ? '/year today' : `/mo from ${nextMonthDate}`}.`}
            </Text>
          </ScrollView>

          {/* Bottom Pinned Primary Action Bar */}
          <View style={{ paddingTop: 10, borderTopWidth: 1, borderTopColor: '#e2e8f0', backgroundColor: '#f8fafc' }}>
            {pendingSubscriptionId ? (
              <View style={[styles.reasonBox, { marginBottom: 0 }]}>
                <Text style={styles.reasonText}>
                  ⏳ Waiting for Razorpay payment confirmation ({pendingSubscriptionId}). Complete payment in Razorpay, then tap Verify below.
                </Text>
                {pendingShortUrl ? (
                  <TouchableOpacity
                    style={[styles.ctaBtn, { marginTop: 10, backgroundColor: '#0f172a' }]}
                    onPress={() => {
                      void Linking.openURL(pendingShortUrl);
                    }}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.ctaBtnText}>Open Razorpay Payment Page →</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  style={[styles.ctaBtn, { marginTop: 10 }, verifying && { opacity: 0.65 }]}
                  onPress={() => handleVerifyNow(pendingSubscriptionId, false)}
                  disabled={verifying}
                  activeOpacity={0.85}
                >
                  {verifying ? (
                    <ActivityIndicator color="#ffffff" />
                  ) : (
                    <Text style={styles.ctaBtnText}>Verify Payment & Activate</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={{ marginTop: 8, paddingVertical: 6, alignItems: 'center' }}
                  onPress={() => {
                    setPendingSubscriptionId(null);
                    setPendingShortUrl(null);
                    void persistPendingAutoPay(null, null);
                    Alert.alert(
                      'Plan Not Activated',
                      'Payment was cancelled or not completed. Your plan has not been activated.'
                    );
                  }}
                >
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#dc2626' }}>
                    Cancel / Payment Not Done
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.ctaBtn, submitting && { opacity: 0.65 }]}
                onPress={handleStartTrial}
                disabled={submitting}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.ctaBtnText}>
                    {isExpired
                      ? `Activate ${selectedPlan?.name?.split('(')[0]?.trim() || 'Pro'} (₹${selectedPriceRupees.toLocaleString('en-IN')}/${billingCycle === 'YEARLY' ? 'yr' : 'mo'}) →`
                      : billingCycle === 'YEARLY'
                      ? `Pay ₹${selectedPriceRupees.toLocaleString('en-IN')}/yr Now →`
                      : 'Pay ₹0 Now →'}
                  </Text>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>
        {processingPayment && (
          <View
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.72)',
              justifyContent: 'center',
              alignItems: 'center',
              padding: 24,
              zIndex: 999,
            }}
          >
            <View
              style={{
                width: '100%',
                maxWidth: 320,
                backgroundColor: '#ffffff',
                borderRadius: 22,
                padding: 24,
                alignItems: 'center',
                gap: 12,
              }}
            >
              <ActivityIndicator size="large" color="#ea580c" />
              <Text style={{ fontSize: 16, fontWeight: '800', color: '#0f172a', textAlign: 'center' }}>
                Payment Processing...
              </Text>
              <Text style={{ fontSize: 12.5, color: '#64748b', textAlign: 'center', lineHeight: 18 }}>
                Confirming payment status with Razorpay. Please do not press back or close this screen.
              </Text>
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalSafeArea: {
    flex: 1,
    backgroundColor: '#f8fafc',
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 34) + 10 : 0,
    paddingBottom: Platform.OS === 'android' ? 32 : 0,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    flex: 1,
    backgroundColor: '#f8fafc',
    padding: 18,
    paddingBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  proPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fed7aa',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 99,
    marginBottom: 6,
  },
  proPillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#ea580c',
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  reasonBox: {
    backgroundColor: '#fff7ed',
    borderWidth: 1,
    borderColor: '#fdba74',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  reasonText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#9a3412',
    lineHeight: 18,
  },
  priceCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#efece9',
    padding: 14,
    marginBottom: 12,
  },
  priceZero: {
    fontSize: 28,
    fontWeight: '900',
    color: '#ea580c',
  },
  priceToday: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0f172a',
  },
  priceSub: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 4,
  },
  compareCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#efece9',
    padding: 12,
    marginBottom: 14,
  },
  compareRowHeader: {
    flexDirection: 'row',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  compareColLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748b',
  },
  compareRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f8fafc',
  },
  compareFeat: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  compareVal: {
    fontSize: 12,
    color: '#64748b',
    fontWeight: '600',
  },
  compareValPro: {
    fontSize: 12,
    color: '#15803d',
    fontWeight: '800',
  },
  methodLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    marginBottom: 6,
  },
  methodRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  methodChip: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  methodChipActive: {
    backgroundColor: '#fff7ed',
    borderColor: '#ea580c',
  },
  methodChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  methodChipTextActive: {
    color: '#ea580c',
    fontWeight: '800',
  },
  ctaBtn: {
    backgroundColor: '#ea580c',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaBtnText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '800',
  },
  footnote: {
    fontSize: 11,
    color: '#64748b',
    textAlign: 'center',
    marginTop: 10,
  },
});
