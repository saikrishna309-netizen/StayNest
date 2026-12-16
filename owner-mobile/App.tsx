import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Text, SafeAreaView, Platform, StatusBar as RNStatusBar, BackHandler, Alert, Modal } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { StatusBar } from 'expo-status-bar';
import Svg, { Path, Rect, Circle } from 'react-native-svg';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { LanguageProvider, useLanguage } from './src/context/LanguageContext';
import { BrandLoader } from './src/components/BrandLoader';
import { GlassBackground } from './src/components/glass/GlassBackground';
import { GLASS_TOKENS } from './src/components/glass/GlassCard';
import { GlassSuccessHost } from './src/components/glass/GlassSuccessModal';
import { LoginScreen } from './src/screens/LoginScreen';
import { OwnerRegistrationScreen } from './src/screens/OwnerRegistrationScreen';
import { DashboardScreen } from './src/screens/DashboardScreen';
import { PropertiesScreen } from './src/screens/PropertiesScreen';
import { TenantsScreen } from './src/screens/TenantsScreen';
import { ManagementScreen } from './src/screens/ManagementScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { SubscriptionPaywallModal } from './src/components/modals/SubscriptionPaywallModal';
import { ResidentIssueReportModal } from './src/components/modals/ResidentIssueReportModal';
import {
  getSubscriptionState,
  isProActive,
  OwnerAppConfig,
  SubscriptionState,
  syncOwnerAppConfig,
  syncSubscriptionFromServer,
} from './src/services/subscriptionService';
import { Property } from './src/types';
import { safeStorage } from './src/utils/safeStorage';
import { emitMonthChanged, emitScrollToTop } from './src/utils/appEvents';

