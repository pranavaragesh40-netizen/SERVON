import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
  CITIES,
  DEFAULT_APP_CONFIG,
  DEFAULT_HEALTH_CHECKUP_PACKAGES,
  DEFAULT_MEMBERSHIP_PLANS,
  DEFAULT_OFFERS,
  INITIAL_NOTIFICATIONS,
} from '../data/catalog';
import {
  DEFAULT_MEDICINES,
  DELIVERY_TIERS,
  VERIFIED_AMBULANCE_SERVICES,
  VERIFIED_PHARMACIES,
} from '../data/pharmacyCatalog';
import {
  KERALA_HOSPITALS,
  VERIFIED_KERALA_DOCTORS,
  deriveHospitalCategories,
  getHospitalById,
} from '../data/keralaDoctors';
import type {
  AmbulanceService,
  AppConfigData,
  AppNotification,
  CartItem,
  ConsultationMode,
  CustomerMembership,
  DeliveryTierId,
  DoctorAppointment,
  FamilyMember,
  HospitalCategory,
  HospitalOwnershipType,
  KeralaDoctor,
  KeralaHospital,
  LanguageCode,
  MedicalSpeciality,
  MedicineCategory,
  MedicineItem,
  MedicineOrder,
  MedicineOrderItem,
  MedicineOrderStage,
  MembershipPlanConfig,
  MembershipTier,
  PaymentMethodId,
  PaymentTransaction,
  PromoOffer,
  RxVerificationRecord,
  SavedAddress,
  SupportTicket,
  ThemeMode,
  UserProfile,
  VerifiedPharmacy,
} from '../types';
import {
  addDaysIso,
  daysUntilIso,
  exportServeonBackup,
  playGlassSound,
  triggerBrowserNotification,
  triggerHaptic,
} from '../utils/feedback';
import { normalizeSavedAddress, validateIndianPincode } from '../utils/indiaLocations';

const LS_KEY = 'serveon_prefs_v2';
const CART_LS_KEY = 'serveon_cart_v1';
const PHARMA_SEEDED_KEY = 'serveon_pharma_seeded_v1';
const SAVED_HOSPITALS_LS_KEY = 'serveon_saved_hospitals_v1';
const RECENT_HOSPITALS_LS_KEY = 'serveon_recent_hospitals_v1';

const LEGACY_CATEGORY_MAP: Record<string, MedicineCategory> = {
  'Pain & Fever': 'Fever & Pain Relief',
  'Cold & Allergy': 'Allergy Care',
  'Digestive & Gut': 'Acidity & Stomach Care',
  'Vitamins & Immunity': 'Vitamins & Supplements',
  'First Aid & Wound Care': 'First-Aid Products',
};

const STALE_UNPHOTOGRAPHED_IDS = new Set([
  'med-dolo-650',
  'med-volini-spray',
  'med-otrivin-oxy',
  'med-okacet-10',
  'med-isabgol-husk',
  'med-digene-mint',
  'med-pantop-d',
  'med-refresh-tears',
  'med-shelcal-500',
  'med-neurobion-forte',
  'med-hansaplast-strips',
  'med-glycomet-gp1',
  'med-telma-40',
  'med-azithral-500',
]);

const REJECTED_IMAGE_SNIPPETS = [
  'detol_cairan_antiseptic',
  'vicks_cold_tabs',
  '/images/medicines/eye_drops.jpg',
  'adhesive_bandage',
  'gauze_bandage',
  'doloneurobion',
  'unsplash.com',
];

function isValidMedicineImageUrl(url?: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return false;
  if (REJECTED_IMAGE_SNIPPETS.some((s) => clean.includes(s))) return false;
  return (
    clean.startsWith('/images/medicines/') ||
    clean.startsWith('https://') ||
    clean.startsWith('data:image/')
  );
}

function normalizeMedicineCategory(raw: unknown): MedicineCategory {
  const str = typeof raw === 'string' ? raw.trim() : '';
  if (LEGACY_CATEGORY_MAP[str]) return LEGACY_CATEGORY_MAP[str];
  return (str || 'Fever & Pain Relief') as MedicineCategory;
}

function buildSanitizedOptionalMedFields(medicine: Partial<MedicineItem>): Record<string, string> {
  const optional: Record<string, string> = {};
  if (typeof medicine.productType === 'string' && medicine.productType.trim()) {
    optional.productType = medicine.productType.trim().slice(0, 60);
  }
  if (typeof medicine.strength === 'string' && medicine.strength.trim()) {
    optional.strength = medicine.strength.trim().slice(0, 80);
  }
  if (typeof medicine.usedFor === 'string' && medicine.usedFor.trim()) {
    optional.usedFor = medicine.usedFor.trim().slice(0, 400);
  }
  if (typeof medicine.warnings === 'string' && medicine.warnings.trim()) {
    optional.warnings = medicine.warnings.trim().slice(0, 400);
  }
  if (typeof medicine.imageSource === 'string' && medicine.imageSource.trim()) {
    optional.imageSource = medicine.imageSource.trim().slice(0, 160);
  }
  return optional;
}

interface LocalPrefs {
  theme: ThemeMode;
  language: LanguageCode;
  city: string;
  notificationsEnabled: boolean;
  bookingUpdatesEnabled: boolean;
  promoNotificationsEnabled: boolean;
  soundEffectsEnabled: boolean;
  appointmentRemindersEnabled: boolean;
  favouriteMedicineIds: string[];
  savedAddresses: SavedAddress[];
  recentSearches: string[];
  guestName: string;
  guestPhone: string;
}

const DEFAULT_ADDRESSES: SavedAddress[] = [
  {
    id: 'addr-home-kl',
    label: 'Home',
    addressType: 'Home',
    fullName: 'Guest Customer',
    mobileNumber: '+91 98470 12345',
    houseFlatNo: '14B',
    buildingName: 'Marine Residency',
    streetRoad: 'Hospital Road, Ernakulam South',
    locality: 'Ernakulam',
    state: 'Kerala',
    stateCode: 'KL',
    district: 'Ernakulam',
    city: 'Kochi',
    pincode: '682011',
    landmark: 'Near General Hospital Junction',
    addressLine: '14B, Marine Residency, Hospital Road, Ernakulam',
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
      const guestPhone = parsed.guestPhone || '+91 98470 12345';
      return {
        theme:
          parsed.theme && ['light', 'dark', 'aurora'].includes(parsed.theme)
            ? parsed.theme
            : 'light',
        language: parsed.language || 'English',
        city: parsed.city || CITIES[0],
        notificationsEnabled: parsed.notificationsEnabled ?? true,
        bookingUpdatesEnabled: parsed.bookingUpdatesEnabled ?? true,
        promoNotificationsEnabled: parsed.promoNotificationsEnabled ?? true,
        soundEffectsEnabled: parsed.soundEffectsEnabled ?? true,
        appointmentRemindersEnabled: parsed.appointmentRemindersEnabled ?? true,
        favouriteMedicineIds: Array.isArray(parsed.favouriteMedicineIds)
          ? parsed.favouriteMedicineIds
          : ['med-dolo-650', 'med-electral-ors'],
        savedAddresses: ensureAddressList(parsed.savedAddresses, guestName, guestPhone),
        recentSearches: Array.isArray(parsed.recentSearches)
          ? parsed.recentSearches
          : ['Dolo-650', 'Electral ORS', 'First Aid Kit'],
        guestName,
        guestPhone,
      };
    }
  } catch {
    // Ignore storage read failure
  }
  return {
    theme: 'light',
    language: 'English',
    city: CITIES[0],
    notificationsEnabled: true,
    bookingUpdatesEnabled: true,
    promoNotificationsEnabled: true,
    soundEffectsEnabled: true,
    appointmentRemindersEnabled: true,
    favouriteMedicineIds: ['med-dolo-650', 'med-electral-ors'],
    savedAddresses: DEFAULT_ADDRESSES,
    recentSearches: ['Dolo-650', 'Electral ORS', 'First Aid Kit'],
    guestName: 'Guest Customer',
    guestPhone: '+91 98470 12345',
  };
}

function loadLocalCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_LS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (i): i is CartItem =>
              Boolean(i) &&
              typeof (i as CartItem).medicineId === 'string' &&
              typeof (i as CartItem).quantity === 'number' &&
              (i as CartItem).quantity > 0
          )
          .slice(0, 40);
      }
    }
  } catch {
    // Ignore storage read failure
  }
  return [];
}

function loadHospitalListFromStorage(key: string): KeralaHospital[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is KeralaHospital =>
          Boolean(item) &&
          typeof (item as KeralaHospital).id === 'string' &&
          typeof (item as KeralaHospital).name === 'string' &&
          typeof (item as KeralaHospital).district === 'string'
      )
      .slice(0, 20);
  } catch {
    return [];
  }
}

