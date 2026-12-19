import React, { useState, useEffect } from 'react';
import { Navbar } from './components/layout/Navbar';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { ExplorePage } from './pages/public/ExplorePage';
import { PublicIssueReportPage } from './pages/public/PublicIssueReportPage';
import { PublicPayPage } from './pages/public/PublicPayPage';
import { OwnerDashboard } from './pages/owner/OwnerDashboard';
import { TenantDashboard } from './pages/tenant/TenantDashboard';
import {
  ComplianceFooter,
  CompliancePage,
  ComplianceSlug,
} from './pages/public/ComplianceSection';
import { AuthModal } from './components/modals/AuthModal';
import { PropertyDetailModal } from './components/modals/PropertyDetailModal';
import { useAuth } from './context/AuthContext';
import { PropertySummary } from './types';
import { getPropertySlug } from './utils/propertySlug';

const resolvePropertyRefFromLocation = (): string | null => {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const pgParam = params.get('pg');
  if (pgParam && pgParam.trim()) return pgParam.trim();
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (path.toLowerCase().startsWith('pg/')) {
    const slugPart = decodeURIComponent(path.slice(3)).trim();
    if (slugPart) return slugPart;
  }
  return null;
};

const COMPLIANCE_SLUGS: ComplianceSlug[] = [
  'privacy-policy',
  'terms',
  'refund-policy',
  'pricing',
  'about',
  'contact',
  'delete-account',
];

const resolveComplianceFromLocation = (): ComplianceSlug | null => {
  if (typeof window === 'undefined') return null;
  const pathSlug = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const hashSlug = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  const candidate = (pathSlug || hashSlug) as ComplianceSlug;
  return COMPLIANCE_SLUGS.includes(candidate) ? candidate : null;
};

const resolveQrReportFromLocation = (): { propertyId: string; propertyName: string } | null => {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  if (path === 'report' || params.get('report') === 'true' || params.get('report_issue') === '1') {
    return {
      propertyId: params.get('propertyId') || '',
      propertyName: params.get('propertyName') || 'StayNests PG',
    };
  }
  return null;
};

const resolvePayTokenFromLocation = (): string | null => {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const queryToken = params.get('pay');
  if (queryToken && queryToken.trim()) return queryToken.trim();
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (path.toLowerCase().startsWith('pay/')) {
    const tokenPart = decodeURIComponent(path.slice(4)).trim();
    if (tokenPart) return tokenPart;
  }
  return null;
};

