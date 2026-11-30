import React, { useState } from 'react';
import { Bell, Check, ChevronDown, MapPin, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { CITIES } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';

interface GlassHeaderProps {
  onOpenAdmin: () => void;
  onLogoClick: () => void;
}

export const GlassHeader: React.FC<GlassHeaderProps> = ({
  onOpenAdmin,
  onLogoClick,
}) => {
  const {
    selectedCity,
    setSelectedCity,
    notifications,
    markAllNotificationsRead,
    isAdmin,
    demoMode,
    setDemoMode,
    playTap,
  } = useServeon();

  const [cityOpen, setCityOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <>
      <header className="sticky top-0 z-30 px-3 sm:px-6 pt-2.5 pb-1.5">
        <div className="max-w-6xl mx-auto liquid-glass-strong liquid-specular-card rounded-2xl px-3.5 sm:px-5 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              playTap();
              onLogoClick();
            }}
            className="relative z-10 flex items-center gap-2.5 min-h-[44px] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-xl px-1 group"
          >
            <div className="w-8.5 h-8.5 rounded-xl bg-gradient-to-br from-sky-500 via-sky-600 to-blue-600 flex items-center justify-center shadow-md shadow-sky-500/30 ring-1 ring-white/40 transition-transform duration-200 group-hover:scale-105">
              <svg
                viewBox="0 0 24 24"
                className="w-4.5 h-4.5 text-white"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 10.5 12 3l9 7.5" />
                <path d="M5.5 9.5V20h13V9.5" />
                <path d="M9.5 14.5 11.5 16.5 15 12.5" />
              </svg>
            </div>
            <span className="font-display font-bold text-base sm:text-lg tracking-tight">
              SERVEON
            </span>
          </button>

          <div className="relative z-10 flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                playTap();
                setCityOpen(true);
              }}
              aria-label="Select service location"
              className="min-h-[42px] px-3 rounded-xl flex items-center gap-1.5 text-xs sm:text-sm font-medium bg-white/60 dark:bg-white/10 hover:bg-white/90 dark:hover:bg-white/15 border border-white/75 dark:border-white/15 shadow-sm transition-all whitespace-nowrap shrink-0"
            >
              <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="max-w-[96px] sm:max-w-[140px] truncate">{selectedCity}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
            </button>

            {demoMode && (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setDemoMode(false);
                }}
                title="Digi Fest Demo Mode active — click to exit"
                className="min-h-[38px] px-2.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold whitespace-nowrap shrink-0"
              >
                Demo Mode
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  onOpenAdmin();
                }}
                className="hidden sm:flex min-h-[42px] px-3 rounded-xl items-center gap-1.5 text-xs font-medium liquid-glass-button text-white whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                playTap();
                setNotifOpen(true);
              }}
              aria-label="Open notifications"
              className="relative min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center bg-white/60 dark:bg-white/10 hover:bg-white/90 dark:hover:bg-white/15 border border-white/75 dark:border-white/15 shadow-sm transition-all"
            >
              <Bell className="w-4.5 h-4.5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-sky-600 text-white text-[10px] font-semibold flex items-center justify-center font-mono-num ring-2 ring-white dark:ring-slate-900">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Location Selector Sheet */}
      <AnimatePresence>
        {cityOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setCityOpen(false)}
          >
            <motion.div
              initial={{ y: 40, opacity: 0, scale: 0.98 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: 40, opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-semibold text-lg">Choose Service City</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Verified technicians available across 6 metro regions
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCityOpen(false)}
                  aria-label="Close location picker"
                  className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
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
                      className={`min-h-[48px] px-4 rounded-2xl flex items-center justify-between text-sm font-medium border transition-all ${
                        active
                          ? 'bg-sky-600 text-white border-sky-500 shadow-md shadow-sky-600/25'
                          : 'bg-white/50 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white/80 dark:hover:bg-white/10'
                      }`}
                    >
                      <span>{city}</span>
                      {active && <Check className="w-4 h-4" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Glass Notification Panel */}
      <AnimatePresence>
        {notifOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-end sm:items-start sm:justify-end p-0 sm:p-6"
            onClick={() => setNotifOpen(false)}
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4 max-h-[82vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-lg">Notifications</h3>
                <div className="flex items-center gap-2">
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        markAllNotificationsRead();
                      }}
                      className="text-xs font-medium text-sky-600 dark:text-sky-400 min-h-[44px] px-2"
                    >
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="Close notifications"
                    className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-2xl p-4 border transition-colors ${
                      n.unread
                        ? 'bg-sky-500/10 border-sky-500/25'
                        : 'bg-white/40 dark:bg-white/5 border-black/5 dark:border-white/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold">{n.title}</p>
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