export interface CreateMedicineOrderInput {
  customerName: string;
  customerPhone: string;
  addressLabel: string;
  addressLine: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  landmark?: string;
  deliveryTier: DeliveryTierId;
  prescriptionImageUrl?: string;
  prescriptionDoctorNote?: string;
  rxVerification?: RxVerificationRecord;
  promoCode?: string;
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

export interface PaymentOptionsInput {
  couponDiscountINR?: number;
  couponCode?: string;
  upiVpa?: string;
  preferredBank?: string;
  simulateOutcome?: 'successful' | 'failed';
  signal?: AbortSignal;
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
  primaryCategory?: HospitalCategory;
  categories?: HospitalCategory[];
  accreditation: string;
  visitingHours: string;
  imageUrl?: string;
  photoSource?: string;
  photoVerified?: boolean;
  detailsVerified?: boolean;
  verificationSource?: string;
  verificationDate?: string;
  registrationNumber?: string;
}

export interface AdminVerifyKeralaHospitalInput {
  hospitalId: string;
  detailsVerified: boolean;
  photoVerified: boolean;
  imageUrl?: string;
  photoSource?: string;
  ownershipType?: HospitalOwnershipType;
  primaryCategory?: HospitalCategory;
  phone?: string;
  websiteUrl?: string;
  verificationSource?: string;
  verificationDate?: string;
  registrationNumber?: string;
}

interface ServeonContextValue {
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  profile: UserProfile;
  pharmacies: VerifiedPharmacy[];
  medicines: MedicineItem[];
  cart: CartItem[];
  cartItemsDetailed: Array<{ item: CartItem; medicine: MedicineItem; pharmacy: VerifiedPharmacy | null }>;
  cartTotalQty: number;
  cartRequiresPrescription: boolean;
  cartSubtotalINR: number;
  cartMrpTotalINR: number;
  medicineOrders: MedicineOrder[];
  ambulanceServices: AmbulanceService[];
  offers: PromoOffer[];
  paymentTransactions: PaymentTransaction[];
  membership: CustomerMembership;
  allMemberships: CustomerMembership[];
  appConfig: AppConfigData;
  allCustomers: UserProfile[];
  supportTickets: SupportTicket[];
  notifications: AppNotification[];
  selectedCity: string;
  recentSearches: string[];
  toastMessage: string | null;
  signInOpen: boolean;
  setSignInOpen: (open: boolean) => void;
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
  toggleFavouriteMedicine: (medicineId: string) => Promise<void>;
  clearLocalCache: () => void;
  addToCart: (medicine: MedicineItem, delta?: number) => void;
  updateCartQty: (medicineId: string, qty: number) => void;
  removeFromCart: (medicineId: string) => void;
  clearCart: () => void;
  computeDeliveryCharge: (tier: DeliveryTierId, subtotalINR: number) => { chargeINR: number; waivedByPlus: boolean; waivedByThreshold: boolean };
  createMedicineOrder: (input: CreateMedicineOrderInput) => Promise<MedicineOrder>;
  cancelMedicineOrder: (orderId: string) => Promise<void>;
  initiateMedicineOrderPayment: (
    order: MedicineOrder,
    method: PaymentMethodId,
    options?: PaymentOptionsInput
  ) => Promise<PaymentTransaction>;
  consultationsUsedThisPeriod: number;
  consultationsRemaining: number;
  getDoctorDiscountPreview: (doctor: KeralaDoctor) => DoctorDiscountPreview;
  doctorAppointments: DoctorAppointment[];
  createDoctorAppointment: (input: CreateDoctorAppointmentInput) => Promise<DoctorAppointment>;
  rescheduleDoctorAppointment: (
    appointmentId: string,
    appointmentDate: string,
    appointmentTime: string
  ) => Promise<void>;
  cancelDoctorAppointment: (appointmentId: string) => Promise<void>;
  initiateDoctorAppointmentPayment: (
    appointment: DoctorAppointment,
    method: PaymentMethodId,
    options?: PaymentOptionsInput
  ) => Promise<PaymentTransaction>;
  allKeralaHospitals: KeralaHospital[];
  firestoreHospitalsCount: number;
  savedHospitalIds: string[];
  savedHospitalsOffline: KeralaHospital[];
  recentHospitals: KeralaHospital[];
  toggleSavedHospital: (hospital: KeralaHospital) => void;
  recordViewedHospital: (hospital: KeralaHospital) => void;
  userCoords: { lat: number; lng: number } | null;
  locationStatus: 'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable';
  requestUserLocation: (silent?: boolean) => Promise<{ lat: number; lng: number } | null>;
  appointmentRemindersEnabled: boolean;
  setAppointmentRemindersEnabled: (enabled: boolean) => void;
  notificationPermission: NotificationPermission | 'unsupported';
  requestBrowserNotificationPermission: () => Promise<NotificationPermission | 'unsupported'>;
  sendAppointmentReminderPreview: (appointment: DoctorAppointment) => void;
  addKeralaHospital: (input: SaveKeralaHospitalInput) => Promise<KeralaHospital>;
  adminVerifyKeralaHospital: (input: AdminVerifyKeralaHospitalInput) => Promise<void>;
  deleteKeralaHospital: (hospitalId: string) => Promise<void>;
  activateFreeMembership: () => Promise<void>;
  upgradePaidMembership: (
    tier: Exclude<MembershipTier, 'free'>,
    method: Exclude<PaymentMethodId, 'cash' | 'pay_at_hospital'>,
    options?: PaymentOptionsInput
  ) => Promise<PaymentTransaction>;
  submitSupportTicket: (subject: string, message: string) => Promise<void>;
  adminSeedPharmacyCatalog: () => Promise<void>;
  adminSavePharmacy: (pharmacy: Omit<VerifiedPharmacy, 'updatedAt'>) => Promise<void>;
  adminDeletePharmacy: (pharmacyId: string) => Promise<void>;
  adminSaveMedicine: (medicine: Omit<MedicineItem, 'updatedAt'>) => Promise<void>;
  adminDeleteMedicine: (medicineId: string) => Promise<void>;
  adminReviewPrescription: (
    orderId: string,
    decision: 'approved' | 'rejected',
    pharmacistName: string,
    pharmacistLicenseNo: string,
    note: string
  ) => Promise<void>;
  adminUpdateMedicineOrderStage: (orderId: string, status: MedicineOrderStage) => Promise<void>;
  adminSaveAmbulanceService: (service: Omit<AmbulanceService, 'updatedAt'>) => Promise<void>;
  adminDeleteAmbulanceService: (serviceId: string) => Promise<void>;
  adminProcessRefund: (
    tx: PaymentTransaction,
    refundAmount: number,
    reason: string
  ) => Promise<void>;
  adminSaveAppConfig: (next: Omit<AppConfigData, 'updatedAt'>) => Promise<void>;
  downloadJsonBackup: () => void;
  playTap: () => void;
}

const ServeonContext = createContext<ServeonContextValue | null>(null);

export const ServeonProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [localPrefs, setLocalPrefs] = useState<LocalPrefs>(() => loadLocalPrefs());
  const [cart, setCart] = useState<CartItem[]>(() => loadLocalCart());
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [remoteProfile, setRemoteProfile] = useState<UserProfile | null>(null);

  const [firestorePharmacies, setFirestorePharmacies] = useState<VerifiedPharmacy[]>([]);
  const [firestoreMedicines, setFirestoreMedicines] = useState<MedicineItem[]>([]);
  const [medicineOrders, setMedicineOrders] = useState<MedicineOrder[]>([]);
  const [firestoreAmbulances, setFirestoreAmbulances] = useState<AmbulanceService[]>([]);
  const [firestoreOffers, setFirestoreOffers] = useState<PromoOffer[]>([]);
  const [paymentTransactions, setPaymentTransactions] = useState<PaymentTransaction[]>([]);
  const [remoteMembership, setRemoteMembership] = useState<CustomerMembership | null>(null);
  const [allMemberships, setAllMemberships] = useState<CustomerMembership[]>([]);
  const [firestoreAppConfig, setFirestoreAppConfig] = useState<AppConfigData | null>(null);
  const [appConfigLoaded, setAppConfigLoaded] = useState(false);
  const [allCustomers, setAllCustomers] = useState<UserProfile[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [doctorAppointments, setDoctorAppointments] = useState<DoctorAppointment[]>([]);
  const [firestoreHospitals, setFirestoreHospitals] = useState<KeralaHospital[]>([]);

  const [pendingEmailChange, setPendingEmailChange] = useState<string | null>(null);
  const [readNotifIds, setReadNotifIds] = useState<Record<string, boolean>>({});
  const [extraNotifications, setExtraNotifications] = useState<AppNotification[]>(
    INITIAL_NOTIFICATIONS
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const [savedHospitalsOffline, setSavedHospitalsOffline] = useState<KeralaHospital[]>(() =>
    loadHospitalListFromStorage(SAVED_HOSPITALS_LS_KEY)
  );
  const [recentHospitals, setRecentHospitals] = useState<KeralaHospital[]>(() =>
    loadHospitalListFromStorage(RECENT_HOSPITALS_LS_KEY)
  );
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locationStatus, setLocationStatus] = useState<
    'idle' | 'requesting' | 'granted' | 'denied' | 'unavailable'
  >('idle');
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported'
  );
  const remindedAppointmentIdsRef = useRef<Set<string>>(new Set());
  const inFlightPaymentRefs = useRef<Set<string>>(new Set());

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