// ─── TRENDY MODERN SVG ICONS (MATCHING SCREENSHOT) ───
const NavHomeIcon = ({ color, filled = false }: { color: string; filled?: boolean }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path
      d="M3 10.5L12 3l9 7.5V20a1.5 1.5 0 01-1.5 1.5h-4A1.5 1.5 0 0114 20v-4a1 1 0 00-1-1h-2a1 1 0 00-1 1v4a1.5 1.5 0 01-1.5 1.5h-4A1.5 1.5 0 013 20v-9.5z"
      fill={filled ? color : 'none'}
      stroke={color}
      strokeWidth={filled ? 0 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

const NavBuildingIcon = ({ color }: { color: string }) => (
  <Svg width={21} height={21} viewBox="0 0 24 24" fill="none">
    <Path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 10h2a2 2 0 0 1 2 2v9M2 21h20" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    <Path d="M8 7h2M12 7h1M8 11h2M12 11h1M8 15h2M12 15h1" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

const NavTenantsIcon = ({ color }: { color: string }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    {/* Primary / Left Person */}
    <Circle cx="9" cy="8" r="3.8" stroke={color} strokeWidth="2.2" />
    <Path d="M3 19.5c0-3.5 2.7-5.5 6-5.5s6 2 6 5.5" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    {/* Secondary / Right Person (Behind) */}
    <Path d="M15.5 5.2a3.8 3.8 0 010 5.6" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
    <Path d="M17.5 14.5c2.2.5 3.5 2 3.5 5" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
  </Svg>
);

export const NavWalletIcon = ({ color, size = 22 }: { color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    {/* Top Flap fold */}
    <Path
      d="M4 5.5A2 2 0 016 3.5h9a2 2 0 012 2V6H4v-.5z"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    {/* Main Wallet Body */}
    <Rect x="2.5" y="6" width="18" height="14" rx="3" stroke={color} strokeWidth="2" />
    {/* Right Clasp with Snap Button */}
    <Path
      d="M15 10.5h4.5a1.5 1.5 0 011.5 1.5v2a1.5 1.5 0 01-1.5 1.5H15v-5z"
      stroke={color}
      strokeWidth="1.8"
      fill="#ffffff"
    />
    <Circle cx="18" cy="13" r="1.2" fill={color} />
  </Svg>
);

const NavUserIcon = ({ color }: { color: string }) => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="7.5" r="4.5" stroke={color} strokeWidth="2.2" />
    <Path d="M4.5 19.5c0-4 3.5-6.5 7.5-6.5s7.5 2.5 7.5 6.5" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
  </Svg>
);

const MainNavigator: React.FC = () => {
  const { isAuthenticated, hydrating, user, logout } = useAuth();
  const { t } = useLanguage();
  const [currentTab, setCurrentTab] = useState<'dashboard' | 'properties' | 'tenants' | 'management' | 'profile'>('dashboard');
  const [selectedProperty, setSelectedProperty] = useState<Property | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [registrationSkipped, setRegistrationSkipped] = useState(false);
  const [webDeviceMode, setWebDeviceMode] = useState<'MOBILE' | 'DESKTOP'>('DESKTOP');
  const [dashboardResetTrigger, setDashboardResetTrigger] = useState(0);
  const [subState, setSubState] = useState<SubscriptionState | null>(null);
  const [appConfig, setAppConfig] = useState<OwnerAppConfig | null>(null);
  const [showTrialPaywall, setShowTrialPaywall] = useState(false);
  const [onboardingSessionActive, setOnboardingSessionActive] = useState<boolean | null>(null);
  const [bootSplash, setBootSplash] = useState(true);
  const tabHistoryRef = useRef<Array<'dashboard' | 'properties' | 'tenants' | 'management' | 'profile'>>(['dashboard']);

  const navigateTab = (
    nextTab: 'dashboard' | 'properties' | 'tenants' | 'management' | 'profile',
    resetHome = false
  ) => {
    setCurrentTab((prev) => {
      if (prev !== nextTab) {
        if (nextTab === 'dashboard') {
          tabHistoryRef.current = ['dashboard'];
        } else {
          const hist = tabHistoryRef.current;
          if (hist[hist.length - 1] !== nextTab) {
            tabHistoryRef.current = [...hist.slice(-9), nextTab];
          }
        }
      }
      return nextTab;
    });
    if (resetHome) {
      setDashboardResetTrigger((prev) => prev + 1);
    }
    emitScrollToTop(nextTab);
  };

  useEffect(() => {
    const t = setTimeout(() => setBootSplash(false), 1200);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (isAuthenticated && user) {
      if (onboardingSessionActive === null) {
        const needsIt =
          user.isProfileComplete === false ||
          (user.isProfileComplete === undefined &&
            (!user.fullName ||
              user.fullName === 'PG Owner' ||
              !user.email ||
              user.email.startsWith('owner_')));
        setOnboardingSessionActive(needsIt && !registrationSkipped);
      }
    } else {
      setOnboardingSessionActive(null);
      tabHistoryRef.current = ['dashboard'];
    }
  }, [isAuthenticated, user?.id, registrationSkipped]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    const refreshSub = async () => {
      const local = await getSubscriptionState();
      if (active) setSubState(local);
      const [synced, cfg] = await Promise.all([
        syncSubscriptionFromServer(),
        syncOwnerAppConfig(),
      ]);
      if (!active) return;
      setSubState(synced);
      if (cfg) {
        setAppConfig(cfg);
        if (cfg.accountStatus === 'SUSPENDED') {
          void logout();
        }
      }
    };
    void refreshSub();
    return () => {
      active = false;
    };
  }, [isAuthenticated, logout]);

  useEffect(() => {
    if (!isAuthenticated) {
      setRegistrationSkipped(false);
    }
  }, [isAuthenticated]);

  const isTrialExpired = Boolean(subState && subState.trialExpired === true && !isProActive(subState));
  const [showPermissionsModal, setShowPermissionsModal] = useState(false);

  // Android hardware Back button: close active overlays or walk back through tabs / to Home before exiting
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showPermissionsModal) {
        setShowPermissionsModal(false);
        return true;
      }
      if (showTrialPaywall) {
        setShowTrialPaywall(false);
        return true;
      }
      if (!isAuthenticated || (onboardingSessionActive && !registrationSkipped)) {
        return false;
      }
      if (currentTab !== 'dashboard') {
        const hist = tabHistoryRef.current;
        if (hist.length > 1) {
          hist.pop();
          const prevTab = hist[hist.length - 1] || 'dashboard';
          setCurrentTab(prevTab);
          emitScrollToTop(prevTab);
        } else {
          tabHistoryRef.current = ['dashboard'];
          setCurrentTab('dashboard');
          setDashboardResetTrigger((prev) => prev + 1);
          emitScrollToTop('dashboard');
        }
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [isAuthenticated, onboardingSessionActive, registrationSkipped, currentTab, showTrialPaywall, showPermissionsModal]);

  useEffect(() => {
    if (!isAuthenticated || !user?.id) {
      setShowPermissionsModal(false);
      return;
    }
    let cancelled = false;
    const permKey = '@staynest_first_login_permissions_v1';
    void safeStorage.getItem(permKey).then((granted) => {
      if (!cancelled && !granted) {
        setShowPermissionsModal(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  const handleAllowAppPermissions = async () => {
    await safeStorage.setItem('@staynest_first_login_permissions_v1', '1').catch(() => {});
    setShowPermissionsModal(false);
    try {
      if (Platform.OS !== 'web') {
        await ImagePicker.requestMediaLibraryPermissionsAsync().catch(() => {});
        await ImagePicker.requestCameraPermissionsAsync().catch(() => {});
      }
    } catch {}
  };

  useEffect(() => {
    if (!isAuthenticated || !user?.id || !subState || onboardingSessionActive || showPermissionsModal) return;
    let cancelled = false;
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const showOncePerDayAlert = (title: string, msg: string, ctaLabel: string, openUpgradePopupImmediately = false) => {
      if (openUpgradePopupImmediately) {
        setShowTrialPaywall(true);
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.confirm === 'function') {
        if (!openUpgradePopupImmediately && window.confirm(`${title}\n\n${msg}\n\n${ctaLabel}?`)) {
          setShowTrialPaywall(true);
        }
      } else if (!openUpgradePopupImmediately) {
        Alert.alert(title, msg, [
          { text: 'Later', style: 'cancel' },
          { text: ctaLabel, onPress: () => setShowTrialPaywall(true) },
        ]);
      }
    };

    const runTrialNotificationCheck = async () => {
      if (isTrialExpired) {
        const expKey = `@staynest_trial_notif_v2_${user.id}_${todayKey}_EXPIRED`;
        const already = await safeStorage.getItem(expKey).catch(() => null);
        if (cancelled || already) return;
        await safeStorage.setItem(expKey, '1').catch(() => {});
        // Open the expired upgrade popup immediately once per day when trial has ended
        setShowTrialPaywall(true);
        if (Platform.OS !== 'web') {
          setTimeout(() => {
            if (!cancelled) {
              Alert.alert(
                'Your Free Trial Expired',
                'Your free trial expired. Explore more features with plan upgradation!'
              );
            }
          }, 350);
        }
        return;
      }

      const hasActivePaidOrAutopay =
        subState.autopayStatus === 'ACTIVE' ||
        subState.paymentActivated === true ||
        subState.plan === 'PRO_ACTIVE';
      const daysLeft = typeof subState.trialDaysLeft === 'number' ? subState.trialDaysLeft : null;
      if (hasActivePaidOrAutopay || daysLeft === null || daysLeft > 7) return;

      const stage = daysLeft <= 1 ? 'LAST_DAY' : daysLeft <= 3 ? '3D' : '7D';
      const storageKey = `@staynest_trial_notif_v2_${user.id}_${todayKey}_${stage}`;
      const alreadyNotified = await safeStorage.getItem(storageKey).catch(() => null);
      if (cancelled || alreadyNotified) return;
      await safeStorage.setItem(storageKey, '1').catch(() => {});

      if (stage === 'LAST_DAY') {
        showOncePerDayAlert(
          '🚨 Last Day of Free Trial!',
          'Today is the final day of your 30-day StayNests free trial. Upgrade to Pro (₹149/mo) or Pro Plus (₹399/mo) to explore more features uninterrupted.',
          'Upgrade Plan →'
        );
      } else if (stage === '3D') {
        showOncePerDayAlert(
          `⚠️ Only ${daysLeft} Days Left in Free Trial`,
          `Your StayNests 30-day free trial ends in ${daysLeft} days. Activate UPI AutoPay now to explore more features without interruption.`,
          'Upgrade Plan →'
        );
      } else {
        showOncePerDayAlert(
          `⏳ Free Trial Ends in ${daysLeft} Days`,
          `You have ${daysLeft} days remaining in your 30-day free trial. Setup Pro (₹149/mo) or Pro Plus (₹399/mo) anytime under Profile → StayNests Plan.`,
          'Explore Plans →'
        );
      }
    };

    void runTrialNotificationCheck();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id, subState, isTrialExpired, onboardingSessionActive, showPermissionsModal]);

  // Unified property switcher: syncs active property across all 5 tabs & storage
  const handleActivePropertyChange = (property: Property) => {
    setSelectedProperty(property);
    safeStorage.setItem('@staynest_active_property_id', property.id).catch(() => {});
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem('staynest_active_property_id', property.id);
      } catch {}
    }
  };

  // Unified month switcher: syncs selected billing month across Home, Tenants, and Finance
  const handleSelectedMonthChange = (month: string) => {
    setSelectedMonth(month);
    emitMonthChanged(month);
    safeStorage.setItem('@staynest_active_month', month).catch(() => {});
  };

  // Direct login straight to dashboard for all owners (no blocking onboarding wizard)
  const handleOpenProperty = (property: Property) => {
    handleActivePropertyChange(property);
    navigateTab('properties');
  };

  // Render content behind initial 3s 3D splash so Dashboard/Login hydrate cleanly without grey skeleton flashes
  const renderMainContent = () => {
    if (hydrating) {
      return null;
    }

    if (isAuthenticated && appConfig?.maintenanceMode) {
      return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#064e3b', justifyContent: 'center', alignItems: 'center', padding: 28 }}>
          <View style={{ backgroundColor: '#ffffff', borderRadius: 24, padding: 28, width: '100%', maxWidth: 380, alignItems: 'center' }}>
            <Text style={{ fontSize: 36, marginBottom: 12 }}>🛠️</Text>
            <Text style={{ fontSize: 20, fontWeight: '800', color: '#0f172a', textAlign: 'center', marginBottom: 8 }}>
              Scheduled Maintenance
            </Text>
            <Text style={{ fontSize: 14, color: '#475569', textAlign: 'center', lineHeight: 20, marginBottom: 20 }}>
              {appConfig.maintenanceMessage || 'StayNests is undergoing scheduled maintenance. Please check back shortly.'}
            </Text>
            <TouchableOpacity
              onPress={() => void syncOwnerAppConfig().then((cfg) => cfg && setAppConfig(cfg))}
              style={{ backgroundColor: '#065f46', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 }}
            >
              <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 14 }}>Check Again</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }

    // 0A. Public Resident Complaint Desk Route (Accessible directly via building QR code without owner login)
    const isResidentReportRoute = typeof window !== 'undefined' && window.location && (
      window.location.search.includes('report=true') ||
      window.location.search.includes('report=1') ||
      window.location.hash.includes('report') ||
      window.location.pathname.endsWith('/report')
    );

    if (isResidentReportRoute) {
      const urlParams = typeof window !== 'undefined' && window.location ? new URLSearchParams(window.location.search) : null;
      const reportPropId = urlParams?.get('propertyId') || 'prop-pg-1';
      const reportPropName = urlParams?.get('propertyName') || 'StayNests Residence';

      return (
        <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
          <ResidentIssueReportModal
            visible={true}
            onClose={() => {
              if (typeof window !== 'undefined' && window.location) {
                window.location.href = window.location.origin;
              }
            }}
            initialPropertyId={reportPropId}
            initialPropertyName={reportPropName}
          />
        </View>
      );
    }

    // 1. If not authenticated -> Login Screen (Mobile + OTP)
    if (!isAuthenticated) {
      return (
        <SafeAreaView style={styles.safeArea}>
          <View style={styles.webOuterWrapper}>
            {Platform.OS === 'web' && (
              <View style={styles.webTopBar}>
                <Text style={styles.webTopBarTitle}>StayNests PG Owner Web Preview</Text>
                <View style={styles.webToggleGroup}>
                  <TouchableOpacity
                    style={[styles.webToggleBtn, webDeviceMode === 'MOBILE' && styles.webToggleBtnActive]}
                    onPress={() => setWebDeviceMode('MOBILE')}
                  >
                    <Text style={[styles.webToggleBtnText, webDeviceMode === 'MOBILE' && styles.webToggleBtnTextActive]}>
                      📱 Mobile (420px)
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.webToggleBtn, webDeviceMode === 'DESKTOP' && styles.webToggleBtnActive]}
                    onPress={() => setWebDeviceMode('DESKTOP')}
                  >
                    <Text style={[styles.webToggleBtnText, webDeviceMode === 'DESKTOP' && styles.webToggleBtnTextActive]}>
                      💻 Full Web (1200px)
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            <View
              style={[
                styles.container,
                Platform.OS === 'web' && webDeviceMode === 'MOBILE' && styles.mobileFrameWeb,
                Platform.OS === 'web' && webDeviceMode === 'DESKTOP' && styles.desktopFrameWeb,
              ]}
            >
              <LoginScreen />
            </View>
          </View>
        </SafeAreaView>
      );
    }

    // 2. If new owner -> Show 1-time Owner & First Property Setup
    // Stays mounted until onComplete is called by the wizard (finishing or skipping)
    if (onboardingSessionActive && !registrationSkipped) {
      return (
        <OwnerRegistrationScreen
          onComplete={(createdProp) => {
            if (createdProp) {
              setSelectedProperty(createdProp);
            }
            setOnboardingSessionActive(false);
            setRegistrationSkipped(true);
          }}
        />
      );
    }

    return (
      <SafeAreaView style={styles.safeArea}>
        <RNStatusBar barStyle="dark-content" />
        <StatusBar style="dark" />
        <View style={styles.webOuterWrapper}>
          {/* On Web: Switcher bar to toggle between Mobile Frame & Full Desktop Width */}
          {Platform.OS === 'web' && (
            <View style={styles.webTopBar}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 14 }}>⚙️</Text>
                <Text style={styles.webTopBarTitle}>Screen Mode:</Text>
              </View>
              <View style={styles.webToggleGroup}>
                <TouchableOpacity
                  style={[styles.webToggleBtn, webDeviceMode === 'MOBILE' && styles.webToggleBtnActive]}
                  onPress={() => setWebDeviceMode('MOBILE')}
                >
                  <Text style={[styles.webToggleBtnText, webDeviceMode === 'MOBILE' && styles.webToggleBtnTextActive]}>
                    📱 Mobile (420px)
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.webToggleBtn, webDeviceMode === 'DESKTOP' && styles.webToggleBtnActive]}
                  onPress={() => setWebDeviceMode('DESKTOP')}
                >
                  <Text style={[styles.webToggleBtnText, webDeviceMode === 'DESKTOP' && styles.webToggleBtnTextActive]}>
                    💻 Full Web (1200px)
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View
            style={[
              styles.container,
              Platform.OS === 'web' && webDeviceMode === 'MOBILE' && styles.mobileFrameWeb,
              Platform.OS === 'web' && webDeviceMode === 'DESKTOP' && styles.desktopFrameWeb,
            ]}
          >
            <GlassBackground>
            {/* Trial Countdown (Last 7/3/1 Days) / Expired Banner on Home */}
            {currentTab === 'dashboard' && (isTrialExpired || (typeof subState?.trialDaysLeft === 'number' && subState.trialDaysLeft <= 7 && subState.autopayStatus !== 'ACTIVE')) && (
              <TouchableOpacity
                style={[styles.trialBanner, isTrialExpired ? styles.trialBannerExpired : styles.trialBannerWarning]}
                onPress={() => setShowTrialPaywall(true)}
                activeOpacity={0.88}
              >
                <Text style={styles.trialBannerText} numberOfLines={2}>
                  {isTrialExpired
                    ? '🔒 Your free trial expired • Explore more features with plan upgradation'
                    : (subState?.trialDaysLeft ?? 0) <= 1
                    ? '🚨 Last day of your 30-day free trial! Activate ₹149/mo AutoPay today'
                    : `⏳ Free Trial ends in ${subState?.trialDaysLeft} days • Activate ₹149/mo AutoPay`}
                </Text>
                <View style={styles.trialBannerBtn}>
                  <Text style={styles.trialBannerBtnText}>{isTrialExpired ? 'Upgrade Plan' : 'Activate'}</Text>
                </View>
              </TouchableOpacity>
            )}

            {/* Tab 1: Dashboard (Fast Persistent Pane — Always Available) */}
            <View style={[styles.tabPane, currentTab === 'dashboard' ? styles.tabPaneActive : styles.tabPaneHidden]}>
              <DashboardScreen
                resetTrigger={dashboardResetTrigger}
                selectedPropertyId={selectedProperty?.id}
                selectedMonth={selectedMonth}
                onMonthChange={handleSelectedMonthChange}
                onSelectPropertyForRooms={handleOpenProperty}
                onActivePropertyChange={handleActivePropertyChange}
                onNavigateTab={(tab) => {
                  if (tab === 'rooms') navigateTab('properties');
                  else if (tab === 'tenants') navigateTab('tenants');
                  else if (tab === 'finance') navigateTab('management');
                  else if (tab === 'profile') navigateTab('profile');
                }}
              />
            </View>

            {/* Tab 2: Properties (Locked after 30-day trial expiry until Pro ₹149/mo active) */}
            <View style={[styles.tabPane, currentTab === 'properties' ? styles.tabPaneActive : styles.tabPaneHidden]}>
              {isTrialExpired ? (
                <View style={styles.trialLockScreen}>
                  <View style={styles.trialLockIconCircle}>
                    <Text style={{ fontSize: 32 }}>🔒</Text>
                  </View>
                  <Text style={styles.trialLockTitle}>Rooms & Flats Locked</Text>
                  <Text style={styles.trialLockSub}>
                    Your 30-day free trial has ended. Your properties, rooms & beds are safely saved — activate StayNests Pro (₹149/mo) to unlock full access.
                  </Text>
                  <TouchableOpacity style={styles.trialLockCta} onPress={() => setShowTrialPaywall(true)} activeOpacity={0.85}>
                    <Text style={styles.trialLockCtaText}>Unlock Full App — ₹149/mo →</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.trialLockBackBtn} onPress={() => navigateTab('dashboard', true)}>
                    <Text style={styles.trialLockBackText}>← Back to Home</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <PropertiesScreen
                  initialProperty={selectedProperty}
                  onActivePropertyChange={handleActivePropertyChange}
                  onBackToDashboard={() => navigateTab('dashboard', true)}
                />
              )}
            </View>

            {/* Tab 3: Tenants (Locked after 30-day trial expiry until Pro ₹149/mo active) */}
            <View style={[styles.tabPane, currentTab === 'tenants' ? styles.tabPaneActive : styles.tabPaneHidden]}>
              {isTrialExpired ? (
                <View style={styles.trialLockScreen}>
                  <View style={styles.trialLockIconCircle}>
                    <Text style={{ fontSize: 32 }}>🔒</Text>
                  </View>
                  <Text style={styles.trialLockTitle}>Tenant List & Reminders Locked</Text>
                  <Text style={styles.trialLockSub}>
                    Your 30-day free trial has ended. All your tenant records & rent history are safely saved — activate StayNests Pro (₹149/mo) to view tenants & send WhatsApp reminders.
                  </Text>
                  <TouchableOpacity style={styles.trialLockCta} onPress={() => setShowTrialPaywall(true)} activeOpacity={0.85}>
                    <Text style={styles.trialLockCtaText}>Unlock Full App — ₹149/mo →</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.trialLockBackBtn} onPress={() => navigateTab('dashboard', true)}>
                    <Text style={styles.trialLockBackText}>← Back to Home</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TenantsScreen
                  selectedPropertyId={selectedProperty?.id}
                  selectedMonth={selectedMonth}
                  onMonthChange={handleSelectedMonthChange}
                  onActivePropertyChange={handleActivePropertyChange}
                  onNavigateToProfile={() => navigateTab('profile')}
                  onBack={() => navigateTab('dashboard', true)}
                />
              )}
            </View>

            {/* Tab 4: Management (Locked after 30-day trial expiry until Pro ₹149/mo active) */}
            <View style={[styles.tabPane, currentTab === 'management' ? styles.tabPaneActive : styles.tabPaneHidden]}>
              {isTrialExpired ? (
                <View style={styles.trialLockScreen}>
                  <View style={styles.trialLockIconCircle}>
                    <Text style={{ fontSize: 32 }}>🔒</Text>
                  </View>
                  <Text style={styles.trialLockTitle}>Wallet & Finance Locked</Text>
                  <Text style={styles.trialLockSub}>
                    Your 30-day free trial has ended. Activate StayNests Pro (₹149/mo) to unlock expenses, P&L reports & rent ledger.
                  </Text>
                  <TouchableOpacity style={styles.trialLockCta} onPress={() => setShowTrialPaywall(true)} activeOpacity={0.85}>
                    <Text style={styles.trialLockCtaText}>Unlock Full App — ₹149/mo →</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.trialLockBackBtn} onPress={() => navigateTab('dashboard', true)}>
                    <Text style={styles.trialLockBackText}>← Back to Home</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <ManagementScreen
                  selectedPropertyId={selectedProperty?.id}
                  selectedMonth={selectedMonth}
                  onMonthChange={handleSelectedMonthChange}
                  onActivePropertyChange={handleActivePropertyChange}
                  onBackToDashboard={() => navigateTab('dashboard', true)}
                />
              )}
            </View>

            {/* Tab 5: Profile (PG Owner Account & Settings) */}
            <View style={[styles.tabPane, currentTab === 'profile' ? styles.tabPaneActive : styles.tabPaneHidden]}>
              <ProfileScreen
                selectedPropertyId={selectedProperty?.id}
                onActivePropertyChange={handleActivePropertyChange}
                onBackToDashboard={() => navigateTab('dashboard', true)}
                onNavigateTab={(tab) => navigateTab(tab)}
              />
            </View>

            {/* ─── FLOATING GLASS BOTTOM NAVIGATION DOCK ─── */}
            <View style={[styles.bottomNavWrapper, GLASS_TOKENS.webBlur20]}>
              <View style={styles.bottomNavInner}>
                {/* Tab 1: Dashboard / Home */}
                <TouchableOpacity
                  style={styles.bottomNavItem}
                  onPress={() => navigateTab('dashboard', true)}
                  activeOpacity={0.8}
                >
                  {currentTab === 'dashboard' && <View style={styles.navActiveTopLine} />}
                  <NavHomeIcon
                    color={currentTab === 'dashboard' ? '#ea580c' : '#4b5563'}
                    filled={currentTab === 'dashboard'}
                  />
                  <Text style={[styles.bottomNavLabel, currentTab === 'dashboard' && styles.bottomNavLabelActive]}>
                    {t('nav.home')}
                  </Text>
                </TouchableOpacity>

                {/* Tab 2: Properties */}
                <TouchableOpacity
                  style={styles.bottomNavItem}
                  onPress={() => navigateTab('properties')}
                  activeOpacity={0.8}
                >
                  {currentTab === 'properties' && <View style={styles.navActiveTopLine} />}
                  <NavBuildingIcon color={currentTab === 'properties' ? '#ea580c' : '#4b5563'} />
                  <Text style={[styles.bottomNavLabel, currentTab === 'properties' && styles.bottomNavLabelActive]}>
                    {isTrialExpired ? `🔒 Properties` : 'Properties'}
                  </Text>
                </TouchableOpacity>

                {/* Tab 3: Tenants */}
                <TouchableOpacity
                  style={styles.bottomNavItem}
                  onPress={() => navigateTab('tenants')}
                  activeOpacity={0.8}
                >
                  {currentTab === 'tenants' && <View style={styles.navActiveTopLine} />}
                  <NavTenantsIcon color={currentTab === 'tenants' ? '#ea580c' : '#4b5563'} />
                  <Text style={[styles.bottomNavLabel, currentTab === 'tenants' && styles.bottomNavLabelActive]}>
                    {isTrialExpired ? `🔒 ${t('nav.tenants')}` : t('nav.tenants')}
                  </Text>
                </TouchableOpacity>

                {/* Tab 4: Finance */}
                <TouchableOpacity
                  style={styles.bottomNavItem}
                  onPress={() => navigateTab('management')}
                  activeOpacity={0.8}
                >
                  {currentTab === 'management' && <View style={styles.navActiveTopLine} />}
                  <NavWalletIcon color={currentTab === 'management' ? '#ea580c' : '#4b5563'} />
                  <Text style={[styles.bottomNavLabel, currentTab === 'management' && styles.bottomNavLabelActive]}>
                    {isTrialExpired ? `🔒 Finance` : 'Finance'}
                  </Text>
                </TouchableOpacity>

                {/* Tab 5: User Profile */}
                <TouchableOpacity
                  style={styles.bottomNavItem}
                  onPress={() => navigateTab('profile')}
                  activeOpacity={0.8}
                >
                  {currentTab === 'profile' && <View style={styles.navActiveTopLine} />}
                  <NavUserIcon color={currentTab === 'profile' ? '#ea580c' : '#4b5563'} />
                  <Text style={[styles.bottomNavLabel, currentTab === 'profile' && styles.bottomNavLabelActive]}>
                    {t('nav.profile')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
            </GlassBackground>
          </View>
        </View>
        <SubscriptionPaywallModal
          visible={showTrialPaywall}
          reason={isTrialExpired ? 'TRIAL_EXPIRED' : 'UPGRADE'}
          trialExpired={isTrialExpired}
          onClose={() => setShowTrialPaywall(false)}
          onActivated={(nextState) => {
            setSubState(nextState);
            if (isProActive(nextState)) {
              setShowTrialPaywall(false);
            }
          }}
        />
        <Modal
          visible={showPermissionsModal}
          transparent
          statusBarTranslucent={false}
          animationType="fade"
          onRequestClose={() => setShowPermissionsModal(false)}
        >
          <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
            <View style={{ width: '100%', maxWidth: 400, backgroundColor: '#ffffff', borderRadius: 24, padding: 22, borderWidth: 1, borderColor: '#fed7aa' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 }}>
                <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fed7aa', alignItems: 'center', justifyContent: 'center' }}>
                  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
                    <Path d="M12 2.5L4.5 5.5V11.5C4.5 16.5 7.7 20.8 12 22C16.3 20.8 19.5 16.5 19.5 11.5V5.5L12 2.5Z" stroke="#ea580c" strokeWidth={2} strokeLinejoin="round" />
                    <Path d="M9 12L11 14L15.5 9.5" stroke="#ea580c" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                  </Svg>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 18, fontWeight: '800', color: '#0f172a' }}>
                    Allow StayNests Permissions
                  </Text>
                  <Text style={{ fontSize: 11.5, color: '#64748b', marginTop: 1 }}>
                    One-time setup for your owner account
                  </Text>
                </View>
              </View>
              <Text style={{ fontSize: 12.5, color: '#475569', lineHeight: 18, marginBottom: 14 }}>
                StayNests uses these permissions only when you upload photos, message tenants, or call residents:
              </Text>
              <View style={{ gap: 10, marginBottom: 18 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#fff7ed', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: '#ffedd5' }}>
                  <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#fed7aa' }}>
                    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                      <Rect x={3} y={5} width={18} height={14} rx={3} stroke="#ea580c" strokeWidth={2} />
                      <Circle cx={8.5} cy={10} r={1.5} fill="#ea580c" />
                      <Path d="M21 15L16.5 10.5L7 19" stroke="#f97316" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                    </Svg>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>Photos & Media Upload</Text>
                    <Text style={{ fontSize: 11.5, color: '#475569', marginTop: 1 }}>Upload PG building photos, room photos, and profile pictures.</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#f0fdf4', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: '#dcfce7' }}>
                  <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#bbf7d0' }}>
                    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                      <Path d="M4 6C4 4.9 4.9 4 6 4H18C19.1 4 20 4.9 20 6V14C20 15.1 19.1 16 18 16H9L4 20V6Z" stroke="#16a34a" strokeWidth={2} strokeLinejoin="round" />
                    </Svg>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>WhatsApp Messages & Reminders</Text>
                    <Text style={{ fontSize: 11.5, color: '#475569', marginTop: 1 }}>Send rent due reminders and payment receipts to tenants.</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#eff6ff', padding: 12, borderRadius: 14, borderWidth: 1, borderColor: '#dbeafe' }}>
                  <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: '#ffffff', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#bfdbfe' }}>
                    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
                      <Path d="M5 4H9L11 9L8.5 10.5C9.6 12.7 11.3 14.4 13.5 15.5L15 13L20 15V19C20 20.1 19.1 21 18 21C10.8 21 3 13.2 3 6C3 4.9 3.9 4 5 4Z" stroke="#2563eb" strokeWidth={2} strokeLinejoin="round" />
                    </Svg>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#0f172a' }}>1-Tap Resident Calls</Text>
                    <Text style={{ fontSize: 11.5, color: '#475569', marginTop: 1 }}>Call tenants directly from Dues and Tenants screens.</Text>
                  </View>
                </View>
              </View>
              <TouchableOpacity
                style={{ backgroundColor: '#ea580c', borderRadius: 14, paddingVertical: 13, alignItems: 'center' }}
                onPress={() => void handleAllowAppPermissions()}
                activeOpacity={0.85}
              >
                <Text style={{ color: '#ffffff', fontSize: 14, fontWeight: '800' }}>Allow & Continue</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ marginTop: 8, paddingVertical: 8, alignItems: 'center' }}
                onPress={() => void handleAllowAppPermissions()}
              >
                <Text style={{ color: '#64748b', fontSize: 12, fontWeight: '600' }}>Not Now</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff' }}>
      {renderMainContent()}
      {(hydrating || bootSplash) && (
        <View
          style={[
            StyleSheet.absoluteFill,
            { zIndex: 9999, elevation: 9999, backgroundColor: '#FFFFFF' },
          ]}
        >
          <BrandLoader
            variant="fullScreen"
            message={hydrating ? 'Loading StayNests...' : 'Welcome to StayNests'}
          />
        </View>
      )}
    </View>
  );
};

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.log('StayNests ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#ffffff', justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <Text style={{ fontSize: 36, marginBottom: 12 }}>🏡</Text>
          <Text style={{ fontSize: 20, fontWeight: '800', color: '#0f172a', textAlign: 'center', marginBottom: 8 }}>
            StayNests PG Owner
          </Text>
          <Text style={{ fontSize: 13, color: '#64748b', textAlign: 'center', marginBottom: 20, lineHeight: 18 }}>
            Session loaded. Tap below to refresh your dashboard.
          </Text>
          <TouchableOpacity
            style={{ backgroundColor: '#ff7337', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 }}
            onPress={() => this.setState({ hasError: false, error: null })}
          >
            <Text style={{ color: '#ffffff', fontWeight: '800', fontSize: 14 }}>Open Dashboard</Text>
          </TouchableOpacity>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <MainNavigator />
          <GlassSuccessHost />
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
    paddingTop: Platform.OS === 'android' ? (RNStatusBar.currentHeight || 30) : 0,
    paddingBottom: Platform.OS === 'android' ? 30 : (Platform.OS === 'ios' ? 14 : 0),
  },
  webOuterWrapper: {
    flex: 1,
    backgroundColor: '#0f172a',
    alignItems: 'center',
    width: '100%',
  },
  webTopBar: {
    width: '100%',
    maxWidth: 1200,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
    backgroundColor: '#1e293b',
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
  },
  webTopBarTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#cbd5e1',
  },
  webToggleGroup: {
    flexDirection: 'row',
    backgroundColor: '#0f172a',
    borderRadius: 8,
    padding: 3,
    gap: 4,
  },
  webToggleBtn: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 6,
  },
  webToggleBtnActive: {
    backgroundColor: '#ff7337',
  },
  webToggleBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#94a3b8',
  },
  webToggleBtnTextActive: {
    color: '#ffffff',
  },
  container: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FAF7F4',
  },
  tabPane: {
    flex: 1,
    width: '100%',
  },
  tabPaneActive: {
    display: 'flex',
  },
  tabPaneHidden: {
    display: 'none',
  },
  mobileFrameWeb: {
    maxWidth: 420,
    marginVertical: 12,
    borderRadius: 24,
    borderWidth: 8,
    borderColor: '#334155',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 25,
    elevation: 10,
  },
  desktopFrameWeb: {
    maxWidth: 1200,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 15,
  },
  // ─── Floating Frosted Glass Bottom Navigation Dock ───
  bottomNavWrapper: {
    marginHorizontal: 14,
    marginTop: 4,
    marginBottom: Platform.OS === 'android' ? 18 : (Platform.OS === 'ios' ? 12 : 6),
    backgroundColor: GLASS_TOKENS.dockBg,
    borderWidth: 1,
    borderColor: GLASS_TOKENS.dockBorder,
    borderRadius: 26,
    paddingVertical: 8,
    paddingHorizontal: 6,
    shadowColor: '#1E293B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 8,
  },
  bottomNavInner: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  bottomNavItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    position: 'relative',
    minHeight: 44,
  },
  navActiveTopLine: {
    position: 'absolute',
    top: -8,
    width: 32,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#ea580c',
  },
  bottomNavLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    marginTop: 3,
    textAlign: 'center',
  },
  bottomNavLabelActive: {
    color: '#ea580c',
    fontWeight: '700',
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingVertical: 10,
    paddingBottom: 16,
    justifyContent: 'space-around',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 8,
  },
  navItem: {
    alignItems: 'center',
    flex: 1,
    paddingVertical: 2,
  },
  navItemActive: {
    transform: [{ scale: 1.05 }],
  },
  navIcon: {
    fontSize: 20,
    marginBottom: 3,
    opacity: 0.7,
  },
  navIconActive: {
    opacity: 1,
  },
  navLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
  },
  navLabelActive: {
    color: '#ff7337',
    fontWeight: '900',
  },
  activeIndicatorDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#ff7337',
    marginTop: 3,
  },
  trialBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 10,
  },
  trialBannerWarning: {
    backgroundColor: '#fff7ed',
    borderBottomWidth: 1,
    borderBottomColor: '#fed7aa',
  },
  trialBannerExpired: {
    backgroundColor: '#fef2f2',
    borderBottomWidth: 1,
    borderBottomColor: '#fecaca',
  },
  trialBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#9a3412',
  },
  trialBannerBtn: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 99,
  },
  trialBannerBtnText: {
    color: '#ffffff',
    fontSize: 11.5,
    fontWeight: '800',
  },
  trialLockScreen: {
    flex: 1,
    backgroundColor: '#faf8f6',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  trialLockIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#fff7ed',
    borderWidth: 1.5,
    borderColor: '#fdba74',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  trialLockTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: '#0f172a',
    textAlign: 'center',
    marginBottom: 8,
  },
  trialLockSub: {
    fontSize: 13.5,
    color: '#475569',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 22,
  },
  trialLockCta: {
    backgroundColor: '#ea580c',
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 14,
    shadowColor: '#ea580c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 4,
    marginBottom: 12,
  },
  trialLockCtaText: {
    color: '#ffffff',
    fontSize: 14.5,
    fontWeight: '800',
  },
  trialLockBackBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  trialLockBackText: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '700',
  },
});
