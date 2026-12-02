import React, { useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  MapPin,
  ShieldCheck,
  ShoppingBag,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CITIES } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import { BrandLogo } from './BrandLogo';

interface GlassHeaderProps {
  onOpenAdmin: () => void;
  onOpenCart: () => void;
  onLogoClick: () => void;
}

export const GlassHeader: React.FC<GlassHeaderProps> = ({
  onOpenAdmin,
  onOpenCart,
  onLogoClick,
}) => {
  const {
    selectedCity,
    setSelectedCity,
    notifications,
    markAllNotificationsRead,
    cartTotalQty,
    isAdmin,
    playTap,
  } = useServeon();

  const [cityOpen, setCityOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              playTap();
              onLogoClick();
            }}
            className="flex items-center gap-2.5 min-h-[44px] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600 rounded-lg px-1"
          >
            <BrandLogo size="sm" showText />
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playTap();
                setCityOpen(true);
              }}
              aria-label="Select delivery city"
              className="min-h-[40px] px-2.5 sm:px-3 rounded-lg flex items-center gap-1.5 text-xs sm:text-sm font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 transition-colors whitespace-nowrap shrink-0"
            >
              <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="max-w-[92px] sm:max-w-[140px] truncate">{selectedCity}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  onOpenAdmin();
                }}
                className="hidden sm:flex min-h-[40px] px-3 rounded-lg items-center gap-1.5 text-xs font-semibold bg-sky-600 hover:bg-sky-700 text-white whitespace-nowrap shrink-0 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenCart();
              }}
              aria-label="Open medicine cart"
              className="relative min-h-[40px] min-w-[40px] px-2.5 rounded-lg flex items-center justify-center gap-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors"
            >
              <ShoppingBag className="w-4.5 h-4.5 text-slate-700 dark:text-slate-200" />
              {cartTotalQty > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-sky-600 text-white text-[10px] font-bold flex items-center justify-center font-mono-num">
                  {cartTotalQty}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                playTap();
                setNotifOpen(true);
              }}
              aria-label="Open notifications"
              className="relative min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/80 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors"
            >
              <Bell className="w-4.5 h-4.5 text-slate-700 dark:text-slate-200" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-sky-600 text-white text-[10px] font-semibold flex items-center justify-center font-mono-num ring-2 ring-white dark:ring-slate-900">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* City Selector Sheet */}
      <AnimatePresence>
        {cityOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setCityOpen(false)}
          >
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-semibold text-lg">Choose Pharmacy Hub City</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Licensed partner pharmacies active across major Kerala hubs
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCityOpen(false)}
                  aria-label="Close location picker"
                  className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {CITIES.map((city) => {
                  const active = city === selectedCity;
                  return (
                    <button
                      key={city}
                      type="button"
                      onClick={() => {
                        playTap();
                        setSelectedCity(city);
                        setCityOpen(false);
                      }}
                      className={`min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-medium border transition-colors ${
                        active
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="truncate">{city}</span>
                      {active && <Check className="w-4 h-4 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Notification Panel */}
      <AnimatePresence>
        {notifOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-end sm:items-start sm:justify-end p-0 sm:p-6"
            onClick={() => setNotifOpen(false)}
          >
            <motion.div
              initial={{ y: 16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 16, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <BrandLogo size="xs" />
                  <h3 className="font-display font-semibold text-base">MEDICARE PLUS Updates</h3>
                </div>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        markAllNotificationsRead();
                      }}
                      className="text-xs font-medium text-sky-600 dark:text-sky-400 min-h-[36px] px-2 hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="Close notifications"
                    className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`py-3 transition-colors ${
                      n.unread ? 'bg-sky-50/50 dark:bg-sky-900/10 px-2 rounded-lg' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{n.title}</p>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                        {n.timeLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                      {n.body}
                    </p>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
