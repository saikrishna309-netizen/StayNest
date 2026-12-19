import { apiClient } from '../api/client';
import { safeStorage } from '../utils/safeStorage';
import {
  canSendWhatsAppReminder,
  getCurrentYearMonth,
  getSubscriptionState,
  incrementMonthlyReminderCount,
  SubscriptionState,
} from './subscriptionService';

const REMINDER_COOLDOWN_KEY = '@staynest_tenant_sms_reminders_24h';
const COOLDOWN_MS = 24 * 60 * 60 * 1000;
const inFlightTenants = new Set<string>();

export type ReminderCooldownMap = Record<string, string>; // tenantId -> ISO timestamp

export interface DueSmsPayload {
  tenantId: string;
  tenantName: string;
  phone: string;
  propertyName: string;
  roomLabel: string;
  monthLabel: string;
  baseRent: number;
  electricity?: number;
  maintenance?: number;
  depositDue?: number;
  paidAmount?: number;
  totalDue: number;
  ownerUpiId?: string;
}

export interface SendDueSmsResult {
  sent: boolean;
  cooldownActive?: boolean;
  quotaExceeded?: boolean;
  message: string;
  sentAt?: string;
  usedThisMonth?: number;
  monthlyLimit?: number;
}

const PLACEHOLDER_PROPERTY_NAMES = new Set([
  'staynests',
  'staynest',
  'staynests pg',
  'staynests residence',
  'staynests luxury pg',
  'all properties',
  'add property',
  '+ add property',
  'pg accommodation',
]);

const isRealPropertyName = (name?: string | null): boolean => {
  if (!name || typeof name !== 'string') return false;
  const trimmed = name.trim();
  return Boolean(trimmed) && !PLACEHOLDER_PROPERTY_NAMES.has(trimmed.toLowerCase());
};

/**
 * Resolves the tenant's actual PG/Property name, ignoring placeholder strings like "StayNests".
 */
export const resolveReminderPropertyName = (
  tenantPropertyName?: string | null,
  propertiesList?: Array<{ id?: string; name?: string | null }>,
  tenantPropertyId?: string | null,
  fallbackName?: string | null
): string => {
  if (isRealPropertyName(tenantPropertyName)) {
    return tenantPropertyName!.trim();
  }
  if (tenantPropertyId && Array.isArray(propertiesList)) {
    const matched = propertiesList.find((p) => p.id === tenantPropertyId);
    if (isRealPropertyName(matched?.name)) {
      return matched!.name!.trim();
    }
  }
  if (isRealPropertyName(fallbackName)) {
    return fallbackName!.trim();
  }
  if (Array.isArray(propertiesList)) {
    const firstReal = propertiesList.find((p) => isRealPropertyName(p.name));
    if (firstReal?.name) return firstReal.name.trim();
  }
  return 'PG Accommodation';
};

export const buildDueBreakdownText = (p: DueSmsPayload): string => {
  const parts: string[] = [];
  if (p.baseRent > 0) parts.push(`Rent ₹${p.baseRent.toLocaleString('en-IN')}`);
  if ((p.electricity || 0) > 0) parts.push(`Electricity ₹${(p.electricity || 0).toLocaleString('en-IN')}`);
  if ((p.maintenance || 0) > 0) parts.push(`Maintenance ₹${(p.maintenance || 0).toLocaleString('en-IN')}`);
  if ((p.depositDue || 0) > 0) parts.push(`Deposit Due ₹${(p.depositDue || 0).toLocaleString('en-IN')}`);
  if (parts.length > 0) return parts.join(', ');
  return `Pending Due ₹${Math.max(0, p.totalDue).toLocaleString('en-IN')}`;
};

export const buildClearDueReason = (p: DueSmsPayload): string => {
  const breakdown = buildDueBreakdownText(p);
  return `Pending payment for ${p.monthLabel} at ${p.propertyName}, ${p.roomLabel} (${breakdown})`;
};

export const buildDueSmsMessage = (p: DueSmsPayload): string => {
  const breakdown = buildDueBreakdownText(p);
  const upiLine = p.ownerUpiId ? `\n• Pay via UPI: ${p.ownerUpiId}` : '';
  return `*${p.propertyName} — Payment Reminder*\n\nHello ${p.tenantName},\nYour pending payment details for *${p.roomLabel} • ${p.monthLabel}*:\n\n• Breakdown: ${breakdown}\n• Total Due: *₹${p.totalDue.toLocaleString('en-IN')}*${upiLine}\n\nPlease pay at your earliest convenience or contact your PG manager. Kindly ignore if already paid.`;
};

export const getReminderCooldownMap = async (): Promise<ReminderCooldownMap> => {
  try {
    const raw = await safeStorage.getItem(REMINDER_COOLDOWN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') return parsed;
    }
  } catch {}
  return {};
};

export const saveReminderCooldownMap = async (map: ReminderCooldownMap): Promise<void> => {
  try {
    await safeStorage.setItem(REMINDER_COOLDOWN_KEY, JSON.stringify(map));
  } catch {}
};

export const isTenantIn24hCooldown = (
  tenantId: string,
  map: ReminderCooldownMap
): { inCooldown: boolean; hoursLeft: number } => {
  const ts = map[tenantId];
  if (!ts) return { inCooldown: false, hoursLeft: 0 };
  const sentMs = new Date(ts).getTime();
  if (!Number.isFinite(sentMs)) return { inCooldown: false, hoursLeft: 0 };
  const diff = Date.now() - sentMs;
  if (diff < COOLDOWN_MS) {
    const hoursLeft = Math.max(1, Math.ceil((COOLDOWN_MS - diff) / (60 * 60 * 1000)));
    return { inCooldown: true, hoursLeft };
  }
  return { inCooldown: false, hoursLeft: 0 };
};

