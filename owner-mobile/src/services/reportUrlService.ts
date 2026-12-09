import { Platform } from 'react-native';
import { safeStorage } from '../utils/safeStorage';

const STORAGE_KEY = '@staynest_custom_report_domain';

export const getSavedReportDomain = async (): Promise<string> => {
  try {
    const saved = await safeStorage.getItem(STORAGE_KEY);
    if (saved && saved.trim()) return saved.trim();
  } catch {}
  return '';
};

export const saveReportDomain = async (domain: string): Promise<void> => {
  try {
    if (domain && domain.trim()) {
      await safeStorage.setItem(STORAGE_KEY, domain.trim());
    } else {
      await safeStorage.removeItem(STORAGE_KEY);
    }
  } catch {}
};

export const getResidentReportBaseUrl = (customDomain?: string): string => {
  if (customDomain && customDomain.trim()) {
    return customDomain.trim().replace(/\/+$/, '');
  }

  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
    const protocol = window.location.protocol;
    const host = window.location.host;
    // When running locally on localhost, replace with local LAN IP so mobile phones on the same Wi-Fi can reach it!
    const effectiveHost = host
      .replace(/^localhost\b/, '192.168.31.49')
      .replace(/^127\.0\.0\.1\b/, '192.168.31.49');
    return `${protocol}//${effectiveHost}`;
  }

  return 'http://192.168.31.49:8081';
};

export const buildResidentReportUrl = (
  propertyId: string,
  propertyName: string,
  customDomain?: string
): string => {
  const base = getResidentReportBaseUrl(customDomain);
  return `${base}/?report=true&propertyId=${encodeURIComponent(propertyId || 'prop-pg-1')}&propertyName=${encodeURIComponent(propertyName || 'StayNests')}`;
};
