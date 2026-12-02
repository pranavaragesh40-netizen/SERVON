import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Ambulance,
  Building2,
  Clock,
  ExternalLink,
  LocateFixed,
  MapPin,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Siren,
  Stethoscope,
} from 'lucide-react';
import { KERALA_DISTRICTS } from '../data/keralaDoctors';
import { useServeon } from '../context/ServeonContext';
import type { KeralaHospital } from '../types';
import { haversineDistanceKm } from '../utils/feedback';
import { BrandLogo } from './BrandLogo';

interface EmergencyHelpViewProps {
  onOpenFullHospitalDirectory: () => void;
}

const DISTRICT_COORDS: Record<string, [number, number]> = {
  Thiruvananthapuram: [8.5241, 76.9366],
  Kollam: [8.8932, 76.6141],
  Pathanamthitta: [9.2648, 76.787],
  Alappuzha: [9.4981, 76.3388],
  Kottayam: [9.5916, 76.5222],
  Idukki: [9.849, 76.972],
  Ernakulam: [9.9816, 76.2999],
  Thrissur: [10.5276, 76.2144],
  Palakkad: [10.7867, 76.6548],
  Malappuram: [11.051, 76.0711],
  Kozhikode: [11.2588, 75.7804],
  Wayanad: [11.6854, 76.132],
  Kannur: [11.8745, 75.3704],
  Kasaragod: [12.4996, 74.9869],
};

function parseCoords(raw?: string): [number, number] | null {
  if (!raw) return null;
  const parts = raw.split(',').map((s) => Number(s.trim()));
  if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
    return [parts[0], parts[1]];
  }
  return null;
}

const INITIAL_EMERGENCY_HOSPITAL_BATCH = 40;
const EMERGENCY_HOSPITAL_STEP = 50;

