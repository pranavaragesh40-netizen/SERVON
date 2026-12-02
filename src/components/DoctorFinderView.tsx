import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Bell,
  Bookmark,
  BookmarkCheck,
  Building2,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Globe,
  ImageOff,
  Info,
  LocateFixed,
  Lock,
  Mail,
  MapPin,
  Phone,
  PlusCircle,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  UserRound,
  Users,
  Video,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  HOSPITAL_CATEGORIES,
  KERALA_DISTRICTS,
  SPECIALITY_QUICK_OPTIONS,
  VERIFIED_KERALA_DOCTORS,
  buildDoctorSlots,
  deriveHospitalCategories,
} from '../data/keralaDoctors';
import { useServeon } from '../context/ServeonContext';
import type {
  ConsultationMode,
  DoctorAppointment,
  DoctorAppointmentSlot,
  DoctorFinderRecommendation,
  DoctorFinderResponse,
  HospitalCategory,
  HospitalOwnershipType,
  KeralaHospital,
  MedicalSpeciality,
  PaymentTransaction,
} from '../types';
import {
  downloadPaymentReceipt,
  formatINR,
  formatStraightLineKm,
  getHospitalOpenStatus,
  haversineDistanceKm,
  parseHospitalCoordinates,
} from '../utils/feedback';
import { PaymentCheckoutModal } from './PaymentCheckoutModal';
import { BrandLogo } from './BrandLogo';

interface DoctorFinderViewProps {
  onBack: () => void;
  initialSubTab?: 'finder' | 'hospitals' | 'appointments';
  initialOwnershipFilter?: HospitalOwnershipType | 'All';
  initialSpecialityFilter?: MedicalSpeciality | 'All';
  initialHospitalDistrict?: string;
  initialHospitalSearch?: string;
  initialDoctorSearch?: string;
  initialHospitalId?: string;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  detectedSpeciality?: MedicalSpeciality | null;
  intentMode?: DoctorFinderResponse['intentMode'];
}

const EXAMPLE_PROMPTS = [
  'I need a skin doctor.',
  'I have a tooth problem.',
  'I need a heart specialist.',
  'I need a doctor for my child.',
  'I need an eye specialist.',
  'I have stomach pain and acidity.',
  'എനിക്ക് ചെവി വേദനയുണ്ട് (Ear pain)',
];

const INITIAL_HOSPITAL_BATCH = 40;
const HOSPITAL_LOAD_STEP = 50;

const HospitalMedia: React.FC<{
  imageUrl?: string;
  photoVerified: boolean;
  photoSource?: string;
  hospitalName: string;
  district: string;
  city: string;
}> = ({ imageUrl, photoVerified, photoSource, hospitalName, district, city }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [imageUrl, photoVerified]);

  if (photoVerified && imageUrl && !imgError) {
    return (
      <div className="relative aspect-[4/3] w-full rounded-[20px] overflow-hidden border border-white/75 dark:border-white/20 bg-slate-200 dark:bg-slate-800 shadow-sm group">
        <img
          src={imageUrl}
          alt={`${hospitalName} exterior photograph in ${district}, Kerala`}
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 via-black/30 to-transparent pointer-events-none" />
        <div className="absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2 text-white">
          <div className="min-w-0">
            <span className="block text-[11px] font-medium text-white/95 truncate">
              {city}, {district}
            </span>
            {photoSource && (
              <span className="block text-[10px] text-white/80 truncate">
                Source: {photoSource}
              </span>
            )}
          </div>
          <span className="text-[10px] font-semibold text-emerald-200 shrink-0">
            Original Photo
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="relative aspect-[4/3] w-full rounded-[20px] overflow-hidden border border-slate-300/60 dark:border-white/15 bg-gradient-to-br from-slate-500/10 via-sky-500/8 to-indigo-500/10 p-4 flex flex-col items-center justify-center text-center gap-2">
      <div className="w-11 h-11 rounded-2xl bg-white/70 dark:bg-white/10 border border-black/5 dark:border-white/15 flex items-center justify-center text-slate-600 dark:text-slate-300">
        <ImageOff className="w-5 h-5" />
      </div>
      <div className="space-y-0.5 max-w-[230px]">
        <p className="text-sm font-display font-bold text-slate-800 dark:text-slate-100">
          Photo Not Available
        </p>
        <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
          Verified original hospital photograph not yet attached ({district})
        </p>
      </div>
    </div>
  );
};

