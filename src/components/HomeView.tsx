import React, { useMemo, useState } from 'react';
import {
  Ambulance,
  ArrowRight,
  Bell,
  Bookmark,
  BookmarkCheck,
  Building2,
  CalendarCheck2,
  ChevronRight,
  ClipboardList,
  Clock,
  Crown,
  FileUp,
  FlaskConical,
  HeartPulse,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Pill,
  Search,
  Siren,
  Stethoscope,
} from 'lucide-react';
import { DEFAULT_HEALTH_CHECKUP_PACKAGES } from '../data/catalog';
import { VERIFIED_DIAGNOSTIC_CENTRES } from '../data/diagnosticsCatalog';
import { KERALA_DISTRICTS, SPECIALITY_QUICK_OPTIONS, VERIFIED_KERALA_DOCTORS } from '../data/keralaDoctors';
import { useServeon } from '../context/ServeonContext';
import type {
  HospitalOwnershipType,
  KeralaHospital,
  MedicalSpeciality,
  MedicineCategory,
} from '../types';
import {
  formatINR,
  formatStraightLineKm,
  getGreetingCopy,
  getHospitalOpenStatus,
  haversineDistanceKm,
  parseHospitalCoordinates,
} from '../utils/feedback';
import { BrandLogo } from './BrandLogo';

export interface HomeViewProps {
  onOpenPharmacy: (opts?: {
    search?: string;
    category?: MedicineCategory | 'All';
    openCart?: boolean;
    openRxUpload?: boolean;
  }) => void;
  onOpenHospitals: (opts?: {
    ownership?: HospitalOwnershipType | 'All';
    district?: string;
    search?: string;
    hospitalId?: string;
  }) => void;
  onOpenDoctorFinder: (opts?: { speciality?: MedicalSpeciality | 'All'; search?: string }) => void;
  onOpenAppointments: () => void;
  onOpenEmergency: () => void;
  onOpenLabs: (opts?: { searchQuery?: string }) => void;
  onOpenPackages: () => void;
  onOpenOrders: () => void;
  onOpenMembership: () => void;
}

const FEATURED_HOME_SPECIALITIES: Array<{
  speciality: MedicalSpeciality;
  subtitle: string;
}> = [
  { speciality: 'General Medicine', subtitle: 'Fever, BP, Diabetes & Primary Care' },
  { speciality: 'Cardiology', subtitle: 'Heart Check & Chest Consultation' },
  { speciality: 'Dermatology', subtitle: 'Skin, Hair & Allergy Care' },
  { speciality: 'Pediatrics', subtitle: 'Child & Infant Specialists' },
  { speciality: 'Orthopedics', subtitle: 'Bone, Joint & Trauma Care' },
  { speciality: 'Ophthalmology', subtitle: 'Eye & Vision Specialists' },
  { speciality: 'ENT', subtitle: 'Ear, Nose & Throat Care' },
  { speciality: 'Dentistry', subtitle: 'Dental & Oral Care' },
];