export const EmergencyHelpView: React.FC<EmergencyHelpViewProps> = ({
  onOpenFullHospitalDirectory,
}) => {
  const { allKeralaHospitals, ambulanceServices, playTap, showToast } = useServeon();

  const [selectedDistrict, setSelectedDistrict] = useState<string>('All Districts');
  const [searchQuery, setSearchQuery] = useState('');
  const [casualtyOnly, setCasualtyOnly] = useState(true);
  const [visibleCount, setVisibleCount] = useState(INITIAL_EMERGENCY_HOSPITAL_BATCH);
  const loadSentinelRef = useRef<HTMLDivElement | null>(null);
  const [userCoords, setUserCoords] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);

  const handleRequestGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('GPS location is not supported in this browser. Filter by district instead.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords([pos.coords.latitude, pos.coords.longitude]);
        setLocating(false);
        setVisibleCount(INITIAL_EMERGENCY_HOSPITAL_BATCH);
        showToast('Sorted nearby emergency hospitals by your current location.');
      },
      () => {
        setLocating(false);
        showToast('Location permission unavailable. Select your Kerala district below.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const filteredAmbulances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ambulanceServices.filter((amb) => {
      const distMatch =
        selectedDistrict === 'All Districts' ||
        amb.district === 'All Districts' ||
        amb.district.toLowerCase() === selectedDistrict.toLowerCase();
      if (!distMatch) return false;
      if (!q) return true;
      return (
        amb.name.toLowerCase().includes(q) ||
        amb.city.toLowerCase().includes(q) ||
        amb.district.toLowerCase().includes(q) ||
        amb.serviceType.toLowerCase().includes(q)
      );
    });
  }, [ambulanceServices, selectedDistrict, searchQuery]);

  const hospitalsWithDistance = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: Array<{ hospital: KeralaHospital; distanceKm: number | null; exactCoords: boolean }> = [];

    for (const h of allKeralaHospitals) {
      if (
        selectedDistrict !== 'All Districts' &&
        h.district.toLowerCase() !== selectedDistrict.toLowerCase()
      ) {
        continue;
      }

      const isEmergencyCapable = Boolean(
        h.emergencyPhone ||
          h.primaryCategory === 'Medical College Hospital' ||
          h.primaryCategory === 'General Hospital' ||
          h.primaryCategory === 'District Hospital' ||
          h.primaryCategory === 'Taluk Hospital' ||
          h.primaryCategory === 'Super Speciality Hospital' ||
          h.primaryCategory === 'Multispeciality Hospital' ||
          (h.facilities || '').toLowerCase().includes('emergency') ||
          (h.facilities || '').toLowerCase().includes('casualty')
      );

      if (casualtyOnly && !isEmergencyCapable) continue;

      if (q) {
        const hay = `${h.name} ${h.city} ${h.district} ${h.address} ${h.accreditation}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      let distanceKm: number | null = null;
      let exactCoords = false;
      if (userCoords) {
        const exact = parseCoords(h.coordinates);
        const target = exact || DISTRICT_COORDS[h.district] || null;
        if (target) {
          distanceKm = haversineDistanceKm(userCoords[0], userCoords[1], target[0], target[1]);
          exactCoords = Boolean(exact);
        }
      }
      list.push({ hospital: h, distanceKm, exactCoords });
    }

    list.sort((a, b) => {
      if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
        return a.distanceKm - b.distanceKm;
      }
      const aVerified = a.hospital.detailsVerified ? 1 : 0;
      const bVerified = b.hospital.detailsVerified ? 1 : 0;
      if (aVerified !== bVerified) return bVerified - aVerified;
      const aPhone = a.hospital.emergencyPhone || a.hospital.phone ? 1 : 0;
      const bPhone = b.hospital.emergencyPhone || b.hospital.phone ? 1 : 0;
      return bPhone - aPhone;
    });

    return list;
  }, [allKeralaHospitals, selectedDistrict, casualtyOnly, searchQuery, userCoords]);

  useEffect(() => {
    setVisibleCount(INITIAL_EMERGENCY_HOSPITAL_BATCH);
  }, [selectedDistrict, casualtyOnly, searchQuery]);

  const visibleHospitals = useMemo(
    () => hospitalsWithDistance.slice(0, visibleCount),
    [hospitalsWithDistance, visibleCount]
  );

  useEffect(() => {
    if (visibleCount >= hospitalsWithDistance.length) return;
    const target = loadSentinelRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      setVisibleCount(hospitalsWithDistance.length);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((prev) =>
            Math.min(hospitalsWithDistance.length, prev + EMERGENCY_HOSPITAL_STEP)
          );
        }
      },
      { rootMargin: '900px 0px' }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [visibleCount, hospitalsWithDistance.length]);

  return (
    <div className="space-y-5 pb-8">
      {/* Immediate Emergency Dial Header */}
      <section className="liquid-glass-strong rounded-2xl border-rose-200 dark:border-rose-900/60 p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <BrandLogo size="xs" />
              <span>MEDICARE PLUS</span>
              <span aria-hidden="true">·</span>
              <Siren className="w-3.5 h-3.5 shrink-0" />
              <span>Emergency &amp; Casualty Assistance</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Emergency Help &amp; 24×7 Casualty
            </h1>
          </div>

          <button
            type="button"
            onClick={onOpenFullHospitalDirectory}
            className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1"
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Full 14-District Directory</span>
          </button>
        </div>

        {/* Immediate 112 / 108 Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href="tel:112"
            onClick={() => playTap()}
            className="rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-3.5 flex items-center justify-between gap-3 transition-colors"
          >
            <div>
              <span className="text-[11px] text-rose-100 font-medium block">
                National Emergency Helpline
              </span>
              <span className="font-display font-bold text-lg">Call 112 Immediately</span>
            </div>
            <Phone className="w-5 h-5 shrink-0" />
          </a>

          <a
            href="tel:108"
            onClick={() => playTap()}
            className="rounded-xl bg-sky-600 hover:bg-sky-700 text-white px-4 py-3.5 flex items-center justify-between gap-3 transition-colors"
          >
            <div>
              <span className="text-[11px] text-sky-100 font-medium block">
                Kerala State Kaniv Ambulance
              </span>
              <span className="font-display font-bold text-lg">Call 108 Ambulance</span>
            </div>
            <Ambulance className="w-5 h-5 shrink-0" />
          </a>
        </div>

        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/60 flex items-start gap-2.5 text-xs text-rose-950 dark:text-rose-100 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <span>
            <strong>Medical Safety Notice:</strong> MEDICARE PLUS provides verified hospital casualty contacts, ambulance numbers, and navigation links.{' '}
            <strong>It does not replace 112 or 108 and does not automatically dispatch an ambulance.</strong>
          </span>
        </div>
      </section>

      {/* Search, District & GPS Filter */}
      <section className="liquid-glass rounded-2xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search hospital, town, or ambulance service..."
              className="w-full liquid-glass-input rounded-xl pl-10 pr-3 min-h-[42px] text-sm outline-none"
            />
          </div>

          <div className="md:col-span-4">
            <select
              value={selectedDistrict}
              onChange={(e) => setSelectedDistrict(e.target.value)}
              aria-label="Filter emergency directory by Kerala district"
              className="w-full liquid-glass-input rounded-xl px-3.5 min-h-[42px] text-sm font-medium outline-none"
            >
              <option value="All Districts">All 14 Kerala Districts</option>
              {KERALA_DISTRICTS.map((dist) => (
                <option key={dist} value={dist}>
                  {dist}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <button
              type="button"
              onClick={handleRequestGps}
              disabled={locating}
              className="w-full min-h-[42px] px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <LocateFixed className="w-4 h-4" />
              <span>{locating ? 'Locating...' : userCoords ? 'Sorted by GPS' : 'Sort Nearest'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setCasualtyOnly(true)}
            className={`px-3 py-1.5 rounded-lg font-medium border transition-colors ${
              casualtyOnly
                ? 'bg-rose-600 text-white border-rose-600'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            Emergency &amp; Major Casualty ({hospitalsWithDistance.length})
          </button>
          <button
            type="button"
            onClick={() => setCasualtyOnly(false)}
            className={`px-3 py-1.5 rounded-lg font-medium border transition-colors ${
              !casualtyOnly
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            All Directory Hospitals
          </button>
        </div>
      </section>

      {/* Verified Ambulance Services */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-display text-base sm:text-lg font-semibold flex items-center gap-2">
            <Ambulance className="w-4.5 h-4.5 text-rose-600 dark:text-rose-400" />
            <span>Verified Ambulance Services &amp; Helplines</span>
          </h2>
          <span className="text-xs text-slate-500 font-mono-num">
            {filteredAmbulances.length} listed
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filteredAmbulances.map((amb) => (
            <div
              key={amb.id}
              className="liquid-glass rounded-xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {amb.verified ? 'Verified Contact' : 'Unverified'} · {amb.serviceType}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {amb.is24x7 ? '24×7 Open' : 'Scheduled Hours'}
                  </span>
                </div>
                <h3 className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white">
                  {amb.name}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {amb.address} ({amb.district})
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Source: {amb.verificationSource}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                <a
                  href={`tel:${amb.phone}`}
                  onClick={() => playTap()}
                  className="flex-1 min-w-[140px] px-3.5 min-h-[40px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 font-mono-num transition-colors"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call {amb.phone}</span>
                </a>
                {amb.alternatePhone && (
                  <a
                    href={`tel:${amb.alternatePhone}`}
                    onClick={() => playTap()}
                    className="px-3 min-h-[40px] rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1 font-mono-num"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>Alt: {amb.alternatePhone}</span>
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Emergency & Casualty Hospitals */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="font-display text-base sm:text-lg font-semibold flex items-center gap-2">
            <Building2 className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400" />
            <span>Emergency &amp; Casualty Hospitals</span>
          </h2>
          <span className="text-xs text-slate-500 font-mono-num">
            {hospitalsWithDistance.length} hospitals
          </span>
        </div>

        <div className="liquid-glass rounded-2xl divide-y divide-slate-200 dark:divide-slate-800">
          {visibleHospitals.map(({ hospital, distanceKm, exactCoords }) => {
            const callNumber = hospital.emergencyPhone || hospital.phone;
            return (
              <article
                key={hospital.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={
                        hospital.detailsVerified
                          ? 'text-emerald-700 dark:text-emerald-300 font-medium flex items-center gap-1'
                          : 'text-amber-700 dark:text-amber-300 font-medium flex items-center gap-1'
                      }
                    >
                      {hospital.detailsVerified ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verified Record
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Unverified
                        </>
                      )}
                    </span>
                    <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {hospital.primaryCategory || hospital.ownershipType}
                    </span>
                  </div>

                  <h3 className="font-display font-semibold text-base leading-snug text-slate-900 dark:text-white">
                    {hospital.name}
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                    <span>
                      {hospital.address} · {hospital.city}, {hospital.district}
                      {distanceKm !== null && (
                        <strong className="ml-1.5 font-mono-num text-sky-700 dark:text-sky-300">
                          (~{distanceKm} km{exactCoords ? '' : ' from district center'})
                        </strong>
                      )}
                    </span>
                  </p>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {hospital.visitingHours || 'Contact casualty desk for 24×7 emergency timing'}
                    </span>
                  </p>
                </div>

                <div className="flex sm:flex-col items-center sm:items-stretch gap-2 shrink-0 sm:w-44">
                  {callNumber ? (
                    <a
                      href={`tel:${callNumber}`}
                      onClick={() => playTap()}
                      className="flex-1 px-3.5 min-h-[40px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 font-mono-num transition-colors"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span className="truncate">Call {callNumber}</span>
                    </a>
                  ) : (
                    <span className="flex-1 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs text-slate-500 text-center">
                      No phone listed
                    </span>
                  )}

                  <a
                    href={hospital.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 text-sky-700 dark:text-sky-300 text-xs font-medium flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <span>Directions</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>

        {visibleHospitals.length < hospitalsWithDistance.length && (
          <div
            ref={loadSentinelRef}
            aria-hidden="true"
            className="h-6 flex items-center justify-center text-xs text-slate-400"
          >
            Loading more emergency hospitals...
          </div>
        )}
      </section>
    </div>
  );
};