export const markTenantReminderSent = async (
  tenantId: string,
  sentAtIso = new Date().toISOString()
): Promise<ReminderCooldownMap> => {
  const current = await getReminderCooldownMap();
  const next = { ...current, [tenantId]: sentAtIso };
  await saveReminderCooldownMap(next);
  return next;
};

export const syncReminderStatusFromServer = async (): Promise<{
  cooldownMap: ReminderCooldownMap;
  usedThisMonth?: number;
  monthlyLimit?: number;
}> => {
  const localMap = await getReminderCooldownMap();
  try {
    const res = await apiClient<{
      usedThisMonth?: number;
      monthlyLimit?: number;
      sentTenants?: Record<string, string>;
    }>('/owner/reminders/status');
    const merged: ReminderCooldownMap = { ...localMap };
    if (res?.sentTenants) {
      Object.entries(res.sentTenants).forEach(([tid, ts]) => {
        if (!merged[tid] || new Date(ts).getTime() > new Date(merged[tid]).getTime()) {
          merged[tid] = ts;
        }
      });
      await saveReminderCooldownMap(merged);
    }
    return {
      cooldownMap: merged,
      usedThisMonth: res?.usedThisMonth,
      monthlyLimit: res?.monthlyLimit,
    };
  } catch {
    return { cooldownMap: localMap };
  }
};

export const sendOneClickDueSmsReminder = async (
  payload: DueSmsPayload,
  subState?: SubscriptionState | null,
  monthKey = getCurrentYearMonth()
): Promise<SendDueSmsResult> => {
  if (payload.totalDue <= 0) {
    return {
      sent: false,
      message: `${payload.tenantName} has ₹0 pending due.`,
    };
  }

  if (inFlightTenants.has(payload.tenantId)) {
    return {
      sent: false,
      cooldownActive: true,
      message: `Sending reminder to ${payload.tenantName}... Please wait.`,
    };
  }
  inFlightTenants.add(payload.tenantId);

  try {
    // 1. Check 24-hour cooldown locally first
  const cooldownMap = await getReminderCooldownMap();
  const cd = isTenantIn24hCooldown(payload.tenantId, cooldownMap);
  if (cd.inCooldown) {
    return {
      sent: false,
      cooldownActive: true,
      message: `Reminder already sent to ${payload.tenantName}. Please try again after 24 hours (${cd.hoursLeft}h remaining).`,
    };
  }

  // 2. Check monthly plan quota (₹149 = 200/month, ₹399 = Unlimited)
  const sub = subState || (await getSubscriptionState());
  const quota = await canSendWhatsAppReminder(sub, monthKey);
  if (!quota.allowed) {
    return {
      sent: false,
      quotaExceeded: true,
      usedThisMonth: quota.used,
      monthlyLimit: quota.limit,
      message: `Monthly reminder limit reached (${quota.used}/${quota.limit}). Upgrade to ₹399 Pro Plus for unlimited WhatsApp reminders.`,
    };
  }

  const digits = (payload.phone || '').replace(/[^0-9]/g, '');
  const cleanPhone = digits.length > 10 ? digits.slice(-10) : digits;
  if (cleanPhone.length !== 10) {
    return {
      sent: false,
      message: `Invalid 10-digit mobile number for ${payload.tenantName}.`,
    };
  }

  const breakdown = buildDueBreakdownText(payload);
  const reason = buildClearDueReason(payload);
  const message = buildDueSmsMessage(payload);

  // 3. Dispatch 1-click due reminder directly via Meta WhatsApp template on backend
  const res = await apiClient<SendDueSmsResult>('/owner/reminders/send-sms', {
      method: 'POST',
      body: JSON.stringify({
        tenantId: payload.tenantId,
        tenantName: payload.tenantName,
        phone: cleanPhone,
        propertyName: payload.propertyName,
        roomLabel: payload.roomLabel,
        monthLabel: payload.monthLabel,
        dueAmountRupees: payload.totalDue,
        breakdown,
        reason,
        message,
      }),
    });

    if (res?.cooldownActive) {
      await markTenantReminderSent(payload.tenantId);
      return {
        sent: false,
        cooldownActive: true,
        message: res.message || `Reminder already sent to ${payload.tenantName}. Please try again after 24 hours.`,
      };
    }

    if (res?.quotaExceeded) {
      return {
        sent: false,
        quotaExceeded: true,
        usedThisMonth: res.usedThisMonth,
        monthlyLimit: res.monthlyLimit,
        message: res.message || 'Monthly WhatsApp reminder limit reached. Upgrade to ₹399 Pro Plus for unlimited reminders.',
      };
    }

    if (res?.sent) {
      const sentAt = res.sentAt || new Date().toISOString();
      await markTenantReminderSent(payload.tenantId, sentAt);
      await incrementMonthlyReminderCount(monthKey);
      return {
        sent: true,
        sentAt,
        usedThisMonth: res.usedThisMonth,
        monthlyLimit: res.monthlyLimit,
        message: res.message || `WhatsApp due reminder sent to ${payload.tenantName} (+91 ${cleanPhone}) via StayNests.`,
      };
    }

    return {
      sent: false,
      message: res?.message || 'Unable to send WhatsApp due reminder right now. Please try again.',
    };
  } catch (err: any) {
    return {
      sent: false,
      message: err?.message || 'Network error while sending WhatsApp due reminder.',
    };
  } finally {
    inFlightTenants.delete(payload.tenantId);
  }
};
