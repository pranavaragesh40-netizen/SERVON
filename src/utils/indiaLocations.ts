import { getAllStatesWithDistricts, getDistricts } from 'india-state-district';
import type { SavedAddress } from '../types';

export interface IndiaStateEntry {
  code: string;
  name: string;
  kind: 'State' | 'Union Territory';
  districts: string[];
}

const UT_CODES = new Set(['AN', 'CH', 'DH', 'DL', 'JK', 'LA', 'LD', 'PY']);

const RAW_STATES = getAllStatesWithDistricts();

export const INDIA_STATES_AND_UTS: IndiaStateEntry[] = RAW_STATES.map((item) => ({
  code: item.code,
  name: item.name,
  kind: UT_CODES.has(item.code) ? ('Union Territory' as const) : ('State' as const),
  districts: [...item.districts].sort((a, b) => a.localeCompare(b)),
})).sort((a, b) => a.name.localeCompare(b.name));

export const INDIA_STATES_COUNT = INDIA_STATES_AND_UTS.filter((s) => s.kind === 'State').length;
export const INDIA_UTS_COUNT = INDIA_STATES_AND_UTS.filter(
  (s) => s.kind === 'Union Territory'
).length;

const STATE_CAPITALS_COORDS: Record<string, { lat: number; lng: number }> = {
  AP: { lat: 16.5062, lng: 80.648 },
  AR: { lat: 27.0844, lng: 93.6053 },
  AS: { lat: 26.1445, lng: 91.7362 },
  BR: { lat: 25.5941, lng: 85.1376 },
  CG: { lat: 21.2514, lng: 81.6296 },
  GA: { lat: 15.4909, lng: 73.8278 },
  GJ: { lat: 23.0225, lng: 72.5714 },
  HR: { lat: 28.4595, lng: 77.0266 },
  HP: { lat: 31.1048, lng: 77.1734 },
  JH: { lat: 23.3441, lng: 85.3096 },
  KA: { lat: 12.9716, lng: 77.5946 },
  KL: { lat: 9.9312, lng: 76.2673 },
  MP: { lat: 23.2599, lng: 77.4126 },
  MH: { lat: 19.076, lng: 72.8777 },
  MN: { lat: 24.817, lng: 93.9368 },
  ML: { lat: 25.5788, lng: 91.8933 },
  MZ: { lat: 23.7271, lng: 92.7176 },
  NL: { lat: 25.6751, lng: 94.1086 },
  OD: { lat: 20.2961, lng: 85.8245 },
  PB: { lat: 30.7333, lng: 76.7794 },
  RJ: { lat: 26.9124, lng: 75.7873 },
  SK: { lat: 27.3314, lng: 88.6138 },
  TN: { lat: 13.0827, lng: 80.2707 },
  TG: { lat: 17.385, lng: 78.4867 },
  TR: { lat: 23.8315, lng: 91.2868 },
  UP: { lat: 26.8467, lng: 80.9462 },
  UK: { lat: 30.3165, lng: 78.0322 },
  WB: { lat: 22.5726, lng: 88.3639 },
  AN: { lat: 11.6234, lng: 92.7265 },
  CH: { lat: 30.7333, lng: 76.7794 },
  DH: { lat: 20.3974, lng: 72.8328 },
  DL: { lat: 28.6139, lng: 77.209 },
  JK: { lat: 34.0837, lng: 74.7973 },
  LA: { lat: 34.1526, lng: 77.5771 },
  LD: { lat: 10.5667, lng: 72.6417 },
  PY: { lat: 11.9416, lng: 79.8083 },
};

export function getStateEntryByName(stateName: string): IndiaStateEntry | undefined {
  const q = stateName.trim().toLowerCase();
  return INDIA_STATES_AND_UTS.find(
    (s) => s.name.toLowerCase() === q || s.code.toLowerCase() === q
  );
}

