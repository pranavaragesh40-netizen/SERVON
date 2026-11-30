import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../lib/firebase';
import {
  APPLIANCE_CATEGORY_META,
  DEFAULT_APP_CONFIG,
  DEFAULT_HEALTH_CHECKUP_PACKAGES,
  DEFAULT_MEMBERSHIP_PLANS,
  DEFAULT_OFFERS,
  DEFAULT_PRICING_RULES,
  DEFAULT_REVIEWS,
  DEFAULT_SERVICES,
  DEFAULT_SERVICE_AREAS,
  INITIAL_NOTIFICATIONS,
} from '../data/catalog';
import {
  DIGIFEST_DEMO_APPLIANCES,
  DIGIFEST_DEMO_BOOKINGS,
  DIGIFEST_DEMO_TECHNICIANS,
  DIGIFEST_DEMO_WARRANTIES,
} from '../data/digifestDemoData';
import type {
  AppConfigData,
  ApplianceCategory,
  ApplianceRecord,
  AppNotification,
  AreaRequest,
  AreaRequestStatus,
  BookingPaymentStatus,
  BookingRecord,
  BookingStatus,
  ConsultationMode,
  CustomerMembership,
  DoctorAppointment,
  EstimatorBreakdown,
  ExtraWorkQuote,
  FamilyMember,
  HospitalOwnershipType,
  KeralaDoctor,
  KeralaHospital,
  LanguageCode,
  MedicalSpeciality,
  MembershipPlanConfig,
  MembershipTier,
  PaymentMethodId,
  PaymentTransaction,
  PromoOffer,
  SavedAddress,
  ServiceArea,
  ServiceItem,
  ServiceReview,
  SupportTicket,
  TechnicianProfile,
  ThemeMode,
  UserProfile,
  WarrantyCertificate,
} from '../types';
import { KERALA_HOSPITALS, VERIFIED_KERALA_DOCTORS, getHospitalById } from '../data/keralaDoctors';
import {
  addDaysIso,
  daysUntilIso,
  exportServeonBackup,
  playGlassSound,
  triggerHaptic,
} from '../utils/feedback';
import { normalizeSavedAddress, validateIndianPincode } from '../utils/indiaLocations';

const LS_KEY = 'serveon_prefs_v1';
const AREAS_SEEDED_KEY = 'serveon_areas_seeded_v1';

interface LocalPrefs {
  theme: ThemeMode;
  language: LanguageCode;
  city: string;
  checkedPincode: string;
  notificationsEnabled: boolean;
  bookingUpdatesEnabled: boolean;
  promoNotificationsEnabled: boolean;
  soundEffectsEnabled: boolean;
  favouriteServiceIds: string[];
  savedAddresses: SavedAddress[];
  recentSearches: string[];
  guestName: string;
  guestPhone: string;
}

const DEFAULT_ADDRESSES: SavedAddress[] = [
  {
    id: 'addr-home',
    label: 'Home',
    addressType: 'Home',
    fullName: 'Guest Customer',
    mobileNumber: '+91 98450 12345',
    houseFlatNo: '402',
    buildingName: 'Palm Grove Residences',
    streetRoad: 'Indiranagar 100ft Rd',
    locality: 'Indiranagar',
    state: 'Karnataka',
    stateCode: 'KA',
    district: 'Bangalore Urban',
    city: 'Bengaluru',
    pincode: '560038',
    landmark: 'Near Indiranagar Metro Station',
    addressLine: '402, Palm Grove Residences, Indiranagar 100ft Rd, Indiranagar',
    isDefault: true,
  },
];

function ensureAddressList(
  rawList: unknown,
  fallbackName: string,
  fallbackPhone: string
): SavedAddress[] {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return DEFAULT_ADDRESSES.map((a) => ({
      ...a,
      fullName: fallbackName || a.fullName,
      mobileNumber: fallbackPhone || a.mobileNumber,
    }));
  }
  const normalized = rawList.map((item) =>
    normalizeSavedAddress((item || {}) as Partial<SavedAddress>, fallbackName, fallbackPhone)
  );
  if (!normalized.some((a) => a.isDefault) && normalized.length > 0) {
    normalized[0] = { ...normalized[0], isDefault: true };
  }
  return normalized.slice(0, 10);
}

function loadLocalPrefs(): LocalPrefs {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<LocalPrefs>;
      const guestName = parsed.guestName || 'Guest Customer';
      const guestPhone = parsed.guestPhone || '+91 98450 12345';
      return {
        theme:
          parsed.theme && ['light', 'dark', 'aurora'].includes(parsed.theme)
            ? parsed.theme
            : 'light',
        language: parsed.language || 'English',
        city: parsed.city || 'Bengaluru',
        checkedPincode: typeof parsed.checkedPincode === 'string' ? parsed.checkedPincode : '',
        notificationsEnabled: parsed.notificationsEnabled ?? true,
        bookingUpdatesEnabled: parsed.bookingUpdatesEnabled ?? true,
        promoNotificationsEnabled: parsed.promoNotificationsEnabled ?? true,
        soundEffectsEnabled: parsed.soundEffectsEnabled ?? true,
        favouriteServiceIds: Array.isArray(parsed.favouriteServiceIds)
          ? parsed.favouriteServiceIds
          : ['air-conditioner', 'sofa-cleaning'],
        savedAddresses: ensureAddressList(parsed.savedAddresses, guestName, guestPhone),
        recentSearches: Array.isArray(parsed.recentSearches)
          ? parsed.recentSearches
          : ['AC servicing', 'Sofa cleaning'],
        guestName,
        guestPhone,
      };
    }
  } catch {
    // Ignore storage issues
  }
  return {
    theme: 'light',
    language: 'English',
    city: 'Bengaluru',
    checkedPincode: '',
    notificationsEnabled: true,
    bookingUpdatesEnabled: true,
    promoNotificationsEnabled: true,
    soundEffectsEnabled: true,
    favouriteServiceIds: ['air-conditioner', 'sofa-cleaning'],
    savedAddresses: DEFAULT_ADDRESSES,
    recentSearches: ['AC servicing', 'Sofa cleaning'],
    guestName: 'Guest Customer',
    guestPhone: '+91 98450 12345',
  };
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
    method?: string;
  };
  theme?: { color?: string };
  handler: (res: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => void;
  modal?: { ondismiss?: () => void };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (payload: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}

async function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface CreateBookingInput {
  service: ServiceItem;
  subServiceName: string;
  applianceOrCleaningType: string;
  applianceBrand?: string;
  problemDescription: string;
  photoUrls: string[];
  customerName?: string;
  customerPhone: string;
  addressLabel: string;
  addressLine: string;
  city: string;
  district: string;
  state: string;
  landmark?: string;
  pincode: string;
  preferredDate: string;
  timeSlot: string;
  minimumPrice: number;
  discountAmount: number;
  memberDiscountAmount?: number;
  promoCode: string;
  estimatedTotal: number;
  estimateApproved?: boolean;
  estimatorBreakdown?: EstimatorBreakdown;
  applianceId?: string;
}

export interface PincodeAvailabilityResult {
  pincode: string;
  valid: boolean;
  available: boolean;
  reason:
    | 'invalid_format'
    | 'not_covered'
    | 'inactive'
    | 'no_technicians'
    | 'no_services'
    | 'available';
  area: ServiceArea | null;
  supportedServices: ServiceItem[];
}

export interface SubmitAreaRequestInput {
  pincode: string;
  state?: string;
  district?: string;
  city?: string;
  customerName?: string;
  customerPhone?: string;
  requestedServiceId?: string;
  requestedServiceName?: string;
  notes?: string;
}

export interface SaveApplianceInput {
  id?: string;
  name: string;
  category: ApplianceCategory;
  brand: string;
  modelNumber: string;
  serialNumber?: string;
  photoUrl?: string;
  purchaseDate: string;
  installationDate: string;
  lastServiceDate: string;
  nextServiceDate: string;
  customReminderDate: string;
  warrantyExpiryDate: string;
  warrantyDocUrl: string;
  notes: string;
  remindersEnabled: boolean;
}

export interface SaveTechnicianInput {
  id?: string;
  email: string;
  fullName: string;
  phone: string;
  photoUrl: string;
  specialisation: string;
  serviceIds: string[];
  yearsExperience: number;
  verifiedByAdmin: boolean;
  qualifications: string;
  rating: number;
  completedCount: number;
  serviceAreaPincodes: string[];
  state?: string;
  district?: string;
  city?: string;
  pincode?: string;
  address?: string;
  lat?: number | null;
  lng?: number | null;
  baseChargeINR?: number;
  workingHours?: string;
  availableSlots?: string[];
  allowsMemberDiscount?: boolean;
  availabilityStatus: 'available' | 'on_job' | 'offline';
}

export interface RegisterServiceProviderInput {
  fullName: string;
  phone: string;
  photoUrl?: string;
  specialisation: string;
  serviceIds: string[];
  yearsExperience: number;
  qualifications: string;
  state: string;
  district: string;
  city: string;
  pincode: string;
  address: string;
  baseChargeINR: number;
  workingHours: string;
  availableSlots: string[];
  allowsMemberDiscount: boolean;
}

export interface IssueWarrantyInput {
  booking: BookingRecord;
  applianceDetails: string;
  servicePerformed: string;
  partsReplaced: string;
  durationDays: number;
  terms: string;
}

export interface CreateDoctorAppointmentInput {
  doctorId: string;
  appointmentDate: string;
  appointmentTime: string;
  consultationMode?: ConsultationMode;
  patientName: string;
  patientPhone: string;
  patientConcernNote: string;
  familyMemberId?: string;
  familyMemberRelation?: string;
}

export interface SimulateDemoPaymentInput {
  purpose: 'booking' | 'doctor_appointment' | 'membership';
  booking?: BookingRecord;
  doctorAppointment?: DoctorAppointment;
  membershipPlan?: MembershipPlanConfig;
  method: PaymentMethodId;
  outcome: 'successful' | 'failed';
  failureReason?: string;
}

export interface DoctorDiscountPreview {
  baseFeeINR: number;
  discountPercent: number;
  discountAmountINR: number;
  finalFeeINR: number;
  coveredByProviderFree: boolean;
  quotaApplies: boolean;
  plusEligible: boolean;
}

export interface SaveKeralaHospitalInput {
  name: string;
  district: string;
  city: string;
  address: string;
  pincode: string;
  phone: string;
  emergencyPhone: string;
  websiteUrl?: string;
  email?: string;
  googleMapsUrl?: string;
  departments: MedicalSpeciality[];
  ownershipType: HospitalOwnershipType;
  accreditation: string;
  visitingHours: string;
  imageUrl?: string;
  photoSource?: string;
  photoVerified?: boolean;
  detailsVerified?: boolean;
}

export interface AdminVerifyKeralaHospitalInput {
  hospitalId: string;
  detailsVerified: boolean;
  photoVerified: boolean;
  imageUrl?: string;
  photoSource?: string;
  ownershipType?: HospitalOwnershipType;
  phone?: string;
  websiteUrl?: string;
}

interface ServeonContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  demoMode: boolean;
  setDemoMode: (on: boolean) => void;
  demoRole: 'customer' | 'technician';
  setDemoRole: (role: 'customer' | 'technician') => void;
  profile: UserProfile;
  services: ServiceItem[];
  offers: PromoOffer[];
  reviews: ServiceReview[];
  bookings: BookingRecord[];
  technicianAssignedBookings: BookingRecord[];
  technicians: TechnicianProfile[];
  myTechnicianProfile: TechnicianProfile | null;
  warrantyCertificates: WarrantyCertificate[];
  appliances: ApplianceRecord[];
  paymentTransactions: PaymentTransaction[];
  membership: CustomerMembership;
  allMemberships: CustomerMembership[];
  appConfig: AppConfigData;
  serviceAreas: ServiceArea[];
  serviceAreasLoaded: boolean;
  areaRequests: AreaRequest[];
  checkedPincode: string;
  setCheckedPincode: (pincode: string) => void;
  checkPincodeAvailability: (pincode: string) => PincodeAvailabilityResult;
  submitAreaInterestRequest: (input: SubmitAreaRequestInput) => Promise<AreaRequest>;
  allCustomers: UserProfile[];
  supportTickets: SupportTicket[];
  notifications: AppNotification[];
  selectedCity: string;
  recentSearches: string[];
  toastMessage: string | null;
  signInOpen: boolean;
  setSignInOpen: (open: boolean) => void;
  gatewayConfigured: boolean | null;
  gatewayMode: 'test' | 'live' | 'unconfigured';
  pendingEmailChange: string | null;
  requestEmailChangeVerification: (newEmail: string) => Promise<void>;
  confirmVerifiedEmailUpdate: () => Promise<boolean>;
  cancelPendingEmailChange: () => void;
  showToast: (msg: string) => void;
  setSelectedCity: (city: string) => void;
  addRecentSearch: (term: string) => void;
  markAllNotificationsRead: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signOutUser: () => Promise<void>;
  setTheme: (theme: ThemeMode) => Promise<void>;
  updatePreferences: (
    patch: Partial<
      Pick<
        UserProfile,
        | 'language'
        | 'notificationsEnabled'
        | 'bookingUpdatesEnabled'
        | 'promoNotificationsEnabled'
        | 'soundEffectsEnabled'
      >
    >
  ) => Promise<void>;
  updateProfileDetails: (patch: {
    fullName: string;
    phone: string;
    photoUrl?: string;
  }) => Promise<void>;
  saveAddresses: (addresses: SavedAddress[]) => Promise<void>;
  saveFamilyMembers: (members: FamilyMember[]) => Promise<void>;
  toggleFavouriteService: (serviceId: string) => Promise<void>;
  clearLocalCache: () => void;
  consultationsUsedThisPeriod: number;
  consultationsRemaining: number;
  getServiceMemberDiscountPercent: (serviceId: string, subServiceName?: string) => number;
  getDoctorDiscountPreview: (doctor: KeralaDoctor) => DoctorDiscountPreview;
  createBooking: (input: CreateBookingInput) => Promise<BookingRecord>;
  cancelBooking: (bookingId: string) => Promise<void>;
  respondToExtraWorkQuote: (booking: BookingRecord, decision: 'approved' | 'rejected') => Promise<void>;
  submitBookingReview: (
    booking: BookingRecord,
    rating: number,
    comment: string
  ) => Promise<void>;
  submitSupportTicket: (subject: string, message: string) => Promise<void>;
  doctorAppointments: DoctorAppointment[];
  createDoctorAppointment: (input: CreateDoctorAppointmentInput) => Promise<DoctorAppointment>;
  cancelDoctorAppointment: (appointmentId: string) => Promise<void>;
  initiateDoctorAppointmentPayment: (
    appointment: DoctorAppointment,
    method: PaymentMethodId
  ) => Promise<PaymentTransaction>;
  allKeralaHospitals: KeralaHospital[];
  firestoreHospitalsCount: number;
  addKeralaHospital: (input: SaveKeralaHospitalInput) => Promise<KeralaHospital>;
  adminVerifyKeralaHospital: (input: AdminVerifyKeralaHospitalInput) => Promise<void>;
  deleteKeralaHospital: (hospitalId: string) => Promise<void>;
  updateCustomerBookingMeta: (
    bookingId: string,
    patch: { customerLat?: number | null; customerLng?: number | null; applianceId?: string }
  ) => Promise<void>;
  initiateBookingPayment: (
    booking: BookingRecord,
    method: PaymentMethodId
  ) => Promise<PaymentTransaction>;
  simulateDemoPayment: (input: SimulateDemoPaymentInput) => Promise<PaymentTransaction>;
  activateFreeMembership: () => Promise<void>;
  upgradePaidMembership: (
    tier: Exclude<MembershipTier, 'free'>,
    method: Exclude<PaymentMethodId, 'cash' | 'pay_at_hospital'>
  ) => Promise<PaymentTransaction>;
  registerServiceProvider: (input: RegisterServiceProviderInput) => Promise<TechnicianProfile>;
  saveAppliance: (input: SaveApplianceInput) => Promise<ApplianceRecord>;
  deleteAppliance: (applianceId: string) => Promise<void>;
  technicianUpdateJob: (
    bookingId: string,
    patch: {
      status?: BookingStatus;
      technicianLat?: number | null;
      technicianLng?: number | null;
      locationSharingActive?: boolean;
      locationUpdatedAt?: string;
      partsReplaced?: string;
      extraWorkQuote?: ExtraWorkQuote;
    }
  ) => Promise<void>;
  technicianSetAvailability: (
    techId: string,
    availabilityStatus: 'available' | 'on_job' | 'offline'
  ) => Promise<void>;
  adminUpdateBooking: (
    bookingId: string,
    patch: {
      status?: BookingStatus;
      assignedTechnicianId?: string;
      assignedTechnicianEmail?: string;
      technicianName?: string;
      technicianPhone?: string;
      technicianPhotoUrl?: string;
      technicianLat?: number | null;
      technicianLng?: number | null;
      locationSharingActive?: boolean;
      locationUpdatedAt?: string;
      additionalCharges?: number;
      estimatedTotal?: number;
      paymentStatus?: BookingPaymentStatus;
      partsReplaced?: string;
      warrantyInfo?: string;
      warrantyCertificateId?: string;
      invoiceNumber?: string;
    }
  ) => Promise<void>;
  adminSaveTechnician: (input: SaveTechnicianInput) => Promise<TechnicianProfile>;
  adminToggleTechnicianVerified: (tech: TechnicianProfile) => Promise<void>;
  adminDeleteTechnician: (techId: string) => Promise<void>;
  adminIssueWarrantyCertificate: (input: IssueWarrantyInput) => Promise<WarrantyCertificate>;
  adminProcessRefund: (
    tx: PaymentTransaction,
    refundAmount: number,
    reason: string
  ) => Promise<void>;
  adminSaveAppConfig: (next: Omit<AppConfigData, 'updatedAt'>) => Promise<void>;
  adminSaveService: (service: ServiceItem) => Promise<void>;
  adminDeleteService: (serviceId: string) => Promise<void>;
  adminSeedCatalog: () => Promise<void>;
  adminSaveServiceArea: (area: Omit<ServiceArea, 'updatedAt'>) => Promise<void>;
  adminDeleteServiceArea: (pincode: string) => Promise<void>;
  adminSeedStarterServiceAreas: () => Promise<void>;
  adminUpdateAreaRequestStatus: (
    requestId: string,
    status: AreaRequestStatus
  ) => Promise<void>;
  adminDeleteAreaRequest: (requestId: string) => Promise<void>;
  downloadJsonBackup: () => void;
  playTap: () => void;
}

