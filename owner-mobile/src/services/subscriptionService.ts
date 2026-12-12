import { Linking, Platform } from 'react-native';
import { apiClient } from '../api/client';
import { safeStorage } from '../utils/safeStorage';
import { emitDataChanged } from '../utils/appEvents';

export type PlanTier = 'FREE' | 'PRO_TRIAL' | 'PRO_ACTIVE';
export type AutoPayApp = 'PHONEPE' | 'GPAY' | 'PAYTM' | 'UPI';

export interface SubscriptionState {
  plan: PlanTier;
  planName?: string;
  planCode?: string;
  autopayStatus: 'NONE' | 'PENDING' | 'ACTIVE' | 'CANCELLED' | 'FAILED';
  startDate?: string; // YYYY-MM-DD
  nextBillingDate: string; // YYYY-MM-DD
  trialEndDate?: string; // YYYY-MM-DD
  planBillingStartDate?: string; // YYYY-MM-DD
  subscriptionId?: string;
  autoPayMethod?: AutoPayApp;
  paymentMethod?: string;
  lastPaymentStatus?: string;
  lastPaymentError?: string | null;
  amountRupees?: number;
  paymentActivated?: boolean;
  trialDaysLeft?: number;
  trialExpired?: boolean;
  hasFullAccess?: boolean;
  maxProperties?: number;
  maxRooms?: number;
  maxStaffSeats?: number;
  reportsAccess?: boolean;
  exportAccess?: boolean;
  updatedAt: string;
}

export interface SubscriptionTransaction {
  id: string;
  amountPaise: number;
  currency: string;
  status: string;
  paymentGateway: string;
  paymentMethod: string;
  gatewayTxnId?: string;
  razorpayOrderId?: string;
  billingMonth?: string;
  invoiceNumber?: string;
  failureReason?: string | null;
  planName: string;
  createdAt: string;
}

export interface OwnerAppConfig {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  accountStatus: string;
  kycStatus: string;
  kycRejectionReason?: string | null;
  featureFlags: Record<string, boolean>;
  latestAnnouncement?: {
    id: string;
    title: string;
    message: string;
    createdAt: string;
  } | null;
}

const APP_CONFIG_STORAGE_KEY = '@staynest_owner_app_config_v1';

export const syncOwnerAppConfig = async (): Promise<OwnerAppConfig | null> => {
  try {
    const cfg = await apiClient<OwnerAppConfig>('/owner/config');
    if (cfg) {
      await safeStorage.setItem(APP_CONFIG_STORAGE_KEY, JSON.stringify(cfg)).catch(() => {});
      return cfg;
    }
  } catch {
    try {
      const cached = await safeStorage.getItem(APP_CONFIG_STORAGE_KEY);
      if (cached) return JSON.parse(cached) as OwnerAppConfig;
    } catch {}
  }
  return null;
};

export const isFeatureFlagEnabled = (config: OwnerAppConfig | null, flagKey: string): boolean => {
  if (!config || !config.featureFlags || !(flagKey in config.featureFlags)) return true;
  return Boolean(config.featureFlags[flagKey]);
};

export interface BackendSubscriptionPlan {
  id: string;
  planCode: string;
  name: string;
  priceMonthlyPaise: number;
  priceAnnualPaise?: number;
  maxProperties: number;
  maxRooms: number;
  maxStaffSeats: number;
  reportsAccess: boolean;
  exportAccess: boolean;
}

export const fetchActiveSubscriptionPlans = async (): Promise<BackendSubscriptionPlan[]> => {
  try {
    const plans = await apiClient<BackendSubscriptionPlan[]>('/subscription-plans');
    if (Array.isArray(plans) && plans.length > 0) {
      return plans;
    }
  } catch {
    // Offline fallback matching DB V8 plans
  }
  return [
    {
      id: 'e1490000-0000-0000-0000-000000000149',
      planCode: 'PRO_149',
      name: 'StayNests Pro (Up to 2 Properties)',
      priceMonthlyPaise: 14900,
      priceAnnualPaise: 160900,
      maxProperties: 2,
      maxRooms: 100,
      maxStaffSeats: 3,
      reportsAccess: true,
      exportAccess: true,
    },
    {
      id: 'e3990000-0000-0000-0000-000000000399',
      planCode: 'PRO_399',
      name: 'StayNests Pro Plus (Unlimited Properties)',
      priceMonthlyPaise: 39900,
      priceAnnualPaise: 430900,
      maxProperties: 999,
      maxRooms: 2000,
      maxStaffSeats: 20,
      reportsAccess: true,
      exportAccess: true,
    },
  ];
};