export const DoctorFinderView: React.FC<DoctorFinderViewProps> = ({
  onBack,
  initialSubTab = 'finder',
  initialOwnershipFilter = 'All',
  initialSpecialityFilter = 'All',
  initialHospitalDistrict = 'All Kerala',
  initialHospitalSearch = '',
  initialDoctorSearch = '',
  initialHospitalId = '',
}) => {
  const {
    user,
    isAdmin,
    profile,
    membership,
    appConfig,
    paymentTransactions,
    getDoctorDiscountPreview,
    doctorAppointments,
    createDoctorAppointment,
    rescheduleDoctorAppointment,
    cancelDoctorAppointment,
    appointmentRemindersEnabled,
    sendAppointmentReminderPreview,
    allKeralaHospitals,
    firestoreHospitalsCount,
    savedHospitalIds,
    savedHospitalsOffline,
    recentHospitals,
    toggleSavedHospital,
    recordViewedHospital,
    userCoords,
    locationStatus,
    requestUserLocation,
    addKeralaHospital,
    adminVerifyKeralaHospital,
    deleteKeralaHospital,
    setSignInOpen,
    showToast,
    playTap,
  } = useServeon();

  const isPlusActive = membership.status === 'active' && membership.tier !== 'free';
  const activePlusPlan = useMemo(
    () => appConfig.membershipPlans.find((p) => p.id === membership.tier),
    [appConfig.membershipPlans, membership.tier]
  );

  const [activeSubTab, setActiveSubTab] = useState<'finder' | 'hospitals' | 'appointments'>(
    initialSubTab
  );
  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [queryInput, setQueryInput] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('All Kerala');
  const [locationSearch, setLocationSearch] = useState(initialDoctorSearch);
  const [selectedSpeciality, setSelectedSpeciality] = useState<MedicalSpeciality | 'All'>(
    initialSpecialityFilter
  );
  const [consultationModeFilter, setConsultationModeFilter] = useState<ConsultationMode | 'all'>(
    'all'
  );

  // Hospital Directory dedicated filters & pagination
  const [hospitalDistrict, setHospitalDistrict] = useState<string>(initialHospitalDistrict);
  const [hospitalSearch, setHospitalSearch] = useState(initialHospitalSearch);
  const [hospitalSpecialityFilter, setHospitalSpecialityFilter] = useState<MedicalSpeciality | 'All'>(
    'All'
  );
  const [hospitalCategoryFilter, setHospitalCategoryFilter] = useState<HospitalCategory | 'All'>(
    'All'
  );
  const [hospitalOwnershipFilter, setHospitalOwnershipFilter] = useState<
    HospitalOwnershipType | 'All'
  >(initialOwnershipFilter);
  const [onlyOpenNowHospitals, setOnlyOpenNowHospitals] = useState(false);
  const [sortNearestHospitals, setSortNearestHospitals] = useState(false);
  const [onlySavedHospitals, setOnlySavedHospitals] = useState(false);
  const [inspectedHospital, setInspectedHospital] = useState<KeralaHospital | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<DoctorAppointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleBusy, setRescheduleBusy] = useState(false);

  useEffect(() => {
    setActiveSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setHospitalOwnershipFilter(initialOwnershipFilter);
  }, [initialOwnershipFilter]);

  useEffect(() => {
    setSelectedSpeciality(initialSpecialityFilter);
  }, [initialSpecialityFilter]);

  useEffect(() => {
    setHospitalDistrict(initialHospitalDistrict);
  }, [initialHospitalDistrict]);

  useEffect(() => {
    setHospitalSearch(initialHospitalSearch);
  }, [initialHospitalSearch]);

  useEffect(() => {
    setLocationSearch(initialDoctorSearch);
  }, [initialDoctorSearch]);

  useEffect(() => {
    if (!initialHospitalId) return;
    const match = allKeralaHospitals.find((h) => h.id === initialHospitalId);
    if (match) {
      setInspectedHospital(match);
      recordViewedHospital(match);
    }
  }, [initialHospitalId, allKeralaHospitals, recordViewedHospital]);

  const [hospitalVerificationFilter, setHospitalVerificationFilter] = useState<
    'all' | 'verified' | 'unverified' | 'photo_verified'
  >('all');
  const [visibleHospitalCount, setVisibleHospitalCount] = useState(INITIAL_HOSPITAL_BATCH);
  const hospitalLoadSentinelRef = useRef<HTMLDivElement | null>(null);

  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);
  const [aiResult, setAiResult] = useState<DoctorFinderResponse | null>(null);

  // Selected slot per doctorId
  const [selectedSlotByDoctor, setSelectedSlotByDoctor] = useState<Record<string, string>>({});

  // Direct booking modal state
  const [bookingTarget, setBookingTarget] = useState<{
    recommendation: DoctorFinderRecommendation;
    slot: DoctorAppointmentSlot;
  } | null>(null);
  const [patientName, setPatientName] = useState(profile.fullName || '');
  const [patientPhone, setPatientPhone] = useState(profile.phone || '');
  const [patientConcernNote, setPatientConcernNote] = useState('');
  const [selectedFamilyMemberId, setSelectedFamilyMemberId] = useState<string>('self');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [payingAppointment, setPayingAppointment] = useState<DoctorAppointment | null>(null);

  // Add Hospital modal state
  const [addHospitalOpen, setAddHospitalOpen] = useState(false);
  const [addName, setAddName] = useState('');
  const [addDistrict, setAddDistrict] = useState<string>(KERALA_DISTRICTS[6]); // Ernakulam
  const [addCity, setAddCity] = useState('');
  const [addAddress, setAddAddress] = useState('');
  const [addPincode, setAddPincode] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addEmergencyPhone, setAddEmergencyPhone] = useState('');
  const [addWebsiteUrl, setAddWebsiteUrl] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addOwnership, setAddOwnership] = useState<HospitalOwnershipType>('Private');
  const [addPrimaryCategory, setAddPrimaryCategory] = useState<HospitalCategory>('Private Hospital');
  const [addDepartments, setAddDepartments] = useState<MedicalSpeciality[]>([
    'General Medicine',
  ]);
  const [addAccreditation, setAddAccreditation] = useState('');
  const [addVisitingHours, setAddVisitingHours] = useState('Mon–Sat: 9:00 AM – 5:00 PM');
  const [addImageUrl, setAddImageUrl] = useState('');
  const [addPhotoSource, setAddPhotoSource] = useState('');
  const [addDetailsVerified, setAddDetailsVerified] = useState(true);
  const [addVerificationSource, setAddVerificationSource] = useState(
    'Kerala Clinical Establishment Register'
  );
  const [addRegistrationNo, setAddRegistrationNo] = useState('');
  const [addHospitalBusy, setAddHospitalBusy] = useState(false);

  // Admin Verify / Attach Original Photo modal state
  const [verifyTarget, setVerifyTarget] = useState<KeralaHospital | null>(null);
  const [verifyDetailsFlag, setVerifyDetailsFlag] = useState(true);
  const [verifyPhotoFlag, setVerifyPhotoFlag] = useState(true);
  const [verifyImageUrl, setVerifyImageUrl] = useState('');
  const [verifyPhotoSource, setVerifyPhotoSource] = useState('');
  const [verifyOwnership, setVerifyOwnership] = useState<HospitalOwnershipType>('Private');
  const [verifyPrimaryCategory, setVerifyPrimaryCategory] =
    useState<HospitalCategory>('Private Hospital');
  const [verifyPhone, setVerifyPhone] = useState('');
  const [verifyWebsite, setVerifyWebsite] = useState('');
  const [verifyVerificationSource, setVerifyVerificationSource] = useState('');
  const [verifyVerificationDate, setVerifyVerificationDate] = useState('');
  const [verifyRegistrationNo, setVerifyRegistrationNo] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);

  useEffect(() => {
    if (profile.fullName && !patientName) setPatientName(profile.fullName);
    if (profile.phone && !patientPhone) setPatientPhone(profile.phone);
  }, [profile.fullName, profile.phone, patientName, patientPhone]);

  useEffect(() => {
    let mounted = true;
    fetch('/api/doctor-finder/status')
      .then((r) => r.json())
      .then((data: { configured?: boolean }) => {
        if (mounted) setAiConfigured(Boolean(data.configured));
      })
      .catch(() => {
        if (mounted) setAiConfigured(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const hospitalByIdMap = useMemo(() => {
    const map = new Map<string, KeralaHospital>();
    for (const h of allKeralaHospitals) {
      map.set(h.id, h);
    }
    return map;
  }, [allKeralaHospitals]);

  const availableLocationsInDistrict = useMemo(() => {
    const hospitals =
      selectedDistrict === 'All Kerala'
        ? allKeralaHospitals
        : allKeralaHospitals.filter(
            (h) => h.district.toLowerCase() === selectedDistrict.toLowerCase()
          );
    return Array.from(new Set(hospitals.map((h) => h.city).filter(Boolean))).slice(0, 120);
  }, [allKeralaHospitals, selectedDistrict]);

  const hospitalDirectoryStats = useMemo(() => {
    const counts = new Map<string, number>();
    const categoryCounts = new Map<HospitalCategory, number>();
    for (const dist of KERALA_DISTRICTS) counts.set(dist, 0);
    for (const cat of HOSPITAL_CATEGORIES) categoryCounts.set(cat, 0);

    let verifiedPhotoCount = 0;
    let verifiedDetailsCount = 0;
    let unverifiedDetailsCount = 0;
    let publicCount = 0;

    for (const h of allKeralaHospitals) {
      counts.set(h.district, (counts.get(h.district) || 0) + 1);
      if (h.photoVerified && h.imageUrl) verifiedPhotoCount++;
      if (h.detailsVerified !== false) verifiedDetailsCount++;
      else unverifiedDetailsCount++;
      if (h.ownershipType === 'Public / Government') publicCount++;

      const cats = h.categories?.length ? h.categories : deriveHospitalCategories(h).categories;
      for (const c of cats) {
        categoryCounts.set(c, (categoryCounts.get(c) || 0) + 1);
      }
    }
    return {
      counts,
      categoryCounts,
      verifiedPhotoCount,
      verifiedDetailsCount,
      unverifiedDetailsCount,
      publicCount,
    };
  }, [allKeralaHospitals]);

  const doctorCountByHospital = useMemo(() => {
    const counts = new Map<string, number>();
    for (const doc of VERIFIED_KERALA_DOCTORS) {
      if (doc.credentialsVerified) {
        counts.set(doc.hospitalId, (counts.get(doc.hospitalId) || 0) + 1);
      }
    }
    return counts;
  }, []);

  // Verified directory recommendations used for initial browse or manual speciality/location/mode filtering
  const directoryRecommendations: DoctorFinderRecommendation[] = useMemo(() => {
    const needle = locationSearch.trim().toLowerCase();
    const filtered = VERIFIED_KERALA_DOCTORS.filter((doc) => {
      if (!doc.credentialsVerified) return false;
      if (selectedSpeciality !== 'All' && doc.speciality !== selectedSpeciality) {
        return false;
      }
      if (
        selectedDistrict !== 'All Kerala' &&
        doc.district.toLowerCase() !== selectedDistrict.toLowerCase()
      ) {
        return false;
      }
      if (
        consultationModeFilter !== 'all' &&
        !doc.consultationModes.includes(consultationModeFilter)
      ) {
        return false;
      }
      const hospital = hospitalByIdMap.get(doc.hospitalId);
      if (!hospital) return false;
      if (needle) {
        const hay =
          `${doc.location} ${hospital.city} ${hospital.name} ${doc.district} ${doc.fullName} ${doc.speciality}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    // Balance default "All Specialities" view round-robin across specialities so no single speciality dominates the top
    let ordered = filtered;
    if (selectedSpeciality === 'All' && !needle) {
      const buckets = new Map<MedicalSpeciality, typeof filtered>();
      for (const doc of filtered) {
        const arr = buckets.get(doc.speciality) || [];
        arr.push(doc);
        buckets.set(doc.speciality, arr);
      }
      const keys = Array.from(buckets.keys());
      const interleaved: typeof filtered = [];
      let index = 0;
      let added = true;
      while (added) {
        added = false;
        for (const k of keys) {
          const arr = buckets.get(k)!;
          if (index < arr.length) {
            interleaved.push(arr[index]);
            added = true;
          }
        }
        index += 1;
      }
      ordered = interleaved;
    }

    return ordered.map((doc) => {
      const hospital = hospitalByIdMap.get(doc.hospitalId)!;
      const allSlots = buildDoctorSlots(doc);
      const filteredSlots =
        consultationModeFilter === 'all'
          ? allSlots
          : allSlots.filter((s) => s.consultationMode === consultationModeFilter);
      return {
        doctor: doc,
        hospital,
        availableSlots: filteredSlots.length > 0 ? filteredSlots : allSlots,
        matchReason: `Credential-verified ${doc.speciality} specialist at ${hospital.name}`,
      };
    });
  }, [selectedSpeciality, selectedDistrict, locationSearch, consultationModeFilter, hospitalByIdMap]);

  // When an AI response is active, keep district/location/mode filters reactive over returned recommendations
  const displayedRecommendations: DoctorFinderRecommendation[] = useMemo(() => {
    if (!aiResult) {
      return directoryRecommendations;
    }
    if (
      aiResult.intentMode === 'emergency' ||
      aiResult.intentMode === 'clarify' ||
      aiResult.intentMode === 'out_of_scope'
    ) {
      return [];
    }
    const needle = locationSearch.trim().toLowerCase();
    return aiResult.recommendations
      .filter((rec) => {
        if (
          selectedDistrict !== 'All Kerala' &&
          rec.doctor.district.toLowerCase() !== selectedDistrict.toLowerCase()
        ) {
          return false;
        }
        if (
          consultationModeFilter !== 'all' &&
          !rec.doctor.consultationModes.includes(consultationModeFilter)
        ) {
          return false;
        }
        if (needle) {
          const hay =
            `${rec.doctor.location} ${rec.hospital.city} ${rec.hospital.name} ${rec.doctor.district} ${rec.doctor.fullName}`.toLowerCase();
          if (!hay.includes(needle)) return false;
        }
        return true;
      })
      .map((rec) => {
        if (consultationModeFilter === 'all') return rec;
        const filteredSlots = rec.availableSlots.filter(
          (s) => s.consultationMode === consultationModeFilter
        );
        return {
          ...rec,
          availableSlots: filteredSlots.length > 0 ? filteredSlots : rec.availableSlots,
        };
      });
  }, [aiResult, directoryRecommendations, selectedDistrict, locationSearch, consultationModeFilter]);

  const savedIdSet = useMemo(() => new Set(savedHospitalIds), [savedHospitalIds]);

  const hospitalDistanceMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!userCoords) return map;
    for (const h of allKeralaHospitals) {
      const parsed = parseHospitalCoordinates(h.coordinates);
      if (parsed) {
        map.set(
          h.id,
          haversineDistanceKm(userCoords.lat, userCoords.lng, parsed.lat, parsed.lng)
        );
      }
    }
    return map;
  }, [allKeralaHospitals, userCoords]);

  const filteredHospitals = useMemo(() => {
    const needle = hospitalSearch.trim().toLowerCase();
    const list = allKeralaHospitals.filter((h) => {
      if (onlySavedHospitals && !savedIdSet.has(h.id)) {
        return false;
      }
      if (onlyOpenNowHospitals) {
        if (getHospitalOpenStatus(h.visitingHours).isOpenNow !== true) {
          return false;
        }
      }
      if (
        hospitalDistrict !== 'All Kerala' &&
        h.district.toLowerCase() !== hospitalDistrict.toLowerCase()
      ) {
        return false;
      }
      if (hospitalCategoryFilter !== 'All') {
        const cats = h.categories?.length ? h.categories : deriveHospitalCategories(h).categories;
        if (!cats.includes(hospitalCategoryFilter)) return false;
      }
      if (
        hospitalSpecialityFilter !== 'All' &&
        !h.departments.includes(hospitalSpecialityFilter)
      ) {
        return false;
      }
      if (
        hospitalOwnershipFilter !== 'All' &&
        h.ownershipType !== hospitalOwnershipFilter
      ) {
        return false;
      }
      if (hospitalVerificationFilter === 'photo_verified') {
        if (!(h.photoVerified && h.imageUrl)) return false;
      } else if (hospitalVerificationFilter === 'verified') {
        if (h.detailsVerified === false) return false;
      } else if (hospitalVerificationFilter === 'unverified') {
        if (h.detailsVerified !== false) return false;
      }
      if (needle) {
        const cats = h.categories?.length ? h.categories : deriveHospitalCategories(h).categories;
        const hay = `${h.name} ${h.city} ${h.district} ${h.address} ${h.pincode} ${cats.join(' ')} ${
          h.departments.join(' ')
        } ${h.rawSpecialties || ''} ${h.accreditation || ''}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortNearestHospitals && userCoords) {
        const da = hospitalDistanceMap.get(a.id);
        const db = hospitalDistanceMap.get(b.id);
        if (da !== undefined && db !== undefined) return da - db;
        if (da !== undefined) return -1;
        if (db !== undefined) return 1;
      }

      const aCustom = a.addedByUid && !a.isDatasetRecord ? 1 : 0;
      const bCustom = b.addedByUid && !b.isDatasetRecord ? 1 : 0;
      if (aCustom !== bCustom) return bCustom - aCustom;

      const aDet = a.detailsVerified !== false ? 1 : 0;
      const bDet = b.detailsVerified !== false ? 1 : 0;
      if (aDet !== bDet) return bDet - aDet;

      const aPhoto = a.photoVerified && a.imageUrl ? 1 : 0;
      const bPhoto = b.photoVerified && b.imageUrl ? 1 : 0;
      if (aPhoto !== bPhoto) return bPhoto - aPhoto;

      return a.name.localeCompare(b.name);
    });

    return list;
  }, [
    allKeralaHospitals,
    onlySavedHospitals,
    savedIdSet,
    onlyOpenNowHospitals,
    sortNearestHospitals,
    userCoords,
    hospitalDistanceMap,
    hospitalDistrict,
    hospitalCategoryFilter,
    hospitalSearch,
    hospitalSpecialityFilter,
    hospitalOwnershipFilter,
    hospitalVerificationFilter,
  ]);

  useEffect(() => {
    setVisibleHospitalCount(INITIAL_HOSPITAL_BATCH);
  }, [
    onlySavedHospitals,
    onlyOpenNowHospitals,
    sortNearestHospitals,
    hospitalDistrict,
    hospitalCategoryFilter,
    hospitalSearch,
    hospitalSpecialityFilter,
    hospitalOwnershipFilter,
    hospitalVerificationFilter,
  ]);

  const visibleHospitals = useMemo(
    () => filteredHospitals.slice(0, visibleHospitalCount),
    [filteredHospitals, visibleHospitalCount]
  );

  useEffect(() => {
    if (activeSubTab !== 'hospitals') return;
    if (visibleHospitalCount >= filteredHospitals.length) return;
    const target = hospitalLoadSentinelRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      setVisibleHospitalCount(filteredHospitals.length);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleHospitalCount((prev) =>
            Math.min(filteredHospitals.length, prev + HOSPITAL_LOAD_STEP)
          );
        }
      },
      { rootMargin: '1000px 0px' }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [activeSubTab, visibleHospitalCount, filteredHospitals.length]);

  const runAiDoctorSearch = async (
    textToSearch: string,
    overrideDistrict?: string,
    overrideLocation?: string
  ) => {
    const clean = textToSearch.trim();
    if (clean.length < 2) {
      setErrorMsg('Please describe what kind of doctor you need or your health concern.');
      return;
    }

    playTap();
    setErrorMsg('');
    setSearching(true);

    const activeDistrict = overrideDistrict ?? selectedDistrict;
    const activeLoc = overrideLocation ?? locationSearch;

    const historySnapshot = chatTurns.slice(-4).map((t) => ({
      role: t.role,
      text: t.text,
    }));

    setChatTurns((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: clean },
    ]);

    const applyMatchResult = (data: DoctorFinderResponse) => {
      setAiResult(data);
      if (data.detectedSpeciality) {
        setSelectedSpeciality(data.detectedSpeciality);
      }

      setChatTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text:
            data.intentMode === 'emergency'
              ? data.emergencyAdvice || data.assistantMessage
              : data.clarificationQuestion || data.assistantMessage,
          detectedSpeciality: data.detectedSpeciality,
          intentMode: data.intentMode,
        },
      ]);
      setQueryInput('');
    };

    try {
      let data: (DoctorFinderResponse & { error?: string }) | null = null;
      let ok = false;

      try {
        const resp = await fetch('/api/doctor-finder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: clean,
            district: activeDistrict === 'All Kerala' ? '' : activeDistrict,
            location: activeLoc.trim(),
            consultationMode: consultationModeFilter,
            history: historySnapshot,
          }),
        });
        const parsed = (await resp.json()) as DoctorFinderResponse & { error?: string };
        if (resp.ok) {
          data = parsed;
          ok = true;
        } else if (resp.status === 503 || parsed.configured === false) {
          setAiConfigured(false);
        }
      } catch {
        // Fallback to deterministic 20-speciality router below
      }

      if (!ok) {
        const fallbackResp = await fetch('/api/doctor-finder/match', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: clean,
            district: activeDistrict === 'All Kerala' ? '' : activeDistrict,
            location: activeLoc.trim(),
            consultationMode: consultationModeFilter,
          }),
        });
        const fallbackParsed = (await fallbackResp.json()) as DoctorFinderResponse & {
          error?: string;
        };
        if (!fallbackResp.ok) {
          setErrorMsg(
            fallbackParsed.error || 'Unable to connect to the AI Doctor Finder right now.'
          );
          return;
        }
        data = fallbackParsed;
      }

      if (data) {
        applyMatchResult(data);
      }
    } catch {
      setErrorMsg('Network error reaching the AI Doctor Finder server. Please try again.');
    } finally {
      setSearching(false);
    }
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingTarget) return;
    if (!user || !user.emailVerified) {
      setSignInOpen(true);
      showToast('Please sign in with Google to confirm your hospital appointment.');
      return;
    }

    const chosenFamily =
      selectedFamilyMemberId !== 'self'
        ? (profile.familyMembers || []).find((m) => m.id === selectedFamilyMemberId)
        : undefined;

    setBookingBusy(true);
    try {
      const created = await createDoctorAppointment({
        doctorId: bookingTarget.recommendation.doctor.id,
        appointmentDate: bookingTarget.slot.dateIso,
        appointmentTime: bookingTarget.slot.time,
        consultationMode: bookingTarget.slot.consultationMode,
        patientName,
        patientPhone,
        patientConcernNote,
        familyMemberId: chosenFamily?.id,
        familyMemberRelation: chosenFamily?.relation,
      });
      setBookingTarget(null);
      setPatientConcernNote('');
      setSelectedFamilyMemberId('self');
      setActiveSubTab('appointments');
      if (created.consultationFeeINR > 0) {
        setPayingAppointment(created);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to book appointment.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleClearPrivateChat = () => {
    playTap();
    setChatTurns([]);
    setAiResult(null);
    setErrorMsg('');
    setSelectedSpeciality('All');
  };

  const handleOpenHospitalDoctors = (hospitalName: string, district: string) => {
    playTap();
    setAiResult(null);
    setSelectedSpeciality('All');
    setSelectedDistrict(district);
    setLocationSearch(hospitalName);
    setActiveSubTab('finder');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAddHospital = () => {
    playTap();
    if (!user || !user.emailVerified) {
      setSignInOpen(true);
      showToast('Please sign in with Google to add a hospital to the Kerala directory.');
      return;
    }
    setAddHospitalOpen(true);
  };

  const handleSubmitNewHospital = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddHospitalBusy(true);
    try {
      await addKeralaHospital({
        name: addName,
        district: addDistrict,
        city: addCity,
        address: addAddress,
        pincode: addPincode,
        phone: addPhone,
        emergencyPhone: addEmergencyPhone,
        websiteUrl: addWebsiteUrl,
        email: addEmail,
        departments: addDepartments,
        ownershipType: addOwnership,
        primaryCategory: addPrimaryCategory,
        accreditation: addAccreditation,
        visitingHours: addVisitingHours,
        imageUrl: isAdmin ? addImageUrl : '',
        photoSource: isAdmin ? addPhotoSource : '',
        photoVerified: isAdmin && Boolean(addImageUrl.trim()),
        detailsVerified: isAdmin ? addDetailsVerified : false,
        verificationSource: isAdmin ? addVerificationSource : '',
        verificationDate: isAdmin && addDetailsVerified ? new Date().toISOString().slice(0, 10) : '',
        registrationNumber: isAdmin ? addRegistrationNo : '',
      });
      setAddHospitalOpen(false);
      setAddName('');
      setAddCity('');
      setAddAddress('');
      setAddPincode('');
      setAddPhone('');
      setAddEmergencyPhone('');
      setAddWebsiteUrl('');
      setAddEmail('');
      setAddAccreditation('');
      setAddImageUrl('');
      setAddPhotoSource('');
      setAddRegistrationNo('');
      setHospitalDistrict(addDistrict);
      setVisibleHospitalCount(INITIAL_HOSPITAL_BATCH);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save hospital entry.');
    } finally {
      setAddHospitalBusy(false);
    }
  };

  const openVerifyModal = (hospital: KeralaHospital) => {
    playTap();
    setVerifyTarget(hospital);
    setVerifyDetailsFlag(hospital.detailsVerified !== false);
    setVerifyPhotoFlag(Boolean(hospital.photoVerified && hospital.imageUrl));
    setVerifyImageUrl(hospital.imageUrl || '');
    setVerifyPhotoSource(hospital.photoSource || '');
    setVerifyOwnership(hospital.ownershipType || 'Not Verified');
    setVerifyPrimaryCategory(
      hospital.primaryCategory || deriveHospitalCategories(hospital).primaryCategory
    );
    setVerifyPhone(hospital.phone || '');
    setVerifyWebsite(hospital.websiteUrl || '');
    setVerifyVerificationSource(
      hospital.verificationSource ||
        hospital.sourceDataset ||
        'Kerala Clinical Establishment / DHS Register'
    );
    setVerifyVerificationDate(
      hospital.verificationDate || new Date().toISOString().slice(0, 10)
    );
    setVerifyRegistrationNo(hospital.registrationNumber || '');
  };

  const handleSaveVerifyModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    setVerifyBusy(true);
    try {
      await adminVerifyKeralaHospital({
        hospitalId: verifyTarget.id,
        detailsVerified: verifyDetailsFlag,
        photoVerified: verifyPhotoFlag && Boolean(verifyImageUrl.trim()),
        imageUrl: verifyImageUrl,
        photoSource: verifyPhotoSource,
        ownershipType: verifyOwnership,
        primaryCategory: verifyPrimaryCategory,
        phone: verifyPhone,
        websiteUrl: verifyWebsite,
        verificationSource: verifyDetailsFlag ? verifyVerificationSource : '',
        verificationDate: verifyDetailsFlag ? verifyVerificationDate : '',
        registrationNumber: verifyRegistrationNo,
      });
      setVerifyTarget(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update verification.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const confirmedAppointmentsCount = doctorAppointments.filter(
    (a) => a.status === 'confirmed'
  ).length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6 pb-8 max-w-6xl mx-auto"
    >
      {/* Top Navigation & 3-Way Sub-View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              playTap();
              onBack();
            }}
            className="min-h-[44px] px-3.5 rounded-2xl liquid-glass flex items-center gap-2 text-sm font-medium whitespace-nowrap shrink-0 hover:bg-white/80 dark:hover:bg-white/15"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </button>
          <div>
            <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
              <BrandLogo size="xs" />
              <span>MEDICARE PLUS · All 14 Districts of Kerala · Real Hospital Directory</span>
            </p>
            <h1 className="font-display font-bold text-xl sm:text-2xl tracking-tight mt-0.5">
              Kerala Doctor Consultation &amp; AI Finder
            </h1>
          </div>
        </div>

        <div className="liquid-glass-strong rounded-2xl p-1 flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => {
              playTap();
              setActiveSubTab('finder');
            }}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
              activeSubTab === 'finder'
                ? 'bg-white/95 dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            AI Doctor Finder
          </button>
          <button
            type="button"
            onClick={() => {
              playTap();
              setActiveSubTab('hospitals');
            }}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
              activeSubTab === 'hospitals'
                ? 'bg-white/95 dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            14-District Hospitals ({allKeralaHospitals.length})
          </button>
          <button
            type="button"
            onClick={() => {
              playTap();
              setActiveSubTab('appointments');
            }}
            className={`min-h-[40px] px-3.5 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
              activeSubTab === 'appointments'
                ? 'bg-white/95 dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Appointments ({confirmedAppointmentsCount})
          </button>
        </div>
      </div>

      {activeSubTab === 'appointments' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg sm:text-xl">
                Booked Doctor Consultations
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Private to your signed-in account · In-Person Hospital &amp; Online Video visits
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                playTap();
                setActiveSubTab('finder');
              }}
              className="min-h-[44px] px-4 rounded-2xl liquid-glass-button text-white text-xs sm:text-sm font-semibold"
            >
              Find Another Specialist
            </button>
          </div>

          {!user ? (
            <div className="liquid-glass rounded-3xl p-8 text-center space-y-3">
              <Lock className="w-8 h-8 text-sky-600 dark:text-sky-400 mx-auto" />
              <p className="font-display font-semibold text-base">
                Sign in to view your private doctor appointments
              </p>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                Appointment details and health notes are protected and visible only to your verified Google account.
              </p>
              <button
                type="button"
                onClick={() => setSignInOpen(true)}
                className="min-h-[44px] px-5 rounded-2xl liquid-glass-button text-white text-sm font-semibold"
              >
                Sign In with Google
              </button>
            </div>
          ) : doctorAppointments.length === 0 ? (
            <div className="liquid-glass rounded-3xl p-8 text-center space-y-3">
              <CalendarCheck2 className="w-8 h-8 text-sky-600 dark:text-sky-400 mx-auto" />
              <p className="font-display font-semibold text-base">
                No doctor appointments booked yet
              </p>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                Search for a specialist using the AI Doctor Finder or browse hospitals across all 14 districts of Kerala.
              </p>
            </div>
          ) : (() => {
            const todayIso = new Date().toISOString().slice(0, 10);
            const upcomingApts = doctorAppointments
              .filter((a) => a.status === 'confirmed' && a.appointmentDate >= todayIso)
              .sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate));
            const pastOrCancelledApts = doctorAppointments.filter(
              (a) => !(a.status === 'confirmed' && a.appointmentDate >= todayIso)
            );
            const appointmentGroups = [
              { title: `Upcoming Visits (${upcomingApts.length})`, items: upcomingApts },
              { title: `Past & Cancelled (${pastOrCancelledApts.length})`, items: pastOrCancelledApts },
            ].filter((g) => g.items.length > 0);

            return (
              <div className="space-y-6">
                {appointmentGroups.map((group) => (
                  <div key={group.title} className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 px-1">
                      {group.title}
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {group.items.map((apt) => {
                        const hospital = hospitalByIdMap.get(apt.hospitalId);
                        const aptPaid =
                          apt.paymentStatus === 'paid' || apt.paymentStatus === 'successful';
                        const aptFailed = apt.paymentStatus === 'failed';
                        const aptRefunded =
                          apt.refundStatus === 'refunded' || apt.paymentStatus === 'refunded';
                        const aptPayAtHospital = apt.paymentMethod === 'pay_at_hospital';
                        const linkedTx = apt.transactionId
                          ? paymentTransactions.find((t) => t.id === apt.transactionId)
                          : undefined;

                        return (
                          <div
                            key={apt.id}
                            className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 space-y-3"
                          >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono-num text-xs font-semibold text-sky-600 dark:text-sky-400">
                          {apt.id} · {apt.speciality}
                        </p>
                        <h3 className="font-display font-bold text-lg mt-0.5">
                          {apt.doctorName}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {apt.doctorQualifications} · Reg. {apt.doctorRegistrationNo}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          apt.status === 'confirmed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : apt.status === 'cancelled'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-sky-600 dark:text-sky-400'
                        }`}
                      >
                        {apt.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded-lg font-semibold ${
                          aptRefunded
                            ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                            : aptPaid
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : aptFailed
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {aptRefunded
                          ? 'Refunded'
                          : aptPaid
                          ? 'Consultation Paid'
                          : aptFailed
                          ? 'Payment Failed — Unpaid'
                          : aptPayAtHospital
                          ? 'Pay at Hospital Counter'
                          : 'Payment Pending'}
                      </span>

                      {apt.plusDiscountApplied && (
                        <span className="px-2 py-0.5 rounded-lg font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                          <Crown className="w-3 h-3" />
                          PLUS Saved {formatINR(apt.memberDiscountINR || 0)}
                        </span>
                      )}

                      {apt.priorityApplied && (
                        <span className="px-2 py-0.5 rounded-lg font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                          Priority Slot
                        </span>
                      )}

                      {(apt.familyMemberRelation || apt.patientRelation) && (
                        <span className="px-2 py-0.5 rounded-lg font-medium bg-white/70 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                          Patient: {apt.patientName} (
                          {apt.familyMemberRelation || apt.patientRelation})
                        </span>
                      )}
                    </div>

                    <div className="pt-2.5 border-t border-black/5 dark:border-white/10 space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                      <p className="font-semibold flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                        {apt.hospitalName}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        {apt.location}, {apt.district} · {apt.hospitalAddress}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
                        <span className="inline-flex items-center gap-1 font-mono-num font-semibold">
                          <Clock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          {apt.appointmentDate} · {apt.appointmentTime}
                        </span>
                        <span className="inline-flex items-center gap-1 font-semibold text-sky-700 dark:text-sky-300">
                          {apt.consultationMode === 'Online Video Consultation' ? (
                            <Video className="w-3.5 h-3.5" />
                          ) : (
                            <Building2 className="w-3.5 h-3.5" />
                          )}
                          {apt.consultationMode || 'In-Person Hospital Visit'}
                        </span>
                        <span className="font-mono-num font-bold">
                          Fee: {formatINR(apt.consultationFeeINR)}
                        </span>
                      </div>
                      {apt.patientConcernNote && (
                        <p className="text-slate-500 dark:text-slate-400 pt-1">
                          Private note: {apt.patientConcernNote}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2">
                      {apt.status !== 'cancelled' &&
                        !aptPaid &&
                        !aptRefunded &&
                        apt.consultationFeeINR > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              playTap();
                              setPayingAppointment(apt);
                            }}
                            className="min-h-[42px] px-4 rounded-2xl liquid-glass-button text-white text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            {aptFailed ? 'Retry Payment' : 'Pay Consultation Fee'}
                          </button>
                        )}
                      {apt.transactionId && (
                        <button
                          type="button"
                          onClick={() => {
                            const fallbackTx: PaymentTransaction = linkedTx || {
                              id: apt.transactionId || apt.id,
                              userId: apt.userId,
                              bookingId: apt.id,
                              purpose: 'doctor_appointment',
                              membershipPlanId: '',
                              method: apt.paymentMethod || 'upi',
                              serviceCharge: apt.originalFeeINR || apt.consultationFeeINR,
                              additionalCharges: 0,
                              discountAmount: apt.memberDiscountINR || 0,
                              finalAmount: apt.consultationFeeINR,
                              currency: 'INR',
                              status: aptRefunded ? 'refunded' : 'successful',
                              gateway:
                                apt.paymentMethod === 'pay_at_hospital'
                                  ? 'pay_at_hospital'
                                  : 'razorpay',
                              gatewayOrderId: '',
                              gatewayPaymentId: '',
                              receiptNumber: apt.receiptNumber || apt.transactionId || apt.id,
                              customerName: apt.patientName,
                              customerEmail: apt.patientEmail,
                              refundAmount: 0,
                              refundReason: '',
                            };
                            downloadPaymentReceipt(
                              fallbackTx,
                              `${apt.doctorName} (${apt.speciality}) · ${apt.hospitalName}`
                            );
                          }}
                          className="min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white dark:hover:bg-white/20"
                        >
                          <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          Receipt
                        </button>
                      )}
                      <a
                        href={`tel:${apt.hospitalPhone}`}
                        className="min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white dark:hover:bg-white/20"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Call Hospital
                      </a>
                      {hospital?.googleMapsUrl && (
                        <a
                          href={hospital.googleMapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white dark:hover:bg-white/20"
                        >
                          <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          Google Maps
                        </a>
                      )}
                      {apt.status === 'confirmed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              playTap();
                              setRescheduleTarget(apt);
                              setRescheduleDate(apt.appointmentDate);
                              setRescheduleTime(apt.appointmentTime);
                            }}
                            className="min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <CalendarClock className="w-3.5 h-3.5 text-sky-600" />
                            Reschedule
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              playTap();
                              sendAppointmentReminderPreview(apt);
                            }}
                            className="min-h-[42px] px-3.5 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5"
                          >
                            <Bell className="w-3.5 h-3.5 text-emerald-600" />
                            {appointmentRemindersEnabled ? 'Reminder On' : 'Send Reminder'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void cancelDoctorAppointment(apt.id)}
                            className="min-h-[42px] px-4 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-xs font-semibold"
                          >
                            Cancel Appointment
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
        </section>
      ) : activeSubTab === 'hospitals' ? (
        <section className="space-y-5">
          {/* Kerala 14-District Dataset Header & Expandable Actions */}
          <div className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-1.5">
                <h2 className="font-display font-bold text-lg sm:text-2xl tracking-tight">
                  Complete Kerala Hospital Directory ({allKeralaHospitals.length} Hospitals · All 14 Districts)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
                  Expanded from the Open Government Data (OGD India) Kerala Hospital Directory and cross-checked with official Kerala Directorate of Health Services (DHS), Directorate of Medical Education (DME), and Clinical Establishment registers across all 14 districts and 17 hospital categories. Unconfirmed listings are explicitly labeled <strong>Not Yet Verified</strong>, and sites without a confirmed 1-to-1 exterior image clearly display &ldquo;Photo Not Available&rdquo;.
                </p>
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 pt-1 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-mono-num font-semibold text-sky-700 dark:text-sky-300">
                    {allKeralaHospitals.length} Listed Hospitals
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-300">
                    {hospitalDirectoryStats.verifiedDetailsCount} Verified
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num font-semibold text-amber-700 dark:text-amber-300">
                    {hospitalDirectoryStats.unverifiedDetailsCount} Not Yet Verified
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num font-semibold text-teal-700 dark:text-teal-300">
                    {hospitalDirectoryStats.verifiedPhotoCount} Original Verified Photos
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-num">
                    {hospitalDirectoryStats.publicCount} Public / Govt
                  </span>
                  {firestoreHospitalsCount > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num text-indigo-600 dark:text-indigo-300">
                        {firestoreHospitalsCount} Admin / Directory Updates
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href="/data/kerala_hospitals_directory.csv"
                  download
                  className="min-h-[42px] px-3.5 rounded-2xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white dark:hover:bg-white/20"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  CSV
                </a>
                <a
                  href="/data/kerala_hospitals_directory.json"
                  download
                  className="min-h-[42px] px-3.5 rounded-2xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-white dark:hover:bg-white/20"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  JSON
                </a>
                <button
                  type="button"
                  onClick={handleOpenAddHospital}
                  className="min-h-[42px] px-4 rounded-2xl liquid-glass-button text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  Add Hospital
                </button>
              </div>
            </div>

            {/* Interactive 14-District Filter Grid */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Select Kerala District ({KERALA_DISTRICTS.length} Districts):
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-8 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setHospitalDistrict('All Kerala');
                  }}
                  className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border text-left transition-all ${
                    hospitalDistrict === 'All Kerala'
                      ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                      : 'bg-white/65 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white dark:hover:bg-white/15'
                  }`}
                >
                  <span className="block text-xs font-semibold truncate">All 14</span>
                  <span
                    className={`block text-[10px] font-mono-num ${
                      hospitalDistrict === 'All Kerala'
                        ? 'text-sky-100'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {allKeralaHospitals.length} hospitals
                  </span>
                </button>
                {KERALA_DISTRICTS.map((dist) => {
                  const active = hospitalDistrict === dist;
                  const count = hospitalDirectoryStats.counts.get(dist) || 0;
                  return (
                    <button
                      key={dist}
                      type="button"
                      onClick={() => {
                        playTap();
                        setHospitalDistrict(dist);
                      }}
                      className={`min-h-[42px] px-2.5 py-1.5 rounded-xl border text-left transition-all ${
                        active
                          ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                          : 'bg-white/65 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white dark:hover:bg-white/15'
                      }`}
                    >
                      <span className="block text-xs font-semibold truncate">{dist}</span>
                      <span
                        className={`block text-[10px] font-mono-num ${
                          active ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {count} {count === 1 ? 'hospital' : 'hospitals'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 17 Hospital Categories Quick Filter Strip */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Filter by Hospital Category ({HOSPITAL_CATEGORIES.length} Categories):
                </p>
                {hospitalCategoryFilter !== 'All' && (
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setHospitalCategoryFilter('All');
                    }}
                    className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Show All Categories
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setHospitalCategoryFilter('All');
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-[11px] font-semibold border transition-all ${
                    hospitalCategoryFilter === 'All'
                      ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                      : 'bg-white/65 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white dark:hover:bg-white/15'
                  }`}
                >
                  All Categories ({allKeralaHospitals.length})
                </button>
                {HOSPITAL_CATEGORIES.map((cat) => {
                  const active = hospitalCategoryFilter === cat;
                  const count = hospitalDirectoryStats.categoryCounts.get(cat) || 0;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        playTap();
                        setHospitalCategoryFilter(cat);
                      }}
                      className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-medium border transition-all ${
                        active
                          ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                          : 'bg-white/65 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white dark:hover:bg-white/15'
                      }`}
                    >
                      {cat}{' '}
                      <span
                        className={`font-mono-num ${
                          active ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        ({count})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hospital Search, Category, Department, Ownership & Verification Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-1">
              <div className="sm:col-span-4 space-y-1">
                <label
                  htmlFor="kerala-hospital-search"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Search Name, Town, District, or PIN Code
                </label>
                <div className="liquid-glass-input rounded-xl flex items-center px-3.5 min-h-[44px] gap-2">
                  <Search className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                  <input
                    id="kerala-hospital-search"
                    type="text"
                    value={hospitalSearch}
                    onChange={(e) => setHospitalSearch(e.target.value)}
                    placeholder="e.g., Medical College, Thalassery, Dental, 682027..."
                    className="w-full bg-transparent text-sm outline-none placeholder:text-slate-500 dark:placeholder:text-slate-400"
                  />
                  {hospitalSearch && (
                    <button
                      type="button"
                      onClick={() => setHospitalSearch('')}
                      aria-label="Clear hospital search"
                      className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label
                  htmlFor="hospital-category-filter"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Hospital Category
                </label>
                <select
                  id="hospital-category-filter"
                  value={hospitalCategoryFilter}
                  onChange={(e) => {
                    playTap();
                    setHospitalCategoryFilter(e.target.value as HospitalCategory | 'All');
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl text-sm liquid-glass-input outline-none"
                >
                  <option value="All">All 17 Categories</option>
                  {HOSPITAL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label
                  htmlFor="hospital-dept-filter"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Medical Speciality
                </label>
                <select
                  id="hospital-dept-filter"
                  value={hospitalSpecialityFilter}
                  onChange={(e) => {
                    playTap();
                    setHospitalSpecialityFilter(e.target.value as MedicalSpeciality | 'All');
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl text-sm liquid-glass-input outline-none"
                >
                  <option value="All">All Specialities</option>
                  {SPECIALITY_QUICK_OPTIONS.map((opt) => (
                    <option key={opt.speciality} value={opt.speciality}>
                      {opt.speciality}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-1 space-y-1">
                <label
                  htmlFor="hospital-ownership-filter"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Ownership
                </label>
                <select
                  id="hospital-ownership-filter"
                  value={hospitalOwnershipFilter}
                  onChange={(e) => {
                    playTap();
                    setHospitalOwnershipFilter(e.target.value as HospitalOwnershipType | 'All');
                  }}
                  className="w-full min-h-[44px] px-2.5 rounded-xl text-sm liquid-glass-input outline-none"
                >
                  <option value="All">All</option>
                  <option value="Public / Government">Govt</option>
                  <option value="Private">Private</option>
                  <option value="Not Verified">Unconfirmed</option>
                </select>
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label
                  htmlFor="hospital-verification-filter"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Verification Status
                </label>
                <select
                  id="hospital-verification-filter"
                  value={hospitalVerificationFilter}
                  onChange={(e) => {
                    playTap();
                    setHospitalVerificationFilter(
                      e.target.value as 'all' | 'verified' | 'unverified' | 'photo_verified'
                    );
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl text-sm liquid-glass-input outline-none"
                >
                  <option value="all">All (Verified + Unverified)</option>
                  <option value="verified">VERIFIED Only</option>
                  <option value="unverified">Not Yet Verified Only</option>
                  <option value="photo_verified">Verified Original Photos</option>
                </select>
              </div>

              <div className="sm:col-span-1">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setHospitalDistrict('All Kerala');
                    setHospitalCategoryFilter('All');
                    setHospitalSearch('');
                    setHospitalSpecialityFilter('All');
                    setHospitalOwnershipFilter('All');
                    setHospitalVerificationFilter('all');
                  }}
                  className="w-full min-h-[44px] px-2 rounded-xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold hover:bg-white dark:hover:bg-white/20"
                >
                  Reset
                </button>
              </div>
            </div>
            {/* GPS Distance, Open Now & Saved Offline Controls */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                disabled={locationStatus === 'requesting'}
                onClick={async () => {
                  playTap();
                  if (!userCoords) {
                    const coords = await requestUserLocation(false);
                    if (coords) setSortNearestHospitals(true);
                  } else {
                    setSortNearestHospitals((v) => !v);
                  }
                }}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                  sortNearestHospitals && userCoords
                    ? 'bg-sky-600 text-white border-sky-500'
                    : 'bg-white/75 dark:bg-white/10 border-black/8 dark:border-white/15'
                }`}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>
                  {locationStatus === 'requesting'
                    ? 'Locating...'
                    : sortNearestHospitals && userCoords
                      ? 'Nearest First (GPS)'
                      : 'Sort Nearest'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTap();
                  setOnlyOpenNowHospitals((v) => !v);
                }}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                  onlyOpenNowHospitals
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-white/75 dark:bg-white/10 border-black/8 dark:border-white/15'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Open Now</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playTap();
                  setOnlySavedHospitals((v) => !v);
                }}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                  onlySavedHospitals
                    ? 'bg-indigo-600 text-white border-indigo-500'
                    : 'bg-white/75 dark:bg-white/10 border-black/8 dark:border-white/15'
                }`}
              >
                <BookmarkCheck className="w-3.5 h-3.5" />
                <span>Saved Offline ({savedHospitalsOffline.length})</span>
              </button>

              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Distances are straight-line estimates; external Google ratings &amp; road ETAs unavailable.
              </span>
            </div>

            {recentHospitals.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
                <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                  Recently Viewed:
                </span>
                {recentHospitals.slice(0, 5).map((rh) => (
                  <button
                    key={rh.id}
                    type="button"
                    onClick={() => {
                      playTap();
                      recordViewedHospital(rh);
                      setInspectedHospital(rh);
                    }}
                    className="shrink-0 px-2.5 py-1 rounded-lg bg-white/70 dark:bg-white/10 border border-black/8 text-[11px] font-medium truncate max-w-[200px] hover:border-sky-500/40"
                  >
                    {rh.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Hospital Directory Results Count */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-1">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              Showing{' '}
              <span className="font-mono-num font-bold">
                {filteredHospitals.length}
              </span>{' '}
              hospital{filteredHospitals.length === 1 ? '' : 's'}
              {hospitalDistrict !== 'All Kerala'
                ? ` in ${hospitalDistrict} District`
                : ' across all 14 districts of Kerala'}
              {hospitalCategoryFilter !== 'All' ? ` · ${hospitalCategoryFilter}` : ''}
              {visibleHospitals.length < filteredHospitals.length && (
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {' '}
                  (scroll down to continue loading automatically)
                </span>
              )}
            </p>
          </div>

          {filteredHospitals.length === 0 ? (
            <div className="liquid-glass rounded-3xl p-8 text-center space-y-3">
              <Building2 className="w-8 h-8 text-sky-600 dark:text-sky-400 mx-auto" />
              <p className="font-display font-semibold text-base">
                No listed hospitals match that filter combination
              </p>
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setHospitalDistrict('All Kerala');
                  setHospitalCategoryFilter('All');
                  setHospitalSearch('');
                  setHospitalSpecialityFilter('All');
                  setHospitalOwnershipFilter('All');
                  setHospitalVerificationFilter('all');
                }}
                className="min-h-[44px] px-5 rounded-2xl liquid-glass-button text-white text-xs sm:text-sm font-semibold"
              >
                Show All 14 Districts
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col space-y-4">
                {visibleHospitals.map((hospital) => {
                  const docCount = doctorCountByHospital.get(hospital.id) || 0;
                  const isVerifiedDetails = hospital.detailsVerified !== false;
                  const derived = deriveHospitalCategories(hospital);
                  const primaryCategory = hospital.primaryCategory || derived.primaryCategory;
                  const allCategories = hospital.categories?.length
                    ? hospital.categories
                    : derived.categories;
                  const secondaryCategories = allCategories.filter((c) => c !== primaryCategory).slice(0, 3);
                  const isSaved = savedIdSet.has(hospital.id);
                  const distKm = hospitalDistanceMap.get(hospital.id);
                  const distLabel = formatStraightLineKm(distKm);
                  const openStatus = getHospitalOpenStatus(hospital.visitingHours);
                  const canRemoveCustom =
                    Boolean(user) &&
                    !hospital.isDatasetRecord &&
                    (isAdmin || (hospital.addedByUid === user?.uid && !isVerifiedDetails));

                  return (
                    <article
                      key={hospital.id}
                      className="liquid-glass-strong liquid-specular-card rounded-3xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4 items-start"
                    >
                      <div className="md:col-span-4 space-y-2">
                        {/* 1. Original Hospital Photograph or explicit "Photo Not Available" */}
                        <HospitalMedia
                          imageUrl={hospital.imageUrl}
                          photoVerified={hospital.photoVerified}
                          photoSource={hospital.photoSource}
                          hospitalName={hospital.name}
                          district={hospital.district}
                          city={hospital.city}
                        />
                      </div>

                      <div className="md:col-span-8 flex flex-col justify-between gap-3.5 min-w-0">

                        {/* 2. Hospital Name Directly Below Photograph + Verification Label */}
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <h3 className="font-display font-bold text-lg leading-snug text-slate-900 dark:text-white">
                              {hospital.name}
                            </h3>
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-semibold ${
                                  openStatus.isOpenNow === true
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                    : openStatus.isOpenNow === false
                                      ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                      : 'bg-slate-500/10 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                <Clock className="w-3 h-3" />
                                {openStatus.label}
                              </span>
                              {distLabel && (
                                <span className="px-2 py-1 rounded-xl bg-sky-500/12 text-sky-700 dark:text-sky-300 text-[11px] font-mono-num font-semibold">
                                  {distLabel}
                                </span>
                              )}
                              {isVerifiedDetails ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                  VERIFIED
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/35 text-[11px] font-bold text-amber-800 dark:text-amber-200">
                                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                  Not Yet Verified
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Category & Ownership Strip */}
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="px-2 py-0.5 rounded-lg bg-sky-500/12 border border-sky-500/25 font-semibold text-sky-700 dark:text-sky-300">
                              {primaryCategory}
                            </span>
                            {secondaryCategories.map((cat) => (
                              <span
                                key={cat}
                                className="px-2 py-0.5 rounded-lg bg-white/60 dark:bg-white/10 border border-black/5 dark:border-white/10 text-slate-700 dark:text-slate-200 font-medium"
                              >
                                {cat}
                              </span>
                            ))}
                            <span
                              className={`px-2 py-0.5 rounded-lg font-semibold ${
                                hospital.ownershipType === 'Public / Government'
                                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                  : hospital.ownershipType === 'Private'
                                  ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {hospital.ownershipType === 'Not Verified'
                                ? 'Ownership Not Verified'
                                : hospital.ownershipType}
                            </span>
                          </div>

                          {/* District, Town & Address */}
                          <div className="space-y-1 text-xs">
                            <p className="font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 shrink-0" />
                              {hospital.city && hospital.city !== hospital.district
                                ? `${hospital.city} · ${hospital.district} District`
                                : `${hospital.district} District`}
                            </p>
                            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                              {hospital.address}
                              {hospital.pincode ? ` · PIN ${hospital.pincode}` : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {hospital.accreditation}
                              {hospital.bedsCount ? ` · ${hospital.bedsCount} beds` : ''}
                              {hospital.visitingHours ? ` · ${hospital.visitingHours}` : ''}
                            </p>
                          </div>

                          {/* Verification Details Banner */}
                          {isVerifiedDetails ? (
                            <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 px-3 py-2 text-[11px] text-emerald-900 dark:text-emerald-200 space-y-0.5">
                              <p className="font-semibold">
                                Source: {hospital.verificationSource || hospital.sourceDataset || 'Official Health Department Register'}
                              </p>
                              <p className="opacity-85 font-mono-num">
                                Checked: {hospital.verificationDate || 'Official Register'}
                                {hospital.registrationNumber ? ` · Reg: ${hospital.registrationNumber}` : ''}
                              </p>
                            </div>
                          ) : (
                            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
                              <strong>Not Yet Verified:</strong> Listing imported from{' '}
                              {hospital.sourceDataset || 'hospital directory'}; registration and contact details have not yet been confirmed against official registers.
                            </div>
                          )}
                        </div>

                        {/* 3. Departments / Specialities */}
                        <div className="pt-2.5 border-t border-black/5 dark:border-white/10 space-y-1">
                          <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            Medical Specialities &amp; Departments:
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {hospital.departments.length > 0
                              ? hospital.departments.join(' · ')
                              : hospital.rawSpecialties || 'Specialities not listed in directory dataset'}
                          </p>
                        </div>
                      </div>

                      {/* 4. Full-width Horizontal Contact & Action Bar below Medical Specialities */}
                      <div className="md:col-span-12 pt-3 border-t border-black/5 dark:border-white/10 w-full">
                        <div className="w-full grid grid-cols-2 gap-2 sm:flex sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
                          {hospital.phone ? (
                            <a
                              href={`tel:${hospital.phone}`}
                              className="h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold inline-flex items-center justify-center sm:justify-start gap-1.5 hover:bg-white dark:hover:bg-white/20"
                            >
                              <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="font-mono-num">{hospital.phone}</span>
                            </a>
                          ) : (
                            <span className="h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap bg-black/5 dark:bg-white/5 text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center justify-center sm:justify-start gap-1.5">
                              <Phone className="w-3.5 h-3.5 opacity-60 shrink-0" />
                              <span>Phone N/A</span>
                            </span>
                          )}

                          {hospital.email && (
                            <a
                              href={`mailto:${hospital.email}`}
                              className="h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold inline-flex items-center justify-center sm:justify-start gap-1.5 hover:bg-white dark:hover:bg-white/20"
                            >
                              <Mail className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              <span>Email</span>
                            </a>
                          )}

                          {hospital.websiteUrl && (
                            <a
                              href={hospital.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold inline-flex items-center justify-center sm:justify-start gap-1.5 hover:bg-white dark:hover:bg-white/20"
                            >
                              <Globe className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                              <span>Website</span>
                            </a>
                          )}

                          <a
                            href={hospital.googleMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold inline-flex items-center justify-center sm:justify-start gap-1.5 hover:bg-white dark:hover:bg-white/20"
                          >
                            <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                            <span>Google Maps</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => {
                              playTap();
                              recordViewedHospital(hospital);
                              setInspectedHospital(hospital);
                            }}
                            className="h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold inline-flex items-center justify-center sm:justify-start gap-1.5 hover:bg-white dark:hover:bg-white/20"
                          >
                            <Info className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            <span>Details</span>
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => openVerifyModal(hospital)}
                              className="h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap bg-white/80 dark:bg-white/10 border border-sky-500/30 text-sky-700 dark:text-sky-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-white dark:hover:bg-white/20"
                            >
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                              <span>Verify / Update</span>
                            </button>
                          )}

                          {canRemoveCustom && (
                            <button
                              type="button"
                              onClick={() => void deleteKeralaHospital(hospital.id)}
                              aria-label={`Remove ${hospital.name}`}
                              title={`Remove ${hospital.name}`}
                              className="h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center hover:bg-rose-500/20"
                            >
                              <Trash2 className="w-4 h-4 shrink-0" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleOpenHospitalDoctors(hospital.name, hospital.district)}
                            className="col-span-2 w-full order-last sm:order-none sm:w-auto sm:ml-auto h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap liquid-glass-button text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                          >
                            <CalendarCheck2 className="w-4 h-4 shrink-0" />
                            <span>
                              {docCount > 0
                                ? `Book Appointment (${docCount} Doctors)`
                                : 'Find Doctors & Book'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleSavedHospital(hospital)}
                            aria-label={isSaved ? 'Remove saved hospital' : 'Save hospital offline'}
                            title={isSaved ? 'Saved offline' : 'Save offline'}
                            className={`sm:order-last h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap border text-xs font-semibold inline-flex items-center justify-center ${
                              isSaved
                                ? 'bg-sky-600/12 border-sky-500/35 text-sky-700 dark:text-sky-300'
                                : 'bg-white/75 dark:bg-white/10 border-black/10 dark:border-white/15'
                            }`}
                          >
                            {isSaved ? (
                              <BookmarkCheck className="w-4 h-4 shrink-0" />
                            ) : (
                              <Bookmark className="w-4 h-4 shrink-0" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={async () => {
                              playTap();
                              const shareText = `${hospital.name}, ${hospital.city}, ${hospital.district}${hospital.phone ? ` · Tel: ${hospital.phone}` : ''} — ${hospital.googleMapsUrl}`;
                              if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                                try {
                                  await navigator.share({
                                    title: hospital.name,
                                    text: shareText,
                                    url: hospital.googleMapsUrl,
                                  });
                                  return;
                                } catch {
                                  // User cancelled or share unsupported
                                }
                              }
                              if (typeof navigator !== 'undefined' && navigator.clipboard) {
                                await navigator.clipboard.writeText(shareText);
                                showToast('Hospital details copied to clipboard.');
                              }
                            }}
                            aria-label={`Share ${hospital.name}`}
                            title={`Share ${hospital.name}`}
                            className="sm:order-last h-[40px] px-[14px] py-[8px] rounded-xl whitespace-nowrap bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold inline-flex items-center justify-center"
                          >
                            <Share2 className="w-4 h-4 shrink-0" />
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {visibleHospitals.length < filteredHospitals.length && (
                <div
                  ref={hospitalLoadSentinelRef}
                  aria-hidden="true"
                  className="h-6 flex items-center justify-center text-xs text-slate-400"
                >
                  Loading more Kerala hospitals...
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <>
          {/* Liquid Glass AI Assistant & Smart Chat Search Card */}
          <section className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                {/* Animated AI Assistant Indicator */}
                <div
                  aria-label={searching ? 'AI assistant analyzing request' : 'AI assistant ready'}
                  className="relative w-12 h-12 shrink-0 flex items-center justify-center"
                >
                  <motion.div
                    animate={
                      searching
                        ? { rotate: 360, scale: [1, 1.09, 1] }
                        : { rotate: 0, scale: [1, 1.05, 1] }
                    }
                    transition={
                      searching
                        ? {
                            rotate: { repeat: Infinity, duration: 1.8, ease: 'linear' },
                            scale: { repeat: Infinity, duration: 1.2, ease: 'easeInOut' },
                          }
                        : {
                            scale: { repeat: Infinity, duration: 3.4, ease: 'easeInOut' },
                          }
                    }
                    className="motion-reduce:animate-none absolute inset-0 rounded-2xl bg-gradient-to-tr from-sky-500/40 via-cyan-400/30 to-indigo-500/40 border border-sky-400/50 shadow-lg shadow-sky-500/25"
                  />
                  <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-cyan-600 text-white flex items-center justify-center shadow-sm ring-1 ring-white/30">
                    {searching ? (
                      <Sparkles className="w-4.5 h-4.5" />
                    ) : (
                      <Stethoscope className="w-4.5 h-4.5" />
                    )}
                  </div>
                </div>

                <div className="space-y-0.5">
                  <h2 className="font-display font-bold text-lg sm:text-xl leading-snug">
                    {searching
                      ? 'Matching verified specialists across Kerala...'
                      : 'Tell us what kind of doctor you need'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    {searching
                      ? 'Checking 20 medical specialities, verified Kerala doctor credentials, and hospital availability.'
                      : 'Describe your concern in English or Malayalam. We match you across 20 specialities to credential-verified doctors and real Kerala hospitals.'}
                  </p>
                </div>
              </div>

              {chatTurns.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearPrivateChat}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/65 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-auto whitespace-nowrap hover:bg-white dark:hover:bg-white/20"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear private chat
                </button>
              )}
            </div>

            {aiConfigured === false && (
              <div className="rounded-2xl bg-sky-500/10 border border-sky-500/25 p-3.5 flex items-start gap-2.5 text-xs text-sky-900 dark:text-sky-200">
                <Info className="w-4.5 h-4.5 shrink-0 mt-0.5 text-sky-600 dark:text-sky-400" />
                <span>
                  Smart 20-speciality Symptom &amp; Speciality Router (English &amp; Malayalam) is active with instant deterministic matching across all 14 Kerala districts.
                </span>
              </div>
            )}

            {/* Smart Chat Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runAiDoctorSearch(queryInput);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="flex-1 liquid-glass-input rounded-2xl flex items-center px-4 min-h-[52px] gap-3 focus-within:ring-2 focus-within:ring-sky-500/60">
                <Search className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400 shrink-0" />
                <input
                  type="text"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  maxLength={400}
                  placeholder='Try "I have a tooth problem", "eye specialist", or "പല്ല് വേദന"...'
                  aria-label="Describe the doctor you need or your health concern"
                  className="w-full bg-transparent text-sm sm:text-base outline-none placeholder:text-slate-500 dark:placeholder:text-slate-400"
                />
                {queryInput && (
                  <button
                    type="button"
                    onClick={() => setQueryInput('')}
                    aria-label="Clear input"
                    className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={searching}
                className="min-h-[52px] px-6 rounded-2xl liquid-glass-button disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Send className="w-4 h-4" />
                {searching ? 'Finding...' : 'Find Doctor'}
              </button>
            </form>

            {/* Quick Example Prompts */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Quick examples:
              </span>
              {EXAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  disabled={searching}
                  onClick={() => {
                    setQueryInput(sample);
                    void runAiDoctorSearch(sample);
                  }}
                  className="min-h-[36px] px-3 rounded-xl text-xs font-medium bg-white/65 dark:bg-white/10 border border-black/5 dark:border-white/15 hover:bg-white dark:hover:bg-white/20 transition-colors whitespace-nowrap"
                >
                  &ldquo;{sample}&rdquo;
                </button>
              ))}
            </div>

            {/* Privacy & Safety Guardrail Notice */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-black/5 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                Private session · Conversations are never stored or exposed
              </span>
              <span aria-hidden="true">·</span>
              <span>Guidance only — never diagnoses diseases or prescribes medicines</span>
              <span aria-hidden="true">·</span>
              <span>Emergency? Call 108 or 112 immediately</span>
            </div>

            {errorMsg && (
              <div className="rounded-2xl bg-rose-500/12 border border-rose-500/25 px-4 py-3 text-xs sm:text-sm text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
          </section>

          {/* Suggested Speciality Buttons (All 20 Specialities) */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-semibold text-sm sm:text-base">
                Browse by Medical Speciality ({SPECIALITY_QUICK_OPTIONS.length} Specialities)
              </h2>
              {selectedSpeciality !== 'All' && (
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setSelectedSpeciality('All');
                    setAiResult(null);
                  }}
                  className="text-xs font-semibold text-sky-600 dark:text-sky-400 min-h-[36px] px-2"
                >
                  Show All Specialities
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setSelectedSpeciality('All');
                  setAiResult(null);
                }}
                className={`min-h-[48px] px-3 py-2 rounded-2xl text-left border transition-all ${
                  selectedSpeciality === 'All' && !aiResult
                    ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                    : 'liquid-glass hover:bg-white/80 dark:hover:bg-white/10'
                }`}
              >
                <span className="block text-xs font-semibold truncate">All Specialities</span>
                <span
                  className={`block text-[11px] truncate ${
                    selectedSpeciality === 'All' && !aiResult
                      ? 'text-sky-100'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {VERIFIED_KERALA_DOCTORS.length} verified doctors
                </span>
              </button>

              {SPECIALITY_QUICK_OPTIONS.map((item) => {
                const active = selectedSpeciality === item.speciality;
                return (
                  <button
                    key={item.speciality}
                    type="button"
                    onClick={() => {
                      playTap();
                      setSelectedSpeciality(item.speciality);
                      setAiResult(null);
                    }}
                    className={`min-h-[48px] px-3 py-2 rounded-2xl text-left border transition-all ${
                      active
                        ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                        : 'liquid-glass hover:bg-white/80 dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="block text-xs font-semibold truncate">{item.label}</span>
                    <span
                      className={`block text-[11px] truncate ${
                        active ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.speciality}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* District, Location & Consultation Mode Filter Bar */}
          <section className="liquid-glass rounded-3xl p-4 sm:p-5 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4 space-y-1">
                <label
                  htmlFor="kerala-district-filter"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  Kerala District (All 14)
                </label>
                <select
                  id="kerala-district-filter"
                  value={selectedDistrict}
                  onChange={(e) => {
                    playTap();
                    setSelectedDistrict(e.target.value);
                    setLocationSearch('');
                  }}
                  className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                >
                  <option value="All Kerala">All 14 Kerala Districts</option>
                  {KERALA_DISTRICTS.map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-6 space-y-1">
                  <label
                    htmlFor="kerala-location-filter"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    Search Doctor by Name, Hospital, or Town
                  </label>
                  <input
                    id="kerala-location-filter"
                    type="text"
                    value={locationSearch}
                    onChange={(e) => setLocationSearch(e.target.value)}
                    list="kerala-hospital-locations"
                    placeholder="e.g., Dr. Nair, Kochi, KIMSHealth, Cardiology..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                <datalist id="kerala-hospital-locations">
                  {availableLocationsInDistrict.map((loc) => (
                    <option key={loc} value={loc} />
                  ))}
                </datalist>
              </div>

              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setSelectedDistrict('All Kerala');
                    setLocationSearch('');
                    setConsultationModeFilter('all');
                  }}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold hover:bg-white dark:hover:bg-white/20"
                >
                  Reset Filters
                </button>
              </div>
            </div>

            {/* Consultation Mode Selector */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/5 dark:border-white/10">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Consultation Type:
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All Modes' },
                    { id: 'In-Person Hospital Visit', label: 'In-Person Hospital Visit' },
                    { id: 'Online Video Consultation', label: 'Online Video Consultation' },
                  ] as const
                ).map((modeOpt) => {
                  const active = consultationModeFilter === modeOpt.id;
                  return (
                    <button
                      key={modeOpt.id}
                      type="button"
                      onClick={() => {
                        playTap();
                        setConsultationModeFilter(modeOpt.id);
                      }}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-all ${
                        active
                          ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                          : 'bg-white/65 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white dark:hover:bg-white/15'
                      }`}
                    >
                      {modeOpt.id === 'Online Video Consultation' && (
                        <Video className="w-3.5 h-3.5" />
                      )}
                      {modeOpt.id === 'In-Person Hospital Visit' && (
                        <Building2 className="w-3.5 h-3.5" />
                      )}
                      {modeOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Ephemeral Conversation Response / Clarification / Emergency Panel */}
          {aiResult && (
            <section className="space-y-4">
              {aiResult.intentMode === 'emergency' ? (
                <div className="liquid-glass-strong rounded-3xl p-6 border border-rose-500/40 bg-rose-500/12 space-y-4">
                  <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                      <ShieldAlert className="w-6 h-6" />
                    </div>
                    <div className="space-y-1.5">
                      <h2 className="font-display font-bold text-lg sm:text-xl text-rose-800 dark:text-rose-200">
                        Seek Immediate Emergency Medical Care
                      </h2>
                      <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                        {aiResult.emergencyAdvice || aiResult.assistantMessage}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Routine appointment booking is paused for urgent symptoms. Please contact emergency services or visit the nearest hospital casualty department immediately.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href="tel:108"
                      className="min-h-[46px] px-5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-md shadow-rose-600/25"
                    >
                      <Phone className="w-4 h-4" />
                      Call 108 (Kerala Ambulance)
                    </a>
                    <a
                      href="tel:112"
                      className="min-h-[46px] px-5 rounded-2xl bg-white/85 dark:bg-white/15 border border-rose-500/30 text-sm font-semibold inline-flex items-center gap-2"
                    >
                      <Phone className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      Call 112 (Emergency)
                    </a>
                  </div>
                </div>
              ) : aiResult.intentMode === 'clarify' || aiResult.intentMode === 'out_of_scope' ? (
                <div className="liquid-glass-strong rounded-3xl p-5 sm:p-6 space-y-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
                      Quick Clarification Needed
                    </p>
                    <h2 className="font-display font-bold text-lg">
                      {aiResult.clarificationQuestion || aiResult.assistantMessage}
                    </h2>
                    {aiResult.clarificationQuestion && aiResult.assistantMessage && (
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                        {aiResult.assistantMessage}
                      </p>
                    )}
                  </div>
                  {aiResult.clarificationOptions && aiResult.clarificationOptions.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {aiResult.clarificationOptions.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => void runAiDoctorSearch(opt)}
                          className="min-h-[42px] px-4 rounded-2xl liquid-glass-button text-white text-xs sm:text-sm font-semibold"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="liquid-glass rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-sky-600 dark:text-sky-400 font-medium">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {aiResult.detectedSpeciality
                          ? `Recommended Speciality: ${aiResult.detectedSpeciality}`
                          : 'Verified Specialist Recommendations'}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                      {aiResult.assistantMessage}
                    </p>
                    {aiResult.noLocalMatch && (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        No verified {aiResult.detectedSpeciality} doctor matched that exact local filter; showing verified specialists from nearby Kerala hospitals or Online Video Consultation instead.
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleClearPrivateChat}
                    className="min-h-[38px] px-3.5 rounded-xl bg-white/70 dark:bg-white/10 text-xs font-medium shrink-0 self-start sm:self-center"
                  >
                    Browse All Doctors
                  </button>
                </div>
              )}
            </section>
          )}

          {/* Doctor Recommendation Cards */}
          {aiResult?.intentMode !== 'emergency' &&
            aiResult?.intentMode !== 'clarify' &&
            aiResult?.intentMode !== 'out_of_scope' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <h2 className="font-display font-bold text-lg sm:text-xl">
                      Verified Doctors &amp; Kerala Hospitals
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Showing {displayedRecommendations.length} credential-verified{' '}
                      {selectedSpeciality === 'All' ? '' : `${selectedSpeciality} `}
                      specialist{displayedRecommendations.length === 1 ? '' : 's'}
                      {selectedDistrict !== 'All Kerala'
                        ? ` in ${selectedDistrict}`
                        : ' across Kerala'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setActiveSubTab('hospitals');
                    }}
                    className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline min-h-[36px]"
                  >
                    Explore All 14 Districts Directory →
                  </button>
                </div>

                {displayedRecommendations.length === 0 ? (
                  <div className="liquid-glass rounded-3xl p-8 text-center space-y-3">
                    <p className="font-display font-semibold text-base">
                      No verified doctors match this exact district, location, or mode filter
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                      We never invent hospital listings or doctor profiles. Try switching to All 14 Districts, choosing Online Video Consultation, or clearing the location filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        setSelectedDistrict('All Kerala');
                        setLocationSearch('');
                        setConsultationModeFilter('all');
                      }}
                      className="min-h-[44px] px-5 rounded-2xl liquid-glass-button text-white text-xs sm:text-sm font-semibold"
                    >
                      Show All Kerala Specialists
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {displayedRecommendations.map((rec) => {
                      const { doctor, hospital, availableSlots, matchReason } = rec;
                      const chosenSlotId =
                        selectedSlotByDoctor[doctor.id] || availableSlots[0]?.id;
                      const activeSlot =
                        availableSlots.find((s) => s.id === chosenSlotId) ||
                        availableSlots[0];
                      const feePreview = getDoctorDiscountPreview(doctor);
                      const hasPrioritySlot = Boolean(
                        isPlusActive &&
                          activePlusPlan?.priorityDoctorAccess &&
                          doctor.prioritySlotEligible !== false
                      );

                      return (
                        <article
                          key={doctor.id}
                          className="liquid-glass-strong liquid-specular-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                              <div className="sm:col-span-5">
                                <HospitalMedia
                                  imageUrl={hospital.imageUrl}
                                  photoVerified={hospital.photoVerified}
                                  photoSource={hospital.photoSource}
                                  hospitalName={hospital.name}
                                  district={hospital.district}
                                  city={hospital.city}
                                />
                              </div>

                              <div className="sm:col-span-7 space-y-1.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                                  <BadgeCheck className="w-4 h-4 shrink-0" />
                                  <span>Verified Credentials</span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-num">{doctor.registrationNumber}</span>
                                </div>

                                <h3 className="font-display font-bold text-lg sm:text-xl truncate">
                                  {doctor.fullName}
                                </h3>

                                <p className="text-xs sm:text-sm font-semibold text-sky-700 dark:text-sky-300">
                                  {doctor.speciality} · {doctor.subSpeciality}
                                </p>

                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                  {doctor.qualifications}
                                </p>

                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                                  <span className="font-mono-num">
                                    {doctor.experienceYears} yrs experience
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{doctor.languages.join(', ')}</span>
                                </div>

                                <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300 pt-0.5">
                                  {doctor.consultationModes.includes('Online Video Consultation')
                                    ? 'In-Person Hospital Visit & Online Video Consultation'
                                    : 'In-Person Hospital Visit'}
                                </p>

                                {(feePreview.discountAmountINR > 0 || hasPrioritySlot) && (
                                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                    {feePreview.discountAmountINR > 0 && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30">
                                        <Crown className="w-3 h-3" />
                                        {feePreview.coveredByProviderFree
                                          ? 'Covered Free by Provider'
                                          : `PLUS ${feePreview.discountPercent}% OFF`}
                                      </span>
                                    )}
                                    {hasPrioritySlot && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/25">
                                        Priority Slot
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Hospital Details, Website & Maps */}
                            <div className="pt-3 border-t border-black/5 dark:border-white/10 space-y-1.5">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-display font-semibold text-sm flex items-center gap-1.5">
                                    <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                                    <span className="truncate">{hospital.name}</span>
                                  </p>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                    {hospital.accreditation} · {hospital.visitingHours}
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  {feePreview.discountAmountINR > 0 ? (
                                    <div className="flex items-baseline gap-1.5 justify-end">
                                      <span className="font-mono-num text-xs line-through text-slate-400">
                                        {formatINR(feePreview.baseFeeINR)}
                                      </span>
                                      <span className="font-mono-num font-bold text-sm text-emerald-700 dark:text-emerald-300">
                                        {feePreview.coveredByProviderFree
                                          ? 'Covered Free'
                                          : formatINR(feePreview.finalFeeINR)}
                                      </span>
                                    </div>
                                  ) : (
                                    <span className="font-mono-num font-bold text-sm text-slate-900 dark:text-white">
                                      {formatINR(doctor.consultationFeeINR)}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                                {hospital.address}
                              </p>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-0.5">
                                <a
                                  href={`tel:${hospital.phone}`}
                                  className="inline-flex items-center gap-1.5 font-mono-num font-medium text-sky-700 dark:text-sky-300 hover:underline min-h-[32px]"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                  {hospital.phone}
                                </a>
                                {hospital.websiteUrl && (
                                  <a
                                    href={hospital.websiteUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-300 hover:underline min-h-[32px]"
                                  >
                                    <Globe className="w-3.5 h-3.5" />
                                    Website
                                  </a>
                                )}
                                <a
                                  href={hospital.googleMapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-300 hover:underline min-h-[32px]"
                                >
                                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                                  Google Maps
                                </a>
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {matchReason}
                              </p>
                            </div>

                            {/* Available Appointment Slots */}
                            <div className="pt-3 border-t border-black/5 dark:border-white/10 space-y-2">
                              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                                Select an OPD schedule slot (subject to hospital desk confirmation; no live EMR connection):
                              </p>
                              <div className="grid grid-cols-3 gap-2">
                                {availableSlots.map((slot) => {
                                  const selected = activeSlot?.id === slot.id;
                                  return (
                                    <button
                                      key={slot.id}
                                      type="button"
                                      onClick={() => {
                                        playTap();
                                        setSelectedSlotByDoctor((prev) => ({
                                          ...prev,
                                          [doctor.id]: slot.id,
                                        }));
                                      }}
                                      className={`min-h-[52px] px-2 py-1.5 rounded-xl border text-center transition-all ${
                                        selected
                                          ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                                          : 'bg-white/65 dark:bg-white/5 border-black/10 dark:border-white/15 hover:bg-white dark:hover:bg-white/15'
                                      }`}
                                    >
                                      <span className="block text-[10px] font-medium truncate">
                                        {slot.dayLabel}
                                      </span>
                                      <span className="block font-mono-num text-xs font-semibold truncate">
                                        {slot.time}
                                      </span>
                                      <span
                                        className={`block text-[10px] truncate ${
                                          selected
                                            ? 'text-sky-100'
                                            : 'text-sky-700 dark:text-sky-300'
                                        }`}
                                      >
                                        {slot.consultationMode === 'Online Video Consultation'
                                          ? 'Video Consult'
                                          : 'Hospital Visit'}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!activeSlot}
                            onClick={() => {
                              if (!activeSlot) return;
                              playTap();
                              setSelectedFamilyMemberId('self');
                              setPatientName(profile.fullName || '');
                              setPatientPhone(profile.phone || '');
                              setBookingTarget({ recommendation: rec, slot: activeSlot });
                            }}
                            className="w-full min-h-[46px] px-5 rounded-2xl liquid-glass-button text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                          >
                            <CalendarCheck2 className="w-4 h-4" />
                            Book{' '}
                            {activeSlot?.consultationMode === 'Online Video Consultation'
                              ? 'Video Consultation'
                              : 'Hospital Appointment'}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
        </>
      )}

      {/* Direct Appointment Confirmation Modal */}
      <AnimatePresence>
        {bookingTarget && (() => {
          const bookingFeePreview = getDoctorDiscountPreview(
            bookingTarget.recommendation.doctor
          );
          const familyList = profile.familyMembers || [];
          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
              onClick={() => setBookingTarget(null)}
            >
              <motion.form
                initial={{ y: 30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 30, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleConfirmBooking}
                className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
                      Confirm {bookingTarget.slot.consultationMode}
                    </p>
                    <h3 className="font-display font-bold text-lg mt-0.5">
                      {bookingTarget.recommendation.doctor.fullName}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {bookingTarget.recommendation.doctor.speciality} ·{' '}
                      {bookingTarget.recommendation.hospital.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBookingTarget(null)}
                    aria-label="Close appointment dialog"
                    className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Slot & Fee Summary */}
                <div className="rounded-2xl bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3.5 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono-num font-semibold">
                      {bookingTarget.slot.dayLabel} ({bookingTarget.slot.dateIso}) ·{' '}
                      {bookingTarget.slot.time}
                    </span>
                    {isPlusActive &&
                      activePlusPlan?.priorityDoctorAccess &&
                      bookingTarget.recommendation.doctor.prioritySlotEligible !== false && (
                        <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                          PLUS Priority Slot
                        </span>
                      )}
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                    <span>Base Consultation Fee</span>
                    <span className="font-mono-num">
                      {formatINR(bookingFeePreview.baseFeeINR)}
                    </span>
                  </div>
                  {bookingFeePreview.discountAmountINR > 0 && (
                    <div className="flex items-center justify-between text-amber-700 dark:text-amber-300 font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Crown className="w-3.5 h-3.5" />
                        MEDICARE PLUS ({bookingFeePreview.discountPercent}% OFF)
                      </span>
                      <span className="font-mono-num">
                        -{formatINR(bookingFeePreview.discountAmountINR)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between font-bold text-sm pt-1 border-t border-black/5 dark:border-white/10">
                    <span>Total Consultation Fee</span>
                    <span className="font-mono-num text-sky-600 dark:text-sky-400">
                      {bookingFeePreview.coveredByProviderFree
                        ? 'Covered Free (₹0)'
                        : formatINR(bookingFeePreview.finalFeeINR)}
                    </span>
                  </div>
                </div>

                {/* Family Member Selector */}
                {familyList.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      Select Patient (Myself or Family Member)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFamilyMemberId('self');
                          setPatientName(profile.fullName || '');
                          setPatientPhone(profile.phone || '');
                        }}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                          selectedFamilyMemberId === 'self'
                            ? 'bg-sky-600 text-white border-sky-500'
                            : 'bg-white/65 dark:bg-white/5 border-black/10 dark:border-white/15'
                        }`}
                      >
                        Myself
                      </button>
                      {familyList.map((fm) => {
                        const memberDisplayName = fm.fullName || fm.name || 'Family Member';
                        return (
                          <button
                            key={fm.id}
                            type="button"
                            onClick={() => {
                              setSelectedFamilyMemberId(fm.id);
                              setPatientName(memberDisplayName);
                              if (fm.phone) setPatientPhone(fm.phone);
                            }}
                            className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                              selectedFamilyMemberId === fm.id
                                ? 'bg-sky-600 text-white border-sky-500'
                                : 'bg-white/65 dark:bg-white/5 border-black/10 dark:border-white/15'
                            }`}
                          >
                            {memberDisplayName} ({fm.relation})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <UserRound className="w-3.5 h-3.5" />
                      Patient Full Name
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Enter patient name"
                      className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" />
                      Contact Phone Number
                    </label>
                    <input
                      type="tel"
                      required
                      maxLength={24}
                      value={patientPhone}
                      onChange={(e) => setPatientPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-mono-num liquid-glass-input outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                      Brief Visit Note (optional, private to your account)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={300}
                      value={patientConcernNote}
                      onChange={(e) => setPatientConcernNote(e.target.value)}
                      placeholder="Optional short note for your hospital or video visit..."
                      className="w-full p-3 rounded-xl text-sm liquid-glass-input outline-none"
                    />
                  </div>
                </div>

                {!user && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Google sign-in is required to confirm and protect your private appointment record.
                  </p>
                )}

                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setBookingTarget(null)}
                    className="flex-1 min-h-[46px] rounded-2xl bg-white/75 dark:bg-white/10 text-sm font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={bookingBusy}
                    className="flex-1 min-h-[46px] rounded-2xl liquid-glass-button disabled:opacity-60 text-white text-sm font-semibold"
                  >
                    {bookingBusy
                      ? 'Confirming...'
                      : user
                      ? bookingFeePreview.finalFeeINR > 0
                        ? 'Confirm & Proceed to Pay'
                        : 'Confirm Appointment'
                      : 'Sign In & Confirm'}
                  </button>
                </div>
              </motion.form>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Expandable Kerala Directory: Add Hospital Modal */}
      <AnimatePresence>
        {addHospitalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setAddHospitalOpen(false)}
          >
            <motion.form
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSubmitNewHospital}
              className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
                    Expandable Kerala Hospital Directory
                  </p>
                  <h3 className="font-display font-bold text-lg mt-0.5">
                    Add Hospital Across Kerala (14 Districts)
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setAddHospitalOpen(false)}
                  aria-label="Close add hospital dialog"
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {!isAdmin && (
                <div className="rounded-2xl bg-amber-500/12 border border-amber-500/25 p-3 text-xs text-amber-900 dark:text-amber-200">
                  Community additions are saved immediately as <strong>Pending Verification</strong> with &ldquo;Photo Not Available&rdquo; until an administrator verifies hospital records and attaches an authentic original photograph.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Official Hospital Name *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={140}
                    value={addName}
                    onChange={(e) => setAddName(e.target.value)}
                    placeholder="e.g., Taluk Hospital, Perumbavoor"
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Kerala District *
                  </label>
                  <select
                    value={addDistrict}
                    onChange={(e) => setAddDistrict(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  >
                    {KERALA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    City / Town / Taluk *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    value={addCity}
                    onChange={(e) => setAddCity(e.target.value)}
                    placeholder="e.g., Perumbavoor"
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Full Street Address *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={4}
                    maxLength={260}
                    value={addAddress}
                    onChange={(e) => setAddAddress(e.target.value)}
                    placeholder="Road, locality, district, Kerala"
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    PIN Code
                  </label>
                  <input
                    type="text"
                    maxLength={10}
                    value={addPincode}
                    onChange={(e) => setAddPincode(e.target.value)}
                    placeholder="68XXXX"
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-mono-num liquid-glass-input outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Ownership Type *
                  </label>
                  <select
                    value={addOwnership}
                    onChange={(e) => setAddOwnership(e.target.value as HospitalOwnershipType)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  >
                    <option value="Public / Government">Public / Government</option>
                    <option value="Private">Private</option>
                    <option value="Not Verified">Not Verified</option>
                  </select>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Hospital Category *
                  </label>
                  <select
                    value={addPrimaryCategory}
                    onChange={(e) => setAddPrimaryCategory(e.target.value as HospitalCategory)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  >
                    {HOSPITAL_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Verified Contact Phone
                  </label>
                  <input
                    type="tel"
                    maxLength={40}
                    value={addPhone}
                    onChange={(e) => setAddPhone(e.target.value)}
                    placeholder="Leave blank if unverified"
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-mono-num liquid-glass-input outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Emergency Phone (optional)
                  </label>
                  <input
                    type="tel"
                    maxLength={40}
                    value={addEmergencyPhone}
                    onChange={(e) => setAddEmergencyPhone(e.target.value)}
                    placeholder="Optional"
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-mono-num liquid-glass-input outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Official Website URL
                  </label>
                  <input
                    type="url"
                    maxLength={240}
                    value={addWebsiteUrl}
                    onChange={(e) => setAddWebsiteUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Official Email
                  </label>
                  <input
                    type="email"
                    maxLength={120}
                    value={addEmail}
                    onChange={(e) => setAddEmail(e.target.value)}
                    placeholder="Optional"
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Hospital Accreditation / Details
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={addAccreditation}
                    onChange={(e) => setAddAccreditation(e.target.value)}
                    placeholder="e.g., Kerala DHS Taluk Hospital / NABH"
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    OPD / Visiting Hours
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={addVisitingHours}
                    onChange={(e) => setAddVisitingHours(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                    Available Departments
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {SPECIALITY_QUICK_OPTIONS.map((opt) => {
                      const active = addDepartments.includes(opt.speciality);
                      return (
                        <button
                          key={opt.speciality}
                          type="button"
                          onClick={() =>
                            setAddDepartments((prev) =>
                              prev.includes(opt.speciality)
                                ? prev.filter((s) => s !== opt.speciality)
                                : [...prev, opt.speciality]
                            )
                          }
                          className={`min-h-[34px] px-2.5 rounded-xl text-xs font-medium border ${
                            active
                              ? 'bg-sky-600 text-white border-sky-500'
                              : 'bg-white/60 dark:bg-white/5 border-black/10 dark:border-white/15'
                          }`}
                        >
                          {opt.speciality}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {isAdmin && (
                  <>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Verification Source
                      </label>
                      <input
                        type="text"
                        maxLength={160}
                        value={addVerificationSource}
                        onChange={(e) => setAddVerificationSource(e.target.value)}
                        placeholder="e.g., Kerala Clinical Establishment Register"
                        className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Registration No. (Only if confirmed)
                      </label>
                      <input
                        type="text"
                        maxLength={64}
                        value={addRegistrationNo}
                        onChange={(e) => setAddRegistrationNo(e.target.value)}
                        placeholder="Leave blank if unavailable"
                        className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-mono-num liquid-glass-input outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Verified Original Photo URL (Official / Wikimedia only)
                      </label>
                      <input
                        type="url"
                        maxLength={320}
                        value={addImageUrl}
                        onChange={(e) => setAddImageUrl(e.target.value)}
                        placeholder="https://upload.wikimedia.org/..."
                        className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Photo Attribution / Source
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={addPhotoSource}
                        onChange={(e) => setAddPhotoSource(e.target.value)}
                        placeholder="e.g., Official Website / Wikimedia Commons"
                        className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                      />
                    </div>
                    <label className="sm:col-span-2 flex items-center gap-2 text-xs font-medium">
                      <input
                        type="checkbox"
                        checked={addDetailsVerified}
                        onChange={(e) => setAddDetailsVerified(e.target.checked)}
                        className="w-4 h-4 rounded"
                      />
                      Mark hospital as VERIFIED immediately (otherwise saved as Not Yet Verified)
                    </label>
                  </>
                )}
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAddHospitalOpen(false)}
                  className="flex-1 min-h-[46px] rounded-2xl bg-white/75 dark:bg-white/10 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addHospitalBusy}
                  className="flex-1 min-h-[46px] rounded-2xl liquid-glass-button disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {addHospitalBusy
                    ? 'Saving...'
                    : isAdmin
                    ? 'Save Hospital to Directory'
                    : 'Submit (Not Yet Verified)'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin Verify Details & Original Photo Modal */}
      <AnimatePresence>
        {verifyTarget && isAdmin && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setVerifyTarget(null)}
          >
            <motion.form
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSaveVerifyModal}
              className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
                    Admin Directory Verification
                  </p>
                  <h3 className="font-display font-bold text-lg mt-0.5">
                    {verifyTarget.name}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {verifyTarget.city}, {verifyTarget.district} District
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  aria-label="Close verify dialog"
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Hospital Category
                    </label>
                    <select
                      value={verifyPrimaryCategory}
                      onChange={(e) =>
                        setVerifyPrimaryCategory(e.target.value as HospitalCategory)
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                    >
                      {HOSPITAL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Ownership Type
                    </label>
                    <select
                      value={verifyOwnership}
                      onChange={(e) =>
                        setVerifyOwnership(e.target.value as HospitalOwnershipType)
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                    >
                      <option value="Public / Government">Public / Government</option>
                      <option value="Private">Private</option>
                      <option value="Not Verified">Not Verified</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Verification Source
                    </label>
                    <input
                      type="text"
                      maxLength={160}
                      value={verifyVerificationSource}
                      onChange={(e) => setVerifyVerificationSource(e.target.value)}
                      placeholder="e.g., Kerala Clinical Establishment Register"
                      className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Verification Date
                    </label>
                    <input
                      type="date"
                      value={verifyVerificationDate}
                      onChange={(e) => setVerifyVerificationDate(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-mono-num liquid-glass-input outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Registration Number (if confirmed)
                    </label>
                    <input
                      type="text"
                      maxLength={64}
                      value={verifyRegistrationNo}
                      onChange={(e) => setVerifyRegistrationNo(e.target.value)}
                      placeholder="Optional official reg no."
                      className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-mono-num liquid-glass-input outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Verified Contact Phone
                    </label>
                    <input
                      type="tel"
                      maxLength={40}
                      value={verifyPhone}
                      onChange={(e) => setVerifyPhone(e.target.value)}
                      placeholder="Leave blank if unverified"
                      className="w-full min-h-[44px] px-3.5 rounded-xl text-sm font-mono-num liquid-glass-input outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Official Website URL
                  </label>
                  <input
                    type="url"
                    maxLength={240}
                    value={verifyWebsite}
                    onChange={(e) => setVerifyWebsite(e.target.value)}
                    placeholder="https://..."
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Original Hospital Exterior Photo URL (official gallery or Wikimedia only)
                  </label>
                  <input
                    type="url"
                    maxLength={320}
                    value={verifyImageUrl}
                    onChange={(e) => setVerifyImageUrl(e.target.value)}
                    placeholder="Leave blank if no authentic photo is verified"
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Photo Source Attribution
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={verifyPhotoSource}
                    onChange={(e) => setVerifyPhotoSource(e.target.value)}
                    placeholder="e.g., Official Hospital Website / Wikimedia Commons"
                    className="w-full min-h-[44px] px-3.5 rounded-xl text-sm liquid-glass-input outline-none"
                  />
                </div>

                <div className="flex flex-col gap-2 pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={verifyDetailsFlag}
                      onChange={(e) => setVerifyDetailsFlag(e.target.checked)}
                      className="w-4 h-4 rounded"
                    />
                    Mark Status as VERIFIED (Uncheck to mark &ldquo;Not Yet Verified&rdquo;)
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={verifyPhotoFlag && Boolean(verifyImageUrl.trim())}
                      disabled={!verifyImageUrl.trim()}
                      onChange={(e) => setVerifyPhotoFlag(e.target.checked)}
                      className="w-4 h-4 rounded"
                    />
                    Photo Verified as Authentic 1-to-1 Hospital Exterior
                  </label>
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  className="flex-1 min-h-[46px] rounded-2xl bg-white/75 dark:bg-white/10 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={verifyBusy}
                  className="flex-1 min-h-[46px] rounded-2xl liquid-glass-button disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {verifyBusy ? 'Saving...' : 'Save Verification Status'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hospital Full Details Modal */}
      <AnimatePresence>
        {inspectedHospital && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setInspectedHospital(null)}
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                    {inspectedHospital.ownershipType} · {inspectedHospital.district} District
                  </p>
                  <h3 className="font-display font-bold text-xl leading-snug mt-0.5">
                    {inspectedHospital.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedHospital(null)}
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <HospitalMedia
                imageUrl={inspectedHospital.imageUrl}
                photoVerified={inspectedHospital.photoVerified}
                photoSource={inspectedHospital.photoSource}
                hospitalName={inspectedHospital.name}
                district={inspectedHospital.district}
                city={inspectedHospital.city}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-2xl bg-white/65 dark:bg-white/5 p-3.5 space-y-1.5">
                  <p className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    Location &amp; Hours
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {inspectedHospital.address}
                    {inspectedHospital.pincode ? ` · PIN ${inspectedHospital.pincode}` : ''}
                  </p>
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                    {getHospitalOpenStatus(inspectedHospital.visitingHours).label}
                    {inspectedHospital.visitingHours ? ` (${inspectedHospital.visitingHours})` : ''}
                  </p>
                  {hospitalDistanceMap.get(inspectedHospital.id) !== undefined && (
                    <p className="font-mono-num text-sky-700 dark:text-sky-300 font-semibold">
                      {formatStraightLineKm(hospitalDistanceMap.get(inspectedHospital.id))} straight-line from you
                    </p>
                  )}
                </div>

                <div className="rounded-2xl bg-white/65 dark:bg-white/5 p-3.5 space-y-1.5">
                  <p className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    Verification &amp; Accreditation
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {inspectedHospital.accreditation || 'Accreditation not specified'}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Source: {inspectedHospital.verificationSource || inspectedHospital.sourceDataset || 'Kerala Health Directory'}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-white/65 dark:bg-white/5 p-3.5 space-y-1 text-xs">
                <p className="font-semibold text-slate-700 dark:text-slate-200">
                  Departments &amp; Specialities
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {inspectedHospital.departments.length > 0
                    ? inspectedHospital.departments.join(' · ')
                    : inspectedHospital.rawSpecialties || 'Specialities not listed'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                {inspectedHospital.phone && (
                  <a
                    href={`tel:${inspectedHospital.phone}`}
                    className="min-h-[42px] px-4 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 text-xs font-semibold inline-flex items-center gap-1.5 font-mono-num"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    {inspectedHospital.phone}
                  </a>
                )}
                <a
                  href={inspectedHospital.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-4 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MapPin className="w-3.5 h-3.5 text-rose-500" />
                  Get Directions
                </a>
                <button
                  type="button"
                  onClick={() => toggleSavedHospital(inspectedHospital)}
                  className="min-h-[42px] px-4 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {savedIdSet.has(inspectedHospital.id) ? (
                    <BookmarkCheck className="w-3.5 h-3.5 text-sky-600" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" />
                  )}
                  {savedIdSet.has(inspectedHospital.id) ? 'Saved Offline' : 'Save Offline'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectedHospital;
                    setInspectedHospital(null);
                    handleOpenHospitalDoctors(target.name, target.district);
                  }}
                  className="flex-1 min-h-[42px] px-4 rounded-xl liquid-glass-button text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <CalendarCheck2 className="w-4 h-4" />
                  Find Doctors &amp; Book
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Appointment Reschedule Modal */}
      {rescheduleTarget && (() => {
        const doc = VERIFIED_KERALA_DOCTORS.find((d) => d.id === rescheduleTarget.doctorId);
        const slots = doc ? buildDoctorSlots(doc) : [];
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setRescheduleTarget(null)}
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={async (e) => {
                e.preventDefault();
                if (!rescheduleDate || !rescheduleTime) {
                  showToast('Select a new date and consultation slot.');
                  return;
                }
                setRescheduleBusy(true);
                try {
                  await rescheduleDoctorAppointment(
                    rescheduleTarget.id,
                    rescheduleDate,
                    rescheduleTime
                  );
                  setRescheduleTarget(null);
                } finally {
                  setRescheduleBusy(false);
                }
              }}
              className="liquid-glass-strong rounded-3xl max-w-md w-full p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-lg">Reschedule Visit</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {rescheduleTarget.doctorName} · {rescheduleTarget.hospitalName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {slots.length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {slots.map((slot) => {
                    const active =
                      rescheduleDate === slot.dateIso && rescheduleTime === slot.time;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => {
                          setRescheduleDate(slot.dateIso);
                          setRescheduleTime(slot.time);
                        }}
                        className={`p-2.5 rounded-xl border text-left text-xs ${
                          active
                            ? 'bg-sky-600 text-white border-sky-500'
                            : 'bg-white/75 dark:bg-white/10 border-black/8 dark:border-white/12'
                        }`}
                      >
                        <p className="font-semibold">{slot.dayLabel}</p>
                        <p className="font-mono-num opacity-90">{slot.time}</p>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Date
                  </label>
                  <input
                    type="date"
                    min={new Date().toISOString().slice(0, 10)}
                    value={rescheduleDate}
                    onChange={(e) => setRescheduleDate(e.target.value)}
                    required
                    className="w-full min-h-[42px] px-3 rounded-xl text-xs font-mono-num liquid-glass-input outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Time Slot
                  </label>
                  <input
                    type="text"
                    value={rescheduleTime}
                    onChange={(e) => setRescheduleTime(e.target.value)}
                    required
                    placeholder="10:30 AM"
                    className="w-full min-h-[42px] px-3 rounded-xl text-xs font-mono-num liquid-glass-input outline-none"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="flex-1 min-h-[44px] rounded-2xl bg-white/75 dark:bg-white/10 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rescheduleBusy}
                  className="flex-1 min-h-[44px] rounded-2xl liquid-glass-button text-white text-xs font-semibold disabled:opacity-60"
                >
                  {rescheduleBusy ? 'Saving...' : 'Save New Time'}
                </button>
              </div>
            </form>
          </div>
        );
      })()}

      {payingAppointment && (
        <PaymentCheckoutModal
          doctorAppointment={payingAppointment}
          onClose={() => setPayingAppointment(null)}
          onPaid={() => setPayingAppointment(null)}
        />
      )}
    </motion.div>
  );
};
