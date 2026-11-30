import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeIndianRupee,
  BellRing,
  Briefcase,
  Check,
  CreditCard,
  Crown,
  HeartPulse,
  MapPin,
  Navigation,
  Phone,
  Plus,
  RefreshCcw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  APPLIANCE_CATEGORY_META,
  DEFAULT_HEALTH_CHECKUP_PACKAGES,
  PAYMENT_METHOD_META,
} from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import type {
  AppConfigData,
  AreaRequestStatus,
  BookingStatus,
  CategoryGroup,
  HealthCheckupPackageConfig,
  MembershipPlanConfig,
  PaymentMethodId,
  PaymentTransaction,
  PaymentTxStatus,
  ServiceArea,
  ServiceItem,
  TechnicianAvailabilityStatus,
  TechnicianProfile,
} from '../types';
import { daysUntilIso, formatINR } from '../utils/feedback';
import {
  INDIA_STATES_AND_UTS,
  getDistrictsForStateName,
  validateIndianPincode,
} from '../utils/indiaLocations';
import { LiveTrackingMap } from './LiveTrackingMap';
import { SearchableGlassSelect } from './SearchableGlassSelect';

interface AdminDashboardViewProps {
  onBack: () => void;
}

type AdminTab =
  | 'overview'
  | 'bookings'
  | 'areas'
  | 'technicians'
  | 'homecare'
  | 'plus_payments'
  | 'pricing'
  | 'customers';

