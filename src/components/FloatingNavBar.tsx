import React from 'react';
import { CalendarCheck2, Grid2x2, Home, ShieldCheck, UserRound } from 'lucide-react';
import { motion } from 'motion/react';
import { useServeon } from '../context/ServeonContext';
import type { TabId } from '../types';
import { getGreetingCopy } from '../utils/feedback';

interface FloatingNavBarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  activeBookingsCount: number;
  homeCareAlertCount?: number;
}

export const FloatingNavBar: React.FC<FloatingNavBarProps> = ({
  activeTab,
  onSelectTab,
  activeBookingsCount,
  homeCareAlertCount = 0,
}) => {
  const { profile, playTap } = useServeon();
  const copy = getGreetingCopy(profile.language);

  const items: {
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'home', label: copy.navHome, icon: Home },
    { id: 'services', label: copy.navServices, icon: Grid2x2 },
    { id: 'bookings', label: copy.navBookings, icon: CalendarCheck2 },
    { id: 'homecare', label: copy.navHomeCare, icon: ShieldCheck },
    { id: 'account', label: copy.navAccount, icon: UserRound },
  ];

  return (
    <div className="fixed bottom-3 left-0 right-0 z-40 px-2.5 sm:px-4 pointer-events-none">
      <nav
        aria-label="Primary bottom navigation"
        className="pointer-events-auto max-w-xl mx-auto liquid-glass-nav liquid-specular-card rounded-[28px] p-1.5 grid grid-cols-5 gap-0.5 sm:gap-1"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const badgeCount =
            item.id === 'bookings'
              ? activeBookingsCount
              : item.id === 'homecare'
              ? homeCareAlertCount
              : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                playTap();
                onSelectTab(item.id);
              }}
              className={`relative min-h-[50px] rounded-[22px] flex flex-col items-center justify-center gap-0.5 px-1 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                isActive
                  ? 'text-sky-700 dark:text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId="serveon-nav-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 30 }}
                  className="absolute inset-0 rounded-[22px] bg-gradient-to-b from-white/95 to-sky-50/80 dark:from-white/20 dark:to-sky-400/10 border border-white/90 dark:border-sky-300/25 shadow-[0_6px_18px_-4px_rgba(14,165,233,0.28),inset_0_1px_0_rgba(255,255,255,0.9)] dark:shadow-[0_6px_18px_-4px_rgba(56,189,248,0.35),inset_0_1px_0_rgba(255,255,255,0.24)]"
                />
              )}
              <span className="relative z-10 flex items-center justify-center">
                <Icon className={`w-5 h-5 transition-transform duration-200 ${isActive ? 'scale-105' : ''}`} />
                {badgeCount > 0 && (
                  <span
                    className={`ml-0.5 -mt-3 min-w-[15px] h-[15px] px-1 rounded-full text-white text-[9px] font-bold flex items-center justify-center font-mono-num shadow-sm ${
                      item.id === 'homecare' ? 'bg-amber-600' : 'bg-sky-600'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </span>
              <span className="relative z-10 text-[10px] sm:text-[11px] font-semibold tracking-tight whitespace-nowrap truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