export const App: React.FC = () => {
  const { user, isOwner } = useAuth();

  const [activeTab, setActiveTab] = useState<'explore' | 'tenant'>('explore');
  const [complianceSlug, setComplianceSlug] = useState<ComplianceSlug | null>(() =>
    resolveComplianceFromLocation()
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [selectedPropertyId, setSelectedPropertyId] = useState<string | null>(() =>
    resolvePropertyRefFromLocation()
  );
  const [qrReportParams, setQrReportParams] = useState<{ propertyId: string; propertyName: string } | null>(() =>
    resolveQrReportFromLocation()
  );
  const [payToken, setPayToken] = useState<string | null>(() => resolvePayTokenFromLocation());
  const [webBootSplash, setWebBootSplash] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => setWebBootSplash(false), 3000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const syncFromUrl = () => {
      setComplianceSlug(resolveComplianceFromLocation());
      setQrReportParams(resolveQrReportFromLocation());
      setPayToken(resolvePayTokenFromLocation());
      setSelectedPropertyId(resolvePropertyRefFromLocation());
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
    };
  }, []);

  const navigateToProperty = (selection: PropertySummary | string | null) => {
    const slugOrRef =
      typeof selection === 'string'
        ? selection
        : selection
        ? getPropertySlug(selection)
        : null;
    setSelectedPropertyId(slugOrRef);
    if (typeof window !== 'undefined') {
      const nextUrl = slugOrRef ? `/?pg=${encodeURIComponent(slugOrRef)}` : '/';
      window.history.pushState({}, '', nextUrl);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateCompliance = (slug: ComplianceSlug | null) => {
    setComplianceSlug(slug);
    if (typeof window !== 'undefined') {
      const nextPath = slug ? `/${slug}` : '/';
      window.history.pushState({}, '', nextPath);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenAuth = (mode: 'login' | 'register') => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthSuccessRole = (role: string) => {
    if (role === 'ROLE_CUSTOMER') {
      setActiveTab('tenant');
    } else {
      setActiveTab('explore');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1A1A1A]">
      {webBootSplash && !qrReportParams && !payToken && (
        <div className="fixed inset-0 z-[9999] bg-[#FAF9F6] flex flex-col items-center justify-center transition-opacity duration-300">
          <style>{`
            @keyframes staynestsLogo3D {
              0% { transform: perspective(900px) rotateY(-24deg) rotateX(8deg) scale(0.95) translateY(0px); }
              50% { transform: perspective(900px) rotateY(24deg) rotateX(-8deg) scale(1.1) translateY(-10px); }
              100% { transform: perspective(900px) rotateY(-24deg) rotateX(8deg) scale(0.95) translateY(0px); }
            }
          `}</style>
          <div className="relative flex items-center justify-center w-72 h-72">
            <span className="absolute inset-0 rounded-full border-2 border-orange-400/50 animate-ping" />
            <span className="absolute inset-3 rounded-full border-4 border-orange-100 border-t-orange-500 animate-spin" />
            <div
              className="w-48 h-48 rounded-full bg-white shadow-2xl border border-orange-100 flex items-center justify-center"
              style={{ animation: 'staynestsLogo3D 2.4s ease-in-out infinite' }}
            >
              <img src="/logo.png" alt="StayNests" className="w-36 h-36 object-contain rounded-3xl" />
            </div>
          </div>
          <h2 className="mt-6 text-3xl font-black text-slate-900 tracking-tight">StayNests</h2>
          <p className="mt-1.5 text-sm font-semibold text-slate-500">Smart PG & Co-Living Discovery</p>
        </div>
      )}
      {/* Navbar */}
      <Navbar
        activeTab={activeTab as any}
        setActiveTab={(tab) => {
          setPayToken(null);
          navigateCompliance(null);
          navigateToProperty(null);
          setActiveTab(tab as any);
        }}
        openAuthModal={handleOpenAuth}
      />

      {/* Main Content Area */}
      <main className="flex-grow flex flex-col">
        {payToken ? (
          <PublicPayPage
            token={payToken}
            onBackHome={() => {
              setPayToken(null);
              if (typeof window !== 'undefined') window.history.pushState({}, '', '/');
            }}
          />
        ) : qrReportParams ? (
          <PublicIssueReportPage
            propertyId={qrReportParams.propertyId}
            propertyName={qrReportParams.propertyName}
            onBackHome={() => {
              setQrReportParams(null);
              if (typeof window !== 'undefined') window.history.pushState({}, '', '/');
            }}
          />
        ) : complianceSlug ? (
          <CompliancePage
            slug={complianceSlug}
            onNavigate={(slug) => navigateCompliance(slug)}
            onBackHome={() => navigateCompliance(null)}
          />
        ) : selectedPropertyId ? (
          <PropertyDetailModal
            propertyId={selectedPropertyId}
            onClose={() => navigateToProperty(null)}
            onSelectProperty={(prop) => navigateToProperty(prop)}
            onResolvedSlug={(cleanSlug) => {
              setSelectedPropertyId(cleanSlug);
              if (typeof window !== 'undefined') {
                window.history.replaceState({}, '', `/?pg=${encodeURIComponent(cleanSlug)}`);
              }
            }}
            onOpenAuth={() => handleOpenAuth('login')}
          />
        ) : (
          <>
            {activeTab === 'explore' && (
              <ExplorePage onSelectProperty={(prop) => navigateToProperty(prop)} />
            )}

            {activeTab === 'tenant' && <TenantDashboard />}
          </>
        )}
      </main>

      {/* Distinct Dark-Slate Compliance & Legal Footer (Razorpay & Play Store) */}
      <ComplianceFooter onNavigate={(slug) => navigateCompliance(slug)} />

      {/* Mobile-First Bottom Nav (for smartphones) */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
      />

      {/* Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authMode}
        onSuccessRole={handleAuthSuccessRole}
      />
    </div>
  );
};

export default App;