export const HomeView: React.FC<HomeViewProps> = ({
  onOpenPharmacy,
  onOpenHospitals,
  onOpenDoctorFinder,
  onOpenAppointments,
  onOpenEmergency,
  onOpenLabs,
  onOpenPackages,
  onOpenOrders,
  onOpenMembership,
}) => {
  const {
    profile,
    cartTotalQty,
    medicineOrders,
    doctorAppointments,
    allKeralaHospitals,
    savedHospitalIds,
    savedHospitalsOffline,
    recentHospitals,
    toggleSavedHospital,
    userCoords,
    locationStatus,
    requestUserLocation,
    appointmentRemindersEnabled,
    appConfig,
    membership,
    playTap,
  } = useServeon();

  const [quickSearch, setQuickSearch] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('All Kerala');
  const [sortNearest, setSortNearest] = useState(false);
  const [onlyOpenNow, setOnlyOpenNow] = useState(false);

  const copy = getGreetingCopy(profile.language);

  const activeOrdersCount = useMemo(
    () =>
      medicineOrders.filter(
        (o) => !['delivered', 'cancelled', 'rejected'].includes(o.status)
      ).length,
    [medicineOrders]
  );

  const upcomingAppointments = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return doctorAppointments
      .filter((a) => a.status === 'confirmed' && a.appointmentDate >= todayIso)
      .sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate));
  }, [doctorAppointments]);

  const savedIdSet = useMemo(() => new Set(savedHospitalIds), [savedHospitalIds]);

  const featuredHospitals = useMemo(() => {
    const withMeta = allKeralaHospitals
      .filter((h) => {
        if (
          selectedDistrict !== 'All Kerala' &&
          h.district.toLowerCase() !== selectedDistrict.toLowerCase()
        ) {
          return false;
        }
        if (onlyOpenNow) {
          const st = getHospitalOpenStatus(h.visitingHours);
          if (st.isOpenNow !== true) return false;
        }
        return true;
      })
      .map((h) => {
        const parsed = parseHospitalCoordinates(h.coordinates);
        const distanceKm =
          userCoords && parsed
            ? haversineDistanceKm(userCoords.lat, userCoords.lng, parsed.lat, parsed.lng)
            : null;
        const openStatus = getHospitalOpenStatus(h.visitingHours);
        const doctorCount = VERIFIED_KERALA_DOCTORS.filter(
          (d) => d.credentialsVerified && d.hospitalId === h.id
        ).length;
        return { hospital: h, distanceKm, openStatus, doctorCount };
      });

    withMeta.sort((a, b) => {
      if (sortNearest && userCoords) {
        if (a.distanceKm !== null && b.distanceKm !== null) {
          return a.distanceKm - b.distanceKm;
        }
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
      }
      const aPhoto = a.hospital.photoVerified && a.hospital.imageUrl ? 1 : 0;
      const bPhoto = b.hospital.photoVerified && b.hospital.imageUrl ? 1 : 0;
      if (aPhoto !== bPhoto) return bPhoto - aPhoto;
      const aVer = a.hospital.detailsVerified !== false ? 1 : 0;
      const bVer = b.hospital.detailsVerified !== false ? 1 : 0;
      if (aVer !== bVer) return bVer - aVer;
      return b.doctorCount - a.doctorCount;
    });

    return withMeta.slice(0, 14);
  }, [allKeralaHospitals, selectedDistrict, onlyOpenNow, sortNearest, userCoords]);

  const hospitalNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of allKeralaHospitals) {
      map.set(h.id, h.name);
    }
    return map;
  }, [allKeralaHospitals]);

  const instantSearchResults = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    if (q.length < 2) return null;
    const matchedHospitals = allKeralaHospitals
      .filter((h) =>
        `${h.name} ${h.city} ${h.district} ${h.departments.join(' ')}`.toLowerCase().includes(q)
      )
      .slice(0, 4);
    const matchedDoctors = VERIFIED_KERALA_DOCTORS.filter((d) => {
      const hospName = hospitalNameById.get(d.hospitalId) || '';
      return `${d.fullName} ${d.speciality} ${hospName} ${d.location} ${d.district}`
        .toLowerCase()
        .includes(q);
    }).slice(0, 3);
    const matchedSpecialities = SPECIALITY_QUICK_OPTIONS.filter((s) =>
      `${s.speciality} ${s.label} ${s.commonNeeds}`.toLowerCase().includes(q)
    ).slice(0, 2);
    return { matchedHospitals, matchedDoctors, matchedSpecialities };
  }, [quickSearch, allKeralaHospitals, hospitalNameById]);

  const activePackages = useMemo(() => {
    const base =
      appConfig.healthCheckupPackages && appConfig.healthCheckupPackages.length > 0
        ? appConfig.healthCheckupPackages
        : DEFAULT_HEALTH_CHECKUP_PACKAGES;
    return base.filter((p) => p.isActive);
  }, [appConfig.healthCheckupPackages]);

  const lowestPackagePrice = useMemo(() => {
    if (activePackages.length === 0) return 0;
    return Math.min(...activePackages.map((p) => p.regularPriceINR));
  }, [activePackages]);

  const savedAndRecentCombined = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ hospital: KeralaHospital; isSaved: boolean }> = [];
    for (const h of savedHospitalsOffline) {
      if (!seen.has(h.id)) {
        seen.add(h.id);
        list.push({ hospital: h, isSaved: true });
      }
    }
    for (const h of recentHospitals) {
      if (!seen.has(h.id)) {
        seen.add(h.id);
        list.push({ hospital: h, isSaved: savedIdSet.has(h.id) });
      }
    }
    return list.slice(0, 8);
  }, [savedHospitalsOffline, recentHospitals, savedIdSet]);

  const handleToggleSortNearest = async () => {
    playTap();
    if (!userCoords) {
      const coords = await requestUserLocation(false);
      if (coords) setSortNearest(true);
      return;
    }
    setSortNearest((v) => !v);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    playTap();
    if (!q) {
      onOpenHospitals({ district: selectedDistrict });
      return;
    }
    if (
      instantSearchResults &&
      instantSearchResults.matchedDoctors.length > 0 &&
      instantSearchResults.matchedHospitals.length === 0
    ) {
      onOpenDoctorFinder({ search: q });
      return;
    }
    onOpenHospitals({ district: selectedDistrict, search: q });
  };

  return (
    <div className="space-y-6 pb-6">
      {/* 1. Clinical Discovery & Unified Healthcare Search */}
      <section className="liquid-glass-strong rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <BrandLogo size="xs" />
              <span className="font-semibold text-sky-700 dark:text-sky-300">MEDICARE PLUS</span>
              <span aria-hidden="true">·</span>
              <span>
                {allKeralaHospitals.length.toLocaleString('en-IN')} Kerala Hospitals · {VERIFIED_KERALA_DOCTORS.length} Verified Doctors
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight leading-snug text-slate-900 dark:text-white">
              {copy.greeting}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {copy.homeSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Filter hospitals by Kerala district"
              value={selectedDistrict}
              onChange={(e) => {
                playTap();
                setSelectedDistrict(e.target.value);
              }}
              className="min-h-[40px] px-3 rounded-xl text-xs font-medium liquid-glass-input outline-none"
            >
              <option value="All Kerala">All 14 Districts</option>
              {KERALA_DISTRICTS.map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void handleToggleSortNearest()}
              disabled={locationStatus === 'requesting'}
              className={`min-h-[40px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 border transition-colors ${
                sortNearest && userCoords
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <LocateFixed className="w-3.5 h-3.5 shrink-0" />
              <span>
                {locationStatus === 'requesting'
                  ? 'Locating...'
                  : sortNearest && userCoords
                    ? 'Nearest Active'
                    : copy.sortNearest}
              </span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <form onSubmit={handleSearchSubmit} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder={copy.searchPlaceholder}
                aria-label={copy.searchPlaceholder}
                className="w-full liquid-glass-input rounded-xl pl-10 pr-4 min-h-[44px] text-sm outline-none focus:ring-2 focus:ring-sky-500/30"
              />
            </div>
            <button
              type="submit"
              className="liquid-glass-button text-white px-5 min-h-[44px] rounded-xl text-sm font-medium shrink-0"
            >
              Search Care
            </button>
          </div>

          {instantSearchResults && (
            <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2.5 space-y-1 text-xs">
              {instantSearchResults.matchedHospitals.length === 0 &&
              instantSearchResults.matchedDoctors.length === 0 &&
              instantSearchResults.matchedSpecialities.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 text-slate-500">
                  <span>No direct hospital or doctor match — try searching medicines or labs?</span>
                  <button
                    type="button"
                    onClick={() => onOpenPharmacy({ search: quickSearch.trim() })}
                    className="text-sky-600 dark:text-sky-400 font-semibold hover:underline"
                  >
                    Search in Pharmacy →
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {instantSearchResults.matchedHospitals.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        playTap();
                        onOpenHospitals({ hospitalId: h.id, district: h.district });
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Building2 className="w-4 h-4 text-sky-600 shrink-0" />
                        <span className="truncate font-semibold">{h.name}</span>
                        <span className="text-slate-500 shrink-0">· {h.district}</span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                  {instantSearchResults.matchedDoctors.map((doc) => (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        playTap();
                        onOpenDoctorFinder({ speciality: doc.speciality, search: doc.fullName });
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Stethoscope className="w-4 h-4 text-sky-600 shrink-0" />
                        <span className="truncate font-semibold">{doc.fullName}</span>
                        <span className="text-slate-500 truncate">
                          · {doc.speciality} · {hospitalNameById.get(doc.hospitalId) || doc.location}
                        </span>
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                  {instantSearchResults.matchedSpecialities.map((sp) => (
                    <button
                      key={sp.speciality}
                      type="button"
                      onClick={() => {
                        playTap();
                        onOpenDoctorFinder({ speciality: sp.speciality });
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                    >
                      <span className="font-semibold text-sky-700 dark:text-sky-300">
                        Browse {sp.speciality} Specialists
                      </span>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick Directory Scope Controls */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenHospitals({ ownership: 'All', district: selectedDistrict });
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Building2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>All Hospitals</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenDoctorFinder();
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <Stethoscope className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              <span>Find Doctors</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenLabs();
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <FlaskConical className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Labs &amp; Scans</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenEmergency();
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 hover:bg-rose-100/70 dark:hover:bg-rose-900/40 transition-colors"
            >
              <Siren className="w-3.5 h-3.5" />
              <span>Emergency 112</span>
            </button>
          </div>
        </form>
      </section>

      {/* 2. Upcoming Appointments Summary */}
      <section aria-labelledby="home-appointments-heading" className="liquid-glass rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm">
            <CalendarCheck2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <h2 id="home-appointments-heading" className="font-display font-semibold text-base text-slate-900 dark:text-white">
              {copy.upcomingAppointments}
            </h2>
            {appointmentRemindersEnabled && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                <Bell className="w-3 h-3" />
                {copy.reminderActiveLabel}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              playTap();
              onOpenAppointments();
            }}
            className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
          >
            <span>{upcomingAppointments.length > 0 ? 'Manage All' : copy.bookAppointmentCta}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {upcomingAppointments.length === 0 ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-1">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {copy.noUpcomingAppointments}
            </p>
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenDoctorFinder();
              }}
              className="liquid-glass-button text-white px-4 min-h-[38px] rounded-xl text-xs font-medium shrink-0 self-start sm:self-auto"
            >
              {copy.bookAppointmentCta}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {upcomingAppointments.slice(0, 2).map((apt) => (
              <div
                key={apt.id}
                className="py-2.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-mono-num font-medium text-sky-700 dark:text-sky-300">
                    {apt.appointmentDate} · {apt.appointmentTime} · {apt.consultationMode}
                  </p>
                  <p className="font-display font-semibold text-sm truncate text-slate-900 dark:text-white">
                    {apt.doctorName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {apt.speciality} · {apt.hospitalName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    onOpenAppointments();
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sky-700 dark:text-sky-300 text-xs font-semibold shrink-0 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Details
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 3. Nearby & Verified Hospitals */}
      <section aria-labelledby="home-hospitals-heading" className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
          <div>
            <h2 id="home-hospitals-heading" className="font-display font-semibold text-lg text-slate-900 dark:text-white">
              {copy.nearbyHospitals}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified Kerala hospital photos &amp; direct hospital directory records
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playTap();
                setOnlyOpenNow((v) => !v);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                onlyOpenNow
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              Open Now
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenHospitals({ district: selectedDistrict });
              }}
              className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
            >
              <span>{copy.allHospitalsCta} ({allKeralaHospitals.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory no-scrollbar">
          {featuredHospitals.map(({ hospital, distanceKm, openStatus, doctorCount }) => {
            const isSaved = savedIdSet.has(hospital.id);
            const hasPhoto = Boolean(hospital.photoVerified && hospital.imageUrl);
            const distLabel = formatStraightLineKm(distanceKm);
            return (
              <article
                key={hospital.id}
                className="snap-start shrink-0 w-[285px] sm:w-[310px] liquid-glass liquid-specular-card rounded-2xl overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-[16/10] w-full bg-slate-100 dark:bg-slate-800 border-b border-slate-100 dark:border-slate-800">
                    {hasPhoto ? (
                      <img
                        src={hospital.imageUrl}
                        alt={`${hospital.name} exterior in ${hospital.district}`}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-center px-3 bg-slate-100 dark:bg-slate-800">
                        <Building2 className="w-7 h-7 text-slate-400 mb-1" />
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Photo Not Available
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleSavedHospital(hospital)}
                      aria-label={isSaved ? 'Remove hospital bookmark' : 'Save hospital offline'}
                      className="absolute top-2.5 right-2.5 w-8 h-8 rounded-lg bg-white/95 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-xs"
                    >
                      {isSaved ? (
                        <BookmarkCheck className="w-4 h-4 text-sky-600" />
                      ) : (
                        <Bookmark className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                      )}
                    </button>
                  </div>

                  <div className="p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`font-medium inline-flex items-center gap-1 ${
                          openStatus.isOpenNow === true
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : openStatus.isOpenNow === false
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {openStatus.label}
                      </span>
                      {distLabel && (
                        <span className="font-mono-num font-semibold text-sky-700 dark:text-sky-300">
                          {distLabel}
                        </span>
                      )}
                    </div>

                    <h3 className="font-display font-semibold text-sm sm:text-base leading-snug line-clamp-2 text-slate-900 dark:text-white">
                      {hospital.name}
                    </h3>

                    <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                      <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                      <span>
                        {hospital.city ? `${hospital.city}, ` : ''}
                        {hospital.district}
                      </span>
                    </p>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {hospital.ownershipType}
                      {doctorCount > 0 ? ` · ${doctorCount} Listed Doctors` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 px-3.5 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      onOpenHospitals({ hospitalId: hospital.id, district: hospital.district });
                    }}
                    className="flex-1 min-h-[36px] px-3 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
                  >
                    {copy.viewDetails}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      onOpenDoctorFinder({ search: hospital.name });
                    }}
                    className="flex-1 min-h-[36px] px-3 rounded-lg liquid-glass-button text-white text-xs font-medium"
                  >
                    Book Visit
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Saved Offline & Recently Viewed Hospitals */}
      {savedAndRecentCombined.length > 0 && (
        <section className="liquid-glass rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-semibold text-sm flex items-center gap-1.5 text-slate-900 dark:text-white">
              <BookmarkCheck className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>{copy.savedAndRecentHospitals}</span>
            </h2>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Saved locally
            </span>
          </div>
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-0.5">
            {savedAndRecentCombined.map(({ hospital, isSaved }) => (
              <button
                key={hospital.id}
                type="button"
                onClick={() => {
                  playTap();
                  onOpenHospitals({ hospitalId: hospital.id, district: hospital.district });
                }}
                className="shrink-0 max-w-[225px] px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-left hover:border-sky-500/50 transition-colors"
              >
                <p className="text-xs font-semibold truncate flex items-center gap-1 text-slate-900 dark:text-white">
                  {isSaved && <BookmarkCheck className="w-3.5 h-3.5 text-sky-600 shrink-0" />}
                  <span className="truncate">{hospital.name}</span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {hospital.district}
                  {hospital.phone ? ` · ${hospital.phone}` : ''}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 4. Medical Specialities Directory */}
      <section aria-labelledby="home-specialities-heading" className="liquid-glass rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="home-specialities-heading" className="font-display font-semibold text-base sm:text-lg text-slate-900 dark:text-white">
            {copy.medicalSpecialities}
          </h2>
          <button
            type="button"
            onClick={() => {
              playTap();
              onOpenDoctorFinder();
            }}
            className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
          >
            <span>All 20 Specialities</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden divide-y sm:divide-y-0 divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900/40">
          {FEATURED_HOME_SPECIALITIES.map((item, idx) => (
            <button
              key={item.speciality}
              type="button"
              onClick={() => {
                playTap();
                onOpenDoctorFinder({ speciality: item.speciality });
              }}
              className={`p-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors space-y-0.5 ${
                idx < 4 ? 'sm:border-b sm:border-slate-200 sm:dark:border-slate-800' : ''
              } ${idx % 4 !== 3 ? 'sm:border-r sm:border-slate-200 sm:dark:border-slate-800' : ''} ${
                idx % 2 === 0 ? 'border-r sm:border-r border-slate-200 dark:border-slate-800' : ''
              }`}
            >
              <p className="font-display font-semibold text-xs sm:text-sm text-slate-900 dark:text-white">
                {item.speciality}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-snug">
                {item.subtitle}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* 5. Pharmacy & Emergency Primary Care Modules */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* MEDICARE PLUS Pharmacy Entry */}
        <article className="lg:col-span-7 liquid-glass rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <BrandLogo size="xs" />
              <span>{copy.pharmacyCardTitle}</span>
              {activeOrdersCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    onOpenOrders();
                  }}
                  className="text-emerald-700 dark:text-emerald-300 font-semibold hover:underline"
                >
                  · {activeOrdersCount} Active Order{activeOrdersCount > 1 ? 's' : ''}
                </button>
              )}
            </div>
            <h2 className="font-display font-semibold text-lg leading-snug text-slate-900 dark:text-white">
              Genuine Medicines &amp; Pharmacist-Checked Prescriptions
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {copy.pharmacyCardSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenPharmacy({ openRxUpload: true });
              }}
              className="min-h-[42px] px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-2 transition-colors"
            >
              <FileUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>{copy.scanRxCta}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenPharmacy();
              }}
              className="liquid-glass-button text-white px-5 min-h-[42px] rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2"
            >
              <Pill className="w-4 h-4" />
              <span>
                {copy.openPharmacyCta}
                {cartTotalQty > 0 ? ` (${cartTotalQty})` : ''}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </article>

        {/* Emergency & Ambulance Quick Access */}
        <article className="lg:col-span-5 liquid-glass rounded-2xl p-5 border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <Siren className="w-4 h-4 shrink-0" />
              <span>{copy.emergencyAssistanceTitle}</span>
            </span>
            <h2 className="font-display font-semibold text-lg leading-snug text-slate-900 dark:text-white">
              24×7 Ambulance &amp; Emergency Casualty
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Call <strong>112</strong> or <strong>108</strong> immediately for medical emergencies, or browse nearby hospital casualty desks.
            </p>
          </div>
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <a
                href="tel:112"
                onClick={() => playTap()}
                className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 font-mono-num transition-colors"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>{copy.call112}</span>
              </a>
              <a
                href="tel:108"
                onClick={() => playTap()}
                className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center gap-1.5 font-mono-num transition-colors"
              >
                <Ambulance className="w-3.5 h-3.5" />
                <span>Call 108</span>
              </a>
            </div>
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenEmergency();
              }}
              className="w-full pt-2 border-t border-rose-200/70 dark:border-rose-800/50 flex items-center justify-between text-xs font-semibold text-rose-700 dark:text-rose-300 hover:underline"
            >
              <span>Open Emergency &amp; Casualty Directory</span>
              <Navigation className="w-3.5 h-3.5" />
            </button>
          </div>
        </article>
      </section>

      {/* 6. Diagnostics, Preventive Packages & Membership Strip */}
      <section className="liquid-glass rounded-2xl divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 grid grid-cols-1 md:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            playTap();
            onOpenLabs();
          }}
          className="p-4 sm:p-5 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-4"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5 shrink-0" />
              <span>Labs &amp; Scans · {VERIFIED_DIAGNOSTIC_CENTRES.length} Centres</span>
            </p>
            <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
              Blood Tests, X-Ray, CT &amp; MRI Diagnostics
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              NABL/NABH centres with walk-in hours &amp; direct phone numbers
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => {
            playTap();
            onOpenPackages();
          }}
          className="p-4 sm:p-5 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors flex items-center justify-between gap-4"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5 shrink-0" />
              <span>
                Preventive Packages · {activePackages.length} Plans
                {lowestPackagePrice > 0 ? ` from ${formatINR(lowestPackagePrice)}` : ''}
              </span>
            </p>
            <p className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
              Full-Body, Cardiac &amp; Diabetes Check-Ups
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Transparent hospital rates with MEDICARE PLUS member savings
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
        </button>
      </section>

      {/* Quiet MEDICARE PLUS Membership Strip */}
      <section className="plus-gold-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            <Crown className="w-4 h-4 shrink-0" />
            <span>
              {membership.status === 'active' && membership.tier !== 'free'
                ? `ACTIVE: MEDICARE PLUS (${membership.tier.toUpperCase()})`
                : 'MEDICARE PLUS CARE MEMBERSHIP'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
            ₹0 Standard Medicine Delivery · Doctor Consultation Savings · Preventive Check-Up Discounts
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            playTap();
            onOpenMembership();
          }}
          className="plus-gold-btn px-4 min-h-[38px] rounded-xl text-xs font-semibold flex items-center gap-1.5 shrink-0 self-start sm:self-auto"
        >
          <span>
            {membership.status === 'active' && membership.tier !== 'free'
              ? 'Open Membership'
              : 'View Care Plans'}
          </span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>

      {/* Quiet Clinical Footer */}
      <footer className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-2">
          <BrandLogo size="xs" />
          <span>MEDICARE PLUS · Verified Kerala hospitals, doctors &amp; licensed pharmacy care.</span>
        </span>
        <span className="flex items-center gap-1.5">
          <HeartPulse className="w-3.5 h-3.5 text-rose-500 shrink-0" />
          <span>For emergencies call 112 or 108</span>
        </span>
      </footer>
    </div>
  );
};
