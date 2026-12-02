import React, { useMemo, useState } from 'react';
import { LogIn, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { AccountView } from './components/AccountView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { BrandLogo } from './components/BrandLogo';
import { DoctorFinderView } from './components/DoctorFinderView';
import { EmergencyHelpView } from './components/EmergencyHelpView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingNavBar } from './components/FloatingNavBar';
import { GlassHeader } from './components/GlassHeader';
import { HealthPackagesView } from './components/HealthPackagesView';
import { HomeView } from './components/HomeView';
import { LabsAndScansView } from './components/LabsAndScansView';
import { OrdersTrackerView } from './components/OrdersTrackerView';
import { PharmacyView } from './components/PharmacyView';
import { SettingsView } from './components/SettingsView';
import {
  VoiceAssistantModal,
  type VoiceAssistantNavigationPayload,
} from './components/VoiceAssistantModal';
import { ServeonProvider, useServeon } from './context/ServeonContext';
import type {
  HospitalOwnershipType,
  MedicalSpeciality,
  MedicineCategory,
  TabId,
} from './types';

function MedicarePlusShell() {
  const {
    authReady,
    medicineOrders,
    doctorAppointments,
    cartTotalQty,
    toastMessage,
    signInOpen,
    setSignInOpen,
    signInWithGoogle,
  } = useServeon();

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [subPage, setSubPage] = useState<
    'none' | 'settings' | 'admin' | 'doctors' | 'labs' | 'packages'
  >('none');
  const [doctorInitialTab, setDoctorInitialTab] = useState<'finder' | 'hospitals' | 'appointments'>('finder');
  const [hospitalInitialOwnership, setHospitalInitialOwnership] = useState<
    HospitalOwnershipType | 'All'
  >('All');
  const [doctorInitialSpeciality, setDoctorInitialSpeciality] = useState<
    MedicalSpeciality | 'All'
  >('All');
  const [hospitalInitialDistrict, setHospitalInitialDistrict] = useState<string>('All Kerala');
  const [hospitalInitialSearch, setHospitalInitialSearch] = useState('');
  const [doctorInitialSearch, setDoctorInitialSearch] = useState('');
  const [initialHospitalId, setInitialHospitalId] = useState('');
  const [labsInitialQuery, setLabsInitialQuery] = useState('');
  const [labsInitialDistrict, setLabsInitialDistrict] = useState('All Districts');
  const [pharmacyQuery, setPharmacyQuery] = useState('');
  const [pharmacyCategory, setPharmacyCategory] = useState<MedicineCategory | 'All'>('All');
  const [openCartInPharmacy, setOpenCartInPharmacy] = useState(false);
  const [openRxInPharmacy, setOpenRxInPharmacy] = useState(false);
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [autoPayOrderId, setAutoPayOrderId] = useState<string | null>(null);

  const activeOrdersCount = useMemo(() => {
    const activeMedOrders = medicineOrders.filter(
      (o) => !['delivered', 'cancelled', 'rejected'].includes(o.status)
    ).length;
    const activeDocApts = doctorAppointments.filter((a) => a.status === 'confirmed').length;
    return activeMedOrders + activeDocApts;
  }, [medicineOrders, doctorAppointments]);

  const handleSelectTab = (tab: TabId) => {
    setSubPage('none');
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPharmacy = (opts?: {
    search?: string;
    category?: MedicineCategory | 'All';
    openCart?: boolean;
    openRxUpload?: boolean;
  }) => {
    setSubPage('none');
    if (opts?.search !== undefined) setPharmacyQuery(opts.search);
    if (opts?.category !== undefined) setPharmacyCategory(opts.category);
    if (opts?.openCart !== undefined) setOpenCartInPharmacy(opts.openCart);
    if (opts?.openRxUpload !== undefined) {
      setOpenRxInPharmacy(opts.openRxUpload);
    } else {
      setOpenRxInPharmacy(false);
    }
    setActiveTab('pharmacy');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenDoctorFinder = (opts?: { speciality?: MedicalSpeciality | 'All'; search?: string }) => {
    setDoctorInitialTab('finder');
    setHospitalInitialOwnership('All');
    setDoctorInitialSpeciality(opts?.speciality || 'All');
    setDoctorInitialSearch(opts?.search || '');
    setHospitalInitialDistrict('All Kerala');
    setHospitalInitialSearch('');
    setInitialHospitalId('');
    setSubPage('doctors');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenHospitals = (opts?: {
    ownership?: HospitalOwnershipType | 'All';
    district?: string;
    search?: string;
    hospitalId?: string;
  }) => {
    setDoctorInitialTab('hospitals');
    setHospitalInitialOwnership(opts?.ownership || 'All');
    setDoctorInitialSpeciality('All');
    setDoctorInitialSearch('');
    setHospitalInitialDistrict(opts?.district || 'All Kerala');
    setHospitalInitialSearch(opts?.search || '');
    setInitialHospitalId(opts?.hospitalId || '');
    setSubPage('doctors');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAppointments = () => {
    setDoctorInitialTab('appointments');
    setHospitalInitialOwnership('All');
    setDoctorInitialSpeciality('All');
    setDoctorInitialSearch('');
    setHospitalInitialSearch('');
    setInitialHospitalId('');
    setSubPage('doctors');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenLabs = (opts?: { searchQuery?: string; district?: string }) => {
    setLabsInitialQuery(opts?.searchQuery || '');
    setLabsInitialDistrict(opts?.district || 'All Districts');
    setSubPage('labs');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenPackages = () => {
    setSubPage('packages');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleVoiceNavigate = (payload: VoiceAssistantNavigationPayload) => {
    switch (payload.target) {
      case 'home':
        handleSelectTab('home');
        break;
      case 'pharmacy':
        handleOpenPharmacy({
          search: payload.searchQuery ?? '',
          category: payload.category ?? 'All',
          openCart: Boolean(payload.openCart),
        });
        break;
      case 'hospitals':
        handleOpenHospitals({
          ownership: 'All',
          district: payload.district || 'All Kerala',
        });
        break;
      case 'doctors':
        handleOpenDoctorFinder({
          speciality: payload.speciality || 'All',
        });
        break;
      case 'emergency':
        handleSelectTab('emergency');
        break;
      case 'labs':
        handleOpenLabs({
          searchQuery: payload.searchQuery || '',
          district: payload.district || 'All Districts',
        });
        break;
      case 'packages':
        handleOpenPackages();
        break;
      case 'orders':
        handleSelectTab('orders');
        break;
      default:
        break;
    }
  };

  const handleOpenMembership = () => {
    setSubPage('none');
    setActiveTab('account');
    window.setTimeout(() => {
      const el = document.getElementById('medicare-plus-section');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 120);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4 text-center max-w-xs">
          <BrandLogo size="lg" />
          <div className="space-y-1">
            <h1 className="font-display font-bold text-xl tracking-tight text-slate-900 dark:text-white">
              MEDICARE PLUS
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hospitals, Doctors, Pharmacy &amp; Emergency Care
            </p>
          </div>
          <div className="w-36 h-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full w-1/2 bg-sky-600 rounded-full animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative overflow-x-hidden pb-24">
      <GlassHeader
        onOpenAdmin={() => {
          setSubPage('admin');
          setActiveTab('account');
        }}
        onOpenCart={() => handleOpenPharmacy({ openCart: true })}
        onLogoClick={() => handleSelectTab('home')}
      />

      <main className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-4">
        {subPage === 'settings' ? (
          <SettingsView onBack={() => setSubPage('none')} />
        ) : subPage === 'admin' ? (
          <AdminDashboardView onBack={() => setSubPage('none')} />
        ) : subPage === 'doctors' ? (
          <DoctorFinderView
            initialSubTab={doctorInitialTab}
            initialOwnershipFilter={hospitalInitialOwnership}
            initialSpecialityFilter={doctorInitialSpeciality}
            initialHospitalDistrict={hospitalInitialDistrict}
            initialHospitalSearch={hospitalInitialSearch}
            initialDoctorSearch={doctorInitialSearch}
            initialHospitalId={initialHospitalId}
            onBack={() => setSubPage('none')}
          />
        ) : subPage === 'labs' ? (
          <LabsAndScansView
            initialSearchQuery={labsInitialQuery}
            initialDistrict={labsInitialDistrict}
            onBack={() => setSubPage('none')}
            onOpenHealthPackages={handleOpenPackages}
          />
        ) : subPage === 'packages' ? (
          <HealthPackagesView
            onBack={() => setSubPage('none')}
            onOpenDoctors={handleOpenDoctorFinder}
            onOpenLabs={handleOpenLabs}
            onOpenMembership={handleOpenMembership}
          />
        ) : activeTab === 'home' ? (
          <HomeView
            onOpenPharmacy={handleOpenPharmacy}
            onOpenHospitals={handleOpenHospitals}
            onOpenDoctorFinder={handleOpenDoctorFinder}
            onOpenAppointments={handleOpenAppointments}
            onOpenEmergency={() => handleSelectTab('emergency')}
            onOpenLabs={handleOpenLabs}
            onOpenPackages={handleOpenPackages}
            onOpenOrders={() => handleSelectTab('orders')}
            onOpenMembership={handleOpenMembership}
          />
        ) : activeTab === 'pharmacy' ? (
          <PharmacyView
            initialSearchQuery={pharmacyQuery}
            initialCategory={pharmacyCategory}
            openCartInitially={openCartInPharmacy}
            openRxUploadInitially={openRxInPharmacy}
            onCartDrawerClose={() => {
              setOpenCartInPharmacy(false);
              setOpenRxInPharmacy(false);
            }}
            onOrderPlaced={(order) => {
              setFocusedOrderId(order.id);
              setAutoPayOrderId(null);
              setActiveTab('orders');
            }}
          />
        ) : activeTab === 'emergency' ? (
          <EmergencyHelpView
            onOpenFullHospitalDirectory={() => handleOpenHospitals({ ownership: 'All' })}
          />
        ) : activeTab === 'orders' ? (
          <OrdersTrackerView
            initialOrderId={focusedOrderId}
            autoOpenPayOrderId={autoPayOrderId}
            onClearAutoPay={() => setAutoPayOrderId(null)}
            onBrowsePharmacy={() => handleOpenPharmacy()}
            onOpenDoctorFinder={handleOpenDoctorFinder}
          />
        ) : (
          <AccountView
            onOpenSettings={() => setSubPage('settings')}
            onOpenAdmin={() => setSubPage('admin')}
            onOpenOrders={() => handleSelectTab('orders')}
            onOpenPharmacy={() => handleOpenPharmacy()}
            onOpenDoctors={handleOpenDoctorFinder}
          />
        )}
      </main>

      <FloatingNavBar
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        activeOrdersCount={activeOrdersCount}
        cartCount={cartTotalQty}
      />

      <VoiceAssistantModal onNavigate={handleVoiceNavigate} />

      {/* Google Sign-In Modal */}
      <AnimatePresence>
        {signInOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSignInOpen(false)}
          >
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-t-2xl sm:rounded-2xl max-w-md w-full p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <BrandLogo size="md" />
                  <div>
                    <h3 className="font-display font-bold text-lg">Sign in to MEDICARE PLUS</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Sync medicine orders, prescriptions &amp; doctor visits
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSignInOpen(false)}
                  aria-label="Close sign in"
                  className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Sign in with Google to order OTC and prescription medicines from verified pharmacies, save delivery addresses, and track pharmacist reviews.
              </p>

              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="w-full min-h-[48px] rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                Continue with Google
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast Banner */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.15 }}
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 px-4 max-w-sm w-full pointer-events-none"
          >
            <div className="liquid-glass-strong rounded-xl px-4 py-2.5 text-center text-xs sm:text-sm font-medium shadow-md">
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
        <MedicarePlusShell />
      </ServeonProvider>
    </ErrorBoundary>
  );
}
