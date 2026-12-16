import React from 'react';

interface MobileBottomNavProps {
  activeTab: 'explore' | 'tenant';
  setActiveTab: (tab: 'explore' | 'tenant') => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  setActiveTab,
}) => {
  return (
    <div className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FAF9F6]/90 backdrop-blur-md border-t border-[#EAE6DF] px-6 py-2 flex items-center justify-around shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
      <button
        onClick={() => setActiveTab('explore')}
        className={`flex flex-col items-center py-1 px-4 rounded-xl text-xs font-bold transition ${
          activeTab === 'explore' ? 'text-[#EA580C]' : 'text-[#64748B] hover:text-[#1A1A1A]'
        }`}
      >
        <i className="fa-solid fa-compass text-lg mb-0.5"></i>
        <span>Discover PGs</span>
      </button>

      <button
        onClick={() => setActiveTab('tenant')}
        className={`flex flex-col items-center py-1 px-4 rounded-xl text-xs font-bold transition ${
          activeTab === 'tenant' ? 'text-[#EA580C]' : 'text-[#64748B] hover:text-[#1A1A1A]'
        }`}
      >
        <i className="fa-solid fa-bed text-lg mb-0.5"></i>
        <span>My Stays</span>
      </button>
    </div>
  );
};