export const activatePlanById = async (
  planId: string,
  billingCycle: 'MONTHLY' | 'YEARLY' = 'MONTHLY'
): Promise<SubscriptionState> => {
  await apiClient('/owner/subscriptions', {
    method: 'POST',
    body: JSON.stringify({ planId, autoRenew: true, billingCycle }),
  });
  return syncSubscriptionFromServer();
};

export const canAddMoreProperties = (currentCount: number, state: SubscriptionState | null): boolean => {
  if (!state) return currentCount < 2;
  if (!isProActive(state)) return currentCount < 1;
  const maxAllowed = state.maxProperties && state.maxProperties > 0 ? state.maxProperties : 2;
  return currentCount < maxAllowed;
};

export const FREE_MAX_PROPERTIES = 1;
export const FREE_MAX_WHATSAPP_REMINDERS_PER_MONTH = 5;

const SUB_STORAGE_KEY = '@staynest_owner_subscription_v2';
const MERCHANT_UPI_ID = 'staynest.subscription@okaxis';

const getFutureDateIso = (daysAhead: number): string => {
  const d = new Date(Date.now() + daysAhead * 86_400_000);
  return d.toISOString().split('T')[0];
};

export const formatDisplayDate = (isoDate: string): string => {
  const ts = Date.parse(isoDate);
  if (Number.isNaN(ts)) return isoDate;
  return new Date(ts).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const isProActive = (state: SubscriptionState): boolean => {
  if (state.hasFullAccess === true) return true;
  if (state.trialExpired === true) return false;
  return state.plan === 'PRO_TRIAL' || state.plan === 'PRO_ACTIVE';
};

/**
 * Fetches the authoritative 30-day account-creation trial / Razorpay subscription state
 * from GET /owner/subscription and caches it locally.
 */
export const syncSubscriptionFromServer = async (): Promise<SubscriptionState> => {
  const current = await getSubscriptionState();
  try {
    const serverSub = await apiClient<{
      status?: string;
      planTier?: PlanTier;
      planName?: string;
      planCode?: string;
      autopayStatus?: 'NONE' | 'PENDING' | 'ACTIVE' | 'CANCELLED' | 'FAILED';
      startDate?: string;
      endDate?: string;
      trialEndDate?: string;
      planBillingStartDate?: string;
      gatewaySubscriptionId?: string;
      paymentMethod?: string;
      lastPaymentStatus?: string;
      lastPaymentError?: string | null;
      amountRupees?: number;
      paymentActivated?: boolean;
      trialDaysLeft?: number;
      trialExpired?: boolean;
      hasFullAccess?: boolean;
      maxProperties?: number;
      maxRooms?: number;
      maxStaffSeats?: number;
      reportsAccess?: boolean;
      exportAccess?: boolean;
    }>('/owner/subscription');

    if (serverSub) {
      const nextPlan: PlanTier = serverSub.planTier || (serverSub.hasFullAccess ? 'PRO_TRIAL' : 'FREE');
      const nextAutopay = serverSub.autopayStatus || current.autopayStatus || 'NONE';
      const nextState: SubscriptionState = {
        plan: nextPlan,
        planName: serverSub.planName || current.planName,
        planCode: serverSub.planCode || current.planCode,
        autopayStatus: nextAutopay,
        startDate: serverSub.startDate || current.startDate,
        nextBillingDate: serverSub.endDate || current.nextBillingDate,
        trialEndDate: serverSub.trialEndDate || current.trialEndDate,
        planBillingStartDate: serverSub.planBillingStartDate || current.planBillingStartDate,
        subscriptionId: serverSub.gatewaySubscriptionId || current.subscriptionId,
        autoPayMethod: current.autoPayMethod,
        paymentMethod: serverSub.paymentMethod ?? current.paymentMethod,
        lastPaymentStatus: serverSub.lastPaymentStatus ?? current.lastPaymentStatus,
        lastPaymentError: serverSub.lastPaymentError ?? null,
        amountRupees: serverSub.amountRupees ?? current.amountRupees,
        paymentActivated: serverSub.paymentActivated ?? false,
        trialDaysLeft: serverSub.trialDaysLeft,
        trialExpired: serverSub.trialExpired,
        hasFullAccess: serverSub.hasFullAccess,
        maxProperties: serverSub.maxProperties ?? current.maxProperties,
        maxRooms: serverSub.maxRooms ?? current.maxRooms,
        maxStaffSeats: serverSub.maxStaffSeats ?? current.maxStaffSeats,
        reportsAccess: serverSub.reportsAccess ?? current.reportsAccess,
        exportAccess: serverSub.exportAccess ?? current.exportAccess,
        updatedAt: new Date().toISOString(),
      };
      const changed =
        current.plan !== nextState.plan ||
        current.autopayStatus !== nextState.autopayStatus ||
        current.hasFullAccess !== nextState.hasFullAccess ||
        current.trialExpired !== nextState.trialExpired ||
        current.lastPaymentStatus !== nextState.lastPaymentStatus ||
        current.paymentActivated !== nextState.paymentActivated;
      if (changed) {
        await saveSubscriptionState(nextState);
      } else {
        await safeStorage.setItem(SUB_STORAGE_KEY, JSON.stringify(nextState)).catch(() => {});
      }
      return nextState;
    }
  } catch {
    // Offline fallback: return local cached state
  }
  return current;
};

export const getSubscriptionState = async (): Promise<SubscriptionState> => {
  const defaultFree: SubscriptionState = {
    plan: 'FREE',
    autopayStatus: 'NONE',
    nextBillingDate: getFutureDateIso(30),
    updatedAt: new Date().toISOString(),
  };

  try {
    const raw = await safeStorage.getItem(SUB_STORAGE_KEY);
    if (raw) {
      return { ...defaultFree, ...JSON.parse(raw) };
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      const legacy = window.localStorage.getItem('staynest_owner_subscription_v2');
      if (legacy) return { ...defaultFree, ...JSON.parse(legacy) };
    }
  } catch {
    // ignore
  }
  return defaultFree;
};

export const saveSubscriptionState = async (state: SubscriptionState): Promise<void> => {
  const serialized = JSON.stringify(state);
  await safeStorage.setItem(SUB_STORAGE_KEY, serialized);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem('staynest_owner_subscription_v2', serialized);
    } catch {}
  }
  emitDataChanged();
};

