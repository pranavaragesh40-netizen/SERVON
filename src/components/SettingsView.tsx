import React, { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  Globe,
  Info,
  KeyRound,
  Lock,
  Palette,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useServeon } from '../context/ServeonContext';
import type { LanguageCode, ThemeMode } from '../types';
import { BrandLogo } from './BrandLogo';

interface SettingsViewProps {
  onBack: () => void;
}

const LANGUAGES: { code: LanguageCode; subtitle: string }[] = [
  { code: 'English', subtitle: 'Default international English' },
  { code: 'മലയാളം', subtitle: 'Malayalam interface greeting & nav' },
  { code: 'हिन्दी', subtitle: 'Hindi interface greeting & nav' },
  { code: 'ಕನ್ನಡ', subtitle: 'Kannada interface greeting & nav' },
  { code: 'தமிழ்', subtitle: 'Tamil interface greeting & nav' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({ onBack }) => {
  const {
    user,
    profile,
    setTheme,
    updatePreferences,
    appointmentRemindersEnabled,
    setAppointmentRemindersEnabled,
    notificationPermission,
    requestBrowserNotificationPermission,
    clearLocalCache,
    showToast,
    playTap,
  } = useServeon();

  const [modal, setModal] = useState<'privacy' | 'password' | 'appinfo' | null>(null);

  const themes: {
    id: ThemeMode;
    name: string;
    desc: string;
    previewBg: string;
    previewCard: string;
    previewDot: string;
  }[] = [
    {
      id: 'light',
      name: 'Light Glass',
      desc: 'Bright white canvas with crisp frosted glass',
      previewBg: 'bg-gradient-to-br from-slate-100 via-white to-sky-100',
      previewCard: 'bg-white/80 border-white shadow-sm text-slate-900',
      previewDot: 'bg-sky-600',
    },
    {
      id: 'dark',
      name: 'Dark Glass',
      desc: 'Deep obsidian canvas with smoked glass panels',
      previewBg: 'bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950',
      previewCard: 'bg-slate-800/75 border-white/15 text-white',
      previewDot: 'bg-sky-400',
    },
    {
      id: 'aurora',
      name: 'Aurora Glass',
      desc: 'Atmospheric blue, violet & cyan luminous glass',
      previewBg: 'bg-gradient-to-br from-indigo-950 via-cyan-900/70 to-violet-950',
      previewCard: 'bg-white/15 border-cyan-200/30 text-white backdrop-blur-md',
      previewDot: 'bg-cyan-300',
    },
  ];

  const ToggleRow: React.FC<{
    label: string;
    desc: string;
    checked: boolean;
    onChange: (next: boolean) => void;
  }> = ({ label, desc, checked, onChange }) => (
    <div className="py-3.5 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">{desc}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-12 h-7 rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
          checked ? 'bg-sky-600' : 'bg-slate-300 dark:bg-white/15'
        }`}
      >
        <span
          className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, x: 14 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6 pb-8 max-w-3xl mx-auto"
    >
      <div className="flex items-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => {
            playTap();
            onBack();
          }}
          className="min-h-[44px] px-3.5 rounded-2xl liquid-glass flex items-center gap-2 text-sm font-medium"
        >
          <ArrowLeft className="w-4 h-4" />
          Account
        </button>
        <div>
          <h1 className="font-display font-bold text-xl sm:text-2xl">Settings</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Themes, notifications, language &amp; app preferences
          </p>
        </div>
      </div>

      <section className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Palette className="w-5 h-5 text-sky-600 dark:text-sky-400" />
          <div>
            <h2 className="font-display font-bold text-lg">Appearance &amp; Themes</h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Select a Liquid Glass finish. Changes apply live and persist automatically.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {themes.map((t) => {
            const active = profile.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => void setTheme(t.id)}
                className={`rounded-3xl p-3 text-left border transition-all flex flex-col gap-3 ${
                  active
                    ? 'ring-2 ring-sky-500 border-sky-500 bg-sky-500/10'
                    : 'bg-white/45 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white/75 dark:hover:bg-white/10'
                }`}
              >
                <div
                  className={`w-full h-24 rounded-2xl p-2.5 flex flex-col justify-between border border-black/10 dark:border-white/15 ${t.previewBg}`}
                >
                  <div className="flex items-center justify-between">
                    <span className={`w-2.5 h-2.5 rounded-full ${t.previewDot}`} />
                    <span className="text-[10px] font-medium opacity-75">Preview</span>
                  </div>
                  <div
                    className={`rounded-xl px-2.5 py-2 border text-[10px] font-medium flex items-center justify-between ${t.previewCard}`}
                  >
                    <span>MEDICARE PLUS Pharmacy</span>
                    <span>₹34</span>
                  </div>
                </div>

                <div className="flex items-start justify-between gap-2 px-1">
                  <div>
                    <p className="font-display font-semibold text-sm">{t.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                      {t.desc}
                    </p>
                  </div>
                  {active && (
                    <span className="w-6 h-6 rounded-full bg-sky-600 text-white flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="liquid-glass rounded-3xl p-5 sm:p-6 divide-y divide-black/5 dark:divide-white/10">
        <div className="pb-3 flex items-center gap-2.5">
          <Bell className="w-5 h-5 text-sky-600 dark:text-sky-400" />
          <h2 className="font-display font-bold text-lg">Notifications &amp; Audio</h2>
        </div>

        <ToggleRow
          label="Notifications"
          desc="Enable in-app pharmacy & order alerts"
          checked={profile.notificationsEnabled}
          onChange={(v) => void updatePreferences({ notificationsEnabled: v })}
        />
        <ToggleRow
          label="Order & Rx status updates"
          desc="Pharmacist review, packing & delivery arrival alerts"
          checked={profile.bookingUpdatesEnabled}
          onChange={(v) => void updatePreferences({ bookingUpdatesEnabled: v })}
        />
        <ToggleRow
          label="Health & PLUS offers"
          desc="Medicine discount codes & preventive checkup alerts"
          checked={profile.promoNotificationsEnabled}
          onChange={(v) => void updatePreferences({ promoNotificationsEnabled: v })}
        />
        <ToggleRow
          label="Sound effects"
          desc="Subtle Liquid Glass audio chime on tap & confirmation"
          checked={profile.soundEffectsEnabled}
          onChange={(v) => void updatePreferences({ soundEffectsEnabled: v })}
        />
        <ToggleRow
          label="Appointment Reminders"
          desc="Notify in-app & via browser notifications for visits scheduled today or tomorrow"
          checked={appointmentRemindersEnabled}
          onChange={(v) => setAppointmentRemindersEnabled(v)}
        />
        <div className="pt-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium">Browser Notification Permission</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {notificationPermission === 'granted'
                ? 'Browser notifications allowed for this tab (background web-push server is not active).'
                : notificationPermission === 'denied'
                  ? 'Blocked in browser settings — in-app notification centre alerts remain active.'
                  : notificationPermission === 'unsupported'
                    ? 'Browser Notifications API unsupported here — in-app notification centre alerts remain active.'
                    : 'Allow browser alerts when requesting appointment reminders.'}
            </p>
          </div>
          {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={() => void requestBrowserNotificationPermission()}
              className="px-4 min-h-[40px] rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shrink-0"
            >
              Enable Browser Alerts
            </button>
          )}
        </div>
      </section>

      <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-3.5">
        <div className="flex items-center gap-2.5">
          <Globe className="w-5 h-5 text-sky-600 dark:text-sky-400" />
          <div>
            <h2 className="font-display font-bold text-lg">Language Selection</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Updates greeting &amp; primary navigation labels across MEDICARE PLUS
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {LANGUAGES.map((lang) => {
            const active = profile.language === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  playTap();
                  void updatePreferences({ language: lang.code });
                  showToast(`Language set to ${lang.code}`);
                }}
                className={`min-h-[52px] px-4 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all ${
                  active
                    ? 'bg-sky-600/12 border-sky-500'
                    : 'bg-white/45 dark:bg-white/5 border-black/5 dark:border-white/10'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold">{lang.code}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {lang.subtitle}
                  </p>
                </div>
                {active && <Check className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
              </button>
            );
          })}
        </div>
      </section>

      <section className="liquid-glass rounded-3xl p-3 sm:p-4 divide-y divide-black/5 dark:divide-white/10">
        <button
          type="button"
          onClick={() => {
            playTap();
            setModal('privacy');
          }}
          className="w-full min-h-[52px] px-3 flex items-center justify-between text-left hover:bg-white/40 dark:hover:bg-white/5 rounded-2xl"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Lock className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400" />
            Privacy settings
          </span>
          <span className="text-xs text-slate-500">Manage</span>
        </button>

        <button
          type="button"
          onClick={() => {
            playTap();
            setModal('password');
          }}
          className="w-full min-h-[52px] px-3 flex items-center justify-between text-left hover:bg-white/40 dark:hover:bg-white/5 rounded-2xl"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <KeyRound className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400" />
            Account security
          </span>
          <span className="text-xs text-slate-500">Google OAuth</span>
        </button>

        <button
          type="button"
          onClick={() => {
            playTap();
            setModal('appinfo');
          }}
          className="w-full min-h-[52px] px-3 flex items-center justify-between text-left hover:bg-white/40 dark:hover:bg-white/5 rounded-2xl"
        >
          <span className="flex items-center gap-3 text-sm font-medium">
            <Info className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400" />
            App &amp; version information
          </span>
          <span className="font-mono-num text-xs text-slate-500">v3.0.0</span>
        </button>
      </section>

      <AnimatePresence>
        {modal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setModal(null)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-3xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg">
                  {modal === 'privacy'
                    ? 'Privacy Settings'
                    : modal === 'password'
                      ? 'Password & Security'
                      : 'App Information'}
                </h3>
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {modal === 'privacy' && (
                <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
                  <p>
                    Your delivery addresses, prescription uploads, and orders are protected under private owner-only rules and used solely for pharmacy verification and delivery.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      clearLocalCache();
                      setModal(null);
                    }}
                    className="w-full min-h-[44px] rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-400 font-semibold text-sm"
                  >
                    Reset Local Cache &amp; Cart
                  </button>
                </div>
              )}

              {modal === 'password' && (
                <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
                  <p>
                    {user
                      ? `Your account (${user.email}) uses passwordless Google Authentication with verified session protection.`
                      : 'Sign in with your Google Account to protect your pharmacy orders and appointments.'}
                  </p>
                </div>
              )}

              {modal === 'appinfo' && (
                <div className="space-y-3 text-sm">
                  <div className="flex items-center gap-2.5 text-slate-900 dark:text-white font-semibold">
                    <BrandLogo size="sm" />
                    <div>
                      <p className="font-display font-bold">MEDICARE PLUS</p>
                      <p className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        Hospitals, Pharmacy &amp; Emergency Care
                      </p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3.5 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Version</span>
                      <span className="font-mono-num font-semibold">3.0.0</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Theme</span>
                      <span className="capitalize">{profile.theme}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Active Audio</span>
                      <span className="inline-flex items-center gap-1">
                        <Volume2 className="w-3.5 h-3.5" />
                        {profile.soundEffectsEnabled ? 'Enabled' : 'Muted'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
