import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

interface NavbarProps {
  activeTab: 'explore' | 'tenant' | 'owner' | 'admin';
  setActiveTab: (tab: 'explore' | 'tenant' | 'owner' | 'admin') => void;
  openAuthModal: (mode: 'login' | 'register') => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, setActiveTab, openAuthModal }) => {
  const { user, isAuthenticated, logout } = useAuth();
  const { showToast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogoutConfirm = () => {
    if (window.confirm('Are you sure you want to sign out from StayNests?')) {
      logout();
      setMobileMenuOpen(false);
      showToast('Signed out successfully. See you soon!', 'info');
      setActiveTab('explore');
    }
  };

  const handleNavClick = (tab: 'explore' | 'tenant') => {
    setMobileMenuOpen(false);
    if (tab === 'tenant' && !isAuthenticated) {
      showToast('Please sign in to view your bookings and stays', 'info');
      openAuthModal('login');
      return;
    }
    setActiveTab(tab);
  };

  const OWNER_PORTAL_URL = import.meta.env.VITE_OWNER_PORTAL_URL || 'https://owner.staynests.com';

  const handleOwnerAppInfo = () => {
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      window.open(OWNER_PORTAL_URL, '_blank', 'noopener,noreferrer');
    } else {
      showToast('Open StayNests Owner Web Portal at owner.staynests.com or use the mobile app.', 'info');
    }
  };

  return (
    <header className="sticky top-0 z-40 backdrop-blur-md bg-[#FAF9F6]/85 border-b border-[#EAE6DF]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        {/* Left: Logo + Subtle Pulsing Green ONLINE Pill */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div
            className="flex items-center gap-2 cursor-pointer select-none shrink-0"
            onClick={() => handleNavClick('explore')}
          >
            <img
              src="/logo.png"
              alt="StayNests"
              className="h-9 sm:h-10 w-auto object-contain"
            />
            <span className="font-display font-extrabold text-base sm:text-lg tracking-tight text-[#1A1A1A]">
              StayNests
            </span>
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#10B981]/10 text-[#059669] border border-[#10B981]/25 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#10B981] animate-pulse" />
            <span>ONLINE</span>
          </span>
        </div>

        {/* Center (Desktop): Discover PGs, My Stays & Holds, PG Owners: Open Mobile App */}
        <nav className="hidden md:flex items-center gap-1.5">
          <button
            onClick={() => handleNavClick('explore')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
              activeTab === 'explore'
                ? 'bg-[#EEF2FF] text-[#4F46E5] font-bold shadow-2xs border border-[#E0E7FF]'
                : 'text-[#64748B] hover:text-[#1A1A1A] hover:bg-white/80'
            }`}
          >
            <i className="fa-solid fa-compass text-[11px]" />
            <span>Discover PGs</span>
          </button>

          <button
            onClick={() => handleNavClick('tenant')}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
              activeTab === 'tenant'
                ? 'bg-[#EEF2FF] text-[#4F46E5] font-bold shadow-2xs border border-[#E0E7FF]'
                : 'text-[#64748B] hover:text-[#1A1A1A] hover:bg-white/80'
            }`}
          >
            <i className="fa-regular fa-calendar-check text-[11px]" />
            <span>My Stays &amp; Holds</span>
          </button>

          <button
            type="button"
            onClick={handleOwnerAppInfo}
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/90 hover:bg-white border border-[#EAE6DF] text-[#64748B] hover:text-[#1A1A1A] text-[11px] font-semibold transition"
          >
            <i className="fa-solid fa-building-user text-[#EA580C]" />
            <span>PG Owners: Web App</span>
          </button>
        </nav>

        {/* Right: Sign In + Emerald WhatsApp Login + Mobile Menu Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          {!isAuthenticated ? (
            <>
              <button
                onClick={() => openAuthModal('login')}
                className="hidden md:inline-flex items-center px-3.5 py-2 rounded-xl text-xs font-semibold text-[#1A1A1A] bg-white hover:bg-[#F4F1EA] border border-[#EAE6DF] transition"
              >
                Sign In
              </button>
              <button
                onClick={() => openAuthModal('register')}
                className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-bold shadow-sm shadow-[#10B981]/25 transition"
              >
                <i className="fa-brands fa-whatsapp text-sm" />
                <span>WhatsApp Login</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <div
                onClick={() => handleNavClick('tenant')}
                className="flex items-center gap-2 bg-white hover:bg-[#F5F2EC] px-2.5 sm:px-3 py-1.5 rounded-full border border-[#EAE6DF] transition cursor-pointer"
                title="View your customer dashboard"
              >
                <div className="w-7 h-7 rounded-full bg-[#EA580C] text-white flex items-center justify-center text-xs font-bold">
                  {user?.fullName ? user.fullName[0].toUpperCase() : 'C'}
                </div>
                <div className="text-left hidden sm:block">
                  <div className="text-xs font-bold text-[#1A1A1A] leading-tight max-w-[120px] truncate">
                    {user?.fullName || user?.email}
                  </div>
                  <div className="text-[9px] uppercase font-bold text-[#10B981] flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                    <span>CUSTOMER</span>
                  </div>
                </div>
              </div>

              <button
                onClick={handleLogoutConfirm}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white text-xs font-bold transition"
                title="Sign out of StayNests"
              >
                <i className="fa-solid fa-arrow-right-from-bracket text-xs" />
                <span>Sign Out</span>
              </button>
            </div>
          )}

          {/* Mobile Menu Toggle (< 768px) */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white border border-[#EAE6DF] text-[#1A1A1A] hover:bg-[#F4F1EA] transition"
          >
            <i className={`fa-solid ${mobileMenuOpen ? 'fa-xmark' : 'fa-bars'} text-sm`} />
          </button>
        </div>
      </div>

      {/* Mobile Slide-Down Drawer (< 768px) */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#EAE6DF] bg-[#FAF9F6]/98 backdrop-blur-md px-4 py-3 space-y-2 shadow-lg">
          <button
            onClick={() => handleNavClick('explore')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'explore'
                ? 'bg-[#EEF2FF] text-[#4F46E5] font-bold border border-[#E0E7FF]'
                : 'bg-white text-[#1A1A1A] border border-[#EAE6DF]'
            }`}
          >
            <span className="flex items-center gap-2">
              <i className="fa-solid fa-compass" />
              Discover PGs
            </span>
            <i className="fa-solid fa-chevron-right text-[10px] opacity-60" />
          </button>

          <button
            onClick={() => handleNavClick('tenant')}
            className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'tenant'
                ? 'bg-[#EEF2FF] text-[#4F46E5] font-bold border border-[#E0E7FF]'
                : 'bg-white text-[#1A1A1A] border border-[#EAE6DF]'
            }`}
          >
            <span className="flex items-center gap-2">
              <i className="fa-regular fa-calendar-check" />
              My Stays &amp; Holds
            </span>
            <i className="fa-solid fa-chevron-right text-[10px] opacity-60" />
          </button>

          <button
            type="button"
            onClick={handleOwnerAppInfo}
            className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-white text-[#64748B] border border-[#EAE6DF]"
          >
            <span className="flex items-center gap-2">
              <i className="fa-solid fa-building-user text-[#EA580C]" />
              PG Owners: Web App
            </span>
            <i className="fa-solid fa-arrow-up-right-from-square text-[10px] opacity-60" />
          </button>

          {!isAuthenticated ? (
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                openAuthModal('login');
              }}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-[#1A1A1A] text-white"
            >
              <i className="fa-regular fa-user" />
              <span>Sign In with Email / OTP</span>
            </button>
          ) : (
            <button
              onClick={handleLogoutConfirm}
              className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-rose-50 text-rose-600 border border-rose-200"
            >
              <i className="fa-solid fa-arrow-right-from-bracket" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
};
