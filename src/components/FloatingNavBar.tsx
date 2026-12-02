import React from 'react';
import {
  ClipboardList,
  Home,
  Pill,
  Siren,
  UserRound,
} from 'lucide-react';
import { useServeon } from '../context/ServeonContext';
import type { TabId } from '../types';
import { getGreetingCopy } from '../utils/feedback';

interface FloatingNavBarProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  activeOrdersCount: number;
  cartCount?: number;
}

export const FloatingNavBar: React.FC<FloatingNavBarProps> = ({
  activeTab,
  onSelectTab,
  activeOrdersCount,
  cartCount = 0,
}) => {
  const { profile, playTap } = useServeon();
  const copy = getGreetingCopy(profile.language);

  const items: {
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'home', label: copy.navHome, icon: Home },
    { id: 'pharmacy', label: copy.navPharmacy, icon: Pill },
    { id: 'emergency', label: copy.navEmergency, icon: Siren },
    { id: 'orders', label: copy.navOrders, icon: ClipboardList },
    { id: 'account', label: copy.navAccount, icon: UserRound },
  ];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 liquid-glass-nav">
      <nav
        aria-label="Primary bottom navigation"
        className="max-w-2xl mx-auto px-2 h-16 grid grid-cols-5 items-center"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const isEmergency = item.id === 'emergency';
          const badgeCount =
            item.id === 'orders'
              ? activeOrdersCount
              : item.id === 'pharmacy'
                ? cartCount
                : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                playTap();
                onSelectTab(item.id);
              }}
              className={`relative h-full flex flex-col items-center justify-center gap-0.5 px-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 ${
                isActive
                  ? isEmergency
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-sky-600 dark:text-sky-400'
                  : isEmergency
                    ? 'text-rose-600/80 dark:text-rose-400/80 hover:text-rose-600'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className={`absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 rounded-full ${
                    isEmergency ? 'bg-rose-600' : 'bg-sky-600 dark:bg-sky-400'
                  }`}
                />
              )}
              <span className="relative flex items-center justify-center">
                <Icon className="w-5 h-5" />
                {badgeCount > 0 && (
                  <span
                    className={`ml-0.5 -mt-3 min-w-[15px] h-[15px] px-1 rounded-full text-white text-[9px] font-bold flex items-center justify-center font-mono-num ${
                      item.id === 'pharmacy' ? 'bg-emerald-600' : 'bg-sky-600'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </span>
              <span
                className={`text-[10px] sm:text-[11px] tracking-tight whitespace-nowrap truncate max-w-full ${
                  isActive ? 'font-bold' : 'font-medium'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