export const getCurrentYearMonth = (): string => {
  return new Date().toISOString().slice(0, 7);
};

export const getMonthlyReminderCount = async (monthKey = getCurrentYearMonth()): Promise<number> => {
  const key = `@staynest_wa_reminders_${monthKey}`;
  try {
    const raw = await safeStorage.getItem(key);
    if (raw) {
      const n = parseInt(raw, 10);
      return Number.isFinite(n) ? n : 0;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      const wRaw = window.localStorage.getItem(`staynest_wa_reminders_${monthKey}`);
      if (wRaw) {
        const n = parseInt(wRaw, 10);
        return Number.isFinite(n) ? n : 0;
      }
    }
  } catch {
    // ignore
  }
  return 0;
};

export const incrementMonthlyReminderCount = async (monthKey = getCurrentYearMonth()): Promise<number> => {
  const current = await getMonthlyReminderCount(monthKey);
  const next = current + 1;
  await safeStorage.setItem(`@staynest_wa_reminders_${monthKey}`, String(next));
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(`staynest_wa_reminders_${monthKey}`, String(next));
    } catch {}
  }
  emitDataChanged();
  return next;
};

export const canAddProperty = (state: SubscriptionState, currentPropertiesCount: number): boolean => {
  if (isProActive(state)) return true;
  return currentPropertiesCount < FREE_MAX_PROPERTIES;
};

export const getReminderMonthlyLimit = (state: SubscriptionState): number => {
  if (!isProActive(state)) return FREE_MAX_WHATSAPP_REMINDERS_PER_MONTH;
  const code = (state.planCode || '').toUpperCase();
  if (code === 'PRO_399' || (state.maxProperties && state.maxProperties >= 999)) {
    return Infinity;
  }
  return 50; // ₹149 Pro plan = 50 WhatsApp reminders/month
};

export const canSendWhatsAppReminder = async (
  state: SubscriptionState,
  monthKey = getCurrentYearMonth()
): Promise<{ allowed: boolean; used: number; limit: number }> => {
  const used = await getMonthlyReminderCount(monthKey);
  const limit = getReminderMonthlyLimit(state);
  if (!Number.isFinite(limit)) {
    return { allowed: true, used, limit: Infinity };
  }
  return {
    allowed: used < limit,
    used,
    limit,
  };
};

/**
 * Calls POST /subscriptions/create-mandate, opens Razorpay hosted UPI AutoPay checkout (shortUrl)
 * or UPI app intent, and keeps the subscription in PENDING state until verified by Razorpay.
 */