const ServeonContext = createContext<ServeonContextValue | null>(null);

export const ServeonProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [localPrefs, setLocalPrefs] = useState<LocalPrefs>(() => loadLocalPrefs());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [remoteProfile, setRemoteProfile] = useState<UserProfile | null>(null);

  const [firestoreServices, setFirestoreServices] = useState<ServiceItem[]>([]);
  const [firestoreOffers, setFirestoreOffers] = useState<PromoOffer[]>([]);
  const [firestoreReviews, setFirestoreReviews] = useState<ServiceReview[]>([]);
  const [serviceAreas, setServiceAreas] = useState<ServiceArea[]>([]);
  const [serviceAreasLoaded, setServiceAreasLoaded] = useState(false);
  const [areaRequests, setAreaRequests] = useState<AreaRequest[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [appliances, setAppliances] = useState<ApplianceRecord[]>([]);
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>(
    []
  );
  const [remoteMembership, setRemoteMembership] =
    useState<CustomerMembership | null>(null);
  const [allMemberships, setAllMemberships] = useState<CustomerMembership[]>([]);
  const [firestoreAppConfig, setFirestoreAppConfig] = useState<AppConfigData | null>(
    null
  );
  const [appConfigLoaded, setAppConfigLoaded] = useState(false);
  const [allCustomers, setAllCustomers] = useState<UserProfile[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [technicians, setTechnicians] = useState<TechnicianProfile[]>([]);
  const [technicianAssignedBookings, setTechnicianAssignedBookings] = useState<BookingRecord[]>([]);
  const [warrantyCertificates, setWarrantyCertificates] = useState<WarrantyCertificate[]>([]);
  const [doctorAppointments, setDoctorAppointments] = useState<DoctorAppointment[]>([]);
  const [firestoreHospitals, setFirestoreHospitals] = useState<KeralaHospital[]>([]);
  const [demoMode, setDemoMode] = useState(false);
  const [demoRole, setDemoRole] = useState<'customer' | 'technician'>('customer');
  const [pendingEmailChange, setPendingEmailChange] = useState<string | null>(null);
  const [readNotifIds, setReadNotifIds] = useState<Record<string, boolean>>({});
  const [extraNotifications, setExtraNotifications] = useState<AppNotification[]>(
    INITIAL_NOTIFICATIONS
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [gatewayConfigured, setGatewayConfigured] = useState<boolean | null>(null);
  const [gatewayMode, setGatewayMode] = useState<'test' | 'live' | 'unconfigured'>('unconfigured');
  const [demoPaymentTransactions, setDemoPaymentTransactions] = useState<PaymentTransaction[]>([]);
  const [demoBookingPaymentUpdates, setDemoBookingPaymentUpdates] = useState<
    Record<string, Partial<BookingRecord>>
  >({});

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // Check Razorpay server gateway config once
  useEffect(() => {
    let active = true;
    fetch('/api/payments/config')
      .then((r) => r.json())
      .then((data: { configured?: boolean; mode?: 'test' | 'live' | 'unconfigured' }) => {
        if (active) {
          const configured = Boolean(data.configured);
          setGatewayConfigured(configured);
          setGatewayMode(data.mode || (configured ? 'test' : 'unconfigured'));
        }
      })
      .catch(() => {
        if (active) {
          setGatewayConfigured(false);
          setGatewayMode('unconfigured');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Persist localPrefs to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(localPrefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [localPrefs]);

  // Apply theme class to <html> immediately
  const activeTheme = remoteProfile?.theme || localPrefs.theme;
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'aurora');
    if (activeTheme === 'dark') {
      root.classList.add('dark');
    } else if (activeTheme === 'aurora') {
      root.classList.add('aurora');
    }
  }, [activeTheme]);

  const soundEnabled =
    remoteProfile?.soundEffectsEnabled ?? localPrefs.soundEffectsEnabled;

  const playTap = useCallback(() => {
    triggerHaptic(10);
    playGlassSound(soundEnabled, 'tap');
  }, [soundEnabled]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Public Catalog & AppConfig listeners
  useEffect(() => {
    const unsubServices = onSnapshot(
      collection(db, 'services'),
      (snap) => {
        setFirestoreServices(snap.docs.map((d) => d.data() as ServiceItem));
      },
      (err) => {
        console.warn('Services read notice:', err.message);
      }
    );

    const unsubOffers = onSnapshot(
      collection(db, 'offers'),
      (snap) => {
        setFirestoreOffers(snap.docs.map((d) => d.data() as PromoOffer));
      },
      (err) => {
        console.warn('Offers read notice:', err.message);
      }
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'reviews'), orderBy('createdAt', 'desc')),
      (snap) => {
        setFirestoreReviews(snap.docs.map((d) => d.data() as ServiceReview));
      },
      (err) => {
        console.warn('Reviews read notice:', err.message);
      }
    );

    const unsubServiceAreas = onSnapshot(
      collection(db, 'serviceAreas'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ServiceArea);
        list.sort((a, b) => a.pincode.localeCompare(b.pincode));
        setServiceAreas(list);
        setServiceAreasLoaded(true);
      },
      (err) => {
        setServiceAreasLoaded(true);
        console.warn('Service areas read notice:', err.message);
      }
    );

    const unsubAppConfig = onSnapshot(
      doc(db, 'appConfig', 'global'),
      (snap) => {
        setFirestoreAppConfig(snap.exists() ? (snap.data() as AppConfigData) : null);
        setAppConfigLoaded(true);
      },
      (err) => {
        setAppConfigLoaded(true);
        console.warn('AppConfig read notice:', err.message);
      }
    );

    const unsubKeralaHospitals = onSnapshot(
      collection(db, 'keralaHospitals'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as KeralaHospital);
        list.sort((a, b) => {
          const at = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          return bt - at;
        });
        setFirestoreHospitals(list);
      },
      (err) => {
        console.warn('Kerala hospitals read notice:', err.message);
      }
    );

    return () => {
      unsubServices();
      unsubOffers();
      unsubReviews();
      unsubServiceAreas();
      unsubAppConfig();
      unsubKeralaHospitals();
    };
  }, []);

  // Authenticated user data listeners
  useEffect(() => {
    if (!authReady || !user) {
      setRemoteProfile(null);
      setBookings([]);
      setAppliances([]);
      setPaymentTransactions([]);
      setRemoteMembership(null);
      setAllMemberships([]);
      setAllCustomers([]);
      setSupportTickets([]);
      setAreaRequests([]);
      setTechnicians([]);
      setTechnicianAssignedBookings([]);
      setWarrantyCertificates([]);
      setDoctorAppointments([]);
      return;
    }

    const userRef = doc(db, 'users', user.uid);
    let cancelled = false;

    const ensureProfile = async () => {
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists() && !cancelled && user.emailVerified) {
          await setDoc(userRef, {
            uid: user.uid,
            fullName: (user.displayName || 'SERVEON Customer').slice(0, 80),
            email: (user.email || '').slice(0, 120),
            phone: localPrefs.guestPhone.slice(0, 24),
            photoUrl: (user.photoURL || '').slice(0, 500),
            savedAddresses: localPrefs.savedAddresses.slice(0, 10),
            favouriteServiceIds: localPrefs.favouriteServiceIds.slice(0, 30),
            theme: localPrefs.theme,
            language: localPrefs.language,
            notificationsEnabled: localPrefs.notificationsEnabled,
            bookingUpdatesEnabled: localPrefs.bookingUpdatesEnabled,
            promoNotificationsEnabled: localPrefs.promoNotificationsEnabled,
            soundEffectsEnabled: localPrefs.soundEffectsEnabled,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
      }
    };

    void ensureProfile();

    const unsubProfile = onSnapshot(
      userRef,
      (snap) => {
        if (snap.exists()) {
          const rawData = snap.data() as UserProfile;
          const normalizedAddresses = rawData.savedAddresses?.length
            ? rawData.savedAddresses.map((a) =>
                normalizeSavedAddress(a, rawData.fullName, rawData.phone)
              )
            : [];
          const data: UserProfile = {
            ...rawData,
            savedAddresses: normalizedAddresses,
          };
          setRemoteProfile(data);
          setLocalPrefs((prev) => ({
            ...prev,
            theme: data.theme || prev.theme,
            language: data.language || prev.language,
            notificationsEnabled: data.notificationsEnabled,
            bookingUpdatesEnabled: data.bookingUpdatesEnabled,
            promoNotificationsEnabled: data.promoNotificationsEnabled,
            soundEffectsEnabled: data.soundEffectsEnabled,
            favouriteServiceIds: data.favouriteServiceIds || prev.favouriteServiceIds,
            savedAddresses: normalizedAddresses.length
              ? normalizedAddresses
              : prev.savedAddresses,
          }));
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
      }
    );

    const bookingsQuery = isAdmin
      ? query(collection(db, 'bookings'))
      : query(collection(db, 'bookings'), where('userId', '==', user.uid));

    const unsubBookings = onSnapshot(
      bookingsQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as BookingRecord);
        list.sort((a, b) => {
          const at = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          return bt - at;
        });
        setBookings(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'bookings');
      }
    );

    const appliancesQuery = isAdmin
      ? query(collection(db, 'appliances'))
      : query(collection(db, 'appliances'), where('userId', '==', user.uid));

    const unsubAppliances = onSnapshot(
      appliancesQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as ApplianceRecord);
        list.sort((a, b) => (a.nextServiceDate || '9999').localeCompare(b.nextServiceDate || '9999'));
        setAppliances(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'appliances');
      }
    );

    const txQuery = isAdmin
      ? query(collection(db, 'paymentTransactions'))
      : query(collection(db, 'paymentTransactions'), where('userId', '==', user.uid));

    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as PaymentTransaction);
        list.sort((a, b) => {
          const at = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          return bt - at;
        });
        setPaymentTransactions(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'paymentTransactions');
      }
    );

    const unsubMembership = onSnapshot(
      doc(db, 'memberships', user.uid),
      (snap) => {
        setRemoteMembership(snap.exists() ? (snap.data() as CustomerMembership) : null);
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `memberships/${user.uid}`);
      }
    );

    const ticketsQuery = isAdmin
      ? query(collection(db, 'supportTickets'))
      : query(collection(db, 'supportTickets'), where('userId', '==', user.uid));

    const unsubTickets = onSnapshot(
      ticketsQuery,
      (snap) => {
        setSupportTickets(snap.docs.map((d) => d.data() as SupportTicket));
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'supportTickets');
      }
    );

    const areaRequestsQuery = isAdmin
      ? query(collection(db, 'areaRequests'))
      : query(collection(db, 'areaRequests'), where('userId', '==', user.uid));

    const unsubAreaRequests = onSnapshot(
      areaRequestsQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as AreaRequest);
        list.sort((a, b) => {
          const at = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          return bt - at;
        });
        setAreaRequests(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'areaRequests');
      }
    );

    let unsubCustomers = () => {};
    let unsubAllMemberships = () => {};
    if (isAdmin) {
      unsubCustomers = onSnapshot(
        collection(db, 'users'),
        (snap) => {
          setAllCustomers(snap.docs.map((d) => d.data() as UserProfile));
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'users');
        }
      );

      unsubAllMemberships = onSnapshot(
        collection(db, 'memberships'),
        (snap) => {
          setAllMemberships(snap.docs.map((d) => d.data() as CustomerMembership));
        },
        (err) => {
          handleFirestoreError(err, OperationType.LIST, 'memberships');
        }
      );
    }

    const unsubTechnicians = onSnapshot(
      collection(db, 'technicians'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as TechnicianProfile);
        list.sort((a, b) => Number(b.verifiedByAdmin) - Number(a.verifiedByAdmin));
        setTechnicians(list);
      },
      (err) => {
        console.warn('Technicians read notice:', err.message);
      }
    );

    const warrantyQuery = isAdmin
      ? query(collection(db, 'warrantyCertificates'))
      : query(collection(db, 'warrantyCertificates'), where('userId', '==', user.uid));

    const unsubWarranties = onSnapshot(
      warrantyQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as WarrantyCertificate);
        list.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''));
        setWarrantyCertificates(list);
      },
      (err) => {
        console.warn('Warranty certificates read notice:', err.message);
      }
    );

    const doctorApptQuery = isAdmin
      ? query(collection(db, 'doctorAppointments'))
      : query(collection(db, 'doctorAppointments'), where('userId', '==', user.uid));

    const unsubDoctorAppointments = onSnapshot(
      doctorApptQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as DoctorAppointment);
        list.sort((a, b) => {
          const at = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          return bt - at;
        });
        setDoctorAppointments(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'doctorAppointments');
      }
    );

    let unsubTechJobs = () => {};
    if (user.emailVerified && user.email) {
      unsubTechJobs = onSnapshot(
        query(collection(db, 'bookings'), where('assignedTechnicianEmail', '==', user.email)),
        (snap) => {
          const list = snap.docs.map((d) => d.data() as BookingRecord);
          list.sort((a, b) => {
            const at = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
            return bt - at;
          });
          setTechnicianAssignedBookings(list);
        },
        (err) => {
          console.warn('Technician assigned bookings read notice:', err.message);
        }
      );
    }

    return () => {
      cancelled = true;
      unsubProfile();
      unsubBookings();
      unsubAppliances();
      unsubTx();
      unsubMembership();
      unsubTickets();
      unsubAreaRequests();
      unsubCustomers();
      unsubAllMemberships();
      unsubTechnicians();
      unsubWarranties();
      unsubDoctorAppointments();
      unsubTechJobs();
    };
  }, [authReady, user, isAdmin]);

  // Seed default appConfig when Admin logs in and none exists
  const adminSaveAppConfig = useCallback(
    async (next: Omit<AppConfigData, 'updatedAt'>) => {
      if (!isAdmin) return;
      try {
        await setDoc(doc(db, 'appConfig', 'global'), {
          id: 'global',
          membershipPlans: next.membershipPlans,
          enabledPaymentMethods: next.enabledPaymentMethods,
          cashAfterServiceEnabled: Boolean(next.cashAfterServiceEnabled),
          reminderIntervalsDays: next.reminderIntervalsDays,
          pricingRules: next.pricingRules || DEFAULT_PRICING_RULES,
          healthCheckupPackages:
            next.healthCheckupPackages || DEFAULT_HEALTH_CHECKUP_PACKAGES,
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        showToast('Platform membership, payment, pricing & Home Care configuration saved.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'appConfig/global');
      }
    },
    [isAdmin, soundEnabled, showToast]
  );

  useEffect(() => {
    if (isAdmin && authReady && appConfigLoaded && !firestoreAppConfig) {
      void adminSaveAppConfig({
        id: DEFAULT_APP_CONFIG.id,
        membershipPlans: DEFAULT_APP_CONFIG.membershipPlans,
        enabledPaymentMethods: DEFAULT_APP_CONFIG.enabledPaymentMethods,
        cashAfterServiceEnabled: DEFAULT_APP_CONFIG.cashAfterServiceEnabled,
        reminderIntervalsDays: DEFAULT_APP_CONFIG.reminderIntervalsDays,
        pricingRules: DEFAULT_APP_CONFIG.pricingRules,
        healthCheckupPackages: DEFAULT_APP_CONFIG.healthCheckupPackages,
      });
    }
  }, [isAdmin, authReady, appConfigLoaded, firestoreAppConfig, adminSaveAppConfig]);

  // Seed starter Service Areas into Firestore
  const adminSeedStarterServiceAreas = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const batch = writeBatch(db);
      for (const area of DEFAULT_SERVICE_AREAS) {
        batch.set(doc(db, 'serviceAreas', area.pincode), {
          ...area,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      try {
        localStorage.setItem(AREAS_SEEDED_KEY, 'true');
      } catch {
        // Ignore storage errors
      }
      showToast('Starter service area PIN codes synchronized to Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'serviceAreas');
    }
  }, [isAdmin, showToast]);

  // Seed Firestore catalog once when admin connects and catalog is empty
  const adminSeedCatalog = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const batch = writeBatch(db);
      for (const srv of DEFAULT_SERVICES) {
        const ref = doc(db, 'services', srv.id);
        batch.set(ref, {
          id: srv.id,
          name: srv.name.slice(0, 80),
          categoryGroup: srv.categoryGroup,
          tagline: srv.tagline.slice(0, 140),
          description: srv.description.slice(0, 500),
          imageUrl: srv.imageUrl.slice(0, 300),
          startingPrice: Number(srv.startingPrice),
          rating: Number(srv.rating),
          reviewCount: Number(srv.reviewCount),
          durationEstimate: srv.durationEstimate.slice(0, 40),
          isActive: srv.isActive,
          subServices: srv.subServices,
          updatedAt: serverTimestamp(),
        });
      }
      for (const offer of DEFAULT_OFFERS) {
        batch.set(doc(db, 'offers', offer.id), offer);
      }
      await batch.commit();
      showToast('Service catalog & prices synchronized to Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'services');
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    if (isAdmin && firestoreServices.length === 0 && authReady) {
      void adminSeedCatalog();
    }
  }, [isAdmin, firestoreServices.length, authReady, adminSeedCatalog]);

  useEffect(() => {
    if (!isAdmin || !authReady || !serviceAreasLoaded) return;
    let alreadySeeded = false;
    try {
      alreadySeeded = localStorage.getItem(AREAS_SEEDED_KEY) === 'true';
    } catch {
      alreadySeeded = false;
    }
    if (serviceAreas.length === 0 && !alreadySeeded) {
      void adminSeedStarterServiceAreas();
    }
  }, [
    isAdmin,
    authReady,
    serviceAreasLoaded,
    serviceAreas.length,
    adminSeedStarterServiceAreas,
  ]);

  const appConfig: AppConfigData = useMemo(() => {
    if (!firestoreAppConfig) return DEFAULT_APP_CONFIG;
    const mergedPlans = (
      firestoreAppConfig.membershipPlans?.length > 0
        ? firestoreAppConfig.membershipPlans
        : DEFAULT_APP_CONFIG.membershipPlans
    ).map((p) => {
      const base = DEFAULT_MEMBERSHIP_PLANS.find((d) => d.id === p.id) || DEFAULT_MEMBERSHIP_PLANS[0];
      return {
        ...base,
        ...p,
        doctorDiscountPercent:
          typeof p.doctorDiscountPercent === 'number'
            ? p.doctorDiscountPercent
            : base.doctorDiscountPercent,
        includedDoctorConsultations:
          typeof p.includedDoctorConsultations === 'number'
            ? p.includedDoctorConsultations
            : base.includedDoctorConsultations,
        priorityDoctorAccess:
          typeof p.priorityDoctorAccess === 'boolean'
            ? p.priorityDoctorAccess
            : base.priorityDoctorAccess,
        providerCoveredFreeConsultation:
          typeof p.providerCoveredFreeConsultation === 'boolean'
            ? p.providerCoveredFreeConsultation
            : base.providerCoveredFreeConsultation,
        acDiscountPercent:
          typeof p.acDiscountPercent === 'number' ? p.acDiscountPercent : base.acDiscountPercent,
        fridgeWasherDiscountPercent:
          typeof p.fridgeWasherDiscountPercent === 'number'
            ? p.fridgeWasherDiscountPercent
            : base.fridgeWasherDiscountPercent,
        installationDiscountPercent:
          typeof p.installationDiscountPercent === 'number'
            ? p.installationDiscountPercent
            : base.installationDiscountPercent,
        renewalTerms: p.renewalTerms || base.renewalTerms,
      };
    });
    return {
      id: 'global',
      membershipPlans: mergedPlans,
      enabledPaymentMethods:
        firestoreAppConfig.enabledPaymentMethods?.length > 0
          ? firestoreAppConfig.enabledPaymentMethods
          : DEFAULT_APP_CONFIG.enabledPaymentMethods,
      cashAfterServiceEnabled:
        typeof firestoreAppConfig.cashAfterServiceEnabled === 'boolean'
          ? firestoreAppConfig.cashAfterServiceEnabled
          : true,
      reminderIntervalsDays: {
        ...DEFAULT_APP_CONFIG.reminderIntervalsDays,
        ...(firestoreAppConfig.reminderIntervalsDays || {}),
      },
      pricingRules:
        firestoreAppConfig.pricingRules && firestoreAppConfig.pricingRules.length > 0
          ? firestoreAppConfig.pricingRules
          : DEFAULT_PRICING_RULES,
      healthCheckupPackages:
        firestoreAppConfig.healthCheckupPackages &&
        firestoreAppConfig.healthCheckupPackages.length > 0
          ? firestoreAppConfig.healthCheckupPackages
          : DEFAULT_HEALTH_CHECKUP_PACKAGES,
      updatedAt: firestoreAppConfig.updatedAt,
    };
  }, [firestoreAppConfig]);

  const services = useMemo(() => {
    if (firestoreServices.length > 0) {
      const map = new window.Map<string, ServiceItem>();
      for (const base of DEFAULT_SERVICES) {
        map.set(base.id, base);
      }
      for (const fsItem of firestoreServices) {
        const fallback = map.get(fsItem.id);
        const resolvedImage =
          fsItem.imageUrl && !fsItem.imageUrl.startsWith('/src/assets/images/')
            ? fsItem.imageUrl
            : fallback?.imageUrl || fsItem.imageUrl;
        map.set(fsItem.id, {
          ...fsItem,
          imageUrl: resolvedImage,
          applianceTypes:
            fsItem.applianceTypes ||
            fallback?.applianceTypes || ['Standard Model', 'Premium Model'],
        });
      }
      return Array.from(map.values());
    }
    return DEFAULT_SERVICES;
  }, [firestoreServices]);

  const offers = useMemo(() => {
    return firestoreOffers.length > 0 ? firestoreOffers : DEFAULT_OFFERS;
  }, [firestoreOffers]);

  const reviews = useMemo(() => {
    return [...firestoreReviews, ...DEFAULT_REVIEWS];
  }, [firestoreReviews]);

  const profile: UserProfile = useMemo(() => {
    if (remoteProfile) {
      return {
        ...remoteProfile,
        familyMembers: Array.isArray(remoteProfile.familyMembers)
          ? remoteProfile.familyMembers
          : [],
        email: (user?.emailVerified && user.email) ? user.email : remoteProfile.email,
      };
    }
    return {
      uid: user?.uid || 'guest',
      fullName: user?.displayName || localPrefs.guestName,
      email: user?.email || 'Not signed in',
      phone: localPrefs.guestPhone,
      photoUrl: user?.photoURL || '',
      savedAddresses: localPrefs.savedAddresses,
      familyMembers: [],
      favouriteServiceIds: localPrefs.favouriteServiceIds,
      theme: localPrefs.theme,
      language: localPrefs.language,
      notificationsEnabled: localPrefs.notificationsEnabled,
      bookingUpdatesEnabled: localPrefs.bookingUpdatesEnabled,
      promoNotificationsEnabled: localPrefs.promoNotificationsEnabled,
      soundEffectsEnabled: localPrefs.soundEffectsEnabled,
    };
  }, [remoteProfile, user, localPrefs]);

  // Auto-sync verified Firebase Auth email to Firestore profile if changed
  useEffect(() => {
    if (
      authReady &&
      user &&
      user.emailVerified &&
      user.email &&
      remoteProfile &&
      remoteProfile.email !== user.email
    ) {
      void updateDoc(doc(db, 'users', user.uid), {
        email: user.email.slice(0, 120),
        updatedAt: serverTimestamp(),
      }).catch(() => {
        // Ignore silent sync error
      });
    }
  }, [authReady, user, remoteProfile]);

  const membership: CustomerMembership = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (remoteMembership && remoteMembership.status === 'active') {
      const isPaid = remoteMembership.tier !== 'free';
      const stillValid =
        !isPaid ||
        !remoteMembership.validUntil ||
        new Date(`${remoteMembership.validUntil.slice(0, 10)}T23:59:59`).getTime() >=
          Date.now();
      if (stillValid) {
        return remoteMembership;
      }
      return {
        ...remoteMembership,
        status: 'expired',
        discountPercent: 0,
        priorityBooking: false,
      };
    }
    return {
      userId: user?.uid || 'guest',
      customerName: profile.fullName,
      customerEmail: user?.email || '',
      tier: 'free',
      status: 'active',
      validFrom: todayIso,
      validUntil: '',
      renewalDate: '',
      discountPercent: 0,
      priorityBooking: false,
      lastTransactionId: '',
    };
  }, [remoteMembership, user, profile.fullName]);

  const activeMembershipPlan: MembershipPlanConfig = useMemo(() => {
    return (
      appConfig.membershipPlans.find((p) => p.id === membership.tier) ||
      DEFAULT_MEMBERSHIP_PLANS[0]
    );
  }, [appConfig.membershipPlans, membership.tier]);

  const consultationsUsedThisPeriod = useMemo(() => {
    if (membership.tier === 'free' || membership.status !== 'active') return 0;
    const validFrom = membership.validFrom || '1970-01-01';
    return doctorAppointments.filter(
      (apt) =>
        apt.status !== 'cancelled' &&
        (apt.plusDiscountApplied || apt.priorityApplied) &&
        (apt.appointmentDate || '') >= validFrom
    ).length;
  }, [doctorAppointments, membership.status, membership.tier, membership.validFrom]);

  const consultationsRemaining = useMemo(() => {
    if (membership.tier === 'free' || membership.status !== 'active') return 0;
    const limit = activeMembershipPlan.includedDoctorConsultations || 0;
    return Math.max(0, limit - consultationsUsedThisPeriod);
  }, [
    membership.tier,
    membership.status,
    activeMembershipPlan.includedDoctorConsultations,
    consultationsUsedThisPeriod,
  ]);

  const getServiceMemberDiscountPercent = useCallback(
    (serviceId: string, subServiceName = '') => {
      if (membership.status !== 'active' || membership.tier === 'free') return 0;
      const lowerSub = subServiceName.toLowerCase();
      if (
        lowerSub.includes('install') ||
        lowerSub.includes('uninstall') ||
        serviceId === 'tv-installation' ||
        serviceId === 'cctv'
      ) {
        return activeMembershipPlan.installationDiscountPercent || activeMembershipPlan.discountPercent;
      }
      if (serviceId === 'air-conditioner') {
        return activeMembershipPlan.acDiscountPercent || activeMembershipPlan.discountPercent;
      }
      if (serviceId === 'refrigerator' || serviceId === 'washing-machine') {
        return (
          activeMembershipPlan.fridgeWasherDiscountPercent ||
          activeMembershipPlan.discountPercent
        );
      }
      return activeMembershipPlan.discountPercent;
    },
    [membership.status, membership.tier, activeMembershipPlan]
  );

  const getDoctorDiscountPreview = useCallback(
    (doctor: KeralaDoctor): DoctorDiscountPreview => {
      const baseFeeINR = Math.max(0, Number(doctor.consultationFeeINR) || 0);
      const isActivePlus = membership.status === 'active' && membership.tier !== 'free';
      const plusEligible = Boolean(
        doctor.credentialsVerified && doctor.participatesInPlus !== false
      );
      if (!isActivePlus || !plusEligible) {
        return {
          baseFeeINR,
          discountPercent: 0,
          discountAmountINR: 0,
          finalFeeINR: baseFeeINR,
          coveredByProviderFree: false,
          quotaApplies: false,
          plusEligible,
        };
      }
      const quotaApplies = consultationsRemaining > 0;
      if (
        doctor.providerCoveredFreeConsultation === true &&
        activeMembershipPlan.providerCoveredFreeConsultation === true &&
        quotaApplies
      ) {
        return {
          baseFeeINR,
          discountPercent: 100,
          discountAmountINR: baseFeeINR,
          finalFeeINR: 0,
          coveredByProviderFree: true,
          quotaApplies: true,
          plusEligible: true,
        };
      }
      const pct = quotaApplies
        ? Math.max(
            0,
            Math.min(
              100,
              Math.max(
                activeMembershipPlan.doctorDiscountPercent || 0,
                doctor.memberDiscountPercent || 0
              )
            )
          )
        : 0;
      const discountAmountINR = Math.round((baseFeeINR * pct) / 100);
      return {
        baseFeeINR,
        discountPercent: pct,
        discountAmountINR,
        finalFeeINR: Math.max(0, baseFeeINR - discountAmountINR),
        coveredByProviderFree: false,
        quotaApplies,
        plusEligible: true,
      };
    },
    [membership.status, membership.tier, consultationsRemaining, activeMembershipPlan]
  );

  // Dynamic maintenance reminder notifications generated from real user appliances
  const notifications: AppNotification[] = useMemo(() => {
    const userAppliances = user
      ? appliances.filter((a) => a.userId === user.uid && a.remindersEnabled)
      : [];
    const reminderAlerts: AppNotification[] = [];
    for (const appItem of userAppliances) {
      const targetDate = appItem.customReminderDate || appItem.nextServiceDate;
      if (!targetDate) continue;
      const delta = daysUntilIso(targetDate);
      if (delta <= 14) {
        const id = `rem-${appItem.id}-${targetDate}`;
        reminderAlerts.push({
          id,
          title:
            delta < 0
              ? `Overdue: ${appItem.name}`
              : delta === 0
              ? `Due Today: ${appItem.name}`
              : `Upcoming Care (${delta}d): ${appItem.name}`,
          body:
            delta < 0
              ? `Recommended maintenance was ${Math.abs(delta)} day(s) ago (${targetDate}). Book in Home Care.`
              : `Scheduled maintenance date is ${targetDate}.`,
          timeLabel: delta < 0 ? 'Overdue' : delta === 0 ? 'Today' : `In ${delta}d`,
          unread: !readNotifIds[id],
          type: 'reminder',
        });
      }
    }
    const merged = [...reminderAlerts, ...extraNotifications].map((n) => ({
      ...n,
      unread: n.unread && !readNotifIds[n.id],
    }));
    return merged;
  }, [appliances, user, extraNotifications, readNotifIds]);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    try {
      const res = await signInWithPopup(auth, googleProvider);
      playGlassSound(soundEnabled, 'success');
      triggerHaptic([12, 30, 12]);
      setSignInOpen(false);
      showToast(`Signed in as ${res.user.displayName || res.user.email}`);
      return res.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      showToast(
        msg.includes('popup')
          ? 'Popup was blocked or closed. Please allow popups and try again.'
          : msg
      );
      return null;
    }
  }, [showToast, soundEnabled]);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      showToast('Signed out of SERVEON.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to sign out.');
    }
  }, [showToast]);

  const syncUserPatch = useCallback(
    async (patch: Record<string, unknown>) => {
      if (!user || !user.emailVerified) return;
      const ref = doc(db, 'users', user.uid);
      try {
        await updateDoc(ref, {
          ...patch,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user]
  );

  const setTheme = useCallback(
    async (theme: ThemeMode) => {
      playTap();
      setLocalPrefs((prev) => ({ ...prev, theme }));
      await syncUserPatch({ theme });
      showToast(
        theme === 'light'
          ? 'Light Glass theme applied'
          : theme === 'dark'
          ? 'Dark Glass theme applied'
          : 'Aurora Glass theme applied'
      );
    },
    [playTap, syncUserPatch, showToast]
  );

  const updatePreferences = useCallback(
    async (
      patch: Partial<
        Pick<
          UserProfile,
          | 'language'
          | 'notificationsEnabled'
          | 'bookingUpdatesEnabled'
          | 'promoNotificationsEnabled'
          | 'soundEffectsEnabled'
        >
      >
    ) => {
      triggerHaptic(8);
      setLocalPrefs((prev) => ({ ...prev, ...patch }));
      await syncUserPatch(patch);
    },
    [syncUserPatch]
  );

  const requestEmailChangeVerification = useCallback(
    async (rawEmail: string) => {
      if (!auth.currentUser || !user) {
        setSignInOpen(true);
        throw new Error('Please sign in first to update your account email.');
      }
      const cleanEmail = rawEmail.trim().toLowerCase();
      const emailRegex = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
      if (!emailRegex.test(cleanEmail)) {
        throw new Error('Please enter a valid email address format.');
      }
      if (!cleanEmail.endsWith('@gmail.com') && !cleanEmail.endsWith('@googlemail.com')) {
        throw new Error('Please enter a valid Gmail address (@gmail.com).');
      }
      if (cleanEmail === (auth.currentUser.email || '').toLowerCase()) {
        throw new Error('New Gmail address must be different from your current email.');
      }

      try {
        await verifyBeforeUpdateEmail(auth.currentUser, cleanEmail);
        setPendingEmailChange(cleanEmail);
        playGlassSound(soundEnabled, 'success');
        showToast(`Verification link sent to ${cleanEmail}. Please open your Gmail inbox to verify.`);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/requires-recent-login') {
          await reauthenticateWithPopup(auth.currentUser, googleProvider);
          await verifyBeforeUpdateEmail(auth.currentUser, cleanEmail);
          setPendingEmailChange(cleanEmail);
          playGlassSound(soundEnabled, 'success');
          showToast(`Verification link sent to ${cleanEmail}. Check your Gmail inbox.`);
          return;
        }
        if (code === 'auth/email-already-in-use') {
          throw new Error('That Gmail address is already associated with another SERVEON account.');
        }
        if (code === 'auth/operation-not-allowed') {
          throw new Error(
            'Email update verification requires Email Enumeration Protection adjustments or passwordless email-change enabled in Firebase Console. Your previous email remains unchanged.'
          );
        }
        throw new Error(
          err instanceof Error
            ? err.message
            : 'Unable to send email verification link. Your previous email remains unchanged.'
        );
      }
    },
    [user, soundEnabled, showToast]
  );

  const confirmVerifiedEmailUpdate = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser || !pendingEmailChange) return false;
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
    } catch {
      throw new Error(
        'Session refreshed on the server after verification. Please sign in again with your new Gmail to load it everywhere.'
      );
    }

    const updatedAuthEmail = (auth.currentUser.email || '').trim();
    if (updatedAuthEmail.toLowerCase() !== pendingEmailChange.toLowerCase()) {
      return false;
    }

    try {
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        email: updatedAuthEmail.slice(0, 120),
        updatedAt: serverTimestamp(),
      });

      const myActiveBookings = bookings.filter((b) => b.userId === auth.currentUser?.uid && !b.isDemoPreview);
      if (myActiveBookings.length > 0) {
        const batch = writeBatch(db);
        myActiveBookings.slice(0, 20).forEach((b) => {
          batch.update(doc(db, 'bookings', b.id), {
            customerEmail: updatedAuthEmail.slice(0, 120),
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }

      setUser(auth.currentUser);
      setPendingEmailChange(null);
      playGlassSound(soundEnabled, 'success');
      triggerHaptic([12, 28, 12]);
      showToast(`Email verified and updated to ${updatedAuthEmail}!`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
      return false;
    }
  }, [pendingEmailChange, bookings, soundEnabled, showToast]);

  const cancelPendingEmailChange = useCallback(() => {
    setPendingEmailChange(null);
  }, []);

  const updateProfileDetails = useCallback(
    async (patch: { fullName: string; phone: string; photoUrl?: string }) => {
      const fullName = patch.fullName.trim().slice(0, 80) || 'SERVEON Customer';
      const phone = patch.phone.trim().slice(0, 24);
      const photoUrl = (patch.photoUrl || '').trim().slice(0, 500);

      setLocalPrefs((prev) => ({
        ...prev,
        guestName: fullName,
        guestPhone: phone,
      }));
      await syncUserPatch({ fullName, phone, photoUrl });
      playGlassSound(soundEnabled, 'success');
      showToast('Profile updated');
    },
    [syncUserPatch, soundEnabled, showToast]
  );

  const saveAddresses = useCallback(
    async (addresses: SavedAddress[]) => {
      const trimmed = addresses
        .slice(0, 10)
        .map((addr) => normalizeSavedAddress(addr, profile.fullName, profile.phone));
      if (trimmed.length > 0 && !trimmed.some((a) => a.isDefault)) {
        trimmed[0] = { ...trimmed[0], isDefault: true };
      }
      setLocalPrefs((prev) => ({ ...prev, savedAddresses: trimmed }));
      await syncUserPatch({ savedAddresses: trimmed });
      showToast('Saved addresses updated');
    },
    [profile.fullName, profile.phone, syncUserPatch, showToast]
  );

  const saveFamilyMembers = useCallback(
    async (members: FamilyMember[]) => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Sign in with Google to save family member profiles.');
      }
      const sanitized = members.slice(0, 8).map((m) => ({
        id: (m.id || `fam-${Date.now()}`).slice(0, 48),
        fullName: m.fullName.trim().slice(0, 80),
        relation: m.relation.trim().slice(0, 32),
        age: Math.max(0, Math.min(120, Math.round(Number(m.age) || 0))),
        phone: (m.phone || '').trim().slice(0, 24),
        bloodGroup: (m.bloodGroup || '').trim().slice(0, 12),
      }));
      await syncUserPatch({ familyMembers: sanitized });
      playGlassSound(soundEnabled, 'success');
      showToast('Family profiles updated.');
    },
    [user, syncUserPatch, soundEnabled, showToast]
  );

  const toggleFavouriteService = useCallback(
    async (serviceId: string) => {
      playTap();
      const exists = profile.favouriteServiceIds.includes(serviceId);
      const next = exists
        ? profile.favouriteServiceIds.filter((id) => id !== serviceId)
        : [...profile.favouriteServiceIds, serviceId].slice(0, 30);
      setLocalPrefs((prev) => ({ ...prev, favouriteServiceIds: next }));
      await syncUserPatch({ favouriteServiceIds: next });
      showToast(exists ? 'Removed from favourites' : 'Saved to favourites');
    },
    [playTap, profile.favouriteServiceIds, syncUserPatch, showToast]
  );

  const setSelectedCity = useCallback((city: string) => {
    setLocalPrefs((prev) => ({ ...prev, city }));
  }, []);

  const addRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setLocalPrefs((prev) => ({
      ...prev,
      recentSearches: [
        clean,
        ...prev.recentSearches.filter((t) => t !== clean),
      ].slice(0, 5),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    const updates: Record<string, boolean> = {};
    for (const n of notifications) {
      updates[n.id] = true;
    }
    setReadNotifIds((prev) => ({ ...prev, ...updates }));
    setExtraNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  }, [notifications]);

  const clearLocalCache = useCallback(() => {
    localStorage.removeItem(LS_KEY);
    setLocalPrefs(loadLocalPrefs());
    showToast('Local cache & offline preferences reset.');
  }, [showToast]);

  const setCheckedPincode = useCallback((pincode: string) => {
    setLocalPrefs((prev) => ({
      ...prev,
      checkedPincode: pincode.replace(/\D/g, '').slice(0, 6),
    }));
  }, []);

  const checkPincodeAvailability = useCallback(
    (rawPin: string): PincodeAvailabilityResult => {
      const cleanPin = rawPin.replace(/\D/g, '').slice(0, 6);
      if (!validateIndianPincode(cleanPin)) {
        return {
          pincode: cleanPin,
          valid: false,
          available: false,
          reason: 'invalid_format',
          area: null,
          supportedServices: [],
        };
      }

      const area = serviceAreas.find((a) => a.pincode === cleanPin) || null;
      if (!area) {
        return {
          pincode: cleanPin,
          valid: true,
          available: false,
          reason: 'not_covered',
          area: null,
          supportedServices: [],
        };
      }

      if (!area.isActive) {
        return {
          pincode: cleanPin,
          valid: true,
          available: false,
          reason: 'inactive',
          area,
          supportedServices: [],
        };
      }

      if (area.technicianStatus === 'unavailable') {
        return {
          pincode: cleanPin,
          valid: true,
          available: false,
          reason: 'no_technicians',
          area,
          supportedServices: [],
        };
      }

      const supportedServices = services.filter(
        (srv) => srv.isActive && area.supportedServiceIds.includes(srv.id)
      );

      if (supportedServices.length === 0) {
        return {
          pincode: cleanPin,
          valid: true,
          available: false,
          reason: 'no_services',
          area,
          supportedServices: [],
        };
      }

      return {
        pincode: cleanPin,
        valid: true,
        available: true,
        reason: 'available',
        area,
        supportedServices,
      };
    },
    [serviceAreas, services]
  );

  const submitAreaInterestRequest = useCallback(
    async (input: SubmitAreaRequestInput): Promise<AreaRequest> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Please sign in with Google to register a Notify Me request.');
      }

      const cleanPin = input.pincode.replace(/\D/g, '').slice(0, 6);
      if (!validateIndianPincode(cleanPin)) {
        throw new Error('Please enter a valid 6-digit Indian PIN code.');
      }

      const id = `REQ-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const payload = {
        id,
        userId: user.uid,
        pincode: cleanPin,
        state: (input.state || '').trim().slice(0, 80),
        district: (input.district || '').trim().slice(0, 80),
        city: (input.city || '').trim().slice(0, 80),
        customerName: (
          input.customerName ||
          profile.fullName ||
          user.displayName ||
          'Customer'
        )
          .trim()
          .slice(0, 80),
        customerEmail: (user.email || '').slice(0, 120),
        customerPhone: (input.customerPhone || profile.phone || '')
          .trim()
          .slice(0, 24),
        requestedServiceId: (input.requestedServiceId || '').trim().slice(0, 64),
        requestedServiceName: (
          input.requestedServiceName || 'All Home Services'
        )
          .trim()
          .slice(0, 80),
        notes: (input.notes || '').trim().slice(0, 300),
        status: 'waiting' as const,
        createdAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'areaRequests', id), payload);
        playGlassSound(soundEnabled, 'success');
        triggerHaptic([12, 25, 12]);
        showToast(`Notify Me registered for PIN ${cleanPin}`);
        return {
          ...payload,
          createdAt: new Date(),
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `areaRequests/${id}`);
      }
    },
    [user, profile.fullName, profile.phone, soundEnabled, showToast]
  );

  const createBooking = useCallback(
    async (input: CreateBookingInput): Promise<BookingRecord> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Please sign in with Google to confirm a real booking.');
      }

      const cleanPin = input.pincode.trim();
      if (!validateIndianPincode(cleanPin)) {
        throw new Error('Please provide a valid 6-digit Indian PIN code.');
      }

      const availability = checkPincodeAvailability(cleanPin);
      if (!availability.available || !availability.area) {
        throw new Error(
          `SERVEON is not currently active in PIN ${cleanPin}. Please choose an active service area or tap Notify Me.`
        );
      }
      if (!availability.area.supportedServiceIds.includes(input.service.id)) {
        throw new Error(
          `${input.service.name} is not currently offered in PIN ${cleanPin}.`
        );
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      if (input.preferredDate < todayIso) {
        throw new Error('Please choose today or an upcoming date for your booking.');
      }

      if (input.preferredDate === todayIso) {
        const slotStartHourMap: Record<string, number> = {
          '09:00 AM – 11:00 AM': 11,
          '11:30 AM – 01:30 PM': 13.5,
          '02:00 PM – 04:00 PM': 16,
          '04:30 PM – 06:30 PM': 18.5,
          '07:00 PM – 08:30 PM': 20.5,
        };
        const slotEndHour = slotStartHourMap[input.timeSlot];
        const currentHour = new Date().getHours() + new Date().getMinutes() / 60;
        if (slotEndHour && currentHour >= slotEndHour - 0.5) {
          throw new Error(
            `The "${input.timeSlot}" slot for today has already passed or closes shortly. Please select a later slot or tomorrow.`
          );
        }
      }

      const duplicateSlot = bookings.find(
        (b) =>
          b.userId === user.uid &&
          !b.isDemoPreview &&
          b.status !== 'cancelled' &&
          b.status !== 'completed' &&
          b.preferredDate === input.preferredDate &&
          b.timeSlot === input.timeSlot
      );
      if (duplicateSlot) {
        throw new Error(
          `You already have an active booking (${duplicateSlot.id} · ${duplicateSlot.serviceName}) scheduled for ${input.preferredDate} at ${input.timeSlot}. Please pick another slot to avoid double-booking.`
        );
      }

      const id = `SRV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const invoiceNumber = `INV-${id}`;
      const payload = {
        id,
        userId: user.uid,
        customerName: (
          input.customerName ||
          profile.fullName ||
          user.displayName ||
          'Customer'
        )
          .trim()
          .slice(0, 80),
        customerEmail: (user.email || '').slice(0, 120),
        customerPhone: (
          input.customerPhone ||
          profile.phone ||
          '+91 98450 00000'
        ).slice(0, 24),
        serviceId: input.service.id.slice(0, 64),
        serviceName: input.service.name.slice(0, 80),
        subServiceName: input.subServiceName.slice(0, 100),
        applianceOrCleaningType: (input.applianceOrCleaningType || 'Standard').slice(
          0,
          100
        ),
        applianceBrand: (input.applianceBrand || '').trim().slice(0, 60),
        problemDescription: (
          input.problemDescription || 'Standard doorstep service request'
        ).slice(0, 800),
        photoUrls: input.photoUrls.slice(0, 4),
        addressLabel: (input.addressLabel || 'Home').slice(0, 40),
        addressLine: input.addressLine.trim().slice(0, 240),
        city: (input.city.trim() || 'Bengaluru').slice(0, 80),
        district: (input.district.trim() || 'Bangalore Urban').slice(0, 80),
        state: (input.state.trim() || 'Karnataka').slice(0, 80),
        landmark: (input.landmark || '').trim().slice(0, 120),
        pincode: cleanPin.slice(0, 12),
        preferredDate: input.preferredDate.slice(0, 20),
        timeSlot: input.timeSlot.slice(0, 40),
        minimumPrice: Number(input.minimumPrice),
        additionalCharges: 0,
        discountAmount: Number(input.discountAmount),
        memberDiscountAmount: Number(input.memberDiscountAmount || 0),
        promoCode: input.promoCode.trim().slice(0, 30),
        estimatedTotal: Number(input.estimatedTotal),
        estimateApproved: Boolean(input.estimateApproved),
        ...(input.estimatorBreakdown ? { estimatorBreakdown: input.estimatorBreakdown } : {}),
        status: 'received' as const,
        assignedTechnicianId: '',
        assignedTechnicianEmail: '',
        technicianName: '',
        technicianPhone: '',
        technicianPhotoUrl: '',
        technicianLat: null,
        technicianLng: null,
        locationSharingActive: false,
        locationUpdatedAt: '',
        customerLat: null,
        customerLng: null,
        paymentStatus: 'pending' as const,
        paymentMethod: '',
        transactionId: '',
        receiptNumber: '',
        invoiceNumber,
        partsReplaced: '',
        warrantyInfo: '30-Day Workmanship Warranty',
        warrantyCertificateId: '',
        applianceId: (input.applianceId || '').slice(0, 64),
        rating: 0,
        reviewText: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'bookings', id), payload);
        playGlassSound(soundEnabled, 'success');
        triggerHaptic([15, 35, 15]);
        setExtraNotifications((prev) => [
          {
            id: `notif-${id}`,
            title: `Booking Confirmed · ${id}`,
            body: `${input.subServiceName} scheduled for ${input.preferredDate} (${input.timeSlot}).`,
            timeLabel: 'Just now',
            unread: true,
            type: 'booking',
          },
          ...prev,
        ]);
        return {
          ...payload,
          paymentMethod: '',
          createdAt: new Date(),
          updatedAt: new Date(),
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `bookings/${id}`);
      }
    },
    [
      user,
      bookings,
      profile.fullName,
      profile.phone,
      soundEnabled,
      checkPincodeAvailability,
    ]
  );

  const cancelBooking = useCallback(
    async (bookingId: string) => {
      try {
        await updateDoc(doc(db, 'bookings', bookingId), {
          status: 'cancelled',
          locationSharingActive: false,
          updatedAt: serverTimestamp(),
        });
        showToast(`Booking ${bookingId} cancelled.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
      }
    },
    [showToast]
  );

  const respondToExtraWorkQuote = useCallback(
    async (booking: BookingRecord, decision: 'approved' | 'rejected') => {
      if (!user || !booking.extraWorkQuote || booking.extraWorkQuote.status !== 'pending') return;
      const quoteAmt = Math.max(0, Number(booking.extraWorkQuote.amount || 0));
      const nextAdditional =
        decision === 'approved' ? booking.additionalCharges + quoteAmt : booking.additionalCharges;
      const nextTotal =
        decision === 'approved' ? booking.estimatedTotal + quoteAmt : booking.estimatedTotal;

      try {
        await updateDoc(doc(db, 'bookings', booking.id), {
          extraWorkQuote: {
            ...booking.extraWorkQuote,
            status: decision,
            updatedAt: new Date().toISOString(),
          },
          additionalCharges: nextAdditional,
          estimatedTotal: nextTotal,
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, decision === 'approved' ? 'success' : 'tap');
        showToast(
          decision === 'approved'
            ? `Approved extra work (+₹${quoteAmt}). Updated total: ₹${nextTotal}`
            : 'Extra work quote declined. Original estimate preserved.'
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
      }
    },
    [user, soundEnabled, showToast]
  );

  const updateCustomerBookingMeta = useCallback(
    async (
      bookingId: string,
      patch: {
        customerLat?: number | null;
        customerLng?: number | null;
        applianceId?: string;
      }
    ) => {
      if (!user || !user.emailVerified) return;
      try {
        await updateDoc(doc(db, 'bookings', bookingId), {
          ...patch,
          updatedAt: serverTimestamp(),
        });
        showToast('Booking details updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
      }
    },
    [user, showToast]
  );

  const runRazorpayCheckout = useCallback(
    async (params: {
      amountINR: number;
      receipt: string;
      purpose: 'booking' | 'membership' | 'doctor_appointment';
      referenceId: string;
      description: string;
      method: Exclude<PaymentMethodId, 'cash' | 'pay_at_hospital'>;
    }): Promise<{ orderId: string; paymentId: string }> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Sign in with Google to make verified payments.');
      }

      const idToken = await user.getIdToken();
      const orderResp = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          amountINR: params.amountINR,
          receipt: params.receipt,
          purpose: params.purpose,
          referenceId: params.referenceId,
        }),
      });

      const orderData = (await orderResp.json()) as {
        configured?: boolean;
        keyId?: string;
        orderId?: string;
        amount?: number;
        currency?: string;
        error?: string;
      };

      if (!orderResp.ok || !orderData.orderId || !orderData.keyId) {
        throw new Error(
          orderData.error ||
            'Online payment gateway is unavailable. Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Secrets or switch to Digi Fest Demo Mode for presentation.'
        );
      }

      const scriptReady = await loadRazorpayCheckoutScript();
      if (!scriptReady || !window.Razorpay) {
        throw new Error('Unable to load Razorpay Checkout script.');
      }

      const methodPrefill =
        params.method === 'debit_card' || params.method === 'credit_card'
          ? 'card'
          : params.method === 'net_banking'
            ? 'netbanking'
            : params.method === 'wallet'
              ? 'wallet'
              : 'upi';

      const checkoutResult = await new Promise<{
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }>((resolve, reject) => {
        const rzp = new window.Razorpay!({
          key: orderData.keyId!,
          amount: orderData.amount!,
          currency: orderData.currency || 'INR',
          name: 'SERVEON',
          description: params.description,
          order_id: orderData.orderId!,
          prefill: {
            name: profile.fullName,
            email: user.email || '',
            contact: profile.phone,
            method: methodPrefill,
          },
          theme: { color: '#0284c7' },
          handler: (response) => resolve(response),
          modal: {
            ondismiss: () => reject(new Error('Payment window closed before completion.')),
          },
        });
        rzp.on('payment.failed', (evt) => {
          reject(
            new Error(evt.error?.description || 'Payment authorization failed at gateway.')
          );
        });
        rzp.open();
      });

      const verifyResp = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(checkoutResult),
      });

      const verifyData = (await verifyResp.json()) as {
        verified?: boolean;
        orderId?: string;
        paymentId?: string;
        error?: string;
      };

      if (!verifyResp.ok || !verifyData.verified || !verifyData.paymentId) {
        throw new Error(verifyData.error || 'Payment signature verification failed.');
      }

      return {
        orderId: verifyData.orderId || checkoutResult.razorpay_order_id,
        paymentId: verifyData.paymentId || checkoutResult.razorpay_payment_id,
      };
    },
    [user, profile.fullName, profile.phone]
  );

  const simulateDemoPayment = useCallback(
    async (input: SimulateDemoPaymentInput): Promise<PaymentTransaction> => {
      await new Promise((resolve) => setTimeout(resolve, 650));
      const suffix = `${Date.now().toString().slice(-6)}${Math.floor(10 + Math.random() * 89)}`;
      const txId = `TXN-DEMO-${suffix}`;
      const orderId = `order_DIGIFEST_${suffix}`;
      const paymentId = input.outcome === 'successful' ? `pay_DIGIFEST_${suffix}` : '';
      const receiptNumber =
        input.purpose === 'membership'
          ? `DEMO-PLUS-${suffix}`
          : input.purpose === 'doctor_appointment'
            ? `DEMO-DOC-${suffix}`
            : `DEMO-SRV-${suffix}`;

      const serviceCharge =
        input.purpose === 'membership'
          ? input.membershipPlan?.priceINR || 0
          : input.purpose === 'doctor_appointment'
            ? input.doctorAppointment?.originalFeeINR ||
              input.doctorAppointment?.consultationFeeINR ||
              0
            : input.booking?.minimumPrice || 0;

      const additionalCharges =
        input.purpose === 'booking' ? input.booking?.additionalCharges || 0 : 0;

      const discountAmount =
        input.purpose === 'booking'
          ? (input.booking?.discountAmount || 0) + (input.booking?.memberDiscountAmount || 0)
          : input.purpose === 'doctor_appointment'
            ? input.doctorAppointment?.memberDiscountINR || 0
            : 0;

      const finalAmount =
        input.purpose === 'membership'
          ? input.membershipPlan?.priceINR || 0
          : input.purpose === 'doctor_appointment'
            ? input.doctorAppointment?.consultationFeeINR || 0
            : Math.max(0, input.booking?.estimatedTotal || 0);

      const gateway =
        input.method === 'cash'
          ? 'cash_after_service'
          : input.method === 'pay_at_hospital'
            ? 'pay_at_hospital'
            : 'razorpay';

      const status =
        input.outcome === 'failed'
          ? 'failed'
          : input.method === 'cash' || input.method === 'pay_at_hospital'
            ? 'pending'
            : 'successful';

      const tx: PaymentTransaction = {
        id: txId,
        userId: user?.uid || 'demo-user',
        bookingId:
          input.purpose === 'doctor_appointment'
            ? input.doctorAppointment?.id || ''
            : input.purpose === 'booking'
              ? input.booking?.id || ''
              : '',
        purpose: input.purpose,
        membershipPlanId:
          input.purpose === 'membership' ? input.membershipPlan?.id || '' : '',
        method: input.method,
        serviceCharge,
        additionalCharges,
        discountAmount,
        finalAmount,
        currency: 'INR',
        status,
        gateway,
        gatewayOrderId: orderId,
        gatewayPaymentId: paymentId,
        receiptNumber,
        customerName: profile.fullName || 'Digi Fest Guest',
        customerEmail: user?.email || 'digifest-demo@serveon.in',
        refundAmount: 0,
        refundReason: '',
        failureReason:
          input.outcome === 'failed'
            ? input.failureReason ||
              'Simulated Digi Fest gateway decline (insufficient balance / bank timeout).'
            : '',
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      setDemoPaymentTransactions((prev) => [tx, ...prev]);

      // Only update in-memory demo bookings preview — never write fake paid status to Firestore!
      if (input.purpose === 'booking' && input.booking?.isDemoPreview) {
        setDemoBookingPaymentUpdates((prev) => ({
          ...prev,
          [input.booking!.id]: {
            paymentStatus:
              status === 'successful'
                ? 'successful'
                : status === 'failed'
                  ? 'failed'
                  : 'pending',
            paymentMethod: input.method,
            transactionId: txId,
            receiptNumber,
          },
        }));
      }

      if (input.outcome === 'failed') {
        showToast('Digi Fest Demo: Simulated payment failure recorded.');
        throw new Error(tx.failureReason || 'Simulated payment failure.');
      }

      playGlassSound(soundEnabled, 'success');
      triggerHaptic([12, 24, 12]);
      showToast(`Digi Fest Demo: Receipt ${receiptNumber} ready (no real charge).`);
      return tx;
    },
    [user?.uid, user?.email, profile.fullName, soundEnabled, showToast]
  );

  const initiateBookingPayment = useCallback(
    async (
      booking: BookingRecord,
      method: PaymentMethodId
    ): Promise<PaymentTransaction> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Sign in with Google to complete booking payment.');
      }

      if (method === 'cash' && !appConfig.cashAfterServiceEnabled) {
        throw new Error('Cash After Service is currently disabled by administrator.');
      }

      if (method === 'pay_at_hospital') {
        throw new Error('Pay at Hospital Counter is only valid for in-person doctor visits.');
      }

      const txId = `TX-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const receiptNumber = `RCPT-${booking.id}-${Math.floor(100 + Math.random() * 900)}`;
      const totalDiscount =
        (booking.discountAmount || 0) + (booking.memberDiscountAmount || 0);
      const finalAmount = Math.max(0, booking.estimatedTotal);

      if (method === 'cash') {
        const cashTxPayload = {
          id: txId,
          userId: user.uid,
          bookingId: booking.id,
          purpose: 'booking' as const,
          membershipPlanId: '',
          method: 'cash' as const,
          serviceCharge: booking.minimumPrice,
          additionalCharges: booking.additionalCharges,
          discountAmount: totalDiscount,
          finalAmount,
          currency: 'INR' as const,
          status: 'pending' as const,
          gateway: 'cash_after_service' as const,
          gatewayOrderId: '',
          gatewayPaymentId: '',
          receiptNumber,
          customerName: (booking.customerName || profile.fullName).slice(0, 80),
          customerEmail: (user.email || '').slice(0, 120),
          refundAmount: 0,
          refundReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(doc(db, 'paymentTransactions', txId), cashTxPayload);
          await updateDoc(doc(db, 'bookings', booking.id), {
            paymentStatus: 'pending',
            paymentMethod: 'cash',
            transactionId: txId,
            receiptNumber,
            updatedAt: serverTimestamp(),
          });
          playGlassSound(soundEnabled, 'success');
          showToast('Cash After Service selected. Receipt & booking updated.');
          return { ...cashTxPayload, createdAt: new Date(), updatedAt: new Date() };
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `paymentTransactions/${txId}`);
        }
      }

      // Online payment strictly verified via server Razorpay API
      try {
        const verified = await runRazorpayCheckout({
          amountINR: finalAmount,
          receipt: receiptNumber,
          purpose: 'booking',
          referenceId: booking.id,
          description: `${booking.subServiceName} (${booking.id})`,
          method,
        });

        const txPayload = {
          id: txId,
          userId: user.uid,
          bookingId: booking.id,
          purpose: 'booking' as const,
          membershipPlanId: '',
          method,
          serviceCharge: booking.minimumPrice,
          additionalCharges: booking.additionalCharges,
          discountAmount: totalDiscount,
          finalAmount,
          currency: 'INR' as const,
          status: 'successful' as const,
          gateway: 'razorpay' as const,
          gatewayOrderId: verified.orderId,
          gatewayPaymentId: verified.paymentId,
          receiptNumber,
          customerName: (booking.customerName || profile.fullName).slice(0, 80),
          customerEmail: (user.email || '').slice(0, 120),
          refundAmount: 0,
          refundReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        await setDoc(doc(db, 'paymentTransactions', txId), txPayload);
        await updateDoc(doc(db, 'bookings', booking.id), {
          paymentStatus: 'successful',
          paymentMethod: method,
          transactionId: txId,
          receiptNumber,
          updatedAt: serverTimestamp(),
        });

        playGlassSound(soundEnabled, 'success');
        triggerHaptic([15, 30, 15]);
        showToast(`Payment successful! Receipt ${receiptNumber}`);
        return { ...txPayload, createdAt: new Date(), updatedAt: new Date() };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Payment did not complete.';
        // Log gateway failure only when an order attempt failed (never mark unpaid booking as paid)
        if (gatewayConfigured) {
          try {
            await setDoc(doc(db, 'paymentTransactions', txId), {
              id: txId,
              userId: user.uid,
              bookingId: booking.id,
              purpose: 'booking',
              membershipPlanId: '',
              method,
              serviceCharge: booking.minimumPrice,
              additionalCharges: booking.additionalCharges,
              discountAmount: totalDiscount,
              finalAmount,
              currency: 'INR',
              status: 'failed',
              gateway: 'razorpay',
              gatewayOrderId: '',
              gatewayPaymentId: '',
              receiptNumber,
              customerName: (booking.customerName || profile.fullName).slice(0, 80),
              customerEmail: (user.email || '').slice(0, 120),
              refundAmount: 0,
              refundReason: message.slice(0, 240),
              failureReason: message.slice(0, 240),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Ignore secondary failure logging error
          }
        }
        throw new Error(message);
      }
    },
    [
      user,
      appConfig.cashAfterServiceEnabled,
      profile.fullName,
      soundEnabled,
      showToast,
      runRazorpayCheckout,
      gatewayConfigured,
    ]
  );

  const activateFreeMembership = useCallback(async () => {
    if (!user || !user.emailVerified) {
      setSignInOpen(true);
      throw new Error('Please sign in with Google to activate SERVEON FREE.');
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    try {
      await setDoc(doc(db, 'memberships', user.uid), {
        userId: user.uid,
        customerName: (profile.fullName || user.displayName || 'Customer').slice(0, 80),
        customerEmail: (user.email || '').slice(0, 120),
        tier: 'free',
        status: 'active',
        validFrom: todayIso,
        validUntil: '',
        renewalDate: '',
        discountPercent: 0,
        priorityBooking: false,
        lastTransactionId: '',
        updatedAt: serverTimestamp(),
      });
      playGlassSound(soundEnabled, 'success');
      showToast('SERVEON FREE membership plan active.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `memberships/${user.uid}`);
    }
  }, [user, profile.fullName, soundEnabled, showToast]);

  const upgradePaidMembership = useCallback(
    async (
      tier: Exclude<MembershipTier, 'free'>,
      method: Exclude<PaymentMethodId, 'cash' | 'pay_at_hospital'>
    ): Promise<PaymentTransaction> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Sign in with Google to upgrade to SERVEON PLUS.');
      }

      const plan = appConfig.membershipPlans.find((p) => p.id === tier && p.isActive);
      if (!plan) {
        throw new Error('Selected SERVEON PLUS plan is not currently active.');
      }

      const txId = `MEM-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const receiptNumber = `PLUS-${tier.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

      try {
        const verified = await runRazorpayCheckout({
          amountINR: plan.priceINR,
          receipt: receiptNumber,
          purpose: 'membership',
          referenceId: plan.id,
          description: `${plan.name} (${plan.durationDays} days)`,
          method,
        });

        const txPayload = {
          id: txId,
          userId: user.uid,
          bookingId: '',
          purpose: 'membership' as const,
          membershipPlanId: plan.id,
          method,
          serviceCharge: plan.priceINR,
          additionalCharges: 0,
          discountAmount: 0,
          finalAmount: plan.priceINR,
          currency: 'INR' as const,
          status: 'successful' as const,
          gateway: 'razorpay' as const,
          gatewayOrderId: verified.orderId,
          gatewayPaymentId: verified.paymentId,
          receiptNumber,
          customerName: (profile.fullName || user.displayName || 'Customer').slice(0, 80),
          customerEmail: (user.email || '').slice(0, 120),
          refundAmount: 0,
          refundReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        const validFrom = new Date().toISOString().slice(0, 10);
        const validUntil = addDaysIso(validFrom, plan.durationDays);

        await setDoc(doc(db, 'paymentTransactions', txId), txPayload);
        await setDoc(doc(db, 'memberships', user.uid), {
          userId: user.uid,
          customerName: (profile.fullName || user.displayName || 'Customer').slice(0, 80),
          customerEmail: (user.email || '').slice(0, 120),
          tier: plan.id,
          status: 'active',
          validFrom,
          validUntil,
          renewalDate: validUntil,
          discountPercent: plan.discountPercent,
          priorityBooking: plan.priorityBooking,
          lastTransactionId: txId,
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        triggerHaptic([15, 35, 15]);
        showToast(`${plan.name} activated until ${validUntil}!`);
        return { ...txPayload, createdAt: new Date(), updatedAt: new Date() };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Membership payment failed.';
        if (gatewayConfigured) {
          try {
            await setDoc(doc(db, 'paymentTransactions', txId), {
              id: txId,
              userId: user.uid,
              bookingId: '',
              purpose: 'membership',
              membershipPlanId: plan.id,
              method,
              serviceCharge: plan.priceINR,
              additionalCharges: 0,
              discountAmount: 0,
              finalAmount: plan.priceINR,
              currency: 'INR',
              status: 'failed',
              gateway: 'razorpay',
              gatewayOrderId: '',
              gatewayPaymentId: '',
              receiptNumber,
              customerName: (profile.fullName || user.displayName || 'Customer').slice(0, 80),
              customerEmail: (user.email || '').slice(0, 120),
              refundAmount: 0,
              refundReason: message.slice(0, 240),
              failureReason: message.slice(0, 240),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Ignore secondary failure logging error
          }
        }
        throw new Error(message);
      }
    },
    [
      user,
      appConfig.membershipPlans,
      profile.fullName,
      runRazorpayCheckout,
      gatewayConfigured,
      soundEnabled,
      showToast,
    ]
  );

  const saveAppliance = useCallback(
    async (input: SaveApplianceInput): Promise<ApplianceRecord> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Sign in with Google to save appliances in SERVEON Home Care.');
      }

      const existing = input.id ? appliances.find((a) => a.id === input.id) : undefined;
      const id = existing ? existing.id : `APP-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const meta = APPLIANCE_CATEGORY_META[input.category];
      const defaultInterval = appConfig.reminderIntervalsDays[input.category] || 180;
      const computedNext =
        input.nextServiceDate.trim() ||
        addDaysIso(input.lastServiceDate || input.installationDate || input.purchaseDate, defaultInterval);

      const baseFields = {
        id,
        userId: existing ? existing.userId : user.uid,
        name: input.name.trim().slice(0, 80),
        category: input.category,
        brand: input.brand.trim().slice(0, 60),
        modelNumber: input.modelNumber.trim().slice(0, 80),
        serialNumber: (input.serialNumber || '').trim().slice(0, 80),
        photoUrl: (input.photoUrl || '').slice(0, 260000),
        purchaseDate: input.purchaseDate.slice(0, 20),
        installationDate: input.installationDate.slice(0, 20),
        lastServiceDate: input.lastServiceDate.slice(0, 20),
        nextServiceDate: computedNext.slice(0, 20),
        customReminderDate: input.customReminderDate.slice(0, 20),
        warrantyExpiryDate: input.warrantyExpiryDate.slice(0, 20),
        warrantyDocUrl: input.warrantyDocUrl.slice(0, 260000),
        imageUrl: meta.imageUrl,
        notes: input.notes.trim().slice(0, 400),
        remindersEnabled: Boolean(input.remindersEnabled),
      };

      try {
        if (existing) {
          await updateDoc(doc(db, 'appliances', id), {
            ...baseFields,
            updatedAt: serverTimestamp(),
          });
          showToast(`Updated ${baseFields.name}`);
        } else {
          await setDoc(doc(db, 'appliances', id), {
            ...baseFields,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          playGlassSound(soundEnabled, 'success');
          showToast(`Added ${baseFields.name} to SERVEON Home Care`);
        }
        return { ...baseFields, createdAt: existing?.createdAt || new Date(), updatedAt: new Date() };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `appliances/${id}`);
      }
    },
    [user, appliances, appConfig.reminderIntervalsDays, soundEnabled, showToast]
  );

  const deleteAppliance = useCallback(
    async (applianceId: string) => {
      try {
        await deleteDoc(doc(db, 'appliances', applianceId));
        showToast('Appliance removed from Home Care.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `appliances/${applianceId}`);
      }
    },
    [showToast]
  );

  const submitBookingReview = useCallback(
    async (booking: BookingRecord, rating: number, comment: string) => {
      if (!user) return;
      const cleanRating = Math.min(5, Math.max(1, Math.round(rating)));
      const cleanComment = comment.trim().slice(0, 500) || 'Great service experience.';
      const reviewId = `rev-${booking.id}`;

      try {
        await updateDoc(doc(db, 'bookings', booking.id), {
          rating: cleanRating,
          reviewText: cleanComment,
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'reviews', reviewId), {
          id: reviewId,
          bookingId: booking.id,
          userId: user.uid,
          customerName: (profile.fullName || 'Verified Customer').slice(0, 80),
          serviceId: booking.serviceId,
          serviceName: booking.serviceName.slice(0, 80),
          rating: cleanRating,
          comment: cleanComment,
          createdAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        showToast('Thank you for rating your service!');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `reviews/${reviewId}`);
      }
    },
    [user, profile.fullName, soundEnabled, showToast]
  );

  const submitSupportTicket = useCallback(
    async (subject: string, message: string) => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Please sign in to submit a support ticket.');
      }
      const id = `TKT-${Date.now()}`;
      try {
        await setDoc(doc(db, 'supportTickets', id), {
          id,
          userId: user.uid,
          customerName: (profile.fullName || 'Customer').slice(0, 80),
          subject: subject.trim().slice(0, 120),
          message: message.trim().slice(0, 1000),
          status: 'open',
          createdAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        showToast(`Support request ${id} received.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
      }
    },
    [user, profile.fullName, soundEnabled, showToast]
  );

  const technicianUpdateJob = useCallback(
    async (
      bookingId: string,
      patch: {
        status?: BookingStatus;
        technicianLat?: number | null;
        technicianLng?: number | null;
        locationSharingActive?: boolean;
        locationUpdatedAt?: string;
        partsReplaced?: string;
        extraWorkQuote?: ExtraWorkQuote;
      }
    ) => {
      if (!user || !user.emailVerified) return;
      const sanitized = { ...patch };
      if (patch.status === 'completed' || patch.status === 'cancelled') {
        sanitized.locationSharingActive = false;
      }
      try {
        await updateDoc(doc(db, 'bookings', bookingId), {
          ...sanitized,
          updatedAt: serverTimestamp(),
        });
        showToast(`Job ${bookingId} updated`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
      }
    },
    [user, showToast]
  );

  const technicianSetAvailability = useCallback(
    async (techId: string, availabilityStatus: 'available' | 'on_job' | 'offline') => {
      try {
        await updateDoc(doc(db, 'technicians', techId), {
          availabilityStatus,
          updatedAt: serverTimestamp(),
        });
        showToast(`Technician status set to ${availabilityStatus.replace(/_/g, ' ')}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `technicians/${techId}`);
      }
    },
    [showToast]
  );

  const adminUpdateBooking = useCallback(
    async (
      bookingId: string,
      patch: {
        status?: BookingStatus;
        assignedTechnicianId?: string;
        assignedTechnicianEmail?: string;
        technicianName?: string;
        technicianPhone?: string;
        technicianPhotoUrl?: string;
        technicianLat?: number | null;
        technicianLng?: number | null;
        locationSharingActive?: boolean;
        locationUpdatedAt?: string;
        additionalCharges?: number;
        estimatedTotal?: number;
        paymentStatus?: BookingPaymentStatus;
        partsReplaced?: string;
        warrantyInfo?: string;
        warrantyCertificateId?: string;
        invoiceNumber?: string;
      }
    ) => {
      const sanitizedPatch = { ...patch };
      if (patch.status === 'completed' || patch.status === 'cancelled') {
        sanitizedPatch.locationSharingActive = false;
      }
      try {
        await updateDoc(doc(db, 'bookings', bookingId), {
          ...sanitizedPatch,
          updatedAt: serverTimestamp(),
        });
        showToast(`Updated booking ${bookingId}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
      }
    },
    [showToast]
  );

  const adminSaveTechnician = useCallback(
    async (input: SaveTechnicianInput): Promise<TechnicianProfile> => {
      if (!isAdmin) throw new Error('Only administrators can manage verified technicians.');
      const id = input.id || `TECH-${Date.now().toString().slice(-6)}`;
      const payload = {
        id,
        email: input.email.trim().toLowerCase().slice(0, 120),
        fullName: input.fullName.trim().slice(0, 80),
        phone: input.phone.trim().slice(0, 24),
        photoUrl: input.photoUrl.trim().slice(0, 260000),
        specialisation: input.specialisation.trim().slice(0, 120),
        serviceIds: input.serviceIds.slice(0, 20),
        yearsExperience: Math.max(0, Math.min(60, Number(input.yearsExperience) || 0)),
        verifiedByAdmin: Boolean(input.verifiedByAdmin),
        qualifications: input.qualifications.trim().slice(0, 200),
        rating: Math.max(0, Math.min(5, Number(input.rating) || 4.8)),
        completedCount: Math.max(0, Math.round(Number(input.completedCount) || 0)),
        serviceAreaPincodes: input.serviceAreaPincodes.slice(0, 100),
        state: (input.state || '').trim().slice(0, 80),
        district: (input.district || '').trim().slice(0, 80),
        city: (input.city || '').trim().slice(0, 80),
        pincode: (input.pincode || '').trim().slice(0, 12),
        address: (input.address || '').trim().slice(0, 240),
        lat: typeof input.lat === 'number' ? input.lat : null,
        lng: typeof input.lng === 'number' ? input.lng : null,
        baseChargeINR: Math.max(0, Math.round(Number(input.baseChargeINR) || 349)),
        workingHours: (input.workingHours || '08:30 AM – 08:00 PM').trim().slice(0, 80),
        availableSlots: (input.availableSlots || [
          '09:00 AM – 11:00 AM',
          '11:30 AM – 01:30 PM',
          '02:00 PM – 04:00 PM',
          '04:30 PM – 06:30 PM',
        ]).slice(0, 10),
        allowsMemberDiscount:
          typeof input.allowsMemberDiscount === 'boolean' ? input.allowsMemberDiscount : true,
        availabilityStatus: input.availabilityStatus,
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'technicians', id), payload);
        playGlassSound(soundEnabled, 'success');
        showToast(`Saved technician ${payload.fullName}`);
        return { ...payload, updatedAt: new Date() };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `technicians/${id}`);
      }
    },
    [isAdmin, soundEnabled, showToast]
  );

  const registerServiceProvider = useCallback(
    async (input: RegisterServiceProviderInput): Promise<TechnicianProfile> => {
      if (!user || !user.emailVerified || !user.email) {
        setSignInOpen(true);
        throw new Error('Sign in with a verified Google account to register as a Service Provider.');
      }
      const cleanPin = input.pincode.replace(/\D/g, '').slice(0, 6);
      if (!validateIndianPincode(cleanPin)) {
        throw new Error('Please enter a valid 6-digit Indian PIN code.');
      }
      const id = `PROV-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const payload = {
        id,
        email: user.email.toLowerCase().slice(0, 120),
        fullName: input.fullName.trim().slice(0, 80),
        phone: input.phone.trim().slice(0, 24),
        photoUrl: (input.photoUrl || user.photoURL || '').trim().slice(0, 260000),
        specialisation: input.specialisation.trim().slice(0, 120),
        serviceIds: input.serviceIds.slice(0, 15),
        yearsExperience: Math.max(0, Math.min(60, Number(input.yearsExperience) || 1)),
        verifiedByAdmin: false,
        qualifications: input.qualifications.trim().slice(0, 200),
        rating: 5,
        completedCount: 0,
        serviceAreaPincodes: [cleanPin],
        state: input.state.trim().slice(0, 80),
        district: input.district.trim().slice(0, 80),
        city: input.city.trim().slice(0, 80),
        pincode: cleanPin,
        address: input.address.trim().slice(0, 240),
        baseChargeINR: Math.max(99, Math.round(Number(input.baseChargeINR) || 349)),
        workingHours: input.workingHours.trim().slice(0, 80) || '09:00 AM – 07:00 PM',
        availableSlots: (input.availableSlots || ['09:00 AM – 11:00 AM', '02:00 PM – 04:00 PM']).slice(0, 10),
        allowsMemberDiscount: Boolean(input.allowsMemberDiscount),
        addedByUid: user.uid,
        availabilityStatus: 'available' as const,
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'technicians', id), payload);
        playGlassSound(soundEnabled, 'success');
        showToast('Provider application submitted! Pending SERVEON Admin verification.');
        return { ...payload, updatedAt: new Date() };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `technicians/${id}`);
      }
    },
    [user, soundEnabled, showToast]
  );

  const adminToggleTechnicianVerified = useCallback(
    async (tech: TechnicianProfile) => {
      if (!isAdmin) return;
      try {
        await updateDoc(doc(db, 'technicians', tech.id), {
          verifiedByAdmin: !tech.verifiedByAdmin,
          updatedAt: serverTimestamp(),
        });
        showToast(
          !tech.verifiedByAdmin
            ? `${tech.fullName} marked as SERVEON Verified Technician`
            : `${tech.fullName} verification paused`
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `technicians/${tech.id}`);
      }
    },
    [isAdmin, showToast]
  );

  const adminDeleteTechnician = useCallback(
    async (techId: string) => {
      if (!isAdmin) return;
      try {
        await deleteDoc(doc(db, 'technicians', techId));
        showToast('Technician removed');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `technicians/${techId}`);
      }
    },
    [isAdmin, showToast]
  );

  const adminIssueWarrantyCertificate = useCallback(
    async (input: IssueWarrantyInput): Promise<WarrantyCertificate> => {
      if (!isAdmin || !user) throw new Error('Only SERVEON admins can issue warranty certificates.');
      const id = `CERT-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const certNum = `SRV-WR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const startDate = new Date().toISOString().slice(0, 10);
      const expiryDate = addDaysIso(startDate, Math.max(7, Number(input.durationDays) || 90));

      const payload = {
        id,
        certificateNumber: certNum,
        bookingId: input.booking.id,
        userId: input.booking.userId,
        customerName: input.booking.customerName.slice(0, 80),
        applianceDetails: input.applianceDetails.trim().slice(0, 160),
        servicePerformed: input.servicePerformed.trim().slice(0, 160),
        partsReplaced: input.partsReplaced.trim().slice(0, 500),
        technicianName: (input.booking.technicianName || 'SERVEON Specialist').slice(0, 80),
        startDate,
        expiryDate,
        terms: input.terms.trim().slice(0, 600),
        issuedByEmail: (user.email || ADMIN_EMAIL).slice(0, 120),
        createdAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'warrantyCertificates', id), payload);
        await updateDoc(doc(db, 'bookings', input.booking.id), {
          warrantyCertificateId: id,
          warrantyInfo: `${input.durationDays}-Day Digital Warranty (${certNum})`,
          partsReplaced: input.partsReplaced.trim().slice(0, 500),
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        showToast(`Issued Digital Warranty ${certNum}`);
        return { ...payload, createdAt: new Date() };
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `warrantyCertificates/${id}`);
      }
    },
    [isAdmin, user, soundEnabled, showToast]
  );

  const adminProcessRefund = useCallback(
    async (tx: PaymentTransaction, refundAmount: number, reason: string) => {
      if (!isAdmin || !user) return;
      const cleanAmount = Math.max(1, Math.min(tx.finalAmount, refundAmount));

      if (tx.gateway === 'razorpay' && tx.gatewayPaymentId && !tx.id.startsWith('TXN-DEMO-')) {
        const idToken = await user.getIdToken();
        const resp = await fetch('/api/payments/refund', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            paymentId: tx.gatewayPaymentId,
            amountINR: cleanAmount,
          }),
        });
        const data = (await resp.json()) as { refunded?: boolean; error?: string };
        if (!resp.ok || !data.refunded) {
          throw new Error(data.error || 'Gateway refund request failed.');
        }
      }

      if (tx.id.startsWith('TXN-DEMO-')) {
        setDemoPaymentTransactions((prev) =>
          prev.map((item) =>
            item.id === tx.id
              ? {
                  ...item,
                  status: 'refunded',
                  refundAmount: cleanAmount,
                  refundReason: (reason || 'Admin demo refund processed').trim().slice(0, 300),
                  updatedAt: new Date(),
                }
              : item
          )
        );
        showToast(`Demo refund of ₹${cleanAmount} processed for ${tx.id}`);
        return;
      }

      try {
        await updateDoc(doc(db, 'paymentTransactions', tx.id), {
          status: 'refunded',
          refundAmount: cleanAmount,
          refundReason: (reason || 'Admin refund processed').trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        });
        if (tx.bookingId) {
          if (tx.purpose === 'doctor_appointment') {
            await updateDoc(doc(db, 'doctorAppointments', tx.bookingId), {
              paymentStatus: 'refunded',
              refundStatus: 'refunded',
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(doc(db, 'bookings', tx.bookingId), {
              paymentStatus: 'refunded',
              updatedAt: serverTimestamp(),
            });
          }
        }
        playGlassSound(soundEnabled, 'success');
        showToast(`Refund of ₹${cleanAmount} processed for ${tx.id}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `paymentTransactions/${tx.id}`);
      }
    },
    [isAdmin, user, soundEnabled, showToast]
  );

  const adminSaveService = useCallback(
    async (service: ServiceItem) => {
      try {
        await setDoc(doc(db, 'services', service.id), {
          id: service.id,
          name: service.name.slice(0, 80),
          categoryGroup: service.categoryGroup,
          tagline: service.tagline.slice(0, 140),
          description: service.description.slice(0, 500),
          imageUrl: service.imageUrl.slice(0, 300),
          startingPrice: Number(service.startingPrice),
          rating: Number(service.rating),
          reviewCount: Number(service.reviewCount),
          durationEstimate: service.durationEstimate.slice(0, 40),
          isActive: service.isActive,
          subServices: service.subServices,
          updatedAt: serverTimestamp(),
        });
        showToast(`Saved ${service.name}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `services/${service.id}`);
      }
    },
    [showToast]
  );

  const adminDeleteService = useCallback(
    async (serviceId: string) => {
      try {
        await deleteDoc(doc(db, 'services', serviceId));
        showToast('Service removed');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `services/${serviceId}`);
      }
    },
    [showToast]
  );

  const adminSaveServiceArea = useCallback(
    async (area: Omit<ServiceArea, 'updatedAt'>) => {
      const cleanPin = area.pincode.replace(/\D/g, '').slice(0, 6);
      if (!validateIndianPincode(cleanPin)) {
        throw new Error('PIN code must be a valid 6-digit Indian PIN code.');
      }
      try {
        await setDoc(doc(db, 'serviceAreas', cleanPin), {
          pincode: cleanPin,
          state: area.state.trim().slice(0, 80),
          stateCode: area.stateCode.trim().slice(0, 10),
          district: area.district.trim().slice(0, 80),
          city: area.city.trim().slice(0, 80),
          locality: area.locality.trim().slice(0, 100),
          supportedServiceIds: area.supportedServiceIds.slice(0, 30),
          isActive: Boolean(area.isActive),
          technicianStatus: area.technicianStatus,
          technicianCount: Math.max(
            0,
            Math.min(500, Math.round(Number(area.technicianCount) || 0))
          ),
          updatedAt: serverTimestamp(),
        });
        try {
          localStorage.setItem(AREAS_SEEDED_KEY, 'true');
        } catch {
          // Ignore storage error
        }
        playGlassSound(soundEnabled, 'success');
        showToast(`Saved service area ${cleanPin}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `serviceAreas/${cleanPin}`);
      }
    },
    [soundEnabled, showToast]
  );

  const adminDeleteServiceArea = useCallback(
    async (pincode: string) => {
      try {
        await deleteDoc(doc(db, 'serviceAreas', pincode));
        showToast(`Removed PIN ${pincode} from service areas`);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `serviceAreas/${pincode}`);
      }
    },
    [showToast]
  );

  const adminUpdateAreaRequestStatus = useCallback(
    async (requestId: string, status: AreaRequestStatus) => {
      try {
        await updateDoc(doc(db, 'areaRequests', requestId), { status });
        showToast(`Updated request ${requestId} to ${status}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `areaRequests/${requestId}`);
      }
    },
    [showToast]
  );

  const adminDeleteAreaRequest = useCallback(
    async (requestId: string) => {
      try {
        await deleteDoc(doc(db, 'areaRequests', requestId));
        showToast('Removed area request');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `areaRequests/${requestId}`);
      }
    },
    [showToast]
  );

  const createDoctorAppointment = useCallback(
    async (input: CreateDoctorAppointmentInput): Promise<DoctorAppointment> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Please sign in with Google to book a doctor appointment.');
      }

      const verifiedDoc = VERIFIED_KERALA_DOCTORS.find(
        (d) => d.id === input.doctorId && d.credentialsVerified === true
      );
      if (!verifiedDoc) {
        throw new Error('Selected doctor credentials could not be verified.');
      }
      const hospital = getHospitalById(verifiedDoc.hospitalId);
      if (!hospital) {
        throw new Error('Hospital information could not be verified.');
      }

      const cleanName = input.patientName.trim().slice(0, 80);
      const cleanPhone = input.patientPhone.trim().slice(0, 24);
      if (!cleanName || cleanPhone.length < 6) {
        throw new Error('Please provide patient name and a valid contact phone number.');
      }

      const cleanConsultationMode: ConsultationMode =
        input.consultationMode === 'Online Video Consultation'
          ? 'Online Video Consultation'
          : 'In-Person Hospital Visit';

      const discountPreview = getDoctorDiscountPreview(verifiedDoc);
      const isPlusActive = membership.status === 'active' && membership.tier !== 'free';
      const priorityApplied = Boolean(
        isPlusActive &&
          activeMembershipPlan.priorityDoctorAccess &&
          verifiedDoc.prioritySlotEligible !== false
      );

      const id = `DOCAPT-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const payload = {
        id,
        userId: user.uid,
        patientName: cleanName,
        patientEmail: (user.email || '').slice(0, 120),
        patientPhone: cleanPhone,
        patientConcernNote: input.patientConcernNote.trim().slice(0, 300),
        familyMemberId: (input.familyMemberId || '').trim().slice(0, 64),
        familyMemberRelation: (input.familyMemberRelation || '').trim().slice(0, 32),
        doctorId: verifiedDoc.id,
        doctorName: verifiedDoc.fullName.slice(0, 80),
        doctorQualifications: verifiedDoc.qualifications.slice(0, 140),
        doctorRegistrationNo: verifiedDoc.registrationNumber.slice(0, 40),
        credentialsVerified: true as const,
        speciality: verifiedDoc.speciality as MedicalSpeciality,
        consultationMode: cleanConsultationMode,
        hospitalId: hospital.id,
        hospitalName: hospital.name.slice(0, 120),
        hospitalPhone: hospital.phone.slice(0, 32),
        hospitalAddress: hospital.address.slice(0, 240),
        district: verifiedDoc.district.slice(0, 60),
        location: verifiedDoc.location.slice(0, 80),
        appointmentDate: input.appointmentDate.trim().slice(0, 20),
        appointmentTime: input.appointmentTime.trim().slice(0, 40),
        originalFeeINR: discountPreview.baseFeeINR,
        memberDiscountINR: discountPreview.discountAmountINR,
        consultationFeeINR: discountPreview.finalFeeINR,
        plusDiscountApplied: discountPreview.discountAmountINR > 0,
        priorityApplied,
        paymentStatus: 'pending' as const,
        paymentMethod: '' as const,
        transactionId: '',
        receiptNumber: '',
        refundStatus: 'none' as const,
        status: 'confirmed' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'doctorAppointments', id), payload);
        playGlassSound(soundEnabled, 'success');
        triggerHaptic([14, 24, 14]);
        showToast(`Appointment confirmed with ${verifiedDoc.fullName} (${id})`);
        return { ...payload, createdAt: new Date(), updatedAt: new Date() };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `doctorAppointments/${id}`);
      }
    },
    [
      user,
      getDoctorDiscountPreview,
      membership.status,
      membership.tier,
      activeMembershipPlan.priorityDoctorAccess,
      soundEnabled,
      showToast,
    ]
  );

  const cancelDoctorAppointment = useCallback(
    async (appointmentId: string) => {
      if (!user || !user.emailVerified) return;
      try {
        await updateDoc(doc(db, 'doctorAppointments', appointmentId), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'tap');
        showToast('Doctor appointment cancelled.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `doctorAppointments/${appointmentId}`);
      }
    },
    [user, soundEnabled, showToast]
  );

  const initiateDoctorAppointmentPayment = useCallback(
    async (
      appointment: DoctorAppointment,
      method: PaymentMethodId
    ): Promise<PaymentTransaction> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Sign in with Google to complete consultation payment.');
      }

      if (method === 'cash') {
        throw new Error('Select Pay at Hospital Counter or a digital payment method for doctor consultations.');
      }

      if (
        method === 'pay_at_hospital' &&
        appointment.consultationMode !== 'In-Person Hospital Visit'
      ) {
        throw new Error(
          'Pay at Hospital Counter is only available for In-Person Hospital Visits. Please choose UPI, Card, Net Banking, or Wallet for Online Video Consultation.'
        );
      }

      const txId = `DOCPAY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const receiptNumber = `RCPT-DOC-${appointment.id.slice(-8)}-${Math.floor(100 + Math.random() * 900)}`;
      const originalFee = Math.max(
        0,
        appointment.originalFeeINR || appointment.consultationFeeINR
      );
      const memberDiscount = Math.max(0, appointment.memberDiscountINR || 0);
      const finalAmount = Math.max(0, appointment.consultationFeeINR);

      if (method === 'pay_at_hospital') {
        const hospitalTxPayload = {
          id: txId,
          userId: user.uid,
          bookingId: appointment.id,
          purpose: 'doctor_appointment' as const,
          membershipPlanId: '',
          method: 'pay_at_hospital' as const,
          serviceCharge: originalFee,
          additionalCharges: 0,
          discountAmount: memberDiscount,
          finalAmount,
          currency: 'INR' as const,
          status: 'pending' as const,
          gateway: 'pay_at_hospital' as const,
          gatewayOrderId: '',
          gatewayPaymentId: '',
          receiptNumber,
          customerName: (appointment.patientName || profile.fullName).slice(0, 80),
          customerEmail: (user.email || '').slice(0, 120),
          refundAmount: 0,
          refundReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(doc(db, 'paymentTransactions', txId), hospitalTxPayload);
          await updateDoc(doc(db, 'doctorAppointments', appointment.id), {
            paymentStatus: 'pending',
            paymentMethod: 'pay_at_hospital',
            transactionId: txId,
            receiptNumber,
            updatedAt: serverTimestamp(),
          });
          playGlassSound(soundEnabled, 'success');
          showToast('Pay at Hospital Counter selected. Receipt slip generated.');
          return { ...hospitalTxPayload, createdAt: new Date(), updatedAt: new Date() };
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `paymentTransactions/${txId}`);
        }
      }

      try {
        const verified = await runRazorpayCheckout({
          amountINR: finalAmount,
          receipt: receiptNumber,
          purpose: 'doctor_appointment',
          referenceId: appointment.id,
          description: `${appointment.doctorName} · ${appointment.hospitalName}`,
          method,
        });

        const txPayload = {
          id: txId,
          userId: user.uid,
          bookingId: appointment.id,
          purpose: 'doctor_appointment' as const,
          membershipPlanId: '',
          method,
          serviceCharge: originalFee,
          additionalCharges: 0,
          discountAmount: memberDiscount,
          finalAmount,
          currency: 'INR' as const,
          status: 'successful' as const,
          gateway: 'razorpay' as const,
          gatewayOrderId: verified.orderId,
          gatewayPaymentId: verified.paymentId,
          receiptNumber,
          customerName: (appointment.patientName || profile.fullName).slice(0, 80),
          customerEmail: (user.email || '').slice(0, 120),
          refundAmount: 0,
          refundReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        await setDoc(doc(db, 'paymentTransactions', txId), txPayload);
        await updateDoc(doc(db, 'doctorAppointments', appointment.id), {
          paymentStatus: 'paid',
          paymentMethod: method,
          transactionId: txId,
          receiptNumber,
          updatedAt: serverTimestamp(),
        });

        playGlassSound(soundEnabled, 'success');
        triggerHaptic([14, 28, 14]);
        showToast(`Consultation fee paid! Receipt ${receiptNumber}`);
        return { ...txPayload, createdAt: new Date(), updatedAt: new Date() };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Consultation payment did not complete.';
        if (gatewayConfigured) {
          try {
            await setDoc(doc(db, 'paymentTransactions', txId), {
              id: txId,
              userId: user.uid,
              bookingId: appointment.id,
              purpose: 'doctor_appointment',
              membershipPlanId: '',
              method,
              serviceCharge: originalFee,
              additionalCharges: 0,
              discountAmount: memberDiscount,
              finalAmount,
              currency: 'INR',
              status: 'failed',
              gateway: 'razorpay',
              gatewayOrderId: '',
              gatewayPaymentId: '',
              receiptNumber,
              customerName: (appointment.patientName || profile.fullName).slice(0, 80),
              customerEmail: (user.email || '').slice(0, 120),
              refundAmount: 0,
              refundReason: message.slice(0, 240),
              failureReason: message.slice(0, 240),
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Ignore secondary log failure
          }
        }
        throw new Error(message);
      }
    },
    [
      user,
      profile.fullName,
      soundEnabled,
      showToast,
      runRazorpayCheckout,
      gatewayConfigured,
    ]
  );

  const allKeralaHospitals = useMemo<KeralaHospital[]>(() => {
    if (firestoreHospitals.length === 0) return KERALA_HOSPITALS;
    const firestoreById = new Map<string, KeralaHospital>();
    for (const h of firestoreHospitals) {
      firestoreById.set(h.id, { ...h, isDatasetRecord: false });
    }
    const baseMerged = KERALA_HOSPITALS.map((h) => {
      const override = firestoreById.get(h.id);
      if (!override) return h;
      firestoreById.delete(h.id);
      return {
        ...h,
        ...override,
        isDatasetRecord: h.isDatasetRecord,
      };
    });
    const customAdditions = Array.from(firestoreById.values());
    return [...customAdditions, ...baseMerged];
  }, [firestoreHospitals]);

  const addKeralaHospital = useCallback(
    async (input: SaveKeralaHospitalInput): Promise<KeralaHospital> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Please sign in with Google to add a hospital to the Kerala directory.');
      }

      const name = input.name.trim().slice(0, 140);
      const city = input.city.trim().slice(0, 100);
      const address = input.address.trim().slice(0, 260);
      if (name.length < 2 || city.length < 2 || address.length < 4) {
        throw new Error('Please provide hospital name, city/town, and full street address.');
      }

      const id = `hosp-add-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const mapsUrl = (
        input.googleMapsUrl?.trim() ||
        `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
          `${name}, ${city}, ${input.district}, Kerala`
        )}`
      ).slice(0, 320);

      const safeDepartments = input.departments.slice(0, 15);
      const canSelfVerify = isAdmin;
      const cleanImageUrl = canSelfVerify ? (input.imageUrl || '').trim().slice(0, 320) : '';
      const cleanPhotoSource = canSelfVerify ? (input.photoSource || '').trim().slice(0, 120) : '';
      const photoVerified = canSelfVerify && Boolean(input.photoVerified && cleanImageUrl);
      const detailsVerified = canSelfVerify ? Boolean(input.detailsVerified) : false;

      const cleanWebsite = (input.websiteUrl || '').trim().slice(0, 240);
      const cleanEmail = (input.email || '').trim().slice(0, 120);
      const cleanAddedByName = (user.displayName || '').trim().slice(0, 80);

      const payload: Record<string, unknown> = {
        id,
        name,
        district: input.district,
        city,
        address,
        pincode: (input.pincode || '').trim().slice(0, 10),
        phone: (input.phone || '').trim().slice(0, 40),
        emergencyPhone: (input.emergencyPhone || '').trim().slice(0, 40),
        googleMapsUrl: mapsUrl,
        departments: safeDepartments,
        ownershipType: input.ownershipType,
        photoVerified,
        accreditation: (
          input.accreditation.trim() ||
          (detailsVerified ? 'Verified Hospital Entry' : 'Pending Verification')
        ).slice(0, 160),
        visitingHours: (input.visitingHours.trim() || 'OPD timings not verified').slice(0, 120),
        detailsVerified,
        sourceDataset: (
          canSelfVerify
            ? 'Verified Admin Directory Addition'
            : 'Community Submission (Pending Verification)'
        ).slice(0, 100),
        addedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (cleanWebsite) payload.websiteUrl = cleanWebsite;
      if (cleanEmail) payload.email = cleanEmail;
      if (cleanImageUrl) payload.imageUrl = cleanImageUrl;
      if (cleanPhotoSource) payload.photoSource = cleanPhotoSource;
      if (cleanAddedByName) payload.addedByName = cleanAddedByName;

      try {
        await setDoc(doc(db, 'keralaHospitals', id), payload);
        playGlassSound(soundEnabled, 'success');
        triggerHaptic([14, 24, 14]);
        showToast(
          detailsVerified
            ? `Added verified hospital: ${name}`
            : `Submitted ${name} (marked Pending Verification)`
        );
        return {
          id,
          name,
          district: input.district,
          city,
          address,
          pincode: payload.pincode as string,
          phone: payload.phone as string,
          emergencyPhone: payload.emergencyPhone as string,
          websiteUrl: cleanWebsite || undefined,
          email: cleanEmail || undefined,
          googleMapsUrl: mapsUrl,
          departments: safeDepartments,
          ownershipType: input.ownershipType,
          imageUrl: cleanImageUrl || undefined,
          photoVerified,
          photoSource: cleanPhotoSource || undefined,
          accreditation: payload.accreditation as string,
          visitingHours: payload.visitingHours as string,
          detailsVerified,
          sourceDataset: payload.sourceDataset as string,
          addedByUid: user.uid,
          addedByName: cleanAddedByName || undefined,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `keralaHospitals/${id}`);
      }
    },
    [user, isAdmin, soundEnabled, showToast]
  );

  const adminVerifyKeralaHospital = useCallback(
    async (input: AdminVerifyKeralaHospitalInput) => {
      if (!user || !isAdmin) {
        throw new Error('Only the directory admin can verify hospital photos or details.');
      }

      const docRef = doc(db, 'keralaHospitals', input.hospitalId);
      const cleanImageUrl = (input.imageUrl || '').trim().slice(0, 320);
      const cleanPhotoSource = (input.photoSource || '').trim().slice(0, 120);
      const photoVerified = Boolean(input.photoVerified && cleanImageUrl);
      const cleanWebsite = input.websiteUrl !== undefined ? input.websiteUrl.trim().slice(0, 240) : undefined;
      const cleanPhone = input.phone !== undefined ? input.phone.trim().slice(0, 40) : undefined;

      try {
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const patch: Record<string, unknown> = {
            detailsVerified: input.detailsVerified,
            photoVerified,
            imageUrl: cleanImageUrl,
            photoSource: cleanPhotoSource,
            updatedAt: serverTimestamp(),
          };
          if (input.ownershipType) patch.ownershipType = input.ownershipType;
          if (cleanPhone !== undefined) patch.phone = cleanPhone;
          if (cleanWebsite !== undefined) patch.websiteUrl = cleanWebsite;
          await updateDoc(docRef, patch);
        } else {
          const base = getHospitalById(input.hospitalId);
          if (!base) {
            throw new Error('Hospital record not found.');
          }
          const safeCity = (base.city || base.district || 'Kerala').trim().slice(0, 100);
          const safeAddr = (base.address || `${base.name}, ${base.district}, Kerala`).trim().slice(0, 260);
          const safeMaps = (
            base.googleMapsUrl ||
            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              `${base.name}, ${base.district}, Kerala`
            )}`
          ).slice(0, 320);
          const payload: Record<string, unknown> = {
            id: base.id,
            name: base.name.slice(0, 140),
            district: base.district,
            city: safeCity.length >= 2 ? safeCity : base.district,
            address: safeAddr.length >= 4 ? safeAddr : `${base.name}, Kerala`,
            pincode: (base.pincode || '').slice(0, 10),
            phone: (cleanPhone ?? base.phone ?? '').slice(0, 40),
            emergencyPhone: (base.emergencyPhone || '').slice(0, 40),
            googleMapsUrl: safeMaps,
            departments: (base.departments || []).slice(0, 15),
            ownershipType: input.ownershipType || base.ownershipType || 'Not Verified',
            photoVerified,
            accreditation: (base.accreditation || 'Dataset Entry').slice(0, 160),
            visitingHours: (base.visitingHours || 'Contact hospital for OPD hours').slice(0, 120),
            detailsVerified: input.detailsVerified,
            sourceDataset: (base.sourceDataset || 'Admin Verified Dataset Entry').slice(0, 100),
            addedByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          const site = cleanWebsite ?? base.websiteUrl;
          if (site) payload.websiteUrl = site.slice(0, 240);
          if (base.email) payload.email = base.email.slice(0, 120);
          if (cleanImageUrl) payload.imageUrl = cleanImageUrl;
          if (cleanPhotoSource) payload.photoSource = cleanPhotoSource;
          if (user.displayName) payload.addedByName = user.displayName.slice(0, 80);

          await setDoc(docRef, payload);
        }
        playGlassSound(soundEnabled, 'success');
        showToast('Hospital verification & photograph status updated.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `keralaHospitals/${input.hospitalId}`);
      }
    },
    [user, isAdmin, soundEnabled, showToast]
  );

  const deleteKeralaHospital = useCallback(
    async (hospitalId: string) => {
      if (!user || !user.emailVerified) return;
      try {
        await deleteDoc(doc(db, 'keralaHospitals', hospitalId));
        playGlassSound(soundEnabled, 'tap');
        showToast('Custom hospital entry removed from Firestore.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `keralaHospitals/${hospitalId}`);
      }
    },
    [user, soundEnabled, showToast]
  );

  const myTechnicianProfile = useMemo(() => {
    if (demoMode && demoRole === 'technician') {
      return DIGIFEST_DEMO_TECHNICIANS[0];
    }
    if (!user?.email) return null;
    return (
      technicians.find(
        (t) => t.email.toLowerCase() === user.email!.toLowerCase()
      ) || null
    );
  }, [demoMode, demoRole, user, technicians]);

  const effectiveBookings = useMemo(
    () =>
      demoMode
        ? DIGIFEST_DEMO_BOOKINGS.map((b) => ({
            ...b,
            ...(demoBookingPaymentUpdates[b.id] || {}),
          }))
        : bookings,
    [demoMode, bookings, demoBookingPaymentUpdates]
  );

  const mergedPaymentTransactions = useMemo(
    () => [...demoPaymentTransactions, ...paymentTransactions],
    [demoPaymentTransactions, paymentTransactions]
  );

  const effectiveAppliances = useMemo(
    () => (demoMode ? DIGIFEST_DEMO_APPLIANCES : appliances),
    [demoMode, appliances]
  );

  const effectiveWarranties = useMemo(
    () => (demoMode ? DIGIFEST_DEMO_WARRANTIES : warrantyCertificates),
    [demoMode, warrantyCertificates]
  );

  const effectiveTechnicians = useMemo(
    () => (demoMode ? DIGIFEST_DEMO_TECHNICIANS : technicians),
    [demoMode, technicians]
  );

  const effectiveTechAssignedBookings = useMemo(
    () =>
      demoMode
        ? DIGIFEST_DEMO_BOOKINGS
        : technicianAssignedBookings,
    [demoMode, technicianAssignedBookings]
  );

  const downloadJsonBackup = useCallback(() => {
    const filename = `SERVEON-BACKUP-${new Date().toISOString().slice(0, 10)}.json`;
    exportServeonBackup(filename, {
      exportedAt: new Date().toISOString(),
      account: {
        uid: profile.uid,
        fullName: profile.fullName,
        email: profile.email,
        phone: profile.phone,
        savedAddresses: profile.savedAddresses,
      },
      bookings: effectiveBookings,
      appliances: effectiveAppliances,
      warrantyCertificates: effectiveWarranties,
      membership,
    });
    playGlassSound(soundEnabled, 'success');
    showToast(`Downloaded backup file ${filename}`);
  }, [
    profile,
    effectiveBookings,
    effectiveAppliances,
    effectiveWarranties,
    membership,
    soundEnabled,
    showToast,
  ]);

  const value: ServeonContextValue = {
    authReady,
    user,
    isAdmin,
    demoMode,
    setDemoMode,
    demoRole,
    setDemoRole,
    profile,
    services,
    offers,
    reviews,
    bookings: effectiveBookings,
    technicianAssignedBookings: effectiveTechAssignedBookings,
    technicians: effectiveTechnicians,
    myTechnicianProfile,
    warrantyCertificates: effectiveWarranties,
    appliances: effectiveAppliances,
    paymentTransactions: mergedPaymentTransactions,
    membership,
    allMemberships,
    appConfig,
    serviceAreas,
    serviceAreasLoaded,
    areaRequests,
    checkedPincode: localPrefs.checkedPincode,
    setCheckedPincode,
    checkPincodeAvailability,
    submitAreaInterestRequest,
    allCustomers,
    supportTickets,
    notifications,
    selectedCity: localPrefs.city,
    recentSearches: localPrefs.recentSearches,
    toastMessage,
    signInOpen,
    setSignInOpen,
    gatewayConfigured,
    gatewayMode,
    pendingEmailChange,
    requestEmailChangeVerification,
    confirmVerifiedEmailUpdate,
    cancelPendingEmailChange,
    showToast,
    setSelectedCity,
    addRecentSearch,
    markAllNotificationsRead,
    signInWithGoogle,
    signOutUser,
    setTheme,
    updatePreferences,
    updateProfileDetails,
    saveAddresses,
    saveFamilyMembers,
    toggleFavouriteService,
    clearLocalCache,
    consultationsUsedThisPeriod,
    consultationsRemaining,
    getServiceMemberDiscountPercent,
    getDoctorDiscountPreview,
    createBooking,
    cancelBooking,
    respondToExtraWorkQuote,
    submitBookingReview,
    submitSupportTicket,
    doctorAppointments,
    createDoctorAppointment,
    cancelDoctorAppointment,
    initiateDoctorAppointmentPayment,
    allKeralaHospitals,
    firestoreHospitalsCount: firestoreHospitals.length,
    addKeralaHospital,
    adminVerifyKeralaHospital,
    deleteKeralaHospital,
    updateCustomerBookingMeta,
    initiateBookingPayment,
    simulateDemoPayment,
    activateFreeMembership,
    upgradePaidMembership,
    registerServiceProvider,
    saveAppliance,
    deleteAppliance,
    technicianUpdateJob,
    technicianSetAvailability,
    adminUpdateBooking,
    adminSaveTechnician,
    adminToggleTechnicianVerified,
    adminDeleteTechnician,
    adminIssueWarrantyCertificate,
    adminProcessRefund,
    adminSaveAppConfig,
    adminSaveService,
    adminDeleteService,
    adminSeedCatalog,
    adminSaveServiceArea,
    adminDeleteServiceArea,
    adminSeedStarterServiceAreas,
    adminUpdateAreaRequestStatus,
    adminDeleteAreaRequest,
    downloadJsonBackup,
    playTap,
  };

  return <ServeonContext.Provider value={value}>{children}</ServeonContext.Provider>;
};

export function useServeon() {
  const ctx = useContext(ServeonContext);
  if (!ctx) throw new Error('useServeon must be used within ServeonProvider');
  return ctx;
}