export function getDistrictsForStateName(stateName: string): string[] {
  const entry = getStateEntryByName(stateName);
  if (!entry) return [];
  const raw = getDistricts(entry.code);
  return (raw && raw.length > 0 ? raw : entry.districts).slice().sort((a, b) => a.localeCompare(b));
}

export function getCoordsForStateName(stateName: string): { lat: number; lng: number } | null {
  const entry = getStateEntryByName(stateName);
  if (!entry) return null;
  return STATE_CAPITALS_COORDS[entry.code] || null;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export const distanceKmBetween = haversineDistanceKm;

export function validateIndianPincode(pin: string): boolean {
  return /^[1-9][0-9]{5}$/.test(pin.trim());
}

export function extractIndianMobileDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits.slice(0, 10);
}

export function validateIndianMobile(raw: string): boolean {
  const ten = extractIndianMobileDigits(raw);
  return /^[6-9][0-9]{9}$/.test(ten);
}

export function formatIndianMobile(raw: string): string {
  const ten = extractIndianMobileDigits(raw);
  if (ten.length !== 10) return raw.trim();
  return `+91 ${ten.slice(0, 5)} ${ten.slice(5)}`;
}

export function buildAddressLine(fields: {
  houseFlatNo: string;
  buildingName: string;
  streetRoad: string;
  locality: string;
}): string {
  return [
    fields.houseFlatNo.trim(),
    fields.buildingName.trim(),
    fields.streetRoad.trim(),
    fields.locality.trim(),
  ]
    .filter(Boolean)
    .join(', ');
}

export function formatCompleteAddress(addr: SavedAddress): string {
  const parts = [
    addr.houseFlatNo,
    addr.buildingName,
    addr.streetRoad,
    addr.locality,
    addr.city,
    addr.district,
    addr.state,
  ]
    .map((p) => (p || '').trim())
    .filter(Boolean);

  const unique: string[] = [];
  for (const part of parts) {
    if (!unique.some((u) => u.toLowerCase() === part.toLowerCase())) {
      unique.push(part);
    }
  }
  const base = unique.length > 0 ? unique.join(', ') : addr.addressLine;
  const withPin = addr.pincode ? `${base} — ${addr.pincode}` : base;
  return addr.landmark ? `${withPin} (Near ${addr.landmark})` : withPin;
}

export function normalizeSavedAddress(
  raw: Partial<SavedAddress>,
  fallbackName = 'Customer',
  fallbackPhone = '+91 98450 12345'
): SavedAddress {
  const addressType =
    raw.addressType === 'Work' || raw.addressType === 'Other' ? raw.addressType : 'Home';
  const stateName = raw.state || 'Karnataka';
  const entry = getStateEntryByName(stateName) || getStateEntryByName('Karnataka')!;
  const districtList = entry.districts;
  const district =
    raw.district && districtList.includes(raw.district)
      ? raw.district
      : districtList[0] || '';
  const houseFlatNo = raw.houseFlatNo || raw.addressLine || 'Flat 402';
  const buildingName = raw.buildingName || '';
  const streetRoad = raw.streetRoad || '';
  const locality = raw.locality || raw.city || '';
  const computedLine =
    raw.addressLine ||
    buildAddressLine({ houseFlatNo, buildingName, streetRoad, locality }) ||
    'Address';

  return {
    id: raw.id || `addr-${Date.now()}`,
    label: raw.label || addressType,
    addressType,
    fullName: raw.fullName || fallbackName,
    mobileNumber: raw.mobileNumber || fallbackPhone,
    houseFlatNo,
    buildingName,
    streetRoad,
    locality,
    state: entry.name,
    stateCode: entry.code,
    district,
    city: raw.city || district || 'Bengaluru',
    pincode: raw.pincode || '560038',
    landmark: raw.landmark || '',
    addressLine: computedLine,
    isDefault: Boolean(raw.isDefault),
  };
}