const STATUS_OPTIONS: BookingStatus[] = [
  'received',
  'assigned',
  'on_the_way',
  'arrived',
  'started',
  'completed',
  'cancelled',
];

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ onBack }) => {
  const {
    isAdmin,
    user,
    services,
    bookings,
    technicians,
    allCustomers,
    serviceAreas,
    areaRequests,
    appliances,
    paymentTransactions,
    allMemberships,
    appConfig,
    signInWithGoogle,
    adminUpdateBooking,
    adminSaveTechnician,
    adminToggleTechnicianVerified,
    adminDeleteTechnician,
    adminSaveService,
    adminDeleteService,
    adminSeedCatalog,
    adminSaveServiceArea,
    adminDeleteServiceArea,
    adminSeedStarterServiceAreas,
    adminUpdateAreaRequestStatus,
    adminDeleteAreaRequest,
    adminProcessRefund,
    adminSaveAppConfig,
    showToast,
    playTap,
  } = useServeon();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [editingService, setEditingService] = useState<ServiceItem | null>(null);
  const [newServiceOpen, setNewServiceOpen] = useState(false);

  // New Service form state
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState<CategoryGroup>('appliance');
  const [newTagline, setNewTagline] = useState('');
  const [newPrice, setNewPrice] = useState('399');
  const [newSubName, setNewSubName] = useState('');

  // Inline booking technician / extra charge / warranty / parts editor state
  const [techDrafts, setTechDrafts] = useState<
    Record<
      string,
      {
        name: string;
        phone: string;
        photoUrl: string;
        extra: string;
        parts: string;
        warranty: string;
        invoice: string;
      }
    >
  >({});
  const [expandedGpsBookingId, setExpandedGpsBookingId] = useState<string | null>(null);

  // Location filters for Admin Bookings tab
  const [filterState, setFilterState] = useState('');
  const [filterDistrict, setFilterDistrict] = useState('');
  const [locationQuery, setLocationQuery] = useState('');

  // Service Areas CRUD state
  const [areaPincode, setAreaPincode] = useState('');
  const [areaState, setAreaState] = useState('Karnataka');
  const [areaDistrict, setAreaDistrict] = useState('Bangalore Urban');
  const [areaCity, setAreaCity] = useState('Bengaluru');
  const [areaLocality, setAreaLocality] = useState('');
  const [areaTechStatus, setAreaTechStatus] =
    useState<TechnicianAvailabilityStatus>('available');
  const [areaTechCount, setAreaTechCount] = useState('8');
  const [areaActive, setAreaActive] = useState(true);
  const [areaSupportedIds, setAreaSupportedIds] = useState<string[]>(() =>
    services.map((s) => s.id)
  );
  const [savingArea, setSavingArea] = useState(false);

  // Service Provider / Technician CRUD state
  const [techId, setTechId] = useState<string>('');
  const [techName, setTechName] = useState('');
  const [techEmail, setTechEmail] = useState('');
  const [techPhone, setTechPhone] = useState('');
  const [techPhotoUrl, setTechPhotoUrl] = useState('');
  const [techSpec, setTechSpec] = useState('AC, Refrigerator & Appliance Care');
  const [techQual, setTechQual] = useState('ITI Certified Technician');
  const [techExp, setTechExp] = useState('5');
  const [techState, setTechState] = useState('Kerala');
  const [techDistrict, setTechDistrict] = useState('Ernakulam');
  const [techCity, setTechCity] = useState('Kochi');
  const [techPincode, setTechPincode] = useState('');
  const [techAddress, setTechAddress] = useState('');
  const [techCharge, setTechCharge] = useState('349');
  const [techHours, setTechHours] = useState('08:30 AM – 08:00 PM');
  const [techAllowsPlus, setTechAllowsPlus] = useState(true);
  const [techVerified, setTechVerified] = useState(true);
  const [techAvailability, setTechAvailability] =
    useState<'available' | 'on_job' | 'offline'>('available');
  const [techServiceIds, setTechServiceIds] = useState<string[]>([
    'air-conditioner',
    'refrigerator',
    'washing-machine',
  ]);
  const [savingTech, setSavingTech] = useState(false);
  const [techFilterState, setTechFilterState] = useState('');
  const [techFilterVerified, setTechFilterVerified] = useState<
    'all' | 'pending' | 'verified'
  >('all');

  // Payment Transactions filter state
  const [txStatusFilter, setTxStatusFilter] = useState<'all' | PaymentTxStatus>('all');
  const [txPurposeFilter, setTxPurposeFilter] = useState<
    'all' | 'booking' | 'doctor_appointment' | 'membership'
  >('all');

  // AppConfig editable draft (PLUS plans, Health Packages, Payment methods, Reminder intervals)
  const [configDraft, setConfigDraft] = useState<Omit<AppConfigData, 'updatedAt'>>(() => ({
    id: appConfig.id || 'global',
    membershipPlans: appConfig.membershipPlans,
    enabledPaymentMethods: appConfig.enabledPaymentMethods,
    cashAfterServiceEnabled: appConfig.cashAfterServiceEnabled,
    reminderIntervalsDays: { ...appConfig.reminderIntervalsDays },
    pricingRules: appConfig.pricingRules,
    healthCheckupPackages:
      appConfig.healthCheckupPackages && appConfig.healthCheckupPackages.length > 0
        ? appConfig.healthCheckupPackages
        : DEFAULT_HEALTH_CHECKUP_PACKAGES,
  }));
  const [savingConfig, setSavingConfig] = useState(false);

  // Refund modal state
  const [refundTarget, setRefundTarget] = useState<PaymentTransaction | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [processingRefund, setProcessingRefund] = useState(false);

  useEffect(() => {
    setConfigDraft({
      id: appConfig.id || 'global',
      membershipPlans: appConfig.membershipPlans.map((p) => ({
        ...p,
        benefits: [...p.benefits],
      })),
      enabledPaymentMethods: [...appConfig.enabledPaymentMethods],
      cashAfterServiceEnabled: appConfig.cashAfterServiceEnabled,
      reminderIntervalsDays: { ...appConfig.reminderIntervalsDays },
      pricingRules: appConfig.pricingRules,
      healthCheckupPackages: (
        appConfig.healthCheckupPackages && appConfig.healthCheckupPackages.length > 0
          ? appConfig.healthCheckupPackages
          : DEFAULT_HEALTH_CHECKUP_PACKAGES
      ).map((pkg) => ({ ...pkg, testsIncluded: [...pkg.testsIncluded] })),
    });
  }, [appConfig]);

  const stateFilterOptions = useMemo(
    () => [
      { value: '', label: 'All States & UTs', meta: '36 regions' },
      ...INDIA_STATES_AND_UTS.map((s) => ({
        value: s.name,
        label: s.name,
        meta: s.kind,
      })),
    ],
    []
  );

  const areaStateOptions = useMemo(
    () =>
      INDIA_STATES_AND_UTS.map((s) => ({
        value: s.name,
        label: s.name,
        meta: s.kind,
      })),
    []
  );

  const districtFilterOptions = useMemo(() => {
    if (!filterState) return [];
    return [
      { value: '', label: `All Districts in ${filterState}` },
      ...getDistrictsForStateName(filterState).map((d) => ({
        value: d,
        label: d,
      })),
    ];
  }, [filterState]);

  const areaDistrictOptions = useMemo(() => {
    if (!areaState) return [];
    return getDistrictsForStateName(areaState).map((d) => ({
      value: d,
      label: d,
    }));
  }, [areaState]);

  const techDistrictOptions = useMemo(() => {
    if (!techState) return [];
    return getDistrictsForStateName(techState).map((d) => ({
      value: d,
      label: d,
    }));
  }, [techState]);

  const filteredTechnicians = useMemo(() => {
    return technicians.filter((t) => {
      if (techFilterState && (t.state || '').toLowerCase() !== techFilterState.toLowerCase()) {
        return false;
      }
      if (techFilterVerified === 'pending' && t.verifiedByAdmin) return false;
      if (techFilterVerified === 'verified' && !t.verifiedByAdmin) return false;
      return true;
    });
  }, [technicians, techFilterState, techFilterVerified]);

  const filteredTransactions = useMemo(() => {
    return paymentTransactions.filter((tx) => {
      if (txStatusFilter !== 'all' && tx.status !== txStatusFilter) return false;
      if (txPurposeFilter !== 'all' && tx.purpose !== txPurposeFilter) return false;
      return true;
    });
  }, [paymentTransactions, txStatusFilter, txPurposeFilter]);

  const filteredBookings = useMemo(() => {
    const q = locationQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (filterState && (b.state || '').toLowerCase() !== filterState.toLowerCase()) {
        return false;
      }
      if (filterDistrict && (b.district || '').toLowerCase() !== filterDistrict.toLowerCase()) {
        return false;
      }
      if (q) {
        const haystack = [
          b.id,
          b.invoiceNumber,
          b.customerName,
          b.customerPhone,
          b.addressLine,
          b.city,
          b.district,
          b.state,
          b.pincode,
          b.landmark,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, filterState, filterDistrict, locationQuery]);

  const stats = useMemo(() => {
    const activeCount = bookings.filter(
      (b) => !['completed', 'cancelled'].includes(b.status)
    ).length;
    const completedCount = bookings.filter((b) => b.status === 'completed').length;
    const cancelledCount = bookings.filter((b) => b.status === 'cancelled').length;
    const bookingRevenue = bookings
      .filter((b) => b.status !== 'cancelled')
      .reduce((acc, b) => acc + (b.estimatedTotal || 0), 0);

    const onlineCollected = paymentTransactions
      .filter(
        (t) =>
          t.status === 'successful' &&
          (t.purpose === 'booking' || t.purpose === 'doctor_appointment')
      )
      .reduce((acc, t) => acc + (t.finalAmount || 0), 0);
    const membershipRevenue = paymentTransactions
      .filter((t) => t.status === 'successful' && t.purpose === 'membership')
      .reduce((acc, t) => acc + (t.finalAmount || 0), 0);
    const refundsTotal = paymentTransactions
      .filter((t) => t.status === 'refunded')
      .reduce((acc, t) => acc + (t.refundAmount || 0), 0);

    return {
      totalBookings: bookings.length,
      activeCount,
      completedCount,
      cancelledCount,
      bookingRevenue,
      onlineCollected,
      membershipRevenue,
      refundsTotal,
    };
  }, [bookings, paymentTransactions]);

  const requireAdminGuard = () => {
    if (!isAdmin) {
      showToast('Sign in with the verified Admin account to publish live changes.');
      return false;
    }
    return true;
  };

  const handleSaveEditedService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingService || !requireAdminGuard()) return;
    const minSub = Math.min(
      ...editingService.subServices.map((s) => Number(s.startingPrice) || 0)
    );
    await adminSaveService({
      ...editingService,
      startingPrice: Number(editingService.startingPrice) || minSub,
    });
    setEditingService(null);
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAdminGuard()) return;
    const cleanName = newName.trim();
    if (cleanName.length < 2) return;
    const id = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const priceNum = Math.max(99, Number(newPrice) || 399);
    const item: ServiceItem = {
      id: id || `srv-${Date.now()}`,
      name: cleanName,
      categoryGroup: newGroup,
      tagline: newTagline.trim() || `Professional ${cleanName} doorstep service`,
      description: `Verified ${cleanName} installation, inspection, and care at transparent minimum rates.`,
      imageUrl: '/assets/aistudio/FAN_a6aa263c.jpg',
      startingPrice: priceNum,
      rating: 4.9,
      reviewCount: 12,
      durationEstimate: '45–60 mins',
      isActive: true,
      subServices: [
        {
          id: `${id}-base`,
          name: newSubName.trim() || `${cleanName} inspection & service`,
          startingPrice: priceNum,
          duration: '60 mins',
          description: 'Standard doorstep inspection and service visit.',
        },
      ],
    };
    await adminSaveService(item);
    setNewServiceOpen(false);
    setNewName('');
    setNewTagline('');
    setNewSubName('');
  };

  const handleSaveServiceArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAdminGuard()) return;
    const pin = areaPincode.replace(/\D/g, '').slice(0, 6);
    if (!validateIndianPincode(pin)) {
      showToast('Enter a valid 6-digit Indian PIN code (starting 1–9).');
      return;
    }
    const stateObj = INDIA_STATES_AND_UTS.find((s) => s.name === areaState);
    if (!stateObj || !areaDistrict.trim() || !areaCity.trim()) {
      showToast('Select State, District, and enter City/Town.');
      return;
    }
    setSavingArea(true);
    try {
      await adminSaveServiceArea({
        pincode: pin,
        state: areaState,
        stateCode: stateObj.code,
        district: areaDistrict,
        city: areaCity.trim(),
        locality: areaLocality.trim() || areaCity.trim(),
        supportedServiceIds: areaSupportedIds,
        isActive: areaActive,
        technicianStatus: areaTechStatus,
        technicianCount: Math.max(0, Number(areaTechCount) || 0),
      });
      setAreaPincode('');
      setAreaLocality('');
    } finally {
      setSavingArea(false);
    }
  };

  const handleEditExistingArea = (area: ServiceArea) => {
    playTap();
    setAreaPincode(area.pincode);
    setAreaState(area.state);
    setAreaDistrict(area.district);
    setAreaCity(area.city);
    setAreaLocality(area.locality);
    setAreaTechStatus(area.technicianStatus);
    setAreaTechCount(String(area.technicianCount));
    setAreaActive(area.isActive);
    setAreaSupportedIds(area.supportedServiceIds);
  };

  const resetTechForm = () => {
    setTechId('');
    setTechName('');
    setTechEmail('');
    setTechPhone('');
    setTechPhotoUrl('');
    setTechSpec('AC, Refrigerator & Appliance Care');
    setTechQual('ITI Certified Technician');
    setTechExp('5');
    setTechPincode('');
    setTechAddress('');
    setTechCharge('349');
    setTechHours('08:30 AM – 08:00 PM');
    setTechAllowsPlus(true);
    setTechVerified(true);
    setTechAvailability('available');
  };

  const handleSaveTechnician = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAdminGuard()) return;
    const cleanPin = techPincode.replace(/\D/g, '').slice(0, 6);
    if (!validateIndianPincode(cleanPin)) {
      showToast('Enter a valid 6-digit Indian PIN code for the provider.');
      return;
    }
    if (!techName.trim() || !techEmail.trim() || !techPhone.trim()) {
      showToast('Provider name, email, and phone are required.');
      return;
    }
    setSavingTech(true);
    try {
      await adminSaveTechnician({
        id: techId || undefined,
        fullName: techName.trim(),
        email: techEmail.trim(),
        phone: techPhone.trim(),
        photoUrl: techPhotoUrl.trim(),
        specialisation: techSpec.trim() || 'Home Appliance Care',
        serviceIds: techServiceIds.length > 0 ? techServiceIds : services.map((s) => s.id),
        yearsExperience: Math.max(0, Number(techExp) || 1),
        verifiedByAdmin: techVerified,
        qualifications: techQual.trim() || 'Certified Technician',
        rating: 4.9,
        completedCount: 0,
        serviceAreaPincodes: [cleanPin],
        state: techState,
        district: techDistrict,
        city: techCity.trim() || techDistrict,
        pincode: cleanPin,
        address: techAddress.trim() || `${techCity}, ${techDistrict}, ${techState}`,
        baseChargeINR: Math.max(99, Number(techCharge) || 349),
        workingHours: techHours.trim() || '08:30 AM – 08:00 PM',
        allowsMemberDiscount: techAllowsPlus,
        availabilityStatus: techAvailability,
      });
      resetTechForm();
    } finally {
      setSavingTech(false);
    }
  };

  const handleEditTechnician = (t: TechnicianProfile) => {
    playTap();
    setTechId(t.id);
    setTechName(t.fullName);
    setTechEmail(t.email);
    setTechPhone(t.phone);
    setTechPhotoUrl(t.photoUrl || '');
    setTechSpec(t.specialisation);
    setTechQual(t.qualifications);
    setTechExp(String(t.yearsExperience));
    setTechState(t.state || 'Kerala');
    setTechDistrict(t.district || 'Ernakulam');
    setTechCity(t.city || '');
    setTechPincode(t.pincode || t.serviceAreaPincodes[0] || '');
    setTechAddress(t.address || '');
    setTechCharge(String(t.baseChargeINR ?? 349));
    setTechHours(t.workingHours || '08:30 AM – 08:00 PM');
    setTechAllowsPlus(t.allowsMemberDiscount !== false);
    setTechVerified(t.verifiedByAdmin);
    setTechAvailability(t.availabilityStatus);
    setTechServiceIds(t.serviceIds || []);
  };

  const handleSaveConfigDraft = async () => {
    if (!requireAdminGuard()) return;
    setSavingConfig(true);
    try {
      await adminSaveAppConfig(configDraft);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleUpdatePlanDraft = (
    idx: number,
    patch: Partial<MembershipPlanConfig>
  ) => {
    setConfigDraft((prev) => {
      const plans = [...prev.membershipPlans];
      plans[idx] = { ...plans[idx], ...patch };
      return { ...prev, membershipPlans: plans };
    });
  };

  const handleUpdateHealthPackageDraft = (
    idx: number,
    patch: Partial<HealthCheckupPackageConfig>
  ) => {
    setConfigDraft((prev) => {
      const pkgs = [...(prev.healthCheckupPackages || DEFAULT_HEALTH_CHECKUP_PACKAGES)];
      pkgs[idx] = { ...pkgs[idx], ...patch };
      return { ...prev, healthCheckupPackages: pkgs };
    });
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireAdminGuard() || !refundTarget) return;
    const amt = Math.min(
      refundTarget.finalAmount,
      Math.max(1, Number(refundAmount) || refundTarget.finalAmount)
    );
    setProcessingRefund(true);
    try {
      await adminProcessRefund(
        refundTarget,
        amt,
        refundReason.trim() || 'Admin initiated refund'
      );
      setRefundTarget(null);
      setRefundAmount('');
      setRefundReason('');
    } finally {
      setProcessingRefund(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6 pb-8"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3">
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
            <h1 className="font-display font-bold text-xl sm:text-2xl">
              SERVEON Admin Console
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Operations, live GPS dispatch, service areas, Home Care, PLUS &amp; payments
            </p>
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            onClick={() => void adminSeedCatalog()}
            className="min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold"
          >
            Sync Default Catalog
          </button>
        )}
      </div>

      {/* Verification Banner */}
      {!isAdmin && (
        <div className="liquid-glass rounded-3xl p-4 sm:p-5 border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="text-sm font-semibold">
                {user
                  ? `Signed in as ${user.email} (Customer role)`
                  : 'Admin authentication required for live edits'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Firestore security rules restrict live price edits, service area changes, refunds, and dispatch updates to the verified Admin account.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="min-h-[44px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shrink-0"
          >
            Switch Account
          </button>
        </div>
      )}

      {isAdmin && (
        <div className="rounded-2xl bg-emerald-500/12 border border-emerald-500/25 px-4 py-2.5 flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          Verified Admin session active ({user?.email}). All changes sync live to Firestore.
        </div>
      )}

      {/* Admin Sub-Nav */}
      <div className="liquid-glass rounded-2xl p-1.5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'bookings', label: `Bookings (${bookings.length})` },
            { id: 'areas', label: `Service Areas (${serviceAreas.length})` },
            { id: 'technicians', label: `Providers (${technicians.length})` },
            { id: 'homecare', label: `Home Care (${appliances.length})` },
            { id: 'plus_payments', label: 'PLUS & Payments' },
            { id: 'pricing', label: 'Services & Prices' },
            { id: 'customers', label: `Customers (${allCustomers.length})` },
          ] as { id: AdminTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              playTap();
              setTab(t.id);
            }}
            className={`min-h-[42px] px-2 rounded-xl text-xs font-medium transition-all whitespace-nowrap ${
              tab === t.id
                ? 'bg-white/90 dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Overview Stats & Revenue Reports */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="liquid-glass rounded-3xl p-5 space-y-1">
              <BadgeIndianRupee className="w-5 h-5 text-emerald-500" />
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                Booking Revenue
              </p>
              <p className="font-mono-num font-bold text-2xl">
                {formatINR(stats.bookingRevenue)}
              </p>
              <p className="text-[11px] text-slate-500">
                Online settled: {formatINR(stats.onlineCollected)}
              </p>
            </div>
            <div className="liquid-glass rounded-3xl p-5 space-y-1">
              <Crown className="w-5 h-5 text-indigo-500" />
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                PLUS Membership Revenue
              </p>
              <p className="font-mono-num font-bold text-2xl">
                {formatINR(stats.membershipRevenue)}
              </p>
              <p className="text-[11px] text-slate-500">
                {allMemberships.filter((m) => m.tier !== 'free' && m.status === 'active').length} paid members
              </p>
            </div>
            <div className="liquid-glass rounded-3xl p-5 space-y-1">
              <Briefcase className="w-5 h-5 text-sky-500" />
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                Jobs Pipeline
              </p>
              <p className="font-mono-num font-bold text-2xl">
                {stats.activeCount} active
              </p>
              <p className="text-[11px] text-slate-500">
                {stats.completedCount} done · {stats.cancelledCount} cancelled
              </p>
            </div>
            <div className="liquid-glass rounded-3xl p-5 space-y-1">
              <RotateCcw className="w-5 h-5 text-amber-500" />
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                Coverage &amp; Refunds
              </p>
              <p className="font-mono-num font-bold text-2xl">
                {serviceAreas.filter((a) => a.isActive).length} PINs
              </p>
              <p className="text-[11px] text-slate-500">
                Refunds: {formatINR(stats.refundsTotal)} · Waitlist:{' '}
                {areaRequests.filter((r) => r.status === 'waiting').length}
              </p>
            </div>
          </div>

          <div className="liquid-glass rounded-3xl p-5 space-y-3">
            <h2 className="font-display font-bold text-lg">Recent Bookings Queue</h2>
            {bookings.length > 0 ? (
              <div className="divide-y divide-black/5 dark:divide-white/10">
                {bookings.slice(0, 6).map((b) => (
                  <div
                    key={b.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold">
                        {b.subServiceName}{' '}
                        <span className="font-mono-num text-xs text-sky-600 dark:text-sky-400">
                          {b.id}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {b.customerName} · {b.customerPhone} ·{' '}
                        {[b.city, b.district, b.state].filter(Boolean).join(', ')}
                        {b.pincode ? ` (${b.pincode})` : ''} · {b.preferredDate}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono-num font-bold">
                        {formatINR(b.estimatedTotal)}
                      </p>
                      <p className="text-xs capitalize text-slate-500">
                        {b.status.replace(/_/g, ' ')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No bookings recorded yet.</p>
            )}
          </div>
        </div>
      )}

      {/* Bookings Management + Live Technician Dispatch & GPS Broadcaster */}
      {tab === 'bookings' && (
        <div className="space-y-4">
          <div className="liquid-glass rounded-3xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                <span className="font-display font-semibold text-sm">
                  Filter Bookings by India Location
                </span>
                <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                  ({filteredBookings.length} of {bookings.length})
                </span>
              </div>
              {(filterState || filterDistrict || locationQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterState('');
                    setFilterDistrict('');
                    setLocationQuery('');
                  }}
                  className="text-xs font-semibold text-sky-600 dark:text-sky-400 min-h-[34px] px-2.5 rounded-xl hover:bg-sky-500/10"
                >
                  Clear Filters
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <SearchableGlassSelect
                label="State / Union Territory"
                placeholder="All States & UTs"
                searchPlaceholder="Search state or UT..."
                options={stateFilterOptions}
                value={filterState}
                onChange={(next) => {
                  setFilterState(next);
                  setFilterDistrict('');
                }}
              />

              <SearchableGlassSelect
                label="District"
                placeholder={filterState ? 'All Districts' : 'Select a State first'}
                searchPlaceholder="Search district..."
                options={districtFilterOptions}
                value={filterDistrict}
                onChange={setFilterDistrict}
                disabled={!filterState}
              />

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                  Booking Location (City / PIN / Invoice)
                </label>
                <div className="flex items-center gap-2 min-h-[46px] px-3.5 rounded-2xl bg-white/65 dark:bg-white/10 border border-black/10 dark:border-white/15 backdrop-blur-md">
                  <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={locationQuery}
                    onChange={(e) => setLocationQuery(e.target.value)}
                    placeholder="City, PIN, invoice, customer..."
                    className="w-full bg-transparent text-sm outline-none placeholder:text-slate-500 dark:placeholder:text-slate-400"
                  />
                  {locationQuery && (
                    <button
                      type="button"
                      onClick={() => setLocationQuery('')}
                      aria-label="Clear location search"
                      className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {filteredBookings.length === 0 ? (
            <div className="liquid-glass rounded-3xl p-8 text-center text-sm text-slate-500">
              {bookings.length === 0
                ? 'No customer bookings in Firestore yet.'
                : 'No bookings match the selected State, District, or location filter.'}
            </div>
          ) : (
            filteredBookings.map((b) => {
              const draft = techDrafts[b.id] || {
                name: b.technicianName || '',
                phone: b.technicianPhone || '',
                photoUrl: b.technicianPhotoUrl || '',
                extra: String(b.additionalCharges || 0),
                parts: b.partsReplaced || '',
                warranty: b.warrantyInfo || '30-Day SERVEON Workmanship Warranty',
                invoice: b.invoiceNumber || `INV-${b.id}`,
              };
              const isGpsExpanded = expandedGpsBookingId === b.id;
              return (
                <div key={b.id} className="liquid-glass rounded-3xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <p className="font-mono-num text-xs font-semibold text-sky-600 dark:text-sky-400">
                        {b.id} · {b.invoiceNumber || `INV-${b.id}`}
                      </p>
                      <h3 className="font-display font-bold text-lg">
                        {b.subServiceName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-700 dark:text-slate-200 font-medium">
                        <span>{b.customerName}</span>
                        <span className="font-mono-num flex items-center gap-1 text-slate-600 dark:text-slate-300">
                          <Phone className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          {b.customerPhone}
                        </span>
                      </div>
                      <div className="rounded-2xl bg-white/50 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3 text-xs space-y-1">
                        <p className="font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                          <MapPin className="w-3.5 h-3.5 inline mr-1 text-sky-600 dark:text-sky-400 -mt-0.5" />
                          {b.addressLine}
                          {b.city ? `, ${b.city}` : ''}
                          {b.landmark ? ` (Near ${b.landmark})` : ''}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 font-mono-num">
                          District: {b.district || '—'} · State: {b.state || '—'} · PIN:{' '}
                          {b.pincode}
                        </p>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 pt-0.5">
                        Issue: {b.problemDescription}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-num font-bold text-lg">
                        {formatINR(b.estimatedTotal)}
                      </p>
                      <p className="text-xs capitalize text-slate-500">
                        Payment: {b.paymentStatus}
                        {b.paymentMethod ? ` (${b.paymentMethod})` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Technician & Parts/Warranty Dispatch Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        setTechDrafts((prev) => ({
                          ...prev,
                          [b.id]: { ...draft, name: e.target.value },
                        }))
                      }
                      placeholder="Assign Technician Name"
                      className="min-h-[42px] px-3 rounded-xl text-xs bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                    />
                    <input
                      type="tel"
                      value={draft.phone}
                      onChange={(e) =>
                        setTechDrafts((prev) => ({
                          ...prev,
                          [b.id]: { ...draft, phone: e.target.value },
                        }))
                      }
                      placeholder="Technician Phone"
                      className="min-h-[42px] px-3 rounded-xl text-xs bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                    />
                    <input
                      type="url"
                      value={draft.photoUrl}
                      onChange={(e) =>
                        setTechDrafts((prev) => ({
                          ...prev,
                          [b.id]: { ...draft, photoUrl: e.target.value },
                        }))
                      }
                      placeholder="Technician Photo URL (optional)"
                      className="min-h-[42px] px-3 rounded-xl text-xs bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      value={draft.extra}
                      onChange={(e) =>
                        setTechDrafts((prev) => ({
                          ...prev,
                          [b.id]: { ...draft, extra: e.target.value },
                        }))
                      }
                      placeholder="Extra Parts / Charges (₹)"
                      className="min-h-[42px] px-3 rounded-xl text-xs bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={draft.parts}
                      onChange={(e) =>
                        setTechDrafts((prev) => ({
                          ...prev,
                          [b.id]: { ...draft, parts: e.target.value },
                        }))
                      }
                      placeholder="Parts replaced (e.g. Capacitor 45uF)"
                      className="min-h-[40px] px-3 rounded-xl text-xs bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                    />
                    <input
                      type="text"
                      value={draft.warranty}
                      onChange={(e) =>
                        setTechDrafts((prev) => ({
                          ...prev,
                          [b.id]: { ...draft, warranty: e.target.value },
                        }))
                      }
                      placeholder="Warranty info"
                      className="min-h-[40px] px-3 rounded-xl text-xs bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                    />
                    <input
                      type="text"
                      value={draft.invoice}
                      onChange={(e) =>
                        setTechDrafts((prev) => ({
                          ...prev,
                          [b.id]: { ...draft, invoice: e.target.value },
                        }))
                      }
                      placeholder="Invoice Number"
                      className="min-h-[40px] px-3 rounded-xl text-xs bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={b.status}
                      onChange={(e) => {
                        if (!requireAdminGuard()) return;
                        void adminUpdateBooking(b.id, {
                          status: e.target.value as BookingStatus,
                        });
                      }}
                      className="min-h-[42px] px-3 rounded-xl text-xs font-semibold bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          Status: {s.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => {
                        if (!requireAdminGuard()) return;
                        const extraNum = Math.max(0, Number(draft.extra) || 0);
                        const nextTotal = Math.max(
                          0,
                          b.minimumPrice +
                            extraNum -
                            b.discountAmount -
                            (b.memberDiscountAmount || 0)
                        );
                        void adminUpdateBooking(b.id, {
                          technicianName: draft.name.trim(),
                          technicianPhone: draft.phone.trim(),
                          technicianPhotoUrl: draft.photoUrl.trim(),
                          additionalCharges: extraNum,
                          estimatedTotal: nextTotal,
                          partsReplaced: draft.parts.trim(),
                          warrantyInfo: draft.warranty.trim(),
                          invoiceNumber: draft.invoice.trim() || `INV-${b.id}`,
                          status:
                            b.status === 'received' && draft.name.trim()
                              ? 'assigned'
                              : b.status,
                        });
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                    >
                      Save Dispatch &amp; Invoice
                    </button>

                    {!['completed', 'cancelled'].includes(b.status) && (
                      <button
                        type="button"
                        onClick={() => {
                          playTap();
                          setExpandedGpsBookingId(isGpsExpanded ? null : b.id);
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        {isGpsExpanded ? 'Hide Live Map' : 'Live GPS Dispatch'}
                      </button>
                    )}

                    {b.status === 'received' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!requireAdminGuard()) return;
                          void adminUpdateBooking(b.id, { status: 'assigned' });
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Accept
                      </button>
                    )}

                    {b.status !== 'cancelled' && b.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!requireAdminGuard()) return;
                          void adminUpdateBooking(b.id, { status: 'cancelled' });
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-semibold"
                      >
                        Reject
                      </button>
                    )}

                    {b.status === 'completed' &&
                      b.paymentStatus !== 'paid' &&
                      b.paymentStatus !== 'successful' && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!requireAdminGuard()) return;
                            void adminUpdateBooking(b.id, { paymentStatus: 'paid' });
                          }}
                          className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                        >
                          Mark Paid
                        </button>
                      )}
                  </div>

                  {isGpsExpanded && <LiveTrackingMap booking={b} />}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Service Areas PIN Manager & Notify Me Requests */}
      {tab === 'areas' && (
        <div className="space-y-6">
          <div className="liquid-glass rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg">
                  Service Areas (PIN Code Coverage)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Customers can only book in PIN codes explicitly activated below.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void adminSeedStarterServiceAreas()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold"
                >
                  Seed Starter PINs
                </button>
              )}
            </div>

            <form
              onSubmit={handleSaveServiceArea}
              className="rounded-2xl bg-white/50 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-3"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                Add or Update Service PIN Code
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                    6-Digit PIN Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={areaPincode}
                    onChange={(e) => setAreaPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit PIN (e.g. 560038)"
                    className="w-full min-h-[46px] px-3.5 rounded-2xl text-sm bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
                <SearchableGlassSelect
                  label="State / Union Territory"
                  placeholder="State / UT"
                  searchPlaceholder="Search state..."
                  options={areaStateOptions}
                  value={areaState}
                  onChange={(next) => {
                    setAreaState(next);
                    const districts = getDistrictsForStateName(next);
                    setAreaDistrict(districts[0] || '');
                  }}
                />
                <SearchableGlassSelect
                  label="District"
                  placeholder="District"
                  searchPlaceholder="Search district..."
                  options={areaDistrictOptions}
                  value={areaDistrict}
                  onChange={setAreaDistrict}
                  disabled={!areaState}
                />
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                    City / Town
                  </label>
                  <input
                    type="text"
                    required
                    value={areaCity}
                    onChange={(e) => setAreaCity(e.target.value)}
                    placeholder="City / Town"
                    className="w-full min-h-[46px] px-3.5 rounded-2xl text-sm bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={areaLocality}
                  onChange={(e) => setAreaLocality(e.target.value)}
                  placeholder="Locality / Cluster (e.g. Indiranagar)"
                  className="sm:col-span-2 min-h-[44px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                />
                <select
                  value={areaTechStatus}
                  onChange={(e) =>
                    setAreaTechStatus(e.target.value as TechnicianAvailabilityStatus)
                  }
                  className="min-h-[44px] px-3 rounded-2xl text-xs font-semibold bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15"
                >
                  <option value="available">Technicians: Available</option>
                  <option value="limited">Technicians: Limited</option>
                  <option value="unavailable">Technicians: Unavailable</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={areaTechCount}
                  onChange={(e) => setAreaTechCount(e.target.value)}
                  placeholder="Tech Count"
                  className="min-h-[44px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                />
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold">Supported Services in PIN</p>
                <div className="flex flex-wrap gap-2">
                  {services.map((srv) => {
                    const checked = areaSupportedIds.includes(srv.id);
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() =>
                          setAreaSupportedIds((prev) =>
                            checked
                              ? prev.filter((id) => id !== srv.id)
                              : [...prev, srv.id]
                          )
                        }
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-medium border transition-colors ${
                          checked
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white/60 dark:bg-white/5 border-black/10 dark:border-white/15'
                        }`}
                      >
                        {srv.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={areaActive}
                    onChange={(e) => setAreaActive(e.target.checked)}
                    className="w-4 h-4 accent-sky-600"
                  />
                  Service Area Active for Booking
                </label>

                <button
                  type="submit"
                  disabled={savingArea}
                  className="min-h-[44px] px-5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                >
                  {savingArea ? 'Saving...' : 'Save Service PIN'}
                </button>
              </div>
            </form>

            {/* Saved Service Areas List */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {serviceAreas.map((area) => (
                <div
                  key={area.pincode}
                  className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num font-bold text-base text-sky-600 dark:text-sky-400">
                          {area.pincode}
                        </span>
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${
                            area.isActive
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {area.isActive ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="text-xs font-medium mt-0.5">
                        {area.locality} · {area.city}, {area.district}, {area.state}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Technicians: {area.technicianStatus} ({area.technicianCount}) ·{' '}
                        {area.supportedServiceIds.length} services enabled
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditExistingArea(area)}
                        className="min-h-[34px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 text-xs font-semibold"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!requireAdminGuard()) return;
                          void adminSaveServiceArea({
                            ...area,
                            isActive: !area.isActive,
                          });
                        }}
                        className="min-h-[34px] px-2.5 rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300 text-xs font-semibold"
                      >
                        {area.isActive ? 'Pause' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${area.pincode}`}
                        onClick={() => {
                          if (!requireAdminGuard()) return;
                          void adminDeleteServiceArea(area.pincode);
                        }}
                        className="min-h-[34px] min-w-[34px] rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Notify Me Requests Queue */}
          <div className="liquid-glass rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <BellRing className="w-4 h-4 text-amber-500" />
              <h2 className="font-display font-bold text-lg">
                Customer Requests from Unsupported PINs ({areaRequests.length})
              </h2>
            </div>

            {areaRequests.length === 0 ? (
              <p className="text-sm text-slate-500">
                No unsupported-area Notify Me requests submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-black/5 dark:divide-white/10">
                {areaRequests.map((req) => (
                  <div
                    key={req.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-sm">
                        PIN <span className="font-mono-num text-sky-600 dark:text-sky-400">{req.pincode}</span> ·{' '}
                        {req.requestedServiceName}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        {req.customerName} ({req.customerPhone || req.customerEmail}) ·{' '}
                        {[req.city, req.district, req.state].filter(Boolean).join(', ') || 'India'}
                      </p>
                      {req.notes && (
                        <p className="text-slate-500 italic mt-0.5">{req.notes}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={req.status}
                        onChange={(e) => {
                          if (!requireAdminGuard()) return;
                          void adminUpdateAreaRequestStatus(
                            req.id,
                            e.target.value as AreaRequestStatus
                          );
                        }}
                        className="min-h-[36px] px-2.5 rounded-xl bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15 font-semibold"
                      >
                        <option value="waiting">Waiting</option>
                        <option value="notified">Notified</option>
                        <option value="launched">Launched</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (!requireAdminGuard()) return;
                          void adminDeleteAreaRequest(req.id);
                        }}
                        className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* All-India Service Providers & Technicians Manager */}
      {tab === 'technicians' && (
        <div className="space-y-6">
          <div className="liquid-glass rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  <UserCheck className="w-5 h-5 text-sky-500" />
                  All-India Service Providers &amp; Technicians ({technicians.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Approve provider registrations across all 36 States &amp; UTs or add verified local specialists.
                </p>
              </div>
              {techId && (
                <button
                  type="button"
                  onClick={resetTechForm}
                  className="min-h-[38px] px-3.5 rounded-xl bg-white/75 dark:bg-white/10 text-xs font-semibold"
                >
                  Cancel Edit
                </button>
              )}
            </div>

            <form
              onSubmit={handleSaveTechnician}
              className="rounded-2xl bg-white/50 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-3"
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                {techId ? `Editing Provider ${techId}` : 'Add Verified Service Provider'}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={techName}
                  onChange={(e) => setTechName(e.target.value)}
                  placeholder="Full Name / Agency"
                  className="min-h-[44px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                />
                <input
                  type="email"
                  required
                  value={techEmail}
                  onChange={(e) => setTechEmail(e.target.value)}
                  placeholder="Email Address"
                  className="min-h-[44px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                />
                <input
                  type="tel"
                  required
                  value={techPhone}
                  onChange={(e) => setTechPhone(e.target.value)}
                  placeholder="Contact Phone (+91...)"
                  className="min-h-[44px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                />
                <input
                  type="url"
                  value={techPhotoUrl}
                  onChange={(e) => setTechPhotoUrl(e.target.value)}
                  placeholder="Real Photo URL (optional)"
                  className="min-h-[44px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                <SearchableGlassSelect
                  label="State / Union Territory"
                  placeholder="Select State / UT"
                  searchPlaceholder="Search state..."
                  options={areaStateOptions}
                  value={techState}
                  onChange={(next) => {
                    setTechState(next);
                    const dists = getDistrictsForStateName(next);
                    setTechDistrict(dists[0] || '');
                  }}
                />
                <SearchableGlassSelect
                  label="District"
                  placeholder="Select District"
                  searchPlaceholder="Search district..."
                  options={techDistrictOptions}
                  value={techDistrict}
                  onChange={setTechDistrict}
                  disabled={!techState}
                />
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                    City / Town
                  </label>
                  <input
                    type="text"
                    required
                    value={techCity}
                    onChange={(e) => setTechCity(e.target.value)}
                    placeholder="City or Town"
                    className="w-full min-h-[46px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                    6-Digit PIN Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={techPincode}
                    onChange={(e) => setTechPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit PIN"
                    className="w-full min-h-[46px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  type="text"
                  value={techAddress}
                  onChange={(e) => setTechAddress(e.target.value)}
                  placeholder="Service Hub Address"
                  className="lg:col-span-2 min-h-[42px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                />
                <input
                  type="text"
                  value={techSpec}
                  onChange={(e) => setTechSpec(e.target.value)}
                  placeholder="Specialisation"
                  className="min-h-[42px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                />
                <input
                  type="number"
                  min={99}
                  value={techCharge}
                  onChange={(e) => setTechCharge(e.target.value)}
                  placeholder="Base Fee (₹)"
                  className="min-h-[42px] px-3.5 rounded-2xl text-xs bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                />
                <select
                  value={techAvailability}
                  onChange={(e) =>
                    setTechAvailability(e.target.value as 'available' | 'on_job' | 'offline')
                  }
                  className="min-h-[42px] px-3 rounded-2xl text-xs font-semibold bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15"
                >
                  <option value="available">Status: Available</option>
                  <option value="on_job">Status: On Job</option>
                  <option value="offline">Status: Offline</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold">Services Covered by Provider</p>
                <div className="flex flex-wrap gap-1.5">
                  {services.map((srv) => {
                    const checked = techServiceIds.includes(srv.id);
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() =>
                          setTechServiceIds((prev) =>
                            checked ? prev.filter((id) => id !== srv.id) : [...prev, srv.id]
                          )
                        }
                        className={`min-h-[32px] px-2.5 rounded-xl text-[11px] font-medium border transition-colors ${
                          checked
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white/60 dark:bg-white/5 border-black/10 dark:border-white/15'
                        }`}
                      >
                        {srv.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={techVerified}
                      onChange={(e) => setTechVerified(e.target.checked)}
                      className="w-4 h-4 accent-sky-600"
                    />
                    Verified by Admin
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={techAllowsPlus}
                      onChange={(e) => setTechAllowsPlus(e.target.checked)}
                      className="w-4 h-4 accent-sky-600"
                    />
                    Participates in SERVEON PLUS Discounts
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingTech}
                  className="min-h-[44px] px-5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                >
                  {savingTech ? 'Saving...' : techId ? 'Update Provider' : 'Save Provider'}
                </button>
              </div>
            </form>

            {/* Filter Bar & Provider Cards */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${technicians.length})` },
                    {
                      id: 'pending',
                      label: `Pending Verification (${
                        technicians.filter((t) => !t.verifiedByAdmin).length
                      })`,
                    },
                    {
                      id: 'verified',
                      label: `Verified (${
                        technicians.filter((t) => t.verifiedByAdmin).length
                      })`,
                    },
                  ] as const
                ).map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setTechFilterVerified(chip.id)}
                    className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border ${
                      techFilterVerified === chip.id
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white/60 dark:bg-white/5 border-black/10 dark:border-white/15'
                    }`}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
              <select
                value={techFilterState}
                onChange={(e) => setTechFilterState(e.target.value)}
                className="min-h-[36px] px-3 rounded-xl text-xs bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15"
              >
                <option value="">All States &amp; UTs</option>
                {INDIA_STATES_AND_UTS.map((s) => (
                  <option key={s.code} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            {filteredTechnicians.length === 0 ? (
              <p className="text-sm text-slate-500 py-4 text-center">
                No service providers match the current filter.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredTechnicians.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-2.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display font-bold text-sm truncate">
                            {t.fullName}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-semibold ${
                              t.verifiedByAdmin
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {t.verifiedByAdmin ? 'Verified' : 'Pending Approval'}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                          {t.specialisation} · {t.yearsExperience} yrs ·{' '}
                          {t.baseChargeINR ? `Base ${formatINR(t.baseChargeINR)}` : 'Standard'}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          {[t.city, t.district, t.state].filter(Boolean).join(', ') || 'All India'}
                          {t.pincode ? ` (${t.pincode})` : ''} · {t.phone}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditTechnician(t)}
                          className="min-h-[34px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 font-semibold"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!requireAdminGuard()) return;
                            void adminToggleTechnicianVerified(t);
                          }}
                          className={`min-h-[34px] px-2.5 rounded-xl font-semibold ${
                            t.verifiedByAdmin
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-600 text-white'
                          }`}
                        >
                          {t.verifiedByAdmin ? 'Pause' : 'Approve'}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${t.fullName}`}
                          onClick={() => {
                            if (!requireAdminGuard()) return;
                            void adminDeleteTechnician(t.id);
                          }}
                          className="min-h-[34px] min-w-[34px] rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Home Care Intervals & Registered Appliances */}
      {tab === 'homecare' && (
        <div className="space-y-6">
          <div className="liquid-glass rounded-3xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg">
                  Smart Maintenance Reminder Intervals (Days)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Sets the recommended cycle between appliance maintenance bookings.
                </p>
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => void handleSaveConfigDraft()}
                className="min-h-[42px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
              >
                {savingConfig ? 'Saving...' : 'Save Reminder Intervals'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {Object.entries(APPLIANCE_CATEGORY_META).map(([cat, meta]) => (
                <div
                  key={cat}
                  className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-bold">{meta.label}</p>
                    <p className="text-[11px] text-slate-500">Recommended days</p>
                  </div>
                  <input
                    type="number"
                    min={30}
                    max={730}
                    value={configDraft.reminderIntervalsDays[cat] ?? 180}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        reminderIntervalsDays: {
                          ...prev.reminderIntervalsDays,
                          [cat]: Math.max(30, Number(e.target.value) || 180),
                        },
                      }))
                    }
                    className="w-24 min-h-[40px] px-3 rounded-xl text-xs bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num text-right"
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="liquid-glass rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Wrench className="w-4 h-4 text-sky-500" />
              <h2 className="font-display font-bold text-lg">
                Registered Customer Appliances ({appliances.length})
              </h2>
            </div>
            {appliances.length === 0 ? (
              <p className="text-sm text-slate-500">
                No customer appliances registered in Home Care yet.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {appliances.map((app) => {
                  const days = daysUntilIso(app.nextServiceDate);
                  return (
                    <div
                      key={app.id}
                      className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 flex items-center gap-3"
                    >
                      <img
                        src={app.imageUrl}
                        alt={app.name}
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="font-bold text-sm truncate">{app.name}</p>
                        <p className="text-slate-600 dark:text-slate-300">
                          {app.brand} {app.modelNumber}
                        </p>
                        <p className="font-mono-num text-[11px] text-slate-500 mt-0.5">
                          Next Service: {app.nextServiceDate || '—'}{' '}
                          {days !== null &&
                            (days < 0
                              ? `(Overdue by ${Math.abs(days)}d)`
                              : `(In ${days}d)`)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SERVEON PLUS Membership Plans, Payment Methods & Refunds */}
      {tab === 'plus_payments' && (
        <div className="space-y-6">
          {/* Plan Editor + Payment Method Controls */}
          <div className="liquid-glass rounded-3xl p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg flex items-center gap-2">
                  <Crown className="w-5 h-5 text-indigo-500" />
                  SERVEON PLUS Membership &amp; Payment Configuration
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Adjust membership fees, member discounts, benefits, and accepted payment options.
                </p>
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => void handleSaveConfigDraft()}
                className="min-h-[42px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
              >
                {savingConfig ? 'Saving...' : 'Save PLUS & Payment Config'}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {configDraft.membershipPlans.map((plan, idx) => (
                <div
                  key={plan.id}
                  className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-2.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-sm">{plan.name}</span>
                    <label className="flex items-center gap-1.5 font-semibold">
                      <input
                        type="checkbox"
                        checked={plan.isActive}
                        onChange={(e) =>
                          handleUpdatePlanDraft(idx, { isActive: e.target.checked })
                        }
                        className="accent-sky-600"
                      />
                      Active
                    </label>
                  </div>

                    <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[10px] text-slate-500 block">Price (₹)</span>
                      <input
                        type="number"
                        min={0}
                        disabled={plan.id === 'free'}
                        value={plan.priceINR}
                        onChange={(e) =>
                          handleUpdatePlanDraft(idx, {
                            priceINR: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full min-h-[38px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Base Discount %</span>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        value={plan.discountPercent}
                        onChange={(e) =>
                          handleUpdatePlanDraft(idx, {
                            discountPercent: Math.min(80, Math.max(0, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full min-h-[38px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Doctor Discount %</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={plan.doctorDiscountPercent ?? 0}
                        onChange={(e) =>
                          handleUpdatePlanDraft(idx, {
                            doctorDiscountPercent: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full min-h-[38px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Doctor Quota</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={plan.includedDoctorConsultations ?? 0}
                        onChange={(e) =>
                          handleUpdatePlanDraft(idx, {
                            includedDoctorConsultations: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full min-h-[38px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">AC Service %</span>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        value={plan.acDiscountPercent ?? plan.discountPercent}
                        onChange={(e) =>
                          handleUpdatePlanDraft(idx, {
                            acDiscountPercent: Math.min(80, Math.max(0, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full min-h-[38px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Fridge / Washer %</span>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        value={plan.fridgeWasherDiscountPercent ?? plan.discountPercent}
                        onChange={(e) =>
                          handleUpdatePlanDraft(idx, {
                            fridgeWasherDiscountPercent: Math.min(80, Math.max(0, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full min-h-[38px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Installations %</span>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        value={plan.installationDiscountPercent ?? plan.discountPercent}
                        onChange={(e) =>
                          handleUpdatePlanDraft(idx, {
                            installationDiscountPercent: Math.min(80, Math.max(0, Number(e.target.value) || 0)),
                          })
                        }
                        className="w-full min-h-[38px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num"
                      />
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-500 block">Inspection Fee (₹)</span>
                      <input
                        type="number"
                        min={0}
                        value={plan.reducedInspectionFeeINR}
                        onChange={(e) =>
                          handleUpdatePlanDraft(idx, {
                            reducedInspectionFeeINR: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full min-h-[38px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num"
                      />
                    </div>
                  </div>
                  <label className="flex items-center gap-2 font-semibold pt-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(plan.priorityDoctorAccess)}
                      onChange={(e) =>
                        handleUpdatePlanDraft(idx, {
                          priorityDoctorAccess: e.target.checked,
                        })
                      }
                      className="accent-sky-600"
                    />
                    Priority Doctor Access
                  </label>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-black/5 dark:border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold">Enabled Checkout Payment Methods</p>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={configDraft.cashAfterServiceEnabled}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({
                        ...prev,
                        cashAfterServiceEnabled: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-sky-600"
                  />
                  Enable Cash on Delivery / After Service
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                {PAYMENT_METHOD_META.map((pm) => {
                  const enabled = configDraft.enabledPaymentMethods.includes(pm.id);
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          enabledPaymentMethods: enabled
                            ? prev.enabledPaymentMethods.filter((m) => m !== pm.id)
                            : ([...prev.enabledPaymentMethods, pm.id] as PaymentMethodId[]),
                        }))
                      }
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border ${
                        enabled
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white/60 dark:bg-white/5 border-black/10 dark:border-white/15'
                      }`}
                    >
                      {pm.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hospital Health Check-up Packages Config */}
            <div className="pt-3 border-t border-black/5 dark:border-white/10 space-y-2.5">
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <HeartPulse className="w-4 h-4 text-rose-500" />
                Participating Kerala Hospital Health Check-up Packages
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(configDraft.healthCheckupPackages || DEFAULT_HEALTH_CHECKUP_PACKAGES).map(
                  (pkg, idx) => (
                    <div
                      key={pkg.id}
                      className="rounded-2xl bg-white/50 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold">{pkg.title}</p>
                          <p className="text-[11px] text-slate-500">
                            {pkg.hospitalName} ({pkg.district})
                          </p>
                        </div>
                        <label className="flex items-center gap-1 font-semibold shrink-0">
                          <input
                            type="checkbox"
                            checked={pkg.isActive}
                            onChange={(e) =>
                              handleUpdateHealthPackageDraft(idx, {
                                isActive: e.target.checked,
                              })
                            }
                            className="accent-sky-600"
                          />
                          Active
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <span className="text-[10px] text-slate-500 block">
                            Member Price (₹)
                          </span>
                          <input
                            type="number"
                            min={99}
                            value={pkg.memberPriceINR}
                            onChange={(e) =>
                              handleUpdateHealthPackageDraft(idx, {
                                memberPriceINR: Math.max(99, Number(e.target.value) || 99),
                              })
                            }
                            className="w-full min-h-[36px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num"
                          />
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">
                            PLUS Discount %
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={75}
                            value={pkg.discountPercent}
                            onChange={(e) =>
                              handleUpdateHealthPackageDraft(idx, {
                                discountPercent: Math.min(
                                  75,
                                  Math.max(0, Number(e.target.value) || 0)
                                ),
                              })
                            }
                            className="w-full min-h-[36px] px-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 font-mono-num"
                          />
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>

          {/* Active Customer Memberships */}
          <div className="liquid-glass rounded-3xl p-5 space-y-3">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              Customer SERVEON PLUS Subscriptions ({allMemberships.length})
            </h2>
            {allMemberships.length === 0 ? (
              <p className="text-sm text-slate-500">
                No membership subscriptions recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-black/5 dark:divide-white/10">
                {allMemberships.map((m) => (
                  <div
                    key={m.userId}
                    className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-sm">{m.customerName}</p>
                      <p className="text-slate-500">{m.customerEmail}</p>
                    </div>
                    <div className="text-right">
                      <span className="font-bold uppercase text-indigo-600 dark:text-indigo-400">
                        SERVEON {m.tier}
                      </span>
                      <p className="font-mono-num text-slate-500">
                        {m.discountPercent}% off · Valid until {m.validUntil?.slice(0, 10) || '—'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Payment Transactions & Refunds */}
          <div className="liquid-glass rounded-3xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-500" />
                Payment Transactions &amp; Refunds ({filteredTransactions.length} of{' '}
                {paymentTransactions.length})
              </h2>
              <div className="flex flex-wrap items-center gap-1.5">
                <select
                  value={txStatusFilter}
                  onChange={(e) =>
                    setTxStatusFilter(e.target.value as 'all' | PaymentTxStatus)
                  }
                  className="min-h-[34px] px-2.5 rounded-xl text-xs bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15"
                >
                  <option value="all">All Statuses</option>
                  <option value="successful">Successful</option>
                  <option value="failed">Failed</option>
                  <option value="pending">Pending</option>
                  <option value="refunded">Refunded</option>
                </select>
                <select
                  value={txPurposeFilter}
                  onChange={(e) =>
                    setTxPurposeFilter(
                      e.target.value as
                        | 'all'
                        | 'booking'
                        | 'doctor_appointment'
                        | 'membership'
                    )
                  }
                  className="min-h-[34px] px-2.5 rounded-xl text-xs bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15"
                >
                  <option value="all">All Verticals</option>
                  <option value="booking">Home Services</option>
                  <option value="doctor_appointment">Doctor Consultations</option>
                  <option value="membership">SERVEON PLUS</option>
                </select>
              </div>
            </div>
            {filteredTransactions.length === 0 ? (
              <p className="text-sm text-slate-500">
                No payment transactions match the selected filter.
              </p>
            ) : (
              <div className="divide-y divide-black/5 dark:divide-white/10">
                {filteredTransactions.map((tx) => {
                  const isDemoTx =
                    tx.id.startsWith('TXN-DEMO-') ||
                    tx.gatewayOrderId?.startsWith('order_DIGIFEST_');
                  return (
                    <div
                      key={tx.id}
                      className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="font-semibold text-sm">
                            {tx.receiptNumber || tx.id} ·{' '}
                            <span className="uppercase">{tx.method.replace(/_/g, ' ')}</span>
                          </p>
                          {isDemoTx && (
                            <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              Digi Fest Demo
                            </span>
                          )}
                        </div>
                        <p className="text-slate-500">
                          {tx.customerName} ({tx.customerEmail}) ·{' '}
                          {tx.purpose === 'doctor_appointment'
                            ? 'Doctor Consultation'
                            : tx.purpose === 'membership'
                            ? 'SERVEON PLUS'
                            : 'Home Service'}
                          {tx.bookingId ? ` #${tx.bookingId}` : ''} · {tx.gateway}
                        </p>
                        {tx.failureReason && (
                          <p className="text-rose-600 dark:text-rose-400 mt-0.5">
                            Failure: {tx.failureReason}
                          </p>
                        )}
                        {tx.refundReason && (
                          <p className="text-indigo-600 dark:text-indigo-300 mt-0.5">
                            Refund note: {tx.refundReason} ({formatINR(tx.refundAmount)})
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5">
                        <div className="text-right">
                          <p className="font-mono-num font-bold text-sm">
                            {formatINR(tx.finalAmount)}
                          </p>
                          <p
                            className={`font-semibold capitalize ${
                              tx.status === 'successful'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : tx.status === 'refunded'
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : tx.status === 'failed'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            {tx.status}
                          </p>
                        </div>
                        {tx.status === 'successful' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!requireAdminGuard()) return;
                              setRefundTarget(tx);
                              setRefundAmount(String(tx.finalAmount));
                              setRefundReason('');
                            }}
                            className="min-h-[36px] px-3 rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold flex items-center gap-1"
                          >
                            <RefreshCcw className="w-3.5 h-3.5" />
                            Refund
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Services & Minimum Price Editor */}
      {tab === 'pricing' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg">
              Edit Services &amp; Starting Prices
            </h2>
            <button
              type="button"
              onClick={() => {
                playTap();
                setNewServiceOpen(true);
              }}
              className="min-h-[44px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add Service
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {services.map((srv) => (
              <div key={srv.id} className="liquid-glass rounded-3xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-base">{srv.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Starting from{' '}
                      <span className="font-mono-num font-bold text-sky-600 dark:text-sky-400">
                        {formatINR(srv.startingPrice)}
                      </span>{' '}
                      · {srv.subServices.length} sub-services
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingService(JSON.parse(JSON.stringify(srv)))}
                      className="min-h-[40px] px-3 rounded-xl bg-white/70 dark:bg-white/10 text-xs font-semibold"
                    >
                      Edit Prices
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove ${srv.name}`}
                      onClick={() => {
                        if (!requireAdminGuard()) return;
                        void adminDeleteService(srv.id);
                      }}
                      className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  {srv.subServices.map((sub) => (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between py-1 border-b border-black/5 dark:border-white/10 last:border-0"
                    >
                      <span className="truncate pr-2">{sub.name}</span>
                      <span className="font-mono-num font-semibold shrink-0">
                        {formatINR(sub.startingPrice)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Customers List */}
      {tab === 'customers' && (
        <div className="liquid-glass rounded-3xl p-5 space-y-3">
          <h2 className="font-display font-bold text-lg">Registered Customers</h2>
          {allCustomers.length === 0 ? (
            <p className="text-sm text-slate-500">
              {isAdmin
                ? 'Customers will appear here as they sign in with Google.'
                : 'Sign in as verified Admin to view the customer directory.'}
            </p>
          ) : (
            <div className="divide-y divide-black/5 dark:divide-white/10">
              {allCustomers.map((c) => (
                <div
                  key={c.uid}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-semibold">{c.fullName}</p>
                    <p className="text-xs text-slate-500">
                      {c.email} · {c.phone}
                    </p>
                  </div>
                  <span className="text-xs font-mono-num text-slate-500">
                    {c.savedAddresses?.length || 0} addresses
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Refund Modal */}
      {refundTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRefundTarget(null)}
        >
          <form
            onSubmit={handleSubmitRefund}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Process Payment Refund</h3>
              <button
                type="button"
                onClick={() => setRefundTarget(null)}
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Transaction <strong>{refundTarget.receiptNumber}</strong> · Paid{' '}
              <strong className="font-mono-num">{formatINR(refundTarget.finalAmount)}</strong>
            </p>
            <input
              type="number"
              min={1}
              max={refundTarget.finalAmount}
              required
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
              placeholder="Refund Amount (₹)"
              className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 font-mono-num"
            />
            <input
              type="text"
              required
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Refund reason (e.g. Service rescheduled / Duplicate payment)"
              className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15"
            />
            <button
              type="submit"
              disabled={processingRefund}
              className="w-full min-h-[46px] rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm"
            >
              {processingRefund ? 'Recording Refund...' : 'Confirm Refund'}
            </button>
          </form>
        </div>
      )}

      {/* Edit Service & Sub-service Prices Modal */}
      {editingService && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingService(null)}
        >
          <form
            onSubmit={handleSaveEditedService}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">
                Edit {editingService.name} Prices
              </h3>
              <button
                type="button"
                onClick={() => setEditingService(null)}
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="text-xs font-medium block mb-1">
                Category Starting Price (₹)
              </label>
              <input
                type="number"
                min={0}
                value={editingService.startingPrice}
                onChange={(e) =>
                  setEditingService({
                    ...editingService,
                    startingPrice: Number(e.target.value),
                  })
                }
                className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
              />
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold">Sub-Service Starting Prices (₹)</p>
              {editingService.subServices.map((sub, idx) => (
                <div key={sub.id} className="flex items-center gap-2">
                  <span className="flex-1 text-xs truncate">{sub.name}</span>
                  <input
                    type="number"
                    min={0}
                    value={sub.startingPrice}
                    onChange={(e) => {
                      const next = [...editingService.subServices];
                      next[idx] = { ...sub, startingPrice: Number(e.target.value) };
                      setEditingService({ ...editingService, subServices: next });
                    }}
                    className="w-28 min-h-[40px] px-3 rounded-xl text-xs bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
              ))}
            </div>

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm"
            >
              Save Price Changes
            </button>
          </form>
        </div>
      )}

      {/* Add Service Modal */}
      {newServiceOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setNewServiceOpen(false)}
        >
          <form
            onSubmit={handleCreateService}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong rounded-3xl max-w-md w-full p-6 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Add New Service</h3>
              <button
                type="button"
                onClick={() => setNewServiceOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Service name (e.g. Microwave Oven)"
              className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
            />
            <select
              value={newGroup}
              onChange={(e) => setNewGroup(e.target.value as CategoryGroup)}
              className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-slate-900 border border-black/10 dark:border-white/15 outline-none"
            >
              <option value="appliance">Home Appliance Service</option>
              <option value="cleaning">Cleaning Service</option>
            </select>
            <input
              type="text"
              value={newTagline}
              onChange={(e) => setNewTagline(e.target.value)}
              placeholder="Short tagline"
              className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
            />
            <input
              type="text"
              value={newSubName}
              onChange={(e) => setNewSubName(e.target.value)}
              placeholder="Primary sub-service (e.g. Microwave inspection)"
              className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
            />
            <input
              type="number"
              min={99}
              required
              value={newPrice}
              onChange={(e) => setNewPrice(e.target.value)}
              placeholder="Starting minimum price (₹)"
              className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
            />

            <button
              type="submit"
              className="w-full min-h-[48px] rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm"
            >
              Create Service
            </button>
          </form>
        </div>
      )}
    </motion.div>
  );
};