  const pushNotification = useCallback(
    (title: string, body: string, type: AppNotification['type'] = 'order') => {
      const enabled = remoteProfile?.notificationsEnabled ?? localPrefs.notificationsEnabled;
      const bookingEnabled =
        remoteProfile?.bookingUpdatesEnabled ?? localPrefs.bookingUpdatesEnabled;
      if (!enabled) return;
      if (type === 'order' && !bookingEnabled) return;
      const id = `notif-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      setExtraNotifications((prev) => [
        {
          id,
          title,
          body,
          timeLabel: 'Just now',
          unread: true,
          type,
        },
        ...prev.slice(0, 24),
      ]);
    },
    [
      remoteProfile?.notificationsEnabled,
      remoteProfile?.bookingUpdatesEnabled,
      localPrefs.notificationsEnabled,
      localPrefs.bookingUpdatesEnabled,
    ]
  );

  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(localPrefs));
    } catch {
      // Ignore storage quota errors
    }
  }, [localPrefs]);

  useEffect(() => {
    try {
      localStorage.setItem(CART_LS_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(
        SAVED_HOSPITALS_LS_KEY,
        JSON.stringify(savedHospitalsOffline.slice(0, 20))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [savedHospitalsOffline]);

  useEffect(() => {
    try {
      localStorage.setItem(
        RECENT_HOSPITALS_LS_KEY,
        JSON.stringify(recentHospitals.slice(0, 12))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [recentHospitals]);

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

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Public Pharmacy, Medicine, Ambulance, Hospital, Offer & Config listeners
  useEffect(() => {
    const unsubPharmacies = onSnapshot(
      collection(db, 'pharmacies'),
      (snap) => {
        setFirestorePharmacies(snap.docs.map((d) => d.data() as VerifiedPharmacy));
      },
      (err) => console.warn('Pharmacies read notice:', err.message)
    );

    const unsubMedicines = onSnapshot(
      collection(db, 'medicines'),
      (snap) => {
        setFirestoreMedicines(snap.docs.map((d) => d.data() as MedicineItem));
      },
      (err) => console.warn('Medicines read notice:', err.message)
    );

    const unsubAmbulances = onSnapshot(
      collection(db, 'ambulanceServices'),
      (snap) => {
        setFirestoreAmbulances(snap.docs.map((d) => d.data() as AmbulanceService));
      },
      (err) => console.warn('Ambulance services read notice:', err.message)
    );

    const unsubOffers = onSnapshot(
      collection(db, 'offers'),
      (snap) => {
        setFirestoreOffers(snap.docs.map((d) => d.data() as PromoOffer));
      },
      (err) => console.warn('Offers read notice:', err.message)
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
      (err) => console.warn('Kerala hospitals read notice:', err.message)
    );

    return () => {
      unsubPharmacies();
      unsubMedicines();
      unsubAmbulances();
      unsubOffers();
      unsubAppConfig();
      unsubKeralaHospitals();
    };
  }, []);

  // Authenticated user data listeners
  useEffect(() => {
    if (!authReady || !user) {
      setRemoteProfile(null);
      setMedicineOrders([]);
      setPaymentTransactions([]);
      setRemoteMembership(null);
      setAllMemberships([]);
      setAllCustomers([]);
      setSupportTickets([]);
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
            fullName: (user.displayName || 'MEDICARE PLUS Patient').slice(0, 80),
            email: (user.email || '').slice(0, 120),
            phone: localPrefs.guestPhone.slice(0, 24),
            photoUrl: (user.photoURL || '').slice(0, 500),
            savedAddresses: localPrefs.savedAddresses.slice(0, 10),
            favouriteMedicineIds: localPrefs.favouriteMedicineIds.slice(0, 50),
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
          const rawData = snap.data() as UserProfile & { favouriteServiceIds?: string[] };
          const normalizedAddresses = rawData.savedAddresses?.length
            ? rawData.savedAddresses.map((a) =>
                normalizeSavedAddress(a, rawData.fullName, rawData.phone)
              )
            : [];
          const favMeds = Array.isArray(rawData.favouriteMedicineIds)
            ? rawData.favouriteMedicineIds
            : localPrefs.favouriteMedicineIds;
          const data: UserProfile = {
            ...rawData,
            favouriteMedicineIds: favMeds,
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
            favouriteMedicineIds: favMeds,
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

    const ordersQuery = isAdmin
      ? query(collection(db, 'medicineOrders'))
      : query(collection(db, 'medicineOrders'), where('userId', '==', user.uid));

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as MedicineOrder);
        list.sort((a, b) => {
          const at = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          const bt = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          return bt - at;
        });
        setMedicineOrders(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'medicineOrders');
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

    return () => {
      cancelled = true;
      unsubProfile();
      unsubOrders();
      unsubTx();
      unsubMembership();
      unsubTickets();
      unsubCustomers();
      unsubAllMemberships();
      unsubDoctorAppointments();
    };
  }, [authReady, user, isAdmin]);

  const adminSaveAppConfig = useCallback(
    async (next: Omit<AppConfigData, 'updatedAt'>) => {
      if (!isAdmin) return;
      try {
        await setDoc(doc(db, 'appConfig', 'global'), {
          id: 'global',
          membershipPlans: next.membershipPlans,
          enabledPaymentMethods: next.enabledPaymentMethods,
          cashOnDeliveryEnabled: Boolean(next.cashOnDeliveryEnabled),
          freeDeliveryThresholdINR: Math.max(0, Math.round(Number(next.freeDeliveryThresholdINR) || 499)),
          deliveryFees: {
            economy: Math.max(0, Math.round(Number(next.deliveryFees?.economy) || 15)),
            standard: Math.max(0, Math.round(Number(next.deliveryFees?.standard) || 25)),
            express: Math.max(0, Math.round(Number(next.deliveryFees?.express) || 39)),
          },
          healthCheckupPackages:
            next.healthCheckupPackages || DEFAULT_HEALTH_CHECKUP_PACKAGES,
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        showToast('Platform pharmacy, membership & payment configuration saved.');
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
        cashOnDeliveryEnabled: DEFAULT_APP_CONFIG.cashOnDeliveryEnabled,
        freeDeliveryThresholdINR: DEFAULT_APP_CONFIG.freeDeliveryThresholdINR,
        deliveryFees: DEFAULT_APP_CONFIG.deliveryFees,
        healthCheckupPackages: DEFAULT_APP_CONFIG.healthCheckupPackages,
      });
    }
  }, [isAdmin, authReady, appConfigLoaded, firestoreAppConfig, adminSaveAppConfig]);

  const adminSeedPharmacyCatalog = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const batch = writeBatch(db);
      for (const p of VERIFIED_PHARMACIES) {
        batch.set(doc(db, 'pharmacies', p.id), {
          ...p,
          updatedAt: serverTimestamp(),
        });
      }
      for (const staleId of STALE_UNPHOTOGRAPHED_IDS) {
        batch.delete(doc(db, 'medicines', staleId));
      }
      for (const m of DEFAULT_MEDICINES) {
        const safeImg =
          m.imageUrl && m.imageUrl.length <= 250000 ? m.imageUrl : '';
        const {
          productType: _pt,
          strength: _st,
          usedFor: _uf,
          warnings: _wn,
          imageSource: _is,
          ...baseFields
        } = m;
        batch.set(doc(db, 'medicines', m.id), {
          ...baseFields,
          ...buildSanitizedOptionalMedFields(m),
          sellingPrice: Math.min(m.mrp, Math.max(1, m.sellingPrice)),
          imageUrl: safeImg,
          updatedAt: serverTimestamp(),
        });
      }
      for (const amb of VERIFIED_AMBULANCE_SERVICES) {
        batch.set(doc(db, 'ambulanceServices', amb.id), {
          ...amb,
          updatedAt: serverTimestamp(),
        });
      }
      for (const offer of DEFAULT_OFFERS) {
        batch.set(doc(db, 'offers', offer.id), offer);
      }
      await batch.commit();
      try {
        localStorage.setItem(PHARMA_SEEDED_KEY, 'true');
      } catch {
        // Ignore storage errors
      }
      playGlassSound(soundEnabled, 'success');
      showToast('Verified pharmacies, medicines & emergency ambulance directory synced to Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'pharmacies');
    }
  }, [isAdmin, soundEnabled, showToast]);

  useEffect(() => {
    if (!isAdmin || !authReady) return;
    let alreadySeeded = false;
    try {
      alreadySeeded = localStorage.getItem(PHARMA_SEEDED_KEY) === 'true';
    } catch {
      alreadySeeded = false;
    }
    if (firestorePharmacies.length === 0 && firestoreMedicines.length === 0 && !alreadySeeded) {
      void adminSeedPharmacyCatalog();
    }
  }, [
    isAdmin,
    authReady,
    firestorePharmacies.length,
    firestoreMedicines.length,
    adminSeedPharmacyCatalog,
  ]);

  const appConfig: AppConfigData = useMemo(() => {
    if (!firestoreAppConfig) return DEFAULT_APP_CONFIG;
    const mergedPlans = (
      firestoreAppConfig.membershipPlans?.length > 0
        ? firestoreAppConfig.membershipPlans
        : DEFAULT_APP_CONFIG.membershipPlans
    ).map((p) => {
      const base =
        DEFAULT_MEMBERSHIP_PLANS.find((d) => d.id === p.id) || DEFAULT_MEMBERSHIP_PLANS[0];
      return {
        ...base,
        ...p,
        freeMedicineDelivery:
          typeof p.freeMedicineDelivery === 'boolean'
            ? p.freeMedicineDelivery
            : base.freeMedicineDelivery,
        pharmacyDiscountPercent:
          typeof p.pharmacyDiscountPercent === 'number'
            ? p.pharmacyDiscountPercent
            : base.pharmacyDiscountPercent,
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
        renewalTerms: p.renewalTerms || base.renewalTerms,
      };
    });

    const rawMethods =
      firestoreAppConfig.enabledPaymentMethods?.length > 0
        ? firestoreAppConfig.enabledPaymentMethods
        : DEFAULT_APP_CONFIG.enabledPaymentMethods;

    return {
      id: 'global',
      membershipPlans: mergedPlans,
      enabledPaymentMethods: rawMethods,
      cashOnDeliveryEnabled:
        typeof firestoreAppConfig.cashOnDeliveryEnabled === 'boolean'
          ? firestoreAppConfig.cashOnDeliveryEnabled
          : true,
      freeDeliveryThresholdINR:
        typeof firestoreAppConfig.freeDeliveryThresholdINR === 'number'
          ? firestoreAppConfig.freeDeliveryThresholdINR
          : DEFAULT_APP_CONFIG.freeDeliveryThresholdINR,
      deliveryFees: {
        ...DEFAULT_APP_CONFIG.deliveryFees,
        ...(firestoreAppConfig.deliveryFees || {}),
      },
      healthCheckupPackages:
        firestoreAppConfig.healthCheckupPackages &&
        firestoreAppConfig.healthCheckupPackages.length > 0
          ? firestoreAppConfig.healthCheckupPackages
          : DEFAULT_HEALTH_CHECKUP_PACKAGES,
      updatedAt: firestoreAppConfig.updatedAt,
    };
  }, [firestoreAppConfig]);

  const pharmacies: VerifiedPharmacy[] = useMemo(() => {
    const map = new window.Map<string, VerifiedPharmacy>();
    for (const p of VERIFIED_PHARMACIES) {
      map.set(p.id, p);
    }
    for (const fsP of firestorePharmacies) {
      map.set(fsP.id, fsP);
    }
    return Array.from(map.values());
  }, [firestorePharmacies]);

  const medicines: MedicineItem[] = useMemo(() => {
    const verifiedMap = new window.Map(
      pharmacies.filter((p) => p.isVerified).map((p) => [p.id, p])
    );
    const map = new window.Map<string, MedicineItem>();
    for (const base of DEFAULT_MEDICINES) {
      map.set(base.id, {
        ...base,
        sellingPrice: Math.min(base.mrp, Math.max(1, base.sellingPrice)),
      });
    }
    for (const fsItem of firestoreMedicines) {
      const fallback = map.get(fsItem.id);
      if (!fallback && (STALE_UNPHOTOGRAPHED_IDS.has(fsItem.id) || !isValidMedicineImageUrl(fsItem.imageUrl))) {
        continue;
      }
      const safeMrp = Math.max(1, Number(fsItem.mrp) || fallback?.mrp || 1);
      const safeSell = Math.min(safeMrp, Math.max(1, Number(fsItem.sellingPrice) || safeMrp));
      const resolvedImage = isValidMedicineImageUrl(fsItem.imageUrl)
        ? fsItem.imageUrl.trim()
        : fallback?.imageUrl || '';
      map.set(fsItem.id, {
        ...(fallback || {}),
        ...fsItem,
        category: normalizeMedicineCategory(fsItem.category || fallback?.category),
        productType: fsItem.productType || fallback?.productType,
        strength: fsItem.strength || fallback?.strength,
        usedFor: fsItem.usedFor || fallback?.usedFor,
        warnings: fsItem.warnings || fallback?.warnings,
        imageSource: fsItem.imageSource || fallback?.imageSource,
        mrp: safeMrp,
        sellingPrice: safeSell,
        imageUrl: resolvedImage,
      });
    }
    return Array.from(map.values()).filter((m) =>
      isAdmin ? true : m.isActive && verifiedMap.has(m.pharmacyId)
    );
  }, [firestoreMedicines, pharmacies, isAdmin]);

  const ambulanceServices: AmbulanceService[] = useMemo(() => {
    const map = new window.Map<string, AmbulanceService>();
    for (const amb of VERIFIED_AMBULANCE_SERVICES) {
      map.set(amb.id, amb);
    }
    for (const fsAmb of firestoreAmbulances) {
      map.set(fsAmb.id, fsAmb);
    }
    return Array.from(map.values());
  }, [firestoreAmbulances]);

  const offers = useMemo(() => {
    return firestoreOffers.length > 0 ? firestoreOffers : DEFAULT_OFFERS;
  }, [firestoreOffers]);

  const profile: UserProfile = useMemo(() => {
    if (remoteProfile) {
      return {
        ...remoteProfile,
        familyMembers: Array.isArray(remoteProfile.familyMembers)
          ? remoteProfile.familyMembers
          : [],
        favouriteMedicineIds: Array.isArray(remoteProfile.favouriteMedicineIds)
          ? remoteProfile.favouriteMedicineIds
          : localPrefs.favouriteMedicineIds,
        email: user?.emailVerified && user.email ? user.email : remoteProfile.email,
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
      favouriteMedicineIds: localPrefs.favouriteMedicineIds,
      theme: localPrefs.theme,
      language: localPrefs.language,
      notificationsEnabled: localPrefs.notificationsEnabled,
      bookingUpdatesEnabled: localPrefs.bookingUpdatesEnabled,
      promoNotificationsEnabled: localPrefs.promoNotificationsEnabled,
      soundEffectsEnabled: localPrefs.soundEffectsEnabled,
    };
  }, [remoteProfile, user, localPrefs]);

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

  const notifications: AppNotification[] = useMemo(() => {
    const orderAlerts: AppNotification[] = medicineOrders
      .slice(0, 4)
      .map((order) => ({
        id: `ord-${order.id}-${order.status}`,
        title:
          order.status === 'delivered'
            ? `Order Delivered: ${order.id}`
            : order.status === 'out_for_delivery'
              ? `Out for Delivery: ${order.id}`
              : order.status === 'approved_and_packed'
                ? `Approved & Packed: ${order.id}`
                : order.status === 'pharmacy_reviewing'
                  ? `Pharmacist Reviewing: ${order.id}`
                  : `Order Received: ${order.id}`,
        body: `${order.items.length} medicine(s) from ${order.pharmacyName} · ${order.estimatedDeliveryLabel}`,
        timeLabel: order.status.replace(/_/g, ' '),
        unread: !readNotifIds[`ord-${order.id}-${order.status}`],
        type: 'order',
      }));

    const merged = [...orderAlerts, ...extraNotifications].map((n) => ({
      ...n,
      unread: n.unread && !readNotifIds[n.id],
    }));
    return merged;
  }, [medicineOrders, extraNotifications, readNotifIds]);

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
      showToast('Signed out of MEDICARE PLUS.');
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
    },
    [playTap, syncUserPatch]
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
      setLocalPrefs((prev) => ({ ...prev, ...patch }));
      await syncUserPatch(patch);
      showToast('Preferences saved');
    },
    [syncUserPatch, showToast]
  );

  const requestEmailChangeVerification = useCallback(
    async (newEmailRaw: string) => {
      if (!user || !auth.currentUser) {
        setSignInOpen(true);
        throw new Error('Please sign in first before changing your email address.');
      }
      const cleanEmail = newEmailRaw.trim();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cleanEmail)) {
        throw new Error('Enter a valid email address (for example, name@gmail.com).');
      }
      if (cleanEmail.toLowerCase() === (user.email || '').toLowerCase()) {
        throw new Error('That email address is already linked to your MEDICARE PLUS account.');
      }
      try {
        await verifyBeforeUpdateEmail(auth.currentUser, cleanEmail);
        setPendingEmailChange(cleanEmail);
        playGlassSound(soundEnabled, 'success');
        showToast(`Verification link sent to ${cleanEmail}. Check your inbox.`);
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/requires-recent-login') {
          await reauthenticateWithPopup(auth.currentUser, googleProvider);
          await verifyBeforeUpdateEmail(auth.currentUser, cleanEmail);
          setPendingEmailChange(cleanEmail);
          playGlassSound(soundEnabled, 'success');
          showToast(`Verification link sent to ${cleanEmail}.`);
          return;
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
        'Session refreshed after verification. Please sign in again with your new Gmail to load it everywhere.'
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
      setUser(auth.currentUser);
      setPendingEmailChange(null);
      playGlassSound(soundEnabled, 'success');
      showToast(`Email verified and updated to ${updatedAuthEmail}!`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${auth.currentUser.uid}`);
      return false;
    }
  }, [pendingEmailChange, soundEnabled, showToast]);

  const cancelPendingEmailChange = useCallback(() => {
    setPendingEmailChange(null);
  }, []);

  const updateProfileDetails = useCallback(
    async (patch: { fullName: string; phone: string; photoUrl?: string }) => {
      const fullName = patch.fullName.trim().slice(0, 80) || 'MEDICARE PLUS Patient';
      const phone = patch.phone.trim().slice(0, 24);
      const photoUrl = (patch.photoUrl || '').trim().slice(0, 500);
      setLocalPrefs((prev) => ({ ...prev, guestName: fullName, guestPhone: phone }));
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

  const toggleFavouriteMedicine = useCallback(
    async (medicineId: string) => {
      playTap();
      const exists = profile.favouriteMedicineIds.includes(medicineId);
      const next = exists
        ? profile.favouriteMedicineIds.filter((id) => id !== medicineId)
        : [...profile.favouriteMedicineIds, medicineId].slice(0, 50);
      setLocalPrefs((prev) => ({ ...prev, favouriteMedicineIds: next }));
      await syncUserPatch({ favouriteMedicineIds: next });
      showToast(exists ? 'Removed from saved medicines' : 'Saved medicine to favourites');
    },
    [playTap, profile.favouriteMedicineIds, syncUserPatch, showToast]
  );

  const setSelectedCity = useCallback((city: string) => {
    setLocalPrefs((prev) => ({ ...prev, city }));
  }, []);

  const addRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setLocalPrefs((prev) => ({
      ...prev,
      recentSearches: [clean, ...prev.recentSearches.filter((t) => t !== clean)].slice(0, 5),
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
    localStorage.removeItem(CART_LS_KEY);
    localStorage.removeItem(SAVED_HOSPITALS_LS_KEY);
    localStorage.removeItem(RECENT_HOSPITALS_LS_KEY);
    setLocalPrefs(loadLocalPrefs());
    setCart([]);
    setSavedHospitalsOffline([]);
    setRecentHospitals([]);
    showToast('Local cache & cart cleared.');
  }, [showToast]);

  const savedHospitalIds = useMemo(
    () => savedHospitalsOffline.map((h) => h.id),
    [savedHospitalsOffline]
  );

  const toggleSavedHospital = useCallback(
    (hospital: KeralaHospital) => {
      playTap();
      setSavedHospitalsOffline((prev) => {
        const exists = prev.some((h) => h.id === hospital.id);
        if (exists) {
          showToast(`Removed ${hospital.name} from saved hospitals.`);
          return prev.filter((h) => h.id !== hospital.id);
        }
        showToast(`Saved ${hospital.name} for offline reference.`);
        return [hospital, ...prev].slice(0, 20);
      });
    },
    [playTap, showToast]
  );

  const recordViewedHospital = useCallback((hospital: KeralaHospital) => {
    setRecentHospitals((prev) =>
      [hospital, ...prev.filter((h) => h.id !== hospital.id)].slice(0, 8)
    );
  }, []);

  const requestUserLocation = useCallback(
    async (silent = false): Promise<{ lat: number; lng: number } | null> => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setLocationStatus('unavailable');
        if (!silent) {
          showToast('Device GPS location is not available in this browser.');
        }
        return null;
      }
      setLocationStatus('requesting');
      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const coords = {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            };
            setUserCoords(coords);
            setLocationStatus('granted');
            if (!silent) {
              showToast('Location updated to calculate straight-line hospital distance.');
            }
            resolve(coords);
          },
          () => {
            setLocationStatus('denied');
            if (!silent) {
              showToast('Location permission declined. Showing verified Kerala hospitals.');
            }
            resolve(null);
          },
          { enableHighAccuracy: false, timeout: 9000, maximumAge: 180000 }
        );
      });
    },
    [showToast]
  );

  const setAppointmentRemindersEnabled = useCallback((enabled: boolean) => {
    setLocalPrefs((prev) => ({ ...prev, appointmentRemindersEnabled: enabled }));
    showToast(enabled ? 'Appointment reminders enabled.' : 'Appointment reminders paused.');
  }, [showToast]);

  const requestBrowserNotificationPermission = useCallback(async (): Promise<
    NotificationPermission | 'unsupported'
  > => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      showToast('Browser notifications are not supported on this device.');
      return 'unsupported';
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      if (result === 'granted') {
        setLocalPrefs((prev) => ({
          ...prev,
          notificationsEnabled: true,
          appointmentRemindersEnabled: true,
        }));
        triggerBrowserNotification(
          'MEDICARE PLUS Appointment Reminders Enabled',
          'You will receive local browser reminders while MEDICARE PLUS is open for upcoming visits.'
        );
        showToast('Browser appointment notifications enabled.');
      } else {
        showToast('Notification permission was not granted. In-app reminders remain active.');
      }
      return result;
    } catch {
      return Notification.permission;
    }
  }, [showToast]);

  const sendAppointmentReminderPreview = useCallback(
    (appointment: DoctorAppointment) => {
      const title = `Appointment Reminder: ${appointment.doctorName}`;
      const body = `${appointment.appointmentDate} at ${appointment.appointmentTime} · ${appointment.hospitalName}`;
      pushNotification(title, body, 'booking');
      const sentBrowser = triggerBrowserNotification(title, body, `apt-${appointment.id}`);
      showToast(
        sentBrowser
          ? 'Browser & in-app reminder sent.'
          : 'In-app reminder added to your notifications bell.'
      );
    },
    [pushNotification, showToast]
  );

  useEffect(() => {
    if (!localPrefs.appointmentRemindersEnabled || !localPrefs.notificationsEnabled) return;
    if (doctorAppointments.length === 0) return;

    for (const apt of doctorAppointments) {
      if (apt.status !== 'confirmed') continue;
      if (remindedAppointmentIdsRef.current.has(apt.id)) continue;
      const diff = daysUntilIso(apt.appointmentDate);
      if (diff >= 0 && diff <= 1) {
        remindedAppointmentIdsRef.current.add(apt.id);
        const dayWord = diff === 0 ? 'Today' : 'Tomorrow';
        const title = `${dayWord}: ${apt.doctorName}`;
        const body = `${apt.appointmentTime} · ${apt.hospitalName} (${apt.consultationMode})`;
        pushNotification(title, body, 'booking');
        triggerBrowserNotification(title, body, `apt-${apt.id}`);
      }
    }
  }, [
    doctorAppointments,
    localPrefs.appointmentRemindersEnabled,
    localPrefs.notificationsEnabled,
    pushNotification,
  ]);

  // Cart Operations
  const addToCart = useCallback(
    (medicine: MedicineItem, delta = 1) => {
      if (!medicine.inStock || medicine.stockQty <= 0) {
        showToast(`${medicine.name} is currently out of stock.`);
        return;
      }
      playTap();
      setCart((prev) => {
        const existing = prev.find((i) => i.medicineId === medicine.id);
        if (existing) {
          const nextQty = Math.min(medicine.stockQty, Math.max(0, existing.quantity + delta));
          if (nextQty <= 0) {
            return prev.filter((i) => i.medicineId !== medicine.id);
          }
          return prev.map((i) =>
            i.medicineId === medicine.id ? { ...i, quantity: nextQty } : i
          );
        }
        if (delta <= 0) return prev;
        return [...prev, { medicineId: medicine.id, quantity: Math.min(medicine.stockQty, delta) }];
      });
      if (delta > 0) {
        showToast(`Added ${medicine.name} to cart`);
      }
    },
    [playTap, showToast]
  );

  const updateCartQty = useCallback(
    (medicineId: string, qty: number) => {
      const med = medicines.find((m) => m.id === medicineId);
      const maxQty = med ? med.stockQty : 20;
      if (qty <= 0) {
        setCart((prev) => prev.filter((i) => i.medicineId !== medicineId));
        return;
      }
      setCart((prev) =>
        prev.map((i) =>
          i.medicineId === medicineId ? { ...i, quantity: Math.min(maxQty, qty) } : i
        )
      );
    },
    [medicines]
  );

  const removeFromCart = useCallback((medicineId: string) => {
    setCart((prev) => prev.filter((i) => i.medicineId !== medicineId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const cartItemsDetailed = useMemo(() => {
    const medMap = new window.Map(medicines.map((m) => [m.id, m]));
    const pharmMap = new window.Map(pharmacies.map((p) => [p.id, p]));
    return cart
      .map((item) => {
        const medicine = medMap.get(item.medicineId);
        if (!medicine) return null;
        return {
          item,
          medicine,
          pharmacy: pharmMap.get(medicine.pharmacyId) || null,
        };
      })
      .filter((x): x is { item: CartItem; medicine: MedicineItem; pharmacy: VerifiedPharmacy | null } => Boolean(x));
  }, [cart, medicines, pharmacies]);

  const cartTotalQty = useMemo(
    () => cartItemsDetailed.reduce((sum, entry) => sum + entry.item.quantity, 0),
    [cartItemsDetailed]
  );

  const cartRequiresPrescription = useMemo(
    () => cartItemsDetailed.some((entry) => entry.medicine.prescriptionRequired),
    [cartItemsDetailed]
  );

  const cartSubtotalINR = useMemo(
    () =>
      cartItemsDetailed.reduce(
        (sum, entry) => sum + entry.medicine.sellingPrice * entry.item.quantity,
        0
      ),
    [cartItemsDetailed]
  );

  const cartMrpTotalINR = useMemo(
    () =>
      cartItemsDetailed.reduce(
        (sum, entry) => sum + entry.medicine.mrp * entry.item.quantity,
        0
      ),
    [cartItemsDetailed]
  );

  const computeDeliveryCharge = useCallback(
    (tier: DeliveryTierId, subtotalINR: number) => {
      const baseFee = Math.max(0, appConfig.deliveryFees?.[tier] ?? DELIVERY_TIERS.find((t) => t.id === tier)?.feeINR ?? 25);
      const isPlusActive = membership.status === 'active' && membership.tier !== 'free';
      const waivedByPlus = Boolean(
        isPlusActive && activeMembershipPlan.freeMedicineDelivery && (tier === 'standard' || tier === 'economy')
      );
      const waivedByThreshold = Boolean(
        tier === 'standard' && subtotalINR >= (appConfig.freeDeliveryThresholdINR || 499)
      );
      return {
        chargeINR: waivedByPlus || waivedByThreshold ? 0 : baseFee,
        waivedByPlus,
        waivedByThreshold,
      };
    },
    [appConfig.deliveryFees, appConfig.freeDeliveryThresholdINR, membership.status, membership.tier, activeMembershipPlan.freeMedicineDelivery]
  );

  const createMedicineOrder = useCallback(
    async (input: CreateMedicineOrderInput): Promise<MedicineOrder> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Please sign in with Google to place a pharmacy medicine order.');
      }

      if (cartItemsDetailed.length === 0) {
        throw new Error('Your medicine cart is empty.');
      }

      const cleanPin = input.pincode.replace(/\D/g, '').slice(0, 6);
      if (!validateIndianPincode(cleanPin)) {
        throw new Error('Please enter a valid 6-digit Indian PIN code for delivery.');
      }

      const cleanName = input.customerName.trim().slice(0, 80);
      const cleanPhone = input.customerPhone.trim().slice(0, 24);
      const cleanAddress = input.addressLine.trim().slice(0, 240);
      if (!cleanName || cleanPhone.length < 6 || cleanAddress.length < 4) {
        throw new Error('Please enter recipient name, valid mobile number, and full delivery address.');
      }

      // Verify stock, legal MRP <= sellingPrice, and verified pharmacy status
      const orderItems: MedicineOrderItem[] = [];
      let primaryPharmacy: VerifiedPharmacy | null = null;
      let mrpTotalINR = 0;
      let subtotalINR = 0;
      let rxRequired = false;

      for (const entry of cartItemsDetailed) {
        const { item, medicine, pharmacy } = entry;
        if (!pharmacy || !pharmacy.isVerified) {
          throw new Error(`${medicine.name} cannot be ordered because its dispensing pharmacy is not verified.`);
        }
        if (!medicine.inStock || medicine.stockQty < item.quantity) {
          throw new Error(`Insufficient stock for ${medicine.name}. Available quantity: ${medicine.stockQty}.`);
        }
        if (medicine.sellingPrice > medicine.mrp) {
          throw new Error(`Pricing error on ${medicine.name}: selling price cannot exceed legal MRP.`);
        }
        if (!primaryPharmacy) {
          primaryPharmacy = pharmacy;
        }
        if (medicine.prescriptionRequired) {
          rxRequired = true;
        }
        const lineTotal = medicine.sellingPrice * item.quantity;
        mrpTotalINR += medicine.mrp * item.quantity;
        subtotalINR += lineTotal;
        orderItems.push({
          medicineId: medicine.id,
          name: medicine.name,
          genericComposition: medicine.genericComposition,
          manufacturer: medicine.manufacturer,
          packSize: medicine.packSize,
          pharmacyId: pharmacy.id,
          pharmacyName: pharmacy.name,
          quantity: item.quantity,
          mrp: medicine.mrp,
          unitPrice: medicine.sellingPrice,
          lineTotal,
          prescriptionRequired: medicine.prescriptionRequired,
        });
      }

      const cleanPrescriptionImg = (input.prescriptionImageUrl || '').trim();
      if (rxRequired && cleanPrescriptionImg.length < 10) {
        throw new Error('A doctor prescription upload is mandatory because your order contains prescription medicine(s).');
      }

      let verifiedRxRecord: RxVerificationRecord | undefined;
      if (rxRequired) {
        const candidate = input.rxVerification;
        if (
          !candidate ||
          !candidate.medicineName.trim() ||
          !candidate.strength.trim() ||
          !candidate.dosage.trim() ||
          !candidate.frequency.trim() ||
          !candidate.duration.trim() ||
          !candidate.checkedMedicineName ||
          !candidate.checkedStrength ||
          !candidate.checkedDosage ||
          !candidate.checkedFrequency ||
          !candidate.checkedDuration ||
          !candidate.reviewedAgainstOriginal
        ) {
          throw new Error(
            'Complete all 5 manual fields and comparison checkboxes in the Prescription Reader before placing a prescription order.'
          );
        }

        const token = await user.getIdToken();
        const verifyResp = await fetch('/api/prescriptions/verify', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            rxVerification: {
              ...candidate,
              pharmacistOrPrescriberCheckStatus: 'pending_review',
            },
          }),
        });
        const verifyJson = (await verifyResp.json().catch(() => ({}))) as {
          verified?: boolean;
          rxVerification?: RxVerificationRecord;
          error?: string;
        };
        if (!verifyResp.ok || !verifyJson.verified || !verifyJson.rxVerification) {
          throw new Error(
            verifyJson.error ||
              'Server prescription verification check failed. Please review your 5 prescription fields.'
          );
        }
        verifiedRxRecord = verifyJson.rxVerification;
      }

      const cleanPromo = (input.promoCode || '').trim().toUpperCase().slice(0, 24);
      let promoDiscount = 0;
      if (cleanPromo) {
        const matchedOffer = offers.find(
          (o) => o.isActive && o.code.toUpperCase() === cleanPromo && subtotalINR >= o.minOrderAmount
        );
        if (matchedOffer) {
          promoDiscount =
            matchedOffer.discountType === 'flat'
              ? matchedOffer.discountValue
              : Math.round((subtotalINR * matchedOffer.discountValue) / 100);
        }
      }

      const isPlusActive = membership.status === 'active' && membership.tier !== 'free';
      const plusDiscount = isPlusActive && activeMembershipPlan.pharmacyDiscountPercent > 0
        ? Math.round((subtotalINR * activeMembershipPlan.pharmacyDiscountPercent) / 100)
        : 0;
      const rawDiscount = Math.max(promoDiscount, plusDiscount);
      const discountAmount = subtotalINR > 1 ? Math.min(rawDiscount, subtotalINR - 1) : 0;

      const deliveryCalc = computeDeliveryCharge(input.deliveryTier, subtotalINR);
      const tierMeta = DELIVERY_TIERS.find((t) => t.id === input.deliveryTier) || DELIVERY_TIERS[1];
      const finalAmountINR = Math.max(1, subtotalINR - discountAmount + deliveryCalc.chargeINR);

      const id = `PHM-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      const initialStatus: MedicineOrderStage = rxRequired ? 'pharmacy_reviewing' : 'order_received';
      const payload = {
        id,
        userId: user.uid,
        customerName: cleanName,
        customerEmail: (user.email || '').slice(0, 120),
        customerPhone: cleanPhone,
        addressLabel: (input.addressLabel || 'Home').slice(0, 40),
        addressLine: cleanAddress,
        city: (input.city || 'Kochi').trim().slice(0, 80),
        district: (input.district || 'Ernakulam').trim().slice(0, 80),
        state: (input.state || 'Kerala').trim().slice(0, 80),
        pincode: cleanPin,
        landmark: (input.landmark || '').trim().slice(0, 120),
        items: orderItems,
        pharmacyId: primaryPharmacy?.id || VERIFIED_PHARMACIES[0].id,
        pharmacyName: primaryPharmacy?.name || VERIFIED_PHARMACIES[0].name,
        pharmacyLicenseNo: primaryPharmacy?.drugLicenseNo || VERIFIED_PHARMACIES[0].drugLicenseNo,
        prescriptionRequired: rxRequired,
        prescriptionImageUrl: rxRequired ? cleanPrescriptionImg.slice(0, 360000) : '',
        prescriptionDoctorNote: (input.prescriptionDoctorNote || '').trim().slice(0, 300),
        ...(verifiedRxRecord ? { rxVerification: verifiedRxRecord } : {}),
        pharmacistReviewStatus: (rxRequired ? 'pending_review' : 'not_required') as MedicineOrder['pharmacistReviewStatus'],
        pharmacistName: '',
        pharmacistLicenseNo: '',
        pharmacistReviewNote: '',
        deliveryTier: input.deliveryTier,
        deliveryChargeINR: deliveryCalc.chargeINR,
        mrpTotalINR,
        subtotalINR,
        discountAmount,
        promoCode: discountAmount > 0 ? (cleanPromo || (isPlusActive ? 'PLUS' : '')) : '',
        plusDeliveryWaived: deliveryCalc.waivedByPlus,
        finalAmountINR,
        estimatedDeliveryLabel: rxRequired
          ? `${tierMeta.etaLabel} (after pharmacist Rx verification)`
          : tierMeta.etaLabel,
        status: initialStatus,
        paymentStatus: 'pending' as const,
        paymentMethod: '' as const,
        transactionId: '',
        receiptNumber: '',
        refundStatus: 'none' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      try {
        await setDoc(doc(db, 'medicineOrders', id), payload);
        setCart([]);
        playGlassSound(soundEnabled, 'success');
        triggerHaptic([14, 24, 14]);
        pushNotification(
          rxRequired ? `Rx Review Started (${id})` : `Order Confirmed (${id})`,
          rxRequired
            ? 'Licensed pharmacist is checking your uploaded prescription before packing.'
            : `${orderItems.length} medicine(s) queued at ${payload.pharmacyName}. Complete payment to confirm dispatch.`,
          'order'
        );
        showToast(`Order ${id} created!`);
        return { ...payload, createdAt: new Date(), updatedAt: new Date() };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `medicineOrders/${id}`);
      }
    },
    [
      user,
      cartItemsDetailed,
      offers,
      membership.status,
      membership.tier,
      activeMembershipPlan.pharmacyDiscountPercent,
      computeDeliveryCharge,
      soundEnabled,
      pushNotification,
      showToast,
    ]
  );

  const cancelMedicineOrder = useCallback(
    async (orderId: string) => {
      if (!user || !user.emailVerified) return;
      try {
        await updateDoc(doc(db, 'medicineOrders', orderId), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'tap');
        showToast(`Order ${orderId} cancelled.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `medicineOrders/${orderId}`);
      }
    },
    [user, soundEnabled, showToast]
  );

  const runSimulatedPaymentCheckout = useCallback(
    async (params: {
      amountINR: number;
      receipt: string;
      purpose: 'medicine_order' | 'membership' | 'doctor_appointment';
      referenceId: string;
      method: Exclude<PaymentMethodId, 'cash' | 'pay_at_hospital'>;
      upiVpa?: string;
      preferredBank?: string;
      simulateOutcome?: 'successful' | 'failed';
      signal?: AbortSignal;
    }): Promise<{ orderId: string; paymentId: string }> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Sign in with Google to complete checkout.');
      }

      if (params.signal?.aborted) {
        throw new DOMException('Payment cancelled by user.', 'AbortError');
      }

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => resolve(), 750);
        if (params.signal) {
          const onAbort = () => {
            clearTimeout(timer);
            reject(new DOMException('Payment cancelled by user.', 'AbortError'));
          };
          params.signal.addEventListener('abort', onAbort, { once: true });
        }
      });

      const vpaLower = (params.upiVpa || '').trim().toLowerCase();
      if (
        params.simulateOutcome === 'failed' ||
        vpaLower.startsWith('fail@') ||
        vpaLower.startsWith('decline@')
      ) {
        throw new Error(
          `Payment authorization declined via ${params.method.replace(/_/g, ' ').toUpperCase()}. No amount was charged.`
        );
      }

      const suffix = `${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 899)}`;
      return {
        orderId: `SIM_ORD_${suffix}`,
        paymentId: `SIM_PAY_${suffix}`,
      };
    },
    [user]
  );

  const initiateMedicineOrderPayment = useCallback(
    async (
      order: MedicineOrder,
      method: PaymentMethodId,
      options?: PaymentOptionsInput
    ): Promise<PaymentTransaction> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Sign in with Google to complete pharmacy payment.');
      }

      if (method === 'cash' && !appConfig.cashOnDeliveryEnabled) {
        throw new Error('Cash on Delivery is currently disabled by administrator.');
      }

      if (method === 'pay_at_hospital') {
        throw new Error('Pay at Hospital Counter is only valid for in-person doctor appointments.');
      }

      if (
        order.paymentStatus === 'paid' ||
        order.paymentStatus === 'successful' ||
        paymentTransactions.some(
          (t) =>
            t.bookingId === order.id &&
            t.purpose === 'medicine_order' &&
            t.status === 'successful'
        )
      ) {
        throw new Error('This medicine order has already been paid. Duplicate payment blocked.');
      }

      const lockKey = `medicine_order:${order.id}`;
      if (inFlightPaymentRefs.current.has(lockKey)) {
        throw new Error('Payment is already being processed for this order.');
      }
      inFlightPaymentRefs.current.add(lockKey);

      const txId = `PHMPAY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const receiptNumber = `RCPT-${order.id.slice(-8)}-${Math.floor(100 + Math.random() * 900)}`;
      const extraCouponDiscount = Math.max(0, Math.round(options?.couponDiscountINR || 0));
      const basePayable = Math.max(1, order.finalAmountINR);
      const appliedExtraDiscount =
        basePayable > 1 ? Math.min(extraCouponDiscount, basePayable - 1) : 0;
      const totalDiscount = (order.discountAmount || 0) + appliedExtraDiscount;
      const finalAmount = Math.max(1, basePayable - appliedExtraDiscount);

      if (method === 'cash') {
        const codTxPayload = {
          id: txId,
          userId: user.uid,
          bookingId: order.id,
          purpose: 'medicine_order' as const,
          membershipPlanId: '',
          method: 'cash' as const,
          serviceCharge: order.subtotalINR,
          additionalCharges: order.deliveryChargeINR,
          discountAmount: totalDiscount,
          finalAmount,
          currency: 'INR' as const,
          status: 'pending' as const,
          gateway: 'cash_on_delivery' as const,
          gatewayOrderId: '',
          gatewayPaymentId: '',
          receiptNumber,
          customerName: (order.customerName || profile.fullName).slice(0, 80),
          customerEmail: (user.email || '').slice(0, 120),
          refundAmount: 0,
          refundReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        try {
          await setDoc(doc(db, 'paymentTransactions', txId), codTxPayload);
          await updateDoc(doc(db, 'medicineOrders', order.id), {
            paymentStatus: 'pending',
            paymentMethod: 'cash',
            transactionId: txId,
            receiptNumber,
            updatedAt: serverTimestamp(),
          });
          playGlassSound(soundEnabled, 'success');
          pushNotification(
            'Cash on Delivery Confirmed',
            `Order ${order.id} confirmed for Cash on Delivery · ₹${finalAmount}.`,
            'order'
          );
          showToast('Cash on Delivery confirmed! Pharmacy bill updated.');
          return { ...codTxPayload, createdAt: new Date(), updatedAt: new Date() };
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `paymentTransactions/${txId}`);
        } finally {
          inFlightPaymentRefs.current.delete(lockKey);
        }
      }

      try {
        const verified = await runSimulatedPaymentCheckout({
          amountINR: finalAmount,
          receipt: receiptNumber,
          purpose: 'medicine_order',
          referenceId: order.id,
          method,
          upiVpa: options?.upiVpa,
          preferredBank: options?.preferredBank,
          simulateOutcome: options?.simulateOutcome,
          signal: options?.signal,
        });

        const txPayload = {
          id: txId,
          userId: user.uid,
          bookingId: order.id,
          purpose: 'medicine_order' as const,
          membershipPlanId: '',
          method,
          serviceCharge: order.subtotalINR,
          additionalCharges: order.deliveryChargeINR,
          discountAmount: totalDiscount,
          finalAmount,
          currency: 'INR' as const,
          status: 'successful' as const,
          gateway: 'razorpay' as const,
          gatewayOrderId: verified.orderId,
          gatewayPaymentId: verified.paymentId,
          receiptNumber,
          customerName: (order.customerName || profile.fullName).slice(0, 80),
          customerEmail: (user.email || '').slice(0, 120),
          refundAmount: 0,
          refundReason: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        await setDoc(doc(db, 'paymentTransactions', txId), txPayload);
        await updateDoc(doc(db, 'medicineOrders', order.id), {
          paymentStatus: 'successful',
          paymentMethod: method,
          transactionId: txId,
          receiptNumber,
          updatedAt: serverTimestamp(),
        });

        playGlassSound(soundEnabled, 'success');
        triggerHaptic([15, 30, 15]);
        pushNotification(
          'Pharmacy Payment Confirmed',
          `₹${finalAmount} confirmed for order ${order.id}. Receipt ${receiptNumber}.`,
          'order'
        );
        showToast(`Payment successful! Receipt ${receiptNumber}`);
        return { ...txPayload, createdAt: new Date(), updatedAt: new Date() };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw err;
        }
        const message = err instanceof Error ? err.message : 'Payment did not complete.';
        pushNotification(
          'Payment Failed — Action Needed',
          `Payment for order ${order.id} did not complete: ${message}`,
          'order'
        );
        try {
          await setDoc(doc(db, 'paymentTransactions', txId), {
            id: txId,
            userId: user.uid,
            bookingId: order.id,
            purpose: 'medicine_order',
            membershipPlanId: '',
            method,
            serviceCharge: order.subtotalINR,
            additionalCharges: order.deliveryChargeINR,
            discountAmount: totalDiscount,
            finalAmount,
            currency: 'INR',
            status: 'failed',
            gateway: 'razorpay',
            gatewayOrderId: '',
            gatewayPaymentId: '',
            receiptNumber,
            customerName: (order.customerName || profile.fullName).slice(0, 80),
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
        throw new Error(message);
      } finally {
        inFlightPaymentRefs.current.delete(lockKey);
      }
    },
    [
      user,
      appConfig.cashOnDeliveryEnabled,
      profile.fullName,
      soundEnabled,
      showToast,
      pushNotification,
      runSimulatedPaymentCheckout,
      paymentTransactions,
    ]
  );

  const activateFreeMembership = useCallback(async () => {
    if (!user || !user.emailVerified) {
      setSignInOpen(true);
      throw new Error('Please sign in with Google to activate MEDICARE PLUS Free.');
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
      showToast('MEDICARE PLUS Free plan active.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `memberships/${user.uid}`);
    }
  }, [user, profile.fullName, soundEnabled, showToast]);

  const upgradePaidMembership = useCallback(
    async (
      tier: Exclude<MembershipTier, 'free'>,
      method: Exclude<PaymentMethodId, 'cash' | 'pay_at_hospital'>,
      options?: PaymentOptionsInput
    ): Promise<PaymentTransaction> => {
      if (!user || !user.emailVerified) {
        setSignInOpen(true);
        throw new Error('Sign in with Google to upgrade to MEDICARE PLUS.');
      }

      const plan = appConfig.membershipPlans.find((p) => p.id === tier && p.isActive);
      if (!plan) {
        throw new Error('Selected MEDICARE PLUS plan is not currently active.');
      }

      const lockKey = `membership:${user.uid}:${plan.id}`;
      if (inFlightPaymentRefs.current.has(lockKey)) {
        throw new Error('Membership payment is already in progress.');
      }
      inFlightPaymentRefs.current.add(lockKey);

      const txId = `MEM-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const receiptNumber = `PLUS-${tier.toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const extraCouponDiscount = Math.max(0, Math.round(options?.couponDiscountINR || 0));
      const appliedDiscount =
        plan.priceINR > 1 ? Math.min(extraCouponDiscount, plan.priceINR - 1) : 0;
      const finalAmount = Math.max(1, plan.priceINR - appliedDiscount);

      try {
        const verified = await runSimulatedPaymentCheckout({
          amountINR: finalAmount,
          receipt: receiptNumber,
          purpose: 'membership',
          referenceId: plan.id,
          method,
          upiVpa: options?.upiVpa,
          preferredBank: options?.preferredBank,
          simulateOutcome: options?.simulateOutcome,
          signal: options?.signal,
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
          discountAmount: appliedDiscount,
          finalAmount,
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
        pushNotification(
          'MEDICARE PLUS Activated',
          `${plan.name} is active until ${validUntil}. Receipt ${receiptNumber} (₹${finalAmount}).`,
          'offer'
        );
        showToast(`${plan.name} activated until ${validUntil}!`);
        return { ...txPayload, createdAt: new Date(), updatedAt: new Date() };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw err;
        }
        const message = err instanceof Error ? err.message : 'Membership payment failed.';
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
            discountAmount: appliedDiscount,
            finalAmount,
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
        throw new Error(message);
      } finally {
        inFlightPaymentRefs.current.delete(lockKey);
      }
    },
    [
      user,
      appConfig.membershipPlans,
      profile.fullName,
      runSimulatedPaymentCheckout,
      soundEnabled,
      showToast,
      pushNotification,
    ]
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

  // Admin Pharmacy, Medicine, Rx Review, Order Stage, Ambulance & Refund controls
  const adminSavePharmacy = useCallback(
    async (pharmacy: Omit<VerifiedPharmacy, 'updatedAt'>) => {
      if (!isAdmin) return;
      try {
        await setDoc(doc(db, 'pharmacies', pharmacy.id), {
          ...pharmacy,
          name: pharmacy.name.trim().slice(0, 140),
          drugLicenseNo: pharmacy.drugLicenseNo.trim().slice(0, 64),
          district: pharmacy.district.trim().slice(0, 80),
          city: pharmacy.city.trim().slice(0, 80),
          address: pharmacy.address.trim().slice(0, 240),
          pincode: pharmacy.pincode.trim().slice(0, 10),
          phone: pharmacy.phone.trim().slice(0, 32),
          operatingHours: pharmacy.operatingHours.trim().slice(0, 80),
          verifiedBySource: pharmacy.verifiedBySource.trim().slice(0, 160),
          isVerified: Boolean(pharmacy.isVerified),
          supportsCod: Boolean(pharmacy.supportsCod),
          supportsExpressDelivery: Boolean(pharmacy.supportsExpressDelivery),
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        showToast(`Saved pharmacy: ${pharmacy.name}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `pharmacies/${pharmacy.id}`);
      }
    },
    [isAdmin, soundEnabled, showToast]
  );

  const adminDeletePharmacy = useCallback(
    async (pharmacyId: string) => {
      if (!isAdmin) return;
      try {
        await deleteDoc(doc(db, 'pharmacies', pharmacyId));
        showToast('Pharmacy removed from Firestore.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `pharmacies/${pharmacyId}`);
      }
    },
    [isAdmin, showToast]
  );

  const adminSaveMedicine = useCallback(
    async (medicine: Omit<MedicineItem, 'updatedAt'>) => {
      if (!isAdmin) return;
      const mrp = Math.max(1, Number(medicine.mrp) || 1);
      const sellingPrice = Math.max(1, Number(medicine.sellingPrice) || mrp);
      if (sellingPrice > mrp) {
        throw new Error('Legal MRP policy: selling price cannot exceed printed MRP.');
      }
      const stockQty = Math.max(0, Math.round(Number(medicine.stockQty) || 0));
      const {
        productType: _pt,
        strength: _st,
        usedFor: _uf,
        warnings: _wn,
        imageSource: _is,
        ...coreMedicine
      } = medicine;
      try {
        await setDoc(doc(db, 'medicines', medicine.id), {
          ...coreMedicine,
          category: normalizeMedicineCategory(medicine.category),
          name: medicine.name.trim().slice(0, 140),
          genericComposition: medicine.genericComposition.trim().slice(0, 200),
          manufacturer: medicine.manufacturer.trim().slice(0, 120),
          packSize: medicine.packSize.trim().slice(0, 60),
          description: medicine.description.trim().slice(0, 500),
          usageNote: medicine.usageNote.trim().slice(0, 400),
          imageUrl: (medicine.imageUrl || '').slice(0, 260000),
          ...buildSanitizedOptionalMedFields(medicine),
          mrp,
          sellingPrice,
          stockQty,
          inStock: Boolean(medicine.inStock && stockQty > 0),
          prescriptionRequired: Boolean(medicine.prescriptionRequired),
          isActive: Boolean(medicine.isActive),
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        showToast(`Saved medicine: ${medicine.name}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `medicines/${medicine.id}`);
      }
    },
    [isAdmin, soundEnabled, showToast]
  );

  const adminDeleteMedicine = useCallback(
    async (medicineId: string) => {
      if (!isAdmin) return;
      try {
        await deleteDoc(doc(db, 'medicines', medicineId));
        showToast('Medicine removed from catalog.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `medicines/${medicineId}`);
      }
    },
    [isAdmin, showToast]
  );

  const adminReviewPrescription = useCallback(
    async (
      orderId: string,
      decision: 'approved' | 'rejected',
      pharmacistName: string,
      pharmacistLicenseNo: string,
      note: string
    ) => {
      if (!isAdmin) return;
      const cleanName = pharmacistName.trim().slice(0, 80);
      const cleanLic = pharmacistLicenseNo.trim().slice(0, 64);
      if (decision === 'approved' && (!cleanName || !cleanLic)) {
        throw new Error('Pharmacist full name and state Pharmacy Council license number are required to approve.');
      }
      const existingOrder = medicineOrders.find((o) => o.id === orderId);
      try {
        await updateDoc(doc(db, 'medicineOrders', orderId), {
          pharmacistReviewStatus: decision,
          pharmacistName: cleanName,
          pharmacistLicenseNo: cleanLic,
          pharmacistReviewNote: note.trim().slice(0, 300),
          ...(existingOrder?.rxVerification
            ? {
                rxVerification: {
                  ...existingOrder.rxVerification,
                  pharmacistOrPrescriberCheckStatus: decision,
                },
              }
            : {}),
          status: decision === 'approved' ? 'approved_and_packed' : 'rejected',
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, decision === 'approved' ? 'success' : 'tap');
        showToast(
          decision === 'approved'
            ? `Prescription approved by ${cleanName} (${cleanLic}). Order moved to Approved & Packed.`
            : `Order ${orderId} rejected by pharmacist.`
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `medicineOrders/${orderId}`);
      }
    },
    [isAdmin, medicineOrders, soundEnabled, showToast]
  );

  const adminUpdateMedicineOrderStage = useCallback(
    async (orderId: string, nextStatus: MedicineOrderStage) => {
      if (!isAdmin) return;
      const target = medicineOrders.find((o) => o.id === orderId);
      if (
        target?.prescriptionRequired &&
        ['approved_and_packed', 'out_for_delivery', 'delivered'].includes(nextStatus) &&
        target.pharmacistReviewStatus !== 'approved'
      ) {
        throw new Error(
          'Rx compliance lock: A licensed pharmacist must review and approve the prescription before packing or delivery.'
        );
      }
      try {
        await updateDoc(doc(db, 'medicineOrders', orderId), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        showToast(`Order ${orderId} updated to ${nextStatus.replace(/_/g, ' ')}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `medicineOrders/${orderId}`);
      }
    },
    [isAdmin, medicineOrders, soundEnabled, showToast]
  );

  const adminSaveAmbulanceService = useCallback(
    async (service: Omit<AmbulanceService, 'updatedAt'>) => {
      if (!isAdmin) return;
      try {
        await setDoc(doc(db, 'ambulanceServices', service.id), {
          ...service,
          name: service.name.trim().slice(0, 140),
          district: service.district.trim().slice(0, 80),
          city: service.city.trim().slice(0, 80),
          address: service.address.trim().slice(0, 240),
          phone: service.phone.trim().slice(0, 32),
          alternatePhone: (service.alternatePhone || '').trim().slice(0, 32),
          verificationSource: service.verificationSource.trim().slice(0, 160),
          notes: (service.notes || '').trim().slice(0, 300),
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        showToast(`Saved ambulance contact: ${service.name}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `ambulanceServices/${service.id}`);
      }
    },
    [isAdmin, soundEnabled, showToast]
  );

  const adminDeleteAmbulanceService = useCallback(
    async (serviceId: string) => {
      if (!isAdmin) return;
      try {
        await deleteDoc(doc(db, 'ambulanceServices', serviceId));
        showToast('Ambulance service entry deleted.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `ambulanceServices/${serviceId}`);
      }
    },
    [isAdmin, showToast]
  );

  const adminProcessRefund = useCallback(
    async (tx: PaymentTransaction, refundAmount: number, reason: string) => {
      if (!isAdmin || !user) return;
      const cleanAmount = Math.max(1, Math.min(tx.finalAmount, refundAmount));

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
          } else if (tx.purpose === 'medicine_order') {
            await updateDoc(doc(db, 'medicineOrders', tx.bookingId), {
              paymentStatus: 'refunded',
              refundStatus: 'refunded',
              updatedAt: serverTimestamp(),
            });
          }
        }
        playGlassSound(soundEnabled, 'success');
        pushNotification(
          'Refund Processed',
          `₹${cleanAmount} refunded for transaction ${tx.receiptNumber || tx.id}.`,
          'order'
        );
        showToast(`Refund of ₹${cleanAmount} processed for ${tx.id}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `paymentTransactions/${tx.id}`);
      }
    },
    [isAdmin, user, soundEnabled, showToast, pushNotification]
  );

  // Doctor Appointments & Kerala Hospital Directory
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
        pushNotification(
          `Appointment Saved (${id})`,
          `${verifiedDoc.fullName} · ${payload.appointmentDate} at ${payload.appointmentTime} (${hospital.name}).`,
          'booking'
        );
        triggerBrowserNotification(
          `Appointment Saved: ${verifiedDoc.fullName}`,
          `${payload.appointmentDate} at ${payload.appointmentTime} · ${hospital.name}`,
          `apt-${id}`
        );
        showToast(`Appointment saved with ${verifiedDoc.fullName} (${id})`);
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
      pushNotification,
      showToast,
    ]
  );

  const rescheduleDoctorAppointment = useCallback(
    async (appointmentId: string, appointmentDate: string, appointmentTime: string) => {
      if (!user || !user.emailVerified) return;
      const cleanDate = appointmentDate.trim().slice(0, 20);
      const cleanTime = appointmentTime.trim().slice(0, 40);
      if (cleanDate.length < 8 || cleanTime.length < 4) {
        throw new Error('Select a valid date and time slot to reschedule.');
      }
      const target = doctorAppointments.find((a) => a.id === appointmentId);
      try {
        await updateDoc(doc(db, 'doctorAppointments', appointmentId), {
          appointmentDate: cleanDate,
          appointmentTime: cleanTime,
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'success');
        const docLabel = target ? target.doctorName : appointmentId;
        pushNotification(
          'Appointment Rescheduled',
          `${docLabel} moved to ${cleanDate} at ${cleanTime}.`,
          'booking'
        );
        triggerBrowserNotification(
          `Rescheduled: ${docLabel}`,
          `New slot: ${cleanDate} at ${cleanTime}`,
          `apt-resched-${appointmentId}`
        );
        showToast(`Rescheduled to ${cleanDate} at ${cleanTime}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `doctorAppointments/${appointmentId}`);
      }
    },
    [user, doctorAppointments, soundEnabled, pushNotification, showToast]
  );

  const cancelDoctorAppointment = useCallback(
    async (appointmentId: string) => {
      if (!user || !user.emailVerified) return;
      const target = doctorAppointments.find((a) => a.id === appointmentId);
      try {
        await updateDoc(doc(db, 'doctorAppointments', appointmentId), {
          status: 'cancelled',
          updatedAt: serverTimestamp(),
        });
        playGlassSound(soundEnabled, 'tap');
        const docLabel = target ? target.doctorName : appointmentId;
        pushNotification(
          'Appointment Cancelled',
          `Your visit with ${docLabel} (${appointmentId}) was cancelled.`,
          'booking'
        );
        triggerBrowserNotification(
          `Cancelled: ${docLabel}`,
          `Appointment ${appointmentId} has been cancelled.`,
          `apt-cancel-${appointmentId}`
        );
        showToast('Doctor appointment cancelled.');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `doctorAppointments/${appointmentId}`);
      }
    },
    [user, doctorAppointments, soundEnabled, pushNotification, showToast]
  );

  const initiateDoctorAppointmentPayment = useCallback(
    async (
      appointment: DoctorAppointment,
      method: PaymentMethodId,
      options?: PaymentOptionsInput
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

      if (
        appointment.paymentStatus === 'paid' ||
        appointment.paymentStatus === 'successful' ||
        paymentTransactions.some(
          (t) =>
            t.bookingId === appointment.id &&
            t.purpose === 'doctor_appointment' &&
            t.status === 'successful'
        )
      ) {
        throw new Error('Consultation fee has already been paid. Duplicate payment blocked.');
      }

      const lockKey = `doctor:${appointment.id}`;
      if (inFlightPaymentRefs.current.has(lockKey)) {
        throw new Error('Payment is already being processed for this appointment.');
      }
      inFlightPaymentRefs.current.add(lockKey);

      const txId = `DOCPAY-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
      const receiptNumber = `RCPT-DOC-${appointment.id.slice(-8)}-${Math.floor(100 + Math.random() * 900)}`;
      const originalFee = Math.max(0, appointment.originalFeeINR || appointment.consultationFeeINR);
      const extraCouponDiscount = Math.max(0, Math.round(options?.couponDiscountINR || 0));
      const basePayable = Math.max(0, appointment.consultationFeeINR);
      const appliedExtraDiscount =
        basePayable > 1 ? Math.min(extraCouponDiscount, basePayable - 1) : 0;
      const memberDiscount =
        Math.max(0, appointment.memberDiscountINR || 0) + appliedExtraDiscount;
      const finalAmount = Math.max(0, basePayable - appliedExtraDiscount);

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
          pushNotification(
            'Hospital Counter Slip Ready',
            `Appointment with ${appointment.doctorName} confirmed for Pay at Hospital (₹${finalAmount}).`,
            'order'
          );
          showToast('Pay at Hospital Counter selected. Receipt slip generated.');
          return { ...hospitalTxPayload, createdAt: new Date(), updatedAt: new Date() };
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `paymentTransactions/${txId}`);
        } finally {
          inFlightPaymentRefs.current.delete(lockKey);
        }
      }

      try {
        const verified = await runSimulatedPaymentCheckout({
          amountINR: Math.max(1, finalAmount),
          receipt: receiptNumber,
          purpose: 'doctor_appointment',
          referenceId: appointment.id,
          method,
          upiVpa: options?.upiVpa,
          preferredBank: options?.preferredBank,
          simulateOutcome: options?.simulateOutcome,
          signal: options?.signal,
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
        pushNotification(
          'Consultation Fee Paid',
          `₹${finalAmount} confirmed for ${appointment.doctorName} (${appointment.hospitalName}). Receipt ${receiptNumber}.`,
          'order'
        );
        showToast(`Consultation fee paid! Receipt ${receiptNumber}`);
        return { ...txPayload, createdAt: new Date(), updatedAt: new Date() };
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          throw err;
        }
        const message =
          err instanceof Error ? err.message : 'Consultation payment did not complete.';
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
        throw new Error(message);
      } finally {
        inFlightPaymentRefs.current.delete(lockKey);
      }
    },
    [
      user,
      profile.fullName,
      soundEnabled,
      showToast,
      pushNotification,
      runSimulatedPaymentCheckout,
      paymentTransactions,
    ]
  );

  const allKeralaHospitals = useMemo<KeralaHospital[]>(() => {
    const withCategories = (h: KeralaHospital): KeralaHospital => {
      if (h.categories && h.categories.length > 0 && h.primaryCategory) {
        return h;
      }
      const derived = deriveHospitalCategories(h);
      return {
        ...h,
        primaryCategory: h.primaryCategory || derived.primaryCategory,
        categories: h.categories?.length ? h.categories : derived.categories,
      };
    };

    if (firestoreHospitals.length === 0) return KERALA_HOSPITALS;
    const firestoreById = new Map<string, KeralaHospital>();
    for (const h of firestoreHospitals) {
      firestoreById.set(h.id, withCategories({ ...h, isDatasetRecord: false }));
    }
    const baseMerged = KERALA_HOSPITALS.map((h) => {
      const override = firestoreById.get(h.id);
      if (!override) return h;
      firestoreById.delete(h.id);
      return withCategories({
        ...h,
        ...override,
        isDatasetRecord: h.isDatasetRecord,
      });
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
      const cleanVerificationSource =
        canSelfVerify && detailsVerified
          ? (input.verificationSource || 'Verified Admin Official Record Check').trim().slice(0, 160)
          : '';
      const cleanVerificationDate =
        canSelfVerify && detailsVerified
          ? (input.verificationDate || new Date().toISOString().slice(0, 10)).trim().slice(0, 32)
          : '';
      const cleanRegNo =
        canSelfVerify && detailsVerified
          ? (input.registrationNumber || '').trim().slice(0, 64)
          : '';

      const derived = deriveHospitalCategories({
        name,
        accreditation: input.accreditation,
        ownershipType: input.ownershipType,
        departments: safeDepartments,
        primaryCategory: input.primaryCategory,
        categories: input.categories,
      });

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
        primaryCategory: derived.primaryCategory,
        categories: derived.categories.slice(0, 12),
        photoVerified,
        accreditation: (
          input.accreditation.trim() ||
          (detailsVerified ? 'Verified Hospital Entry' : 'Not Yet Verified')
        ).slice(0, 160),
        visitingHours: (input.visitingHours.trim() || 'OPD timings not verified').slice(0, 120),
        detailsVerified,
        verificationSource: cleanVerificationSource,
        verificationDate: cleanVerificationDate,
        registrationNumber: cleanRegNo,
        sourceDataset: (
          canSelfVerify
            ? 'Verified Admin Directory Addition'
            : 'Community Submission (Not Yet Verified)'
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
        showToast(
          detailsVerified
            ? `Added verified hospital: ${name}`
            : `Submitted ${name} (marked Not Yet Verified)`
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
          primaryCategory: derived.primaryCategory,
          categories: derived.categories,
          imageUrl: cleanImageUrl || undefined,
          photoVerified,
          photoSource: cleanPhotoSource || undefined,
          accreditation: payload.accreditation as string,
          visitingHours: payload.visitingHours as string,
          detailsVerified,
          verificationSource: cleanVerificationSource || undefined,
          verificationDate: cleanVerificationDate || undefined,
          registrationNumber: cleanRegNo || undefined,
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
      const cleanWebsite =
        input.websiteUrl !== undefined ? input.websiteUrl.trim().slice(0, 240) : undefined;
      const cleanPhone = input.phone !== undefined ? input.phone.trim().slice(0, 40) : undefined;
      const cleanVerificationSource = input.detailsVerified
        ? (input.verificationSource?.trim() || 'Kerala Clinical Establishment / DHS Official Register').slice(0, 160)
        : '';
      const cleanVerificationDate = input.detailsVerified
        ? (input.verificationDate?.trim() || new Date().toISOString().slice(0, 10)).slice(0, 32)
        : '';
      const cleanRegistrationNo =
        input.registrationNumber !== undefined
          ? input.registrationNumber.trim().slice(0, 64)
          : undefined;

      try {
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const existingData = snap.data() as KeralaHospital;
          const derived = deriveHospitalCategories({
            ...existingData,
            ownershipType: input.ownershipType || existingData.ownershipType,
            primaryCategory: input.primaryCategory || existingData.primaryCategory,
          });
          const patch: Record<string, unknown> = {
            detailsVerified: input.detailsVerified,
            verificationSource: cleanVerificationSource,
            verificationDate: cleanVerificationDate,
            photoVerified,
            imageUrl: cleanImageUrl,
            photoSource: cleanPhotoSource,
            primaryCategory: derived.primaryCategory,
            categories: derived.categories.slice(0, 12),
            updatedAt: serverTimestamp(),
          };
          if (input.ownershipType) patch.ownershipType = input.ownershipType;
          if (cleanPhone !== undefined) patch.phone = cleanPhone;
          if (cleanWebsite !== undefined) patch.websiteUrl = cleanWebsite;
          if (cleanRegistrationNo !== undefined) patch.registrationNumber = cleanRegistrationNo;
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
          const derived = deriveHospitalCategories({
            ...base,
            ownershipType: input.ownershipType || base.ownershipType || 'Not Verified',
            primaryCategory: input.primaryCategory || base.primaryCategory,
          });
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
            primaryCategory: derived.primaryCategory,
            categories: derived.categories.slice(0, 12),
            photoVerified,
            accreditation: (base.accreditation || 'Dataset Entry').slice(0, 160),
            visitingHours: (base.visitingHours || 'Contact hospital for OPD hours').slice(0, 120),
            detailsVerified: input.detailsVerified,
            verificationSource: cleanVerificationSource,
            verificationDate: cleanVerificationDate,
            registrationNumber: (cleanRegistrationNo ?? base.registrationNumber ?? '').slice(0, 64),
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
        showToast(
          input.detailsVerified
            ? 'Hospital marked VERIFIED with official source & date.'
            : 'Hospital status updated to Not Yet Verified.'
        );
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

  const downloadJsonBackup = useCallback(() => {
    exportServeonBackup(`medicare-plus-backup-${new Date().toISOString().slice(0, 10)}.json`, {
      exportedAt: new Date().toISOString(),
      pharmaciesCount: pharmacies.length,
      medicinesCount: medicines.length,
      medicineOrdersCount: medicineOrders.length,
      doctorAppointmentsCount: doctorAppointments.length,
      ambulanceServicesCount: ambulanceServices.length,
      transactionsCount: paymentTransactions.length,
      medicineOrders,
      doctorAppointments,
      paymentTransactions,
    });
    showToast('Exported MEDICARE PLUS Pharmacy & Healthcare JSON backup');
  }, [
    pharmacies.length,
    medicines.length,
    medicineOrders,
    doctorAppointments,
    ambulanceServices.length,
    paymentTransactions,
    showToast,
  ]);

  const value: ServeonContextValue = {
    authReady,
    user,
    isAdmin,
    profile,
    pharmacies,
    medicines,
    cart,
    cartItemsDetailed,
    cartTotalQty,
    cartRequiresPrescription,
    cartSubtotalINR,
    cartMrpTotalINR,
    medicineOrders,
    ambulanceServices,
    offers,
    paymentTransactions,
    membership,
    allMemberships,
    appConfig,
    allCustomers,
    supportTickets,
    notifications,
    selectedCity: localPrefs.city,
    recentSearches: localPrefs.recentSearches,
    toastMessage,
    signInOpen,
    setSignInOpen,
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
    toggleFavouriteMedicine,
    clearLocalCache,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    computeDeliveryCharge,
    createMedicineOrder,
    cancelMedicineOrder,
    initiateMedicineOrderPayment,
    consultationsUsedThisPeriod,
    consultationsRemaining,
    getDoctorDiscountPreview,
    doctorAppointments,
    createDoctorAppointment,
    rescheduleDoctorAppointment,
    cancelDoctorAppointment,
    initiateDoctorAppointmentPayment,
    allKeralaHospitals,
    firestoreHospitalsCount: firestoreHospitals.length,
    savedHospitalIds,
    savedHospitalsOffline,
    recentHospitals,
    toggleSavedHospital,
    recordViewedHospital,
    userCoords,
    locationStatus,
    requestUserLocation,
    appointmentRemindersEnabled: localPrefs.appointmentRemindersEnabled,
    setAppointmentRemindersEnabled,
    notificationPermission,
    requestBrowserNotificationPermission,
    sendAppointmentReminderPreview,
    addKeralaHospital,
    adminVerifyKeralaHospital,
    deleteKeralaHospital,
    activateFreeMembership,
    upgradePaidMembership,
    submitSupportTicket,
    adminSeedPharmacyCatalog,
    adminSavePharmacy,
    adminDeletePharmacy,
    adminSaveMedicine,
    adminDeleteMedicine,
    adminReviewPrescription,
    adminUpdateMedicineOrderStage,
    adminSaveAmbulanceService,
    adminDeleteAmbulanceService,
    adminProcessRefund,
    adminSaveAppConfig,
    downloadJsonBackup,
    playTap,
  };

  return <ServeonContext.Provider value={value}>{children}</ServeonContext.Provider>;
};

export function useServeon(): ServeonContextValue {
  const ctx = useContext(ServeonContext);
  if (!ctx) {
    throw new Error('useServeon must be used within a ServeonProvider');
  }
  return ctx;
}
