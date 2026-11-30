import React, { useMemo, useState } from 'react';
import { Briefcase, Home, MapPin } from 'lucide-react';
import type { AddressType, SavedAddress } from '../types';
import {
  INDIA_STATES_AND_UTS,
  buildAddressLine,
  extractIndianMobileDigits,
  formatIndianMobile,
  getDistrictsForStateName,
  getStateEntryByName,
  validateIndianMobile,
  validateIndianPincode,
} from '../utils/indiaLocations';
import { SearchableGlassSelect } from './SearchableGlassSelect';

interface AddressFormProps {
  initialAddress?: SavedAddress | null;
  defaultFullName?: string;
  defaultPhone?: string;
  submitLabel?: string;
  onSubmit: (address: SavedAddress) => Promise<void> | void;
  onCancel?: () => void;
}

export const AddressForm: React.FC<AddressFormProps> = ({
  initialAddress,
  defaultFullName = '',
  defaultPhone = '',
  submitLabel = 'Save Address',
  onSubmit,
  onCancel,
}) => {
  const [fullName, setFullName] = useState(
    initialAddress?.fullName || defaultFullName
  );
  const [mobileDigits, setMobileDigits] = useState(
    extractIndianMobileDigits(initialAddress?.mobileNumber || defaultPhone)
  );
  const [houseFlatNo, setHouseFlatNo] = useState(initialAddress?.houseFlatNo || '');
  const [buildingName, setBuildingName] = useState(initialAddress?.buildingName || '');
  const [streetRoad, setStreetRoad] = useState(initialAddress?.streetRoad || '');
  const [locality, setLocality] = useState(initialAddress?.locality || '');
  const [stateName, setStateName] = useState(initialAddress?.state || '');
  const [district, setDistrict] = useState(initialAddress?.district || '');
  const [city, setCity] = useState(initialAddress?.city || '');
  const [pincode, setPincode] = useState(initialAddress?.pincode || '');
  const [landmark, setLandmark] = useState(initialAddress?.landmark || '');
  const [addressType, setAddressType] = useState<AddressType>(
    initialAddress?.addressType || 'Home'
  );
  const [isDefault, setIsDefault] = useState<boolean>(
    initialAddress?.isDefault ?? false
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const stateOptions = useMemo(
    () =>
      INDIA_STATES_AND_UTS.map((s) => ({
        value: s.name,
        label: s.name,
        meta: `${s.kind} · ${s.districts.length} districts`,
      })),
    []
  );

  const districtOptions = useMemo(() => {
    if (!stateName) return [];
    return getDistrictsForStateName(stateName).map((d) => ({
      value: d,
      label: d,
    }));
  }, [stateName]);

  const handleStateChange = (nextState: string) => {
    setStateName(nextState);
    const nextDistricts = getDistrictsForStateName(nextState);
    if (!nextDistricts.includes(district)) {
      setDistrict('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (fullName.trim().length < 2) {
      setErrorMsg('Please enter the customer full name.');
      return;
    }
    if (!validateIndianMobile(mobileDigits)) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    if (!houseFlatNo.trim()) {
      setErrorMsg('Please enter House / Flat Number.');
      return;
    }
    if (!streetRoad.trim()) {
      setErrorMsg('Please enter Street / Road Name.');
      return;
    }
    if (!locality.trim()) {
      setErrorMsg('Please enter Locality.');
      return;
    }
    if (!stateName) {
      setErrorMsg('Please select a State or Union Territory.');
      return;
    }
    if (!district) {
      setErrorMsg('Please select a District.');
      return;
    }
    if (city.trim().length < 2) {
      setErrorMsg('Please enter City / Town / Village.');
      return;
    }
    if (!validateIndianPincode(pincode)) {
      setErrorMsg('Please enter a valid 6-digit Indian PIN code (e.g., 560038).');
      return;
    }

    const stateEntry = getStateEntryByName(stateName);
    const addressLine = buildAddressLine({
      houseFlatNo,
      buildingName,
      streetRoad,
      locality,
    });

    const result: SavedAddress = {
      id: initialAddress?.id || `addr-${Date.now()}`,
      label: addressType,
      addressType,
      fullName: fullName.trim(),
      mobileNumber: formatIndianMobile(mobileDigits),
      houseFlatNo: houseFlatNo.trim(),
      buildingName: buildingName.trim(),
      streetRoad: streetRoad.trim(),
      locality: locality.trim(),
      state: stateEntry?.name || stateName,
      stateCode: stateEntry?.code || '',
      district,
      city: city.trim(),
      pincode: pincode.trim(),
      landmark: landmark.trim(),
      addressLine,
      isDefault,
    };

    setSaving(true);
    try {
      await onSubmit(result);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full min-h-[46px] px-3.5 rounded-2xl text-sm bg-white/65 dark:bg-white/10 border border-black/10 dark:border-white/15 backdrop-blur-md outline-none focus:ring-2 focus:ring-sky-500/60 placeholder:text-slate-500 dark:placeholder:text-slate-400';

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMsg && (
        <div className="rounded-2xl bg-rose-500/12 border border-rose-500/30 px-4 py-2.5 text-xs font-medium text-rose-600 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* 1 & 2: Full Name + Mobile (+91) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            1. Customer Full Name *
          </label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="e.g., Arjun Menon"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            2. Mobile Number (+91) *
          </label>
          <div className="flex items-center min-h-[46px] rounded-2xl bg-white/65 dark:bg-white/10 border border-black/10 dark:border-white/15 backdrop-blur-md overflow-hidden focus-within:ring-2 focus-within:ring-sky-500/60">
            <span className="px-3 text-xs sm:text-sm font-mono-num font-semibold text-slate-600 dark:text-slate-300 border-r border-black/10 dark:border-white/15">
              +91
            </span>
            <input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              required
              value={mobileDigits}
              onChange={(e) => setMobileDigits(e.target.value.replace(/\D/g, '').slice(0, 10))}
              placeholder="98450 12345"
              className="w-full px-3 bg-transparent text-sm outline-none font-mono-num"
            />
          </div>
        </div>
      </div>

      {/* 3 & 4: House/Flat + Building/Apartment */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            3. House / Flat Number *
          </label>
          <input
            type="text"
            required
            value={houseFlatNo}
            onChange={(e) => setHouseFlatNo(e.target.value)}
            placeholder="e.g., Flat 402 / House 18"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            4. Building / Apartment Name
          </label>
          <input
            type="text"
            value={buildingName}
            onChange={(e) => setBuildingName(e.target.value)}
            placeholder="e.g., Palm Grove Residency"
            className={inputClass}
          />
        </div>
      </div>

      {/* 5 & 6: Street/Road + Locality */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            5. Street / Road Name *
          </label>
          <input
            type="text"
            required
            value={streetRoad}
            onChange={(e) => setStreetRoad(e.target.value)}
            placeholder="e.g., 100 Feet Road, 12th Main"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            6. Locality *
          </label>
          <input
            type="text"
            required
            value={locality}
            onChange={(e) => setLocality(e.target.value)}
            placeholder="e.g., Indiranagar / Bandra West"
            className={inputClass}
          />
        </div>
      </div>

      {/* 7 & 8: Dependent Searchable State/UT + District Dropdowns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <SearchableGlassSelect
          label="7. State / Union Territory (36) *"
          placeholder="Select State or UT"
          searchPlaceholder="Search all 28 states & 8 UTs..."
          options={stateOptions}
          value={stateName}
          onChange={handleStateChange}
        />

        <SearchableGlassSelect
          label="8. District *"
          placeholder={stateName ? 'Select District' : 'Select State / UT first'}
          searchPlaceholder="Search districts..."
          options={districtOptions}
          value={district}
          onChange={setDistrict}
          disabled={!stateName}
          emptyText={
            stateName ? 'No district matches your search' : 'Choose a State / UT first'
          }
        />
      </div>

      {/* 9 & 10: City/Town/Village + 6-digit PIN Code */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            9. City / Town / Village *
          </label>
          <input
            type="text"
            required
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="e.g., Bengaluru / Kochi / Jaipur"
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            10. PIN Code (6 digits) *
          </label>
          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            required
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="e.g., 560038"
            className={`${inputClass} font-mono-num`}
          />
          {pincode.length === 6 && !validateIndianPincode(pincode) && (
            <p className="text-[11px] text-rose-500">
              Indian PIN codes must be 6 digits and cannot start with 0.
            </p>
          )}
        </div>
      </div>

      {/* 11: Landmark */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
          11. Landmark (Optional)
        </label>
        <input
          type="text"
          value={landmark}
          onChange={(e) => setLandmark(e.target.value)}
          placeholder="e.g., Opposite Metro Pillar 42"
          className={inputClass}
        />
      </div>

      {/* 12: Address Type (Home / Work / Other) + Set Default */}
      <div className="space-y-3 pt-1">
        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
            12. Address Type *
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'Home', icon: Home },
                { id: 'Work', icon: Briefcase },
                { id: 'Other', icon: MapPin },
              ] as { id: AddressType; icon: React.ComponentType<{ className?: string }> }[]
            ).map((opt) => {
              const Icon = opt.icon;
              const active = addressType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAddressType(opt.id)}
                  className={`min-h-[44px] rounded-2xl border text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-all ${
                    active
                      ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                      : 'bg-white/55 dark:bg-white/5 border-black/10 dark:border-white/15'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {opt.id}
                </button>
              );
            })}
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-xs sm:text-sm cursor-pointer select-none min-h-[40px]">
          <input
            type="checkbox"
            checked={isDefault}
            onChange={(e) => setIsDefault(e.target.checked)}
            className="w-4 h-4 rounded accent-sky-600"
          />
          <span>Set as my default service address</span>
        </label>
      </div>

      <div className="flex items-center gap-2.5 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 min-h-[48px] rounded-2xl bg-white/70 dark:bg-white/10 border border-black/10 dark:border-white/15 text-sm font-semibold"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="flex-1 min-h-[48px] rounded-2xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-sm font-semibold shadow-lg shadow-sky-600/20"
        >
          {saving ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
};
