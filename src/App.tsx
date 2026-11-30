import React, { useEffect, useMemo, useState } from 'react';
import { LogIn, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AccountView } from './components/AccountView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { BookingFlowSheet } from './components/BookingFlowSheet';
import { BookingsTrackerView } from './components/BookingsTrackerView';
import { DoctorFinderView } from './components/DoctorFinderView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingNavBar } from './components/FloatingNavBar';
import { GlassHeader } from './components/GlassHeader';
import { HomeCareView } from './components/HomeCareView';
import { HomeView } from './components/HomeView';
import { ServicesView } from './components/ServicesView';
import { SettingsView } from './components/SettingsView';
import { ServeonProvider, useServeon } from './context/ServeonContext';
import type { ServiceItem, TabId } from './types';
import { daysUntilIso } from './utils/feedback';

function ServeonShell() {
  const {
    profile,
    services,
    bookings,
    appliances,
    toastMessage,
    signInOpen,
    setSignInOpen,
    signInWithGoogle,
  } = useServeon();

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [selectedService, setSelectedService] = useState<{
    service: ServiceItem;
    subName?: string;
    applianceId?: string;
  } | null>(null);
  const [focusedBookingId, setFocusedBookingId] = useState<string | null>(null);
  const [subPage, setSubPage] = useState<'none' | 'settings' | 'admin' | 'doctors'>('none');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const activeBookingsCount = useMemo(
    () => bookings.filter((b) => !['completed', 'cancelled'].includes(b.status)).length,
    [bookings]
  );

  const homeCareAlertCount = useMemo(() => {
    return appliances.filter((app) => {
      if (!app.remindersEnabled || !app.nextServiceDate) return false;
      const days = daysUntilIso(app.nextServiceDate);
      return days !== null && days <= 14;
    }).length;
  }, [appliances]);

  const openServiceBooking = (
    service: ServiceItem,
    subName?: string,
    applianceId?: string
  ) => {
    setSubPage('none');
    setSelectedService({ service, subName, applianceId });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: TabId) => {
    setSelectedService(null);
    setSubPage('none');
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenMembership = () => {
    setSelectedService(null);
    setSubPage('none');
    setActiveTab('account');
    window.setTimeout(() => {
      const el = document.getElementById('serveon-plus-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 120);
  };

  return (
    <div className="min-h-screen relative overflow-x-hidden pb-28">
      {/* Ambient Liquid Glass & Aurora Canvas Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div
          className="aurora-blob absolute -top-36 -left-24 w-[460px] h-[460px] rounded-full blur-[115px]"
          style={{ background: 'var(--canvas-radial-1)' }}
        />
        <div
          className="aurora-blob absolute top-1/4 -right-28 w-[500px] h-[500px] rounded-full blur-[125px]"
          style={{ background: 'var(--canvas-radial-2)', animationDelay: '-5s' }}
        />
        <div
          className="aurora-blob absolute -bottom-24 left-1/3 w-[440px] h-[380px] rounded-full blur-[120px]"
          style={{ background: 'var(--canvas-radial-3)', animationDelay: '-9s' }}
        />
        {profile.theme === 'aurora' && (
          <div
            className="aurora-blob absolute top-1/2 left-1/4 w-[520px] h-[420px] rounded-full blur-[135px]"
            style={{ background: 'rgba(16, 185, 129, 0.14)', animationDelay: '-11s' }}
          />
        )}
      </div>

      {/* Google Maps Quota Exceeded Banner */}
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-center gap-3">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
          <button
            type="button"
            onClick={() => setMapsQuotaExceeded(false)}
            aria-label="Dismiss map quota alert"
            className="p-1 rounded-lg hover:bg-amber-200/50 text-amber-900 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <GlassHeader
        onOpenAdmin={() => {
          setSelectedService(null);
          setSubPage('admin');
          setActiveTab('account');
        }}
        onLogoClick={() => handleSelectTab('home')}
      />

      <main className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-3">
        {selectedService ? (
          <BookingFlowSheet
            service={selectedService.service}
            initialSubServiceName={selectedService.subName}
            initialApplianceId={selectedService.applianceId}
            onBack={() => setSelectedService(null)}
            onOpenMembership={handleOpenMembership}
            onBooked={(booking) => {
              setSelectedService(null);
              setFocusedBookingId(booking.id);
              setActiveTab('bookings');
            }}
          />
        ) : subPage === 'settings' ? (
          <SettingsView onBack={() => setSubPage('none')} />
        ) : subPage === 'admin' ? (
          <AdminDashboardView onBack={() => setSubPage('none')} />
        ) : subPage === 'doctors' ? (
          <DoctorFinderView onBack={() => setSubPage('none')} />
        ) : activeTab === 'home' ? (
          <HomeView
            onSelectService={openServiceBooking}
            onExploreServices={() => handleSelectTab('services')}
            onOpenBookings={() => handleSelectTab('bookings')}
            onOpenMembership={handleOpenMembership}
            onOpenHomeCare={() => handleSelectTab('homecare')}
            onOpenDoctorFinder={() => {
              setSelectedService(null);
              setSubPage('doctors');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : activeTab === 'services' ? (
          <ServicesView onSelectService={openServiceBooking} />
        ) : activeTab === 'bookings' ? (
          <BookingsTrackerView
            initialBookingId={focusedBookingId}
            onBookNew={() => handleSelectTab('services')}
            onOpenDoctorFinder={() => {
              setSelectedService(null);
              setSubPage('doctors');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBookAgain={(serviceId, subName) => {
              const matched = services.find((s) => s.id === serviceId);
              if (matched) {
                openServiceBooking(matched, subName);
              } else {
                handleSelectTab('services');
              }
            }}
          />
        ) : activeTab === 'homecare' ? (
          <HomeCareView
            onBookMaintenance={(srv, subName, applianceId) =>
              openServiceBooking(srv, subName, applianceId)
            }
            onOpenBookingDetails={(booking) => {
              setFocusedBookingId(booking.id);
              setActiveTab('bookings');
            }}
          />
        ) : (
          <AccountView
            onOpenSettings={() => setSubPage('settings')}
            onOpenAdmin={() => setSubPage('admin')}
            onOpenBookings={() => handleSelectTab('bookings')}
            onOpenHomeCare={() => handleSelectTab('homecare')}
            onOpenDoctors={() => {
              setSelectedService(null);
              setSubPage('doctors');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenServices={() => handleSelectTab('services')}
            onSelectService={(srv) => openServiceBooking(srv)}
          />
        )}
      </main>

      <FloatingNavBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        activeBookingsCount={activeBookingsCount}
        homeCareAlertCount={homeCareAlertCount}
      />

      {/* Google Sign-In Glass Modal */}
      <AnimatePresence>
        {signInOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSignInOpen(false)}
          >
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-md w-full p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-lg">Sign in to SERVEON</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Sync bookings, Home Care, PLUS &amp; live tracking
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSignInOpen(false)}
                  aria-label="Close sign in"
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Sign in with Google to save verified bookings, appliance care schedules, and real-time technician tracking in Firestore.
              </p>

              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="w-full min-h-[50px] rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-600/25 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                Continue with Google
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Glass Toast Banner */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-22 left-1/2 -translate-x-1/2 z-50 px-4 max-w-sm w-full pointer-events-none"
          >
            <div className="liquid-glass-strong rounded-2xl px-4 py-3 text-center text-xs sm:text-sm font-medium shadow-xl">
              {toastMessage}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ServeonProvider>
        <ServeonShell />
      </ServeonProvider>
    </ErrorBoundary>
  );
}