export const startProTrialWithAutoPay = async (
  preferredApp: AutoPayApp,
  planId?: string,
  billingCycle: 'MONTHLY' | 'YEARLY' = 'MONTHLY',
  skipAutoOpen = false
): Promise<{
  state: SubscriptionState;
  launchedUpiApp: boolean;
  shortUrl?: string;
  gatewayMode?: string;
  razorpayKeyId?: string | null;
}> => {
  let subscriptionId = `sub_${Date.now()}`;
  let nextBillingDate = getFutureDateIso(30);
  let shortUrl: string | undefined;
  let mandateAuthUrl = '';
  let gatewayMode = 'SANDBOX_FALLBACK';
  let razorpayKeyId: string | null = null;

  const res = await apiClient<{
    subscriptionId?: string;
    nextBillingDate?: string;
    shortUrl?: string;
    mandateAuthUrl?: string;
    gatewayMode?: string;
    razorpayKeyId?: string | null;
  }>('/subscriptions/create-mandate', {
    method: 'POST',
    body: JSON.stringify({
      preferredApp,
      ...(planId ? { planId } : {}),
      billingCycle,
    }),
  });

  if (res?.subscriptionId) subscriptionId = res.subscriptionId;
  if (res?.nextBillingDate) nextBillingDate = res.nextBillingDate;
  if (res?.shortUrl) shortUrl = res.shortUrl;
  if (res?.mandateAuthUrl) mandateAuthUrl = res.mandateAuthUrl;
  if (res?.gatewayMode) gatewayMode = res.gatewayMode;
  if (res?.razorpayKeyId) razorpayKeyId = res.razorpayKeyId;

  let launchedUpiApp = false;
  const targetUrl = shortUrl || mandateAuthUrl;

  if (!skipAutoOpen) {
    if (shortUrl) {
      try {
        await Linking.openURL(shortUrl);
        launchedUpiApp = true;
      } catch {
        launchedUpiApp = false;
      }
    } else if (Platform.OS !== 'web' && targetUrl) {
    let appSpecificUrl = targetUrl;
    if (preferredApp === 'PHONEPE') {
      appSpecificUrl = targetUrl.replace(/^upi:\/\//, 'phonepe://');
    } else if (preferredApp === 'GPAY') {
      appSpecificUrl = targetUrl.replace(/^upi:\/\//, 'tez://upi/');
    } else if (preferredApp === 'PAYTM') {
      appSpecificUrl = targetUrl.replace(/^upi:\/\//, 'paytmmp://');
    }

    try {
      const canOpenSpecific = await Linking.canOpenURL(appSpecificUrl);
      if (canOpenSpecific) {
        await Linking.openURL(appSpecificUrl);
        launchedUpiApp = true;
      } else {
        const canOpenGeneric = await Linking.canOpenURL(targetUrl);
        if (canOpenGeneric) {
          await Linking.openURL(targetUrl);
          launchedUpiApp = true;
        }
      }
    } catch {
      launchedUpiApp = false;
    }
    }
  }

  // Keep plan as FREE and autopayStatus as PENDING until Razorpay confirms the mandate
  const pendingState: SubscriptionState = {
    plan: 'FREE',
    autopayStatus: 'PENDING',
    nextBillingDate,
    subscriptionId,
    autoPayMethod: preferredApp,
    updatedAt: new Date().toISOString(),
  };
  await saveSubscriptionState(pendingState);
  return { state: pendingState, launchedUpiApp, shortUrl, gatewayMode, razorpayKeyId };
};

/**
 * Verifies a pending Razorpay UPI AutoPay mandate on the backend (via /subscriptions/verify-mandate
 * and/or webhook-updated /owner/subscription) before unlocking PRO_TRIAL.
 */
export const verifyAndSyncSubscription = async (
  subscriptionId?: string,
  razorpayPaymentId?: string,
  razorpaySignature?: string
): Promise<{
  verified: boolean;
  cancelled?: boolean;
  paymentReceived?: boolean;
  paymentStatus?: string;
  state: SubscriptionState;
}> => {
  const current = await getSubscriptionState();
  const targetSubId = subscriptionId || current.subscriptionId;

  try {
    const verifyRes = await apiClient<{
      verified?: boolean;
      cancelled?: boolean;
      paymentReceived?: boolean;
      paymentStatus?: string;
      paymentMethod?: string;
      lastPaymentError?: string | null;
      plan?: PlanTier;
      status?: string;
      autopayStatus?: 'NONE' | 'PENDING' | 'ACTIVE' | 'CANCELLED' | 'FAILED';
      subscriptionId?: string;
      nextBillingDate?: string;
    }>('/subscriptions/verify-mandate', {
      method: 'POST',
      body: JSON.stringify({
        subscriptionId: targetSubId,
        razorpayPaymentId,
        razorpaySignature,
      }),
    });

    if (verifyRes?.verified) {
      const activeState: SubscriptionState = {
        plan: verifyRes.plan === 'PRO_ACTIVE' ? 'PRO_ACTIVE' : 'PRO_TRIAL',
        autopayStatus: 'ACTIVE',
        nextBillingDate: verifyRes.nextBillingDate || current.nextBillingDate,
        subscriptionId: verifyRes.subscriptionId || targetSubId,
        autoPayMethod: current.autoPayMethod,
        paymentMethod: verifyRes.paymentMethod || current.paymentMethod,
        lastPaymentStatus: verifyRes.paymentStatus || 'PAID',
        lastPaymentError: null,
        paymentActivated: true,
        updatedAt: new Date().toISOString(),
      };
      await saveSubscriptionState(activeState);
      return {
        verified: true,
        paymentReceived: verifyRes.paymentReceived,
        paymentStatus: verifyRes.paymentStatus,
        state: activeState,
      };
    }

    if (verifyRes?.cancelled || verifyRes?.paymentStatus === 'PAYMENT_NOT_DONE' || verifyRes?.paymentStatus === 'FAILED') {
      const isFailed = verifyRes?.paymentStatus === 'FAILED';
      const cancelledState: SubscriptionState = {
        ...current,
        plan: 'FREE',
        autopayStatus: isFailed ? 'FAILED' : 'CANCELLED',
        paymentMethod: verifyRes?.paymentMethod || current.paymentMethod,
        lastPaymentStatus: isFailed ? 'FAILED' : 'CANCELLED',
        lastPaymentError: verifyRes?.lastPaymentError || (isFailed ? 'Payment failed. Plan was not activated.' : 'Payment was cancelled. Plan was not activated.'),
        paymentActivated: false,
        updatedAt: new Date().toISOString(),
      };
      await saveSubscriptionState(cancelledState);
      return {
        verified: false,
        cancelled: true,
        paymentReceived: false,
        paymentStatus: verifyRes.paymentStatus || 'PAYMENT_NOT_DONE',
        state: cancelledState,
      };
    }
  } catch {
    // Fall through to /owner/subscription check in case webhook already activated it
  }

  try {
    const serverSub = await apiClient<{
      status?: string;
      planTier?: PlanTier;
      autopayStatus?: 'NONE' | 'PENDING' | 'ACTIVE' | 'CANCELLED' | 'FAILED';
      endDate?: string;
      gatewaySubscriptionId?: string;
      paymentActivated?: boolean;
    }>('/owner/subscription');

    const isServerActive =
      serverSub?.paymentActivated === true &&
      (!targetSubId || serverSub?.gatewaySubscriptionId === targetSubId) &&
      (serverSub?.status === 'ACTIVE' || serverSub?.status === 'CANCEL_AT_PERIOD_END') &&
      (serverSub?.planTier === 'PRO_TRIAL' || serverSub?.planTier === 'PRO_ACTIVE');

    if (isServerActive && serverSub.planTier) {
      const syncedState: SubscriptionState = {
        plan: serverSub.planTier,
        autopayStatus: serverSub.autopayStatus || 'ACTIVE',
        nextBillingDate: serverSub.endDate || current.nextBillingDate,
        subscriptionId: serverSub.gatewaySubscriptionId || targetSubId,
        autoPayMethod: current.autoPayMethod,
        updatedAt: new Date().toISOString(),
      };
      await saveSubscriptionState(syncedState);
      return { verified: true, state: syncedState };
    }
  } catch {
    // ignore
  }

  return { verified: false, state: current };
};

export const cancelProAutoPay = async (): Promise<SubscriptionState> => {
  const current = await getSubscriptionState();
  try {
    await apiClient('/subscriptions/cancel-autopay', { method: 'POST' });
  } catch {
    // Graceful local update
  }
  const updated: SubscriptionState = {
    ...current,
    autopayStatus: 'CANCELLED',
    updatedAt: new Date().toISOString(),
  };
  await saveSubscriptionState(updated);
  return updated;
};

export const fetchSubscriptionTransactions = async (): Promise<SubscriptionTransaction[]> => {
  try {
    const rows = await apiClient<SubscriptionTransaction[]>('/subscriptions/transactions');
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
};
