import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BellPlus,
  Briefcase,
  CheckCircle2,
  Clock,
  ExternalLink,
  LocateFixed,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
  UserPlus,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useServeon } from '../context/ServeonContext';
import type { ServiceItem, TechnicianProfile } from '../types';
import { formatINR } from '../utils/feedback';
import {
  INDIA_STATES_AND_UTS,
  distanceKmBetween,
  getDistrictsForStateName,
  validateIndianPincode,
} from '../utils/indiaLocations';
import { SearchableGlassSelect } from './SearchableGlassSelect';

interface IndiaLocationFinderProps {
  selectedServiceId?: string;
  onSelectService?: (service: ServiceItem) => void;
}

export const IndiaLocationFinder: React.FC<IndiaLocationFinderProps> = ({
  selectedServiceId,
  onSelectService,
}) => {
  const {
    user,
    setSignInOpen,
    profile,
    services,
    technicians,
    membership,
    checkPincodeAvailability,
    setCheckedPincode,
    submitAreaInterestRequest,
    registerServiceProvider,
    showToast,
    playTap,
  } = useServeon();

  const defaultAddr = profile.savedAddresses.find((a) => a.isDefault) || profile.savedAddresses[0];

  const [stateName, setStateName] = useState(defaultAddr?.state || 'Kerala');
  const [districtName, setDistrictName] = useState(defaultAddr?.district || 'Ernakulam');
  const [cityName, setCityName] = useState(defaultAddr?.city || 'Kochi');
  const [pincode, setPincode] = useState(defaultAddr?.pincode || '682011');
  const [fullAddress, setFullAddress] = useState(defaultAddr?.addressLine || '');
  const [filterServiceId, setFilterServiceId] = useState(selectedServiceId || '');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  const [notifying, setNotifying] = useState(false);
  const [notifiedSuccess, setNotifiedSuccess] = useState(false);

  const [providerModalOpen, setProviderModalOpen] = useState(false);
  const [provName, setProvName] = useState(profile.fullName || '');
  const [provPhone, setProvPhone] = useState(profile.phone || '');
  const [provSpec, setProvSpec] = useState('AC, Refrigerator & Appliance Technician');
  const [provQuals, setProvQuals] = useState('Certified Electrical & Appliance Specialist');
  const [provExp, setProvExp] = useState('3');
  const [provCharge, setProvCharge] = useState('349');
  const [provHours, setProvHours] = useState('08:30 AM – 08:00 PM');
  const [provServiceIds, setProvServiceIds] = useState<string[]>(['air-conditioner', 'refrigerator']);
  const [provAllowPlus, setProvAllowPlus] = useState(true);
  const [submittingProvider, setSubmittingProvider] = useState(false);

  const stateOptions = useMemo(
    () =>
      INDIA_STATES_AND_UTS.map((s) => ({
        value: s.name,
        label: s.name,
        hint: s.kind,
      })),
    []
  );

  const districtOptions = useMemo(() => {
    const districts = getDistrictsForStateName(stateName);
    return districts.map((d) => ({ value: d, label: d }));
  }, [stateName]);

  const cleanPin = pincode.replace(/\D/g, '').slice(0, 6);
  const pinValid = validateIndianPincode(cleanPin);
  const areaCheck = useMemo(() => checkPincodeAvailability(cleanPin), [checkPincodeAvailability, cleanPin]);

  const verifiedLocalProviders = useMemo(() => {
    const activeVerified = technicians.filter((t) => t.verifiedByAdmin && t.availabilityStatus !== 'offline');
    const matched = activeVerified.filter((t) => {
      const pinMatch =
        cleanPin.length === 6 &&
        (t.pincode === cleanPin || (t.serviceAreaPincodes || []).includes(cleanPin));
      const cityMatch =
        cityName.trim() &&
        t.city &&
        t.city.toLowerCase().includes(cityName.trim().toLowerCase());
      const districtMatch =
        districtName.trim() &&
        t.district &&
        t.district.toLowerCase() === districtName.trim().toLowerCase();
      const stateMatch =
        stateName.trim() &&
        t.state &&
        t.state.toLowerCase() === stateName.trim().toLowerCase();

      const locationMatches = pinMatch || cityMatch || districtMatch || (stateMatch && !t.district);
      if (!locationMatches) return false;

      if (filterServiceId && !(t.serviceIds || []).includes(filterServiceId)) {
        return false;
      }
      return true;
    });

    return matched.sort((a, b) => {
      if (userCoords && a.lat != null && a.lng != null && b.lat != null && b.lng != null) {
        const da = distanceKmBetween(userCoords.lat, userCoords.lng, a.lat, a.lng);
        const db = distanceKmBetween(userCoords.lat, userCoords.lng, b.lat, b.lng);
        return da - db;
      }
      return (b.rating || 0) - (a.rating || 0);
    });
  }, [technicians, cleanPin, cityName, districtName, stateName, filterServiceId, userCoords]);

  const handleUseCurrentLocation = () => {
    playTap();
    if (!navigator.geolocation) {
      showToast('GPS location is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setUserCoords({ lat: latitude, lng: longitude });
        try {
          const resp = await fetch(`/api/geocode/reverse?lat=${latitude}&lng=${longitude}`);
          const data = (await resp.json()) as {
            matchedState?: string;
            matchedDistrict?: string;
            city?: string;
            pincode?: string;
            formattedAddress?: string;
          };
          if (data.matchedState) setStateName(data.matchedState);
          if (data.matchedDistrict) setDistrictName(data.matchedDistrict);
          if (data.city) setCityName(data.city);
          if (data.pincode) {
            setPincode(data.pincode);
            setCheckedPincode(data.pincode);
          }
          if (data.formattedAddress) setFullAddress(data.formattedAddress);
          showToast('Location detected from GPS.');
        } catch {
          showToast('GPS coordinates captured. Please confirm PIN code.');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        showToast('Location permission denied or unavailable.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleNotifyMe = async () => {
    playTap();
    if (!user || !user.emailVerified) {
      setSignInOpen(true);
      return;
    }
    if (!pinValid) {
      showToast('Enter a valid 6-digit Indian PIN code first.');
      return;
    }
    setNotifying(true);
    try {
      await submitAreaInterestRequest({
        pincode: cleanPin,
        state: stateName,
        district: districtName,
        city: cityName,
        requestedServiceId: filterServiceId || 'all-services',
        requestedServiceName:
          services.find((s) => s.id === filterServiceId)?.name || 'All Home Services',
        notes: fullAddress,
      });
      setNotifiedSuccess(true);
    } finally {
      setNotifying(false);
    }
  };

  const handleSubmitProvider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      setSignInOpen(true);
      return;
    }
    if (!pinValid) {
      showToast('Please enter a valid 6-digit Indian PIN code.');
      return;
    }
    if (provServiceIds.length === 0) {
      showToast('Select at least one service you provide.');
      return;
    }
    setSubmittingProvider(true);
    try {
      await registerServiceProvider({
        fullName: provName,
        phone: provPhone,
        specialisation: provSpec,
        qualifications: provQuals,
        yearsExperience: Number(provExp) || 2,
        serviceIds: provServiceIds,
        state: stateName,
        district: districtName,
        city: cityName,
        pincode: cleanPin,
        address: fullAddress || `${cityName}, ${districtName}, ${stateName}`,
        baseChargeINR: Number(provCharge) || 349,
        workingHours: provHours,
        availableSlots: [
          '09:00 AM – 11:00 AM',
          '11:30 AM – 01:30 PM',
          '02:00 PM – 04:00 PM',
          '04:30 PM – 06:30 PM',
        ],
        allowsMemberDiscount: provAllowPlus,
      });
      setProviderModalOpen(false);
    } finally {
      setSubmittingProvider(false);
    }
  };

  const isPlusMember = membership.status === 'active' && membership.tier !== 'free';

  const handleBookWithProvider = (prov: TechnicianProfile) => {
    playTap();
    if (!onSelectService) return;
    const targetId = filterServiceId || prov.serviceIds[0] || 'air-conditioner';
    const srv = services.find((s) => s.id === targetId && s.isActive) || services[0];
    if (srv) onSelectService(srv);
  };

  return (
    <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
            <MapPin className="w-3.5 h-3.5" />
            All-India Location &amp; Verified Provider Finder (28 States + 8 UTs)
          </span>
          <h2 className="font-display font-bold text-xl sm:text-2xl mt-0.5">
            Find Technicians in Your Area
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            Select any State, Union Territory, District, City &amp; 6-digit PIN code across India.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={locating}
            onClick={handleUseCurrentLocation}
            className="min-h-[40px] px-3.5 rounded-2xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-xs font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5"
          >
            <LocateFixed className="w-4 h-4" />
            {locating ? 'Detecting GPS...' : 'Use Current Location'}
          </button>
          <button
            type="button"
            onClick={() => {
              playTap();
              setProviderModalOpen(true);
            }}
            className="min-h-[40px] px-3.5 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5"
          >
            <UserPlus className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Register as Provider
          </button>
        </div>
      </div>

      {/* Location Pickers Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <SearchableGlassSelect
          label="State / Union Territory"
          placeholder="Select State or UT"
          searchPlaceholder="Search 36 states & UTs..."
          options={stateOptions}
          value={stateName}
          onChange={(next) => {
            setStateName(next);
            const dists = getDistrictsForStateName(next);
            setDistrictName(dists[0] || '');
            setNotifiedSuccess(false);
          }}
        />
        <SearchableGlassSelect
          label="District"
          placeholder="Select District"
          searchPlaceholder="Search district..."
          options={districtOptions}
          value={districtName}
          onChange={(next) => {
            setDistrictName(next);
            setNotifiedSuccess(false);
          }}
          disabled={!stateName}
        />
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            City / Town
          </label>
          <input
            type="text"
            value={cityName}
            onChange={(e) => {
              setCityName(e.target.value);
              setNotifiedSuccess(false);
            }}
            placeholder="e.g. Kochi, Mumbai, Jaipur"
            className="w-full min-h-[46px] px-3.5 rounded-2xl text-sm liquid-glass-input outline-none"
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
            value={pincode}
            onChange={(e) => {
              const nextPin = e.target.value.replace(/\D/g, '').slice(0, 6);
              setPincode(nextPin);
              if (nextPin.length === 6) setCheckedPincode(nextPin);
              setNotifiedSuccess(false);
            }}
            placeholder="e.g. 682011"
            className="w-full min-h-[46px] px-3.5 rounded-2xl text-sm liquid-glass-input outline-none font-mono-num"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <input
          type="text"
          value={fullAddress}
          onChange={(e) => setFullAddress(e.target.value)}
          placeholder="Full Service Address (House No., Street, Landmark)"
          className="sm:col-span-2 min-h-[44px] px-3.5 rounded-2xl text-xs sm:text-sm liquid-glass-input outline-none"
        />
        <select
          value={filterServiceId}
          onChange={(e) => setFilterServiceId(e.target.value)}
          className="min-h-[44px] px-3.5 rounded-2xl text-xs sm:text-sm bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15 outline-none"
        >
          <option value="">All 15 Home Services</option>
          {services
            .filter((s) => s.isActive)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </div>

      {/* Area PIN Status Summary */}
      {pinValid && areaCheck.available && areaCheck.area && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200">
          <span className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            PIN {cleanPin} Active ({areaCheck.area.locality}, {areaCheck.area.district}, {areaCheck.area.state}) · {areaCheck.supportedServices.length} services open
          </span>
          <span className="font-mono-num">
            {areaCheck.area.technicianCount} registered slots
          </span>
        </div>
      )}

      {/* Providers Results OR Honest Unavailable Empty State */}
      {verifiedLocalProviders.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {verifiedLocalProviders.map((prov) => {
            const distKm =
              userCoords && prov.lat != null && prov.lng != null
                ? distanceKmBetween(userCoords.lat, userCoords.lng, prov.lat, prov.lng)
                : null;
            const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              prov.address || `${prov.city || cityName}, ${prov.district || districtName}, ${prov.state || stateName}`
            )}`;
            return (
              <div
                key={prov.id}
                className="rounded-3xl bg-white/60 dark:bg-white/5 border border-black/8 dark:border-white/12 p-4 space-y-3"
              >
                <div className="flex items-start gap-3">
                  {prov.photoUrl ? (
                    <img
                      src={prov.photoUrl}
                      alt={prov.fullName}
                      className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-white/60"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-sky-600/15 text-sky-700 dark:text-sky-300 flex items-center justify-center font-display font-bold text-lg shrink-0">
                      {prov.fullName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h3 className="font-display font-bold text-base truncate">
                        {prov.fullName}
                      </h3>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                        <ShieldCheck className="w-3 h-3" />
                        Verified
                      </span>
                      {isPlusMember && prov.allowsMemberDiscount !== false && (
                        <span className="px-2 py-0.5 rounded-full plus-gold-badge text-[10px] font-bold">
                          PLUS Discount
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      {prov.specialisation} · {prov.yearsExperience} yrs exp
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5 font-mono-num">
                      <span className="inline-flex items-center gap-0.5 text-amber-500 font-bold">
                        <Star className="w-3 h-3 fill-current" />
                        {prov.rating.toFixed(1)}
                      </span>
                      <span>· {prov.completedCount} jobs</span>
                      {distKm !== null && <span>· {distKm.toFixed(1)} km away</span>}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {prov.serviceIds.slice(0, 5).map((sid) => {
                    const srv = services.find((s) => s.id === sid);
                    return (
                      <span
                        key={sid}
                        className="px-2 py-0.5 rounded-lg bg-sky-500/10 text-sky-700 dark:text-sky-300 font-medium"
                      >
                        {srv?.name || sid}
                      </span>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-1.5">
                    <Briefcase className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                    <span>
                      Visit quote: <strong className="font-mono-num">{formatINR(prov.baseChargeINR || 349)}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    <span className="truncate">{prov.workingHours || '09:00 AM – 07:00 PM'}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-black/5 dark:border-white/10">
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${prov.phone}`}
                      className="min-h-[36px] px-3 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5 text-emerald-600" />
                      {prov.phone}
                    </a>
                    <a
                      href={mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[36px] px-2.5 rounded-xl bg-white/70 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-medium flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Map
                    </a>
                  </div>

                  {onSelectService && (
                    <button
                      type="button"
                      onClick={() => handleBookWithProvider(prov)}
                      className="min-h-[38px] px-4 rounded-xl liquid-glass-button text-white text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      Book Now
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl bg-amber-500/10 border border-amber-500/25 p-5 space-y-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-display font-bold text-base">
                Service not available in your area yet.
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                No verified service provider is currently assigned to{' '}
                <strong>
                  {[cityName, districtName, stateName, cleanPin].filter(Boolean).join(', ')}
                </strong>
                {filterServiceId ? ` for ${services.find((s) => s.id === filterServiceId)?.name || filterServiceId}` : ''}.
                We never display fake providers. Request launch notification or onboard a local technician below.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              disabled={notifying || notifiedSuccess}
              onClick={() => void handleNotifyMe()}
              className="min-h-[42px] px-4 rounded-2xl liquid-glass-button text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
            >
              <BellPlus className="w-4 h-4" />
              {notifiedSuccess
                ? `Notified for PIN ${cleanPin}`
                : notifying
                  ? 'Saving Request...'
                  : `Notify Me (${cleanPin || 'Enter PIN'})`}
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                setProviderModalOpen(true);
              }}
              className="min-h-[42px] px-4 rounded-2xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5"
            >
              <UserPlus className="w-4 h-4 text-emerald-600" />
              Register Local Technician / Provider
            </button>
          </div>
        </div>
      )}

      {/* Provider Self-Registration Modal */}
      <AnimatePresence>
        {providerModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setProviderModalOpen(false)}
          >
            <motion.form
              initial={{ y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 28, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleSubmitProvider}
              className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-bold text-lg">
                    Register as SERVEON Service Provider
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Submissions appear in customer search after SERVEON Admin verification.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setProviderModalOpen(false)}
                  className="min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  type="text"
                  required
                  value={provName}
                  onChange={(e) => setProvName(e.target.value)}
                  placeholder="Business / Technician Name"
                  className="min-h-[42px] px-3 rounded-xl liquid-glass-input outline-none"
                />
                <input
                  type="tel"
                  required
                  value={provPhone}
                  onChange={(e) => setProvPhone(e.target.value)}
                  placeholder="Verified Contact Phone"
                  className="min-h-[42px] px-3 rounded-xl liquid-glass-input outline-none font-mono-num"
                />
                <input
                  type="text"
                  required
                  value={provSpec}
                  onChange={(e) => setProvSpec(e.target.value)}
                  placeholder="Specialisation (e.g. AC & Fridge Expert)"
                  className="min-h-[42px] px-3 rounded-xl liquid-glass-input outline-none"
                />
                <input
                  type="number"
                  min={99}
                  value={provCharge}
                  onChange={(e) => setProvCharge(e.target.value)}
                  placeholder="Minimum Visit Charge (₹)"
                  className="min-h-[42px] px-3 rounded-xl liquid-glass-input outline-none font-mono-num"
                />
                <input
                  type="text"
                  value={provQuals}
                  onChange={(e) => setProvQuals(e.target.value)}
                  placeholder="Certifications / Qualifications"
                  className="min-h-[42px] px-3 rounded-xl liquid-glass-input outline-none"
                />
                <input
                  type="text"
                  value={provHours}
                  onChange={(e) => setProvHours(e.target.value)}
                  placeholder="Working Hours"
                  className="min-h-[42px] px-3 rounded-xl liquid-glass-input outline-none"
                />
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={provExp}
                  onChange={(e) => setProvExp(e.target.value)}
                  placeholder="Years Experience"
                  className="min-h-[42px] px-3 rounded-xl liquid-glass-input outline-none font-mono-num"
                />
                <label className="flex items-center gap-2 px-2">
                  <input
                    type="checkbox"
                    checked={provAllowPlus}
                    onChange={(e) => setProvAllowPlus(e.target.checked)}
                  />
                  <span>Accept SERVEON PLUS member discounts</span>
                </label>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-semibold">Services Offered ({provServiceIds.length})</p>
                <div className="flex flex-wrap gap-1.5">
                  {services.map((srv) => {
                    const checked = provServiceIds.includes(srv.id);
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() =>
                          setProvServiceIds((prev) =>
                            checked ? prev.filter((id) => id !== srv.id) : [...prev, srv.id]
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border ${
                          checked
                            ? 'bg-sky-600 text-white border-sky-500'
                            : 'bg-white/60 dark:bg-white/5 border-black/10 dark:border-white/15'
                        }`}
                      >
                        {srv.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Location locked to selector: {cityName}, {districtName}, {stateName} ({cleanPin || 'PIN missing'})
              </div>

              <button
                type="submit"
                disabled={submittingProvider}
                className="w-full min-h-[48px] rounded-2xl liquid-glass-button text-white text-sm font-semibold"
              >
                {submittingProvider ? 'Submitting Application...' : 'Submit for Admin Verification'}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
