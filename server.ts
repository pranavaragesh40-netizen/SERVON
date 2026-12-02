import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  KERALA_DISTRICTS,
  KERALA_HOSPITALS,
  VERIFIED_KERALA_DOCTORS,
  buildDoctorSlots,
  getHospitalById,
} from './src/data/keralaDoctors.ts';
import {
  DEFAULT_MEDICINES,
  VERIFIED_AMBULANCE_SERVICES,
  VERIFIED_PHARMACIES,
} from './src/data/pharmacyCatalog.ts';
import { VERIFIED_DIAGNOSTIC_CENTRES } from './src/data/diagnosticsCatalog.ts';
import {
  ALL_MEDICAL_SPECIALITIES,
  analyzeDoctorConcern,
} from './src/utils/doctorSpecialityRouter.ts';
import type {
  ConsultationMode,
  DoctorFinderRecommendation,
  DoctorFinderResponse,
  MedicalSpeciality,
} from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const ADMIN_EMAIL = 'mesrajacca@gmail.com';
const FIREBASE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface FirebaseConfigFile {
  projectId?: string;
}

function readFirebaseProjectId(): string {
  try {
    const cfgPath = path.join(__dirname, 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseConfigFile;
      if (parsed.projectId) return parsed.projectId;
    }
  } catch {
    // Ignore config read error
  }
  return process.env.GOOGLE_CLOUD_PROJECT || '';
}

const FIREBASE_PROJECT_ID = readFirebaseProjectId();

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  if (cachedCerts && Date.now() < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }
  const resp = await fetch(FIREBASE_CERTS_URL);
  if (!resp.ok) {
    throw new Error('Unable to retrieve Firebase verification certificates.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await resp.json()) as Record<string, string>;
  cachedCerts = {
    certs,
    expiresAt: Date.now() + maxAgeSec * 1000,
  };
  return certs;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  firebaseUser?: VerifiedFirebaseUser;
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Authentication session expired. Please sign in again.');
  }
  if (!payload.sub || !FIREBASE_PROJECT_ID || payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Token issuer mismatch.');
  }

  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Verification certificate not found.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const validSig = verifier.verify(certPem, base64UrlDecode(sigB64));
  if (!validSig) {
    throw new Error('Invalid authentication token signature.');
  }

  return {
    uid: payload.sub,
    email: payload.email || '',
    emailVerified: Boolean(payload.email_verified),
  };
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication token required.' });
      return;
    }
    const idToken = authHeader.slice(7).trim();
    const user = await verifyFirebaseIdToken(idToken);
    if (!user.emailVerified) {
      res.status(403).json({ error: 'Verified email required.' });
      return;
    }
    req.firebaseUser = user;
    next();
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Unauthorized request.',
    });
  }
}

function getSimulatedPaymentMode(): boolean {
  return true;
}

function getGeminiApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return key;
}

const VALID_DIAGNOSIS_APPLIANCES = new Set([
  'Washing Machine',
  'AC',
  'Air Conditioner',
  'Refrigerator',
  'CCTV',
  'Fan',
  'Air Cooler',
  'Smart TV',
  'Microwave',
  'Dishwasher',
  'Water Purifier',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/geocode', async (req: Request, res: Response) => {
    const address = typeof req.query.address === 'string' ? req.query.address.trim() : '';
    if (!address || address.length > 400) {
      res.status(400).json({ error: 'Valid address query parameter required.' });
      return;
    }

    const mapsKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();
    if (!mapsKey) {
      res.json({ location: null });
      return;
    }

    try {
      const encodedAddress = encodeURIComponent(address);
      const url = `https://geocode.googleapis.com/v4/geocode/address/${encodedAddress}?regionCode=IN&languageCode=en`;
      const geoRes = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsKey,
          'X-Goog-FieldMask': 'results.location,results.formattedAddress',
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        },
      });

      const data = (await geoRes.json()) as {
        results?: Array<{ location?: { latitude?: number; longitude?: number } }>;
        error?: { status?: string; message?: string };
      };

      if (geoRes.status === 429 || data?.error?.status === 'RESOURCE_EXHAUSTED') {
        res.status(429).json({
          quotaExceeded: true,
          error: 'Google Maps Platform quota reached.',
        });
        return;
      }

      if (!geoRes.ok) {
        res.json({ location: null });
        return;
      }

      const loc = data?.results?.[0]?.location;
      if (typeof loc?.latitude === 'number' && typeof loc?.longitude === 'number') {
        res.json({
          location: {
            lat: Number(loc.latitude.toFixed(6)),
            lng: Number(loc.longitude.toFixed(6)),
          },
        });
        return;
      }

      res.json({ location: null });
    } catch {
      res.json({ location: null });
    }
  });

  app.get('/api/geocode/reverse', async (req: Request, res: Response) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ error: 'Valid lat and lng coordinates required.' });
      return;
    }

    const mapsKey = (
      process.env.VITE_GOOGLE_MAPS_API_KEY ||
      process.env.GOOGLE_MAPS_API_KEY ||
      ''
    ).trim();

    if (mapsKey) {
      try {
        const url = `https://geocode.googleapis.com/v4/geocode/location/${lat.toFixed(6)},${lng.toFixed(6)}?regionCode=IN&languageCode=en`;
        const geoRes = await fetch(url, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': mapsKey,
            'X-Goog-FieldMask': 'results.formattedAddress,results.addressComponents',
            'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          },
        });
        const data = (await geoRes.json()) as {
          results?: Array<{
            formattedAddress?: string;
            addressComponents?: Array<{
              longText?: string;
              types?: string[];
            }>;
          }>;
        };
        const top = data?.results?.[0];
        if (geoRes.ok && top) {
          const comps = top.addressComponents || [];
          const findComp = (typeName: string) =>
            comps.find((c) => Array.isArray(c.types) && c.types.includes(typeName))?.longText || '';
          res.json({
            state: findComp('administrative_area_level_1'),
            district: findComp('administrative_area_level_2') || findComp('administrative_area_level_3'),
            city: findComp('locality') || findComp('sublocality_level_1'),
            pincode: findComp('postal_code').replace(/\D/g, '').slice(0, 6),
            addressLine: (top.formattedAddress || '').slice(0, 220),
          });
          return;
        }
      } catch {
        // Fallback to OSM Nominatim below
      }
    }

    try {
      const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&addressdetails=1`;
      const nomRes = await fetch(nomUrl, {
        headers: {
          'User-Agent': 'MEDICARE-PLUS-India-LocationFinder/1.0',
          'Accept-Language': 'en',
        },
      });
      if (nomRes.ok) {
        const nom = (await nomRes.json()) as {
          display_name?: string;
          address?: {
            state?: string;
            state_district?: string;
            county?: string;
            city?: string;
            town?: string;
            village?: string;
            suburb?: string;
            postcode?: string;
          };
        };
        const addr = nom.address || {};
        res.json({
          state: addr.state || '',
          district: (addr.state_district || addr.county || '').replace(/\s+district$/i, '').trim(),
          city: addr.city || addr.town || addr.village || addr.suburb || '',
          pincode: (addr.postcode || '').replace(/\D/g, '').slice(0, 6),
          addressLine: (nom.display_name || '').slice(0, 220),
        });
        return;
      }
    } catch {
      // Fall through cleanly
    }

    res.json({
      state: '',
      district: '',
      city: '',
      pincode: '',
      addressLine: `GPS ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    });
  });

  app.get('/api/diagnosis/status', (_req, res) => {
    res.json({ configured: Boolean(getGeminiApiKey()) });
  });

  app.post('/api/diagnosis', async (req: Request, res: Response) => {
    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        configured: false,
        error:
          'Smart Diagnosis AI requires GEMINI_API_KEY in Environment Secrets. Add GEMINI_API_KEY to analyze appliance faults and uploaded photos.',
      });
      return;
    }

    const body = req.body as {
      appliance?: unknown;
      symptoms?: unknown;
      description?: unknown;
      additionalDetails?: unknown;
      imageDataUrl?: unknown;
    };

    const appliance = typeof body.appliance === 'string' ? body.appliance.trim().slice(0, 60) : '';
    const symptoms = Array.isArray(body.symptoms)
      ? body.symptoms.filter((s): s is string => typeof s === 'string').map((s) => s.trim().slice(0, 80)).slice(0, 8)
      : [];
    const description = typeof body.description === 'string' ? body.description.trim().slice(0, 600) : '';
    const additionalDetails =
      typeof body.additionalDetails === 'string' ? body.additionalDetails.trim().slice(0, 400) : '';
    const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';

    if (!appliance || (!VALID_DIAGNOSIS_APPLIANCES.has(appliance) && appliance.length < 2)) {
      res.status(400).json({ error: 'Please select a valid home appliance to diagnose.' });
      return;
    }
    if (symptoms.length === 0 && !description && !imageDataUrl) {
      res.status(400).json({
        error: 'Please select at least one symptom, describe the issue, or attach a photograph.',
      });
      return;
    }

    const contentsParts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [];

    if (imageDataUrl) {
      const match = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Unsupported image format. Upload JPEG, PNG, or WebP.' });
        return;
      }
      if (match[2].length > 4_000_000) {
        res.status(400).json({ error: 'Uploaded image is too large. Maximum ~3 MB allowed.' });
        return;
      }
      contentsParts.push({
        inlineData: {
          mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
          data: match[2],
        },
      });
    }

    const promptText = [
      `You are a senior Indian home-appliance diagnostic engineer for MEDICARE PLUS.`,
      `Analyze this household issue accurately, conservatively, and safely for an Indian homeowner.`,
      `Appliance: ${appliance}`,
      `Selected symptoms: ${symptoms.length > 0 ? symptoms.join(', ') : 'None specified'}`,
      `Customer description: ${description || 'None provided'}`,
      `Additional details (brand/age/noise/error code): ${additionalDetails || 'None provided'}`,
      imageDataUrl ? `An appliance/fault photo is attached; examine visual clues carefully without overclaiming what is not clearly visible.` : '',
      `Allowed MEDICARE PLUS serviceId values: washing-machine, air-conditioner, refrigerator, cctv, fan, air-cooler, tv-installation, microwave, dishwasher, water-purifier.`,
      `Provide practical, non-alarmist causes, clear safety advice (e.g., switch off MCB/unplug before inspection — do not instruct unsafe DIY high-voltage or refrigerant repairs), recommended MEDICARE PLUS inspection/service name, urgency level, and a typical Indian residential parts/repair cost guidance range in INR (clearly marked as preliminary guidance pending physical inspection).`,
    ]
      .filter(Boolean)
      .join('\n');

    contentsParts.push({ text: promptText });

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: contentsParts,
        config: {
          temperature: 0.25,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              severity: { type: Type.STRING, enum: ['low', 'moderate', 'urgent'] },
              likelyCauses: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    likelihood: { type: Type.STRING, enum: ['High', 'Medium', 'Low'] },
                    explanation: { type: Type.STRING },
                  },
                  required: ['title', 'likelihood', 'explanation'],
                },
              },
              safetyAdvice: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              quickChecks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendedServiceId: {
                type: Type.STRING,
                enum: [
                  'washing-machine',
                  'air-conditioner',
                  'refrigerator',
                  'cctv',
                  'fan',
                  'air-cooler',
                  'tv-installation',
                  'microwave',
                  'dishwasher',
                  'water-purifier',
                ],
              },
              recommendedSubService: { type: Type.STRING },
              estimatedCostRangeINR: { type: Type.STRING },
              shouldAvoidOperating: { type: Type.BOOLEAN },
            },
            required: [
              'summary',
              'severity',
              'likelyCauses',
              'safetyAdvice',
              'quickChecks',
              'recommendedServiceId',
              'recommendedSubService',
              'estimatedCostRangeINR',
              'shouldAvoidOperating',
            ],
          },
        },
      });

      const text = response.text;
      if (!text) {
        res.status(502).json({ error: 'Gemini returned an empty diagnosis response. Please try again.' });
        return;
      }

      const parsed = JSON.parse(text);
      res.json({
        configured: true,
        diagnosis: parsed,
        disclaimer:
          'Preliminary AI-assisted triage based on customer inputs and any uploaded photo. Visual/AI checks cannot guarantee exact internal component failure; a certified MEDICARE PLUS technician confirms the final root cause and quote upon physical inspection.',
      });
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? `Smart Diagnosis error: ${err.message}`
            : 'Unable to complete Smart Diagnosis right now.',
      });
    }
  });

  app.get('/api/doctor-finder/status', (_req, res) => {
    res.json({
      configured: Boolean(getGeminiApiKey()),
      hybridDeterministicReady: true,
      supportedSpecialitiesCount: ALL_MEDICAL_SPECIALITIES.length,
    });
  });

  const buildDeterministicDoctorMatch = (params: {
    rawQuery: string;
    districtFilter: string;
    locationFilter: string;
    modeFilter: ConsultationMode | 'all';
    forcedSpeciality?: MedicalSpeciality | null;
    reasonById?: Map<string, string>;
    assistantMessageOverride?: string;
    configured?: boolean;
  }): DoctorFinderResponse => {
    const {
      rawQuery,
      districtFilter,
      locationFilter,
      modeFilter,
      forcedSpeciality,
      reasonById = new Map<string, string>(),
      assistantMessageOverride,
      configured = true,
    } = params;

    const safetyNotice =
      'Guidance only: Matches verified Kerala doctors across all 20 medical specialities. Never diagnoses or prescribes medicine.';

    const verifiedDoctors = VERIFIED_KERALA_DOCTORS.filter(
      (doc) => doc.credentialsVerified === true
    );

    const routing = analyzeDoctorConcern(rawQuery);
    if (routing.intentMode === 'emergency' && !forcedSpeciality) {
      return {
        configured,
        intentMode: 'emergency',
        detectedSpeciality: null,
        assistantMessage:
          'Your message describes symptoms that may require immediate medical care.',
        emergencyAdvice:
          routing.emergencyAdvice ||
          'Please call Kerala Emergency Ambulance 108 or 112 immediately, or visit the nearest hospital Emergency Department.',
        safetyNotice,
        recommendations: [],
      };
    }

    // Check direct doctor/hospital name search first if routing didn't catch a clear speciality
    const qLower = rawQuery.trim().toLowerCase();
    const directNamedDoctors =
      qLower.length >= 3
        ? verifiedDoctors.filter((doc) => {
            const hosp = getHospitalById(doc.hospitalId);
            return (
              doc.fullName.toLowerCase().includes(qLower) ||
              doc.speciality.toLowerCase().includes(qLower) ||
              doc.subSpeciality.toLowerCase().includes(qLower) ||
              (hosp?.name.toLowerCase().includes(qLower) ?? false)
            );
          })
        : [];

    const effectiveSpeciality: MedicalSpeciality | null =
      forcedSpeciality ||
      routing.detectedSpeciality ||
      (directNamedDoctors.length > 0 ? directNamedDoctors[0].speciality : null);

    if (routing.intentMode === 'clarify' && !forcedSpeciality && directNamedDoctors.length === 0) {
      return {
        configured,
        intentMode: 'clarify',
        detectedSpeciality: routing.detectedSpeciality,
        assistantMessage:
          routing.clarificationQuestion ||
          'Please pick or describe your symptom so we can match the right specialist.',
        clarificationQuestion: routing.clarificationQuestion,
        clarificationOptions: routing.clarificationOptions || [],
        safetyNotice,
        recommendations: [],
      };
    }

    let candidateDoctors = verifiedDoctors.filter((doc) => {
      if (effectiveSpeciality && doc.speciality === effectiveSpeciality) return true;
      if (reasonById.has(doc.id)) {
        // Prevent stray non-matching speciality leakage when a clear speciality was identified
        return !effectiveSpeciality || doc.speciality === effectiveSpeciality;
      }
      if (!effectiveSpeciality && directNamedDoctors.some((d) => d.id === doc.id)) return true;
      return false;
    });

    if (candidateDoctors.length === 0 && directNamedDoctors.length > 0) {
      candidateDoctors = directNamedDoctors;
    }

    const matchesDistrict = (docDistrict: string) =>
      !districtFilter ||
      districtFilter === 'All Kerala' ||
      docDistrict.toLowerCase() === districtFilter.toLowerCase();

    const matchesLocation = (docLocation: string, hospCity: string, hospName: string) => {
      if (!locationFilter) return true;
      const needle = locationFilter.toLowerCase();
      return (
        docLocation.toLowerCase().includes(needle) ||
        hospCity.toLowerCase().includes(needle) ||
        hospName.toLowerCase().includes(needle)
      );
    };

    const matchesMode = (modes: ConsultationMode[]) =>
      modeFilter === 'all' || modes.includes(modeFilter);

    let filtered = candidateDoctors.filter((doc) => {
      const hospital = getHospitalById(doc.hospitalId);
      if (!hospital) return false;
      return (
        matchesDistrict(doc.district) &&
        matchesLocation(doc.location, hospital.city, hospital.name) &&
        matchesMode(doc.consultationModes)
      );
    });

    let noLocalMatch = false;
    if (
      filtered.length === 0 &&
      candidateDoctors.length > 0 &&
      (districtFilter || locationFilter || modeFilter !== 'all')
    ) {
      const modeOnly = candidateDoctors.filter((doc) => matchesMode(doc.consultationModes));
      noLocalMatch = true;
      filtered = modeOnly.length > 0 ? modeOnly : candidateDoctors;
    }

    filtered.sort((a, b) => {
      const aSelected = reasonById.has(a.id) ? 0 : 1;
      const bSelected = reasonById.has(b.id) ? 0 : 1;
      if (aSelected !== bSelected) return aSelected - bSelected;
      const aPlus = a.participatesInPlus ? 0 : 1;
      const bPlus = b.participatesInPlus ? 0 : 1;
      return aPlus - bPlus;
    });

    const recommendations: DoctorFinderRecommendation[] = filtered
      .slice(0, 10)
      .map((doc) => {
        const hospital = getHospitalById(doc.hospitalId) || KERALA_HOSPITALS[0];
        const slots = buildDoctorSlots(doc);
        const filteredSlots =
          modeFilter === 'all'
            ? slots
            : slots.filter((s) => s.consultationMode === modeFilter);
        return {
          doctor: doc,
          hospital,
          availableSlots: filteredSlots.length > 0 ? filteredSlots : slots,
          matchReason:
            reasonById.get(doc.id) ||
            `Verified ${doc.speciality} specialist at ${hospital.name}${
              routing.matchedTerms.length > 0
                ? ` · Matched "${routing.matchedTerms.slice(0, 2).join(', ')}"`
                : ''
            }`,
        };
      });

    const specLabel = effectiveSpeciality || 'General Medicine';
    return {
      configured,
      intentMode: 'recommend',
      detectedSpeciality: specLabel,
      assistantMessage:
        assistantMessageOverride ||
        `Matched verified ${specLabel} specialists in Kerala (${recommendations.length} available).`,
      safetyNotice,
      noLocalMatch,
      recommendations,
    };
  };

  app.post('/api/doctor-finder/match', (req: Request, res: Response) => {
    const body = req.body as {
      query?: unknown;
      district?: unknown;
      location?: unknown;
      consultationMode?: unknown;
      speciality?: unknown;
    };
    const rawQuery = typeof body.query === 'string' ? body.query.trim().slice(0, 400) : '';
    const districtFilter =
      typeof body.district === 'string' ? body.district.trim().slice(0, 60) : '';
    const locationFilter =
      typeof body.location === 'string' ? body.location.trim().slice(0, 80) : '';
    const modeFilter: ConsultationMode | 'all' =
      body.consultationMode === 'In-Person Hospital Visit' ||
      body.consultationMode === 'Online Video Consultation'
        ? body.consultationMode
        : 'all';
    const forcedSpec = ALL_MEDICAL_SPECIALITIES.includes(body.speciality as MedicalSpeciality)
      ? (body.speciality as MedicalSpeciality)
      : null;

    const payload = buildDeterministicDoctorMatch({
      rawQuery: rawQuery || forcedSpec || '',
      districtFilter,
      locationFilter,
      modeFilter,
      forcedSpeciality: forcedSpec,
      configured: true,
    });
    res.json(payload);
  });

  app.post('/api/doctor-finder', async (req: Request, res: Response) => {
    const body = req.body as {
      query?: unknown;
      district?: unknown;
      location?: unknown;
      consultationMode?: unknown;
      history?: unknown;
    };

    const rawQuery = typeof body.query === 'string' ? body.query.trim().slice(0, 400) : '';
    const districtFilter =
      typeof body.district === 'string' ? body.district.trim().slice(0, 60) : '';
    const locationFilter =
      typeof body.location === 'string' ? body.location.trim().slice(0, 80) : '';
    const modeFilter: ConsultationMode | 'all' =
      body.consultationMode === 'In-Person Hospital Visit' ||
      body.consultationMode === 'Online Video Consultation'
        ? body.consultationMode
        : 'all';
    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item): item is { role: 'user' | 'assistant'; text: string } =>
              Boolean(item) &&
              typeof item === 'object' &&
              ((item as { role?: unknown }).role === 'user' ||
                (item as { role?: unknown }).role === 'assistant') &&
              typeof (item as { text?: unknown }).text === 'string'
          )
          .slice(-4)
          .map((item) => ({
            role: item.role,
            text: item.text.trim().slice(0, 240),
          }))
      : [];

    if (!rawQuery || rawQuery.length < 2) {
      res.status(400).json({
        error: 'Please enter what kind of doctor you need or briefly describe your health concern.',
      });
      return;
    }

    const localRouting = analyzeDoctorConcern(rawQuery);
    if (localRouting.intentMode === 'emergency') {
      res.json(
        buildDeterministicDoctorMatch({
          rawQuery,
          districtFilter,
          locationFilter,
          modeFilter,
          configured: true,
        })
      );
      return;
    }

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      // Deterministic English + Malayalam + Manglish AI-safe specialist router
      res.json(
        buildDeterministicDoctorMatch({
          rawQuery,
          districtFilter,
          locationFilter,
          modeFilter,
          configured: true,
        })
      );
      return;
    }

    const verifiedDoctors = VERIFIED_KERALA_DOCTORS.filter(
      (doc) => doc.credentialsVerified === true
    );
    const catalogContext = verifiedDoctors.map((doc) => {
      const hospital = getHospitalById(doc.hospitalId);
      return {
        doctorId: doc.id,
        fullName: doc.fullName,
        speciality: doc.speciality,
        subSpeciality: doc.subSpeciality,
        qualifications: doc.qualifications,
        registrationNumber: doc.registrationNumber,
        district: doc.district,
        location: doc.location,
        hospitalName: hospital?.name || '',
        consultationModes: doc.consultationModes,
        about: doc.about,
      };
    });

    const systemInstruction = [
      'You are the MEDICARE PLUS Medical Care Navigation Assistant for verified doctors and real hospitals across all 14 districts of Kerala, India.',
      'Your ONLY job is to understand which medical speciality a customer needs (in English, Malayalam Unicode, or Manglish) and match them ONLY to credential-verified doctors from the provided VERIFIED_KERALA_DOCTORS catalog.',
      '',
      'ALL 20 SUPPORTED MEDICAL SPECIALITIES:',
      '- General Medicine (fever, cold, primary care, adult general physician)',
      '- Cardiology (heart specialist, palpitations, ECG/echo, blood pressure)',
      '- Dermatology (ONLY skin rashes, acne, eczema, hair fall, nails — NEVER pick Dermatology unless skin/hair/nails are actually asked)',
      '- Dentistry (toothache, cavity, bleeding gums, root canal, jaw pain)',
      '- Ophthalmology (eye specialist, vision, cataract, redness)',
      '- Gastroenterology (stomach pain, acidity, reflux, liver, digestion)',
      '- Orthopedics (bones, joints, knee/back pain, fractures, sprains)',
      '- Pediatrics (children, infants, child fever, vaccines)',
      '- ENT (ear pain, nose, sinusitis, throat, tonsils)',
      '- Neurology (brain, nerves, migraine, dizziness, seizures)',
      '- Nephrology (kidney disease, creatinine, renal care, dialysis)',
      '- Urology (urinary tract infection, kidney stones, prostate, bladder)',
      '- Gynecology (women wellness, pregnancy, periods, PCOS)',
      '- Endocrinology (diabetes, blood sugar, thyroid, hormones)',
      '- Pulmonology (lungs, asthma, wheezing, chronic cough, COPD)',
      '- Psychiatry (anxiety, depression, stress, sleep/insomnia, mental health)',
      '- Oncology (cancer screening, tumor/biopsy evaluation)',
      '- Rheumatology (rheumatoid arthritis, lupus, autoimmune joint swelling, gout)',
      '- Hematology (anemia, low hemoglobin/platelets, clotting/blood disorders)',
      '- Infectious Disease (dengue, typhoid, leptospirosis, persistent viral/bacterial infection)',
      '',
      'STRICT MEDICAL SAFETY & ACCURACY RULES:',
      '1. NEVER diagnose any disease or prescribe medicines/dosages.',
      '2. NEVER invent doctor names, qualifications, registration numbers, hospitals, or slots.',
      '3. NEVER default non-skin queries to Dermatology. For general illness use General Medicine; if unclear use intentMode="clarify".',
      '4. EMERGENCY TRIAGE: For chest pain, breathing distress, stroke signs, unconsciousness, heavy bleeding, poisoning, or self-harm risk, set intentMode="emergency", matchedDoctors=[], advise 108/112.',
    ].join('\n');

    const promptText = [
      `Customer request: "${rawQuery}"`,
      `Selected Kerala district filter: ${districtFilter || 'All Kerala Districts (14 Districts)'}`,
      `Selected location/city filter: ${locationFilter || 'Any location'}`,
      `Consultation mode filter: ${modeFilter === 'all' ? 'In-Person Hospital Visit or Online Video Consultation' : modeFilter}`,
      history.length > 0
        ? `Recent short session context:\n${history
            .map((h) => `${h.role === 'user' ? 'Customer' : 'Assistant'}: ${h.text}`)
            .join('\n')}`
        : '',
      `VERIFIED_KERALA_DOCTORS catalog (JSON):\n${JSON.stringify(catalogContext)}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              intentMode: {
                type: Type.STRING,
                enum: ['recommend', 'clarify', 'emergency', 'out_of_scope'],
              },
              detectedSpeciality: {
                type: Type.STRING,
                enum: [...ALL_MEDICAL_SPECIALITIES, 'None'],
              },
              assistantMessage: { type: Type.STRING },
              clarificationQuestion: { type: Type.STRING },
              clarificationOptions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              emergencyAdvice: { type: Type.STRING },
              matchedDoctors: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    doctorId: { type: Type.STRING },
                    matchReason: { type: Type.STRING },
                  },
                  required: ['doctorId', 'matchReason'],
                },
              },
            },
            required: [
              'intentMode',
              'detectedSpeciality',
              'assistantMessage',
              'clarificationQuestion',
              'clarificationOptions',
              'emergencyAdvice',
              'matchedDoctors',
            ],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.json(
          buildDeterministicDoctorMatch({
            rawQuery,
            districtFilter,
            locationFilter,
            modeFilter,
            configured: true,
          })
        );
        return;
      }

      const parsed = JSON.parse(rawText) as {
        intentMode: 'recommend' | 'clarify' | 'emergency' | 'out_of_scope';
        detectedSpeciality: string;
        assistantMessage: string;
        clarificationQuestion: string;
        clarificationOptions: string[];
        emergencyAdvice: string;
        matchedDoctors: Array<{ doctorId: string; matchReason: string }>;
      };

      const aiSpeciality: MedicalSpeciality | null = ALL_MEDICAL_SPECIALITIES.includes(
        parsed.detectedSpeciality as MedicalSpeciality
      )
        ? (parsed.detectedSpeciality as MedicalSpeciality)
        : null;

      // Guard against AI misrouting non-skin concerns to Dermatology
      const finalSpeciality: MedicalSpeciality | null =
        aiSpeciality === 'Dermatology' &&
        localRouting.intentMode === 'recommend' &&
        localRouting.detectedSpeciality &&
        localRouting.detectedSpeciality !== 'Dermatology'
          ? localRouting.detectedSpeciality
          : aiSpeciality || localRouting.detectedSpeciality;

      const safetyNotice =
        'Guidance only: This assistant helps you find credential-verified specialists at Kerala hospitals. It does not diagnose medical conditions or prescribe medication.';

      if (parsed.intentMode === 'emergency') {
        res.json({
          configured: true,
          intentMode: 'emergency',
          detectedSpeciality: null,
          assistantMessage:
            parsed.assistantMessage ||
            'Your message describes symptoms that may require urgent medical attention.',
          emergencyAdvice:
            parsed.emergencyAdvice ||
            'Please call Kerala Emergency Ambulance 108 or 112 immediately, or go directly to the nearest hospital Emergency Department.',
          safetyNotice,
          recommendations: [],
        });
        return;
      }

      if (
        (parsed.intentMode === 'clarify' || parsed.intentMode === 'out_of_scope') &&
        localRouting.intentMode !== 'recommend'
      ) {
        res.json({
          configured: true,
          intentMode: parsed.intentMode,
          detectedSpeciality: finalSpeciality,
          assistantMessage: parsed.assistantMessage,
          clarificationQuestion: parsed.clarificationQuestion || undefined,
          clarificationOptions: Array.isArray(parsed.clarificationOptions)
            ? parsed.clarificationOptions.slice(0, 4)
            : [],
          safetyNotice,
          recommendations: [],
        });
        return;
      }

      const reasonById = new Map<string, string>();
      for (const item of parsed.matchedDoctors || []) {
        if (item?.doctorId) {
          reasonById.set(item.doctorId, (item.matchReason || '').slice(0, 180));
        }
      }

      res.json(
        buildDeterministicDoctorMatch({
          rawQuery,
          districtFilter,
          locationFilter,
          modeFilter,
          forcedSpeciality: finalSpeciality,
          reasonById,
          assistantMessageOverride: parsed.assistantMessage,
          configured: true,
        })
      );
    } catch {
      // Seamless fallback to deterministic English + Malayalam specialist matcher
      res.json(
        buildDeterministicDoctorMatch({
          rawQuery,
          districtFilter,
          locationFilter,
          modeFilter,
          configured: true,
        })
      );
    }
  });

  interface VoiceAssistantMedicineSnapshot {
    id: string;
    name: string;
    genericComposition: string;
    category: string;
    sellingPrice: number;
    mrp: number;
    inStock: boolean;
    stockQty: number;
    prescriptionRequired: boolean;
    pharmacyName: string;
  }

  interface VoiceAssistantOrderSnapshot {
    id: string;
    status: string;
    totalPayableINR: number;
    itemCount: number;
    etaLabel?: string;
  }

  function detectMalayalamInput(text: string, preferredLang: string): 'en' | 'ml' {
    if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
    return preferredLang === 'ml' ? 'ml' : 'en';
  }

  function extractDistrictMatch(text: string): string {
    const lower = text.toLowerCase();
    const aliases: Record<string, string> = {
      kochi: 'Ernakulam',
      cochin: 'Ernakulam',
      ernakulam: 'Ernakulam',
      trivandrum: 'Thiruvananthapuram',
      thiruvananthapuram: 'Thiruvananthapuram',
      calicut: 'Kozhikode',
      kozhikode: 'Kozhikode',
      thrissur: 'Thrissur',
      trichur: 'Thrissur',
      kottayam: 'Kottayam',
      kollam: 'Kollam',
      alappuzha: 'Alappuzha',
      alleppey: 'Alappuzha',
      kannur: 'Kannur',
      palakkad: 'Palakkad',
      malappuram: 'Malappuram',
      idukki: 'Idukki',
      wayanad: 'Wayanad',
      kasaragod: 'Kasaragod',
      pathanamthitta: 'Pathanamthitta',
      'കൊച്ചി': 'Ernakulam',
      'എറണാകുളം': 'Ernakulam',
      'തിരുവനന്തപുരം': 'Thiruvananthapuram',
      'കോഴിക്കോട്': 'Kozhikode',
      'തൃശ്ശൂർ': 'Thrissur',
      'കോട്ടയം': 'Kottayam',
    };
    for (const [k, dist] of Object.entries(aliases)) {
      if (lower.includes(k)) return dist;
    }
    return '';
  }

  function buildDeterministicVoiceAssistantReply(params: {
    transcript: string;
    preferredLang: string;
    medicines: VoiceAssistantMedicineSnapshot[];
    recentOrders: VoiceAssistantOrderSnapshot[];
    hospitalsCount: number;
  }) {
    const { transcript, preferredLang, medicines, recentOrders, hospitalsCount } = params;
    const lower = transcript.toLowerCase();
    const lang = detectMalayalamInput(transcript, preferredLang);
    const district = extractDistrictMatch(transcript);
    const mlEmergencyKw = /(നെഞ്ചുവേദന|ശ്വാസംമുട്ടൽ|ശ്വാസം മുട്ടൽ|ബോധക്ഷയം|അപകടം|രക്തസ്രാവം)/i.test(
      transcript
    );
    const routing = analyzeDoctorConcern(transcript);

    if (routing.intentMode === 'emergency' || mlEmergencyKw) {
      const msgEn =
        'This sounds like an urgent medical emergency. Please call India Emergency 112 or Kerala 108 Ambulance immediately, or go to the nearest casualty hospital.';
      const msgMl =
        'ഇത് അടിയന്തര വൈദ്യസഹായം ആവശ്യമുള്ള സാഹചര്യമാണ്. ദയവായി ഉടൻ 112 അല്ലെങ്കിൽ 108 ആംബുലൻസ് നമ്പറിൽ വിളിക്കുക.';
      return {
        assistantMessage: lang === 'ml' ? msgMl : msgEn,
        spokenMessage: lang === 'ml' ? msgMl : msgEn,
        language: lang,
        isEmergency: true,
        intent: 'open_emergency',
        navigationTarget: 'emergency',
        searchQuery: '',
        categoryFilter: 'All',
        doctorSpeciality: '',
        districtFilter: district,
        matchedMedicineIds: [] as string[],
        requiresConfirmation: false,
      };
    }

    if (/(ambulance|casualty|emergency|112|108|ആംബുലൻസ്|അത്യാഹിത|എമർജൻസി)/i.test(lower)) {
      const count = VERIFIED_AMBULANCE_SERVICES.length;
      const msgEn = `Opening Emergency & Ambulance Help with ${count} verified emergency contacts and nearby casualty hospitals. Dial 112 immediately for urgent emergencies.`;
      const msgMl = `പരിശോധിച്ച ${count} ആംബുലൻസ് സേവനങ്ങളും അത്യാഹിത ആശുപത്രി വിവരങ്ങളും തുറക്കുന്നു. അടിയന്തര സാഹചര്യങ്ങളിൽ ഉടൻ 112 വിളിക്കുക.`;
      return {
        assistantMessage: lang === 'ml' ? msgMl : msgEn,
        spokenMessage: lang === 'ml' ? msgMl : msgEn,
        language: lang,
        isEmergency: true,
        intent: 'open_emergency',
        navigationTarget: 'emergency',
        searchQuery: '',
        categoryFilter: 'All',
        doctorSpeciality: '',
        districtFilter: district,
        matchedMedicineIds: [] as string[],
        requiresConfirmation: false,
      };
    }

    if (
      /(track|my order|order status|delivery status|ഓർഡർ|ട്രാക്ക്|ഡെലിവറി)/i.test(lower) &&
      !/(order paracetamol|order medicine|buy |add |മരുന്ന് ഓർഡർ)/i.test(lower)
    ) {
      const latest = recentOrders[0];
      const msgEn = latest
        ? `Opening your Orders tracker. Your latest order ${latest.id} (${latest.itemCount} item(s), ₹${latest.totalPayableINR}) is currently "${latest.status.replace(/_/g, ' ')}".`
        : 'Opening your Orders tracker. Sign in to view live 5-stage medicine delivery progress and pharmacist prescription approvals.';
      const msgMl = latest
        ? `നിങ്ങളുടെ ഓർഡർ ട്രാക്കർ തുറക്കുന്നു. ഏറ്റവും പുതിയ ഓർഡർ ${latest.id} (₹${latest.totalPayableINR}) നിലവിൽ "${latest.status.replace(/_/g, ' ')}" ഘട്ടത്തിലാണ്.`
        : 'നിങ്ങളുടെ ഓർഡർ ട്രാക്കർ തുറക്കുന്നു. ഓർഡറുകളുടെ തത്സമയ നില കാണാൻ ദയവായി സൈൻ ഇൻ ചെയ്യുക.';
      return {
        assistantMessage: lang === 'ml' ? msgMl : msgEn,
        spokenMessage: lang === 'ml' ? msgMl : msgEn,
        language: lang,
        isEmergency: false,
        intent: 'open_orders',
        navigationTarget: 'orders',
        searchQuery: '',
        categoryFilter: 'All',
        doctorSpeciality: '',
        districtFilter: '',
        matchedMedicineIds: [] as string[],
        requiresConfirmation: false,
      };
    }

    if (
      /(blood test|laboratory|diagnostic|lab |labs|x-ray|xray|mri|ct scan|ultrasound|scan centre|രക്തപരിശോധന|ലാബ്|സ്കാൻ)/i.test(
        lower
      )
    ) {
      const labQuery = lower.includes('blood') || lower.includes('രക്ത') ? 'Blood Tests' : '';
      const count = VERIFIED_DIAGNOSTIC_CENTRES.length;
      const msgEn = `Opening Laboratory & Scan Centres with ${count} verified NABL/NABH diagnostic centres across Kerala for blood tests, X-Ray, CT, and MRI.`;
      const msgMl = `രക്തപരിശോധന, X-Ray, CT, MRI എന്നിവയ്ക്കായി കേരളത്തിലെ ${count} അംഗീകൃത ലബോറട്ടറികളും സ്കാൻ സെന്ററുകളും തുറക്കുന്നു.`;
      return {
        assistantMessage: lang === 'ml' ? msgMl : msgEn,
        spokenMessage: lang === 'ml' ? msgMl : msgEn,
        language: lang,
        isEmergency: false,
        intent: 'open_labs',
        navigationTarget: 'labs',
        searchQuery: labQuery,
        categoryFilter: 'All',
        doctorSpeciality: '',
        districtFilter: district,
        matchedMedicineIds: [] as string[],
        requiresConfirmation: false,
      };
    }

    if (/(health package|checkup|check-up|preventive|ഹെൽത്ത് പാക്കേജ്|ചെക്കപ്പ്)/i.test(lower)) {
      const msgEn =
        'Opening preventive Health Packages with transparent regular and MEDICARE PLUS member rates.';
      const msgMl = 'പ്രിവന്റീവ് ഹെൽത്ത് ചെക്കപ്പ് പാക്കേജുകൾ തുറക്കുന്നു.';
      return {
        assistantMessage: lang === 'ml' ? msgMl : msgEn,
        spokenMessage: lang === 'ml' ? msgMl : msgEn,
        language: lang,
        isEmergency: false,
        intent: 'open_packages',
        navigationTarget: 'packages',
        searchQuery: '',
        categoryFilter: 'All',
        doctorSpeciality: '',
        districtFilter: '',
        matchedMedicineIds: [] as string[],
        requiresConfirmation: false,
      };
    }

    const stopWords = new Set([
      'order',
      'buy',
      'get',
      'find',
      'search',
      'show',
      'need',
      'want',
      'open',
      'medicine',
      'medicines',
      'pharmacy',
      'please',
      'can',
      'you',
      'for',
      'me',
      'a',
      'an',
      'the',
      'to',
      'tablets',
      'tablet',
      'വേണം',
      'മരുന്ന്',
      'ഓർഡർ',
      'ഫാർമസി',
    ]);
    const tokens = lower
      .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !stopWords.has(t));

    const mlTermMap: Record<string, string> = {
      'പാരസെറ്റമോൾ': 'paracetamol',
      'പനി': 'paracetamol',
      'ചുമ': 'cough',
      'വയറിളക്കം': 'ors',
      'അസിഡിറ്റി': 'omeprazole',
      'തെർമോമീറ്റർ': 'thermometer',
      'ഓക്സിമീറ്റർ': 'oximeter',
    };
    const expandedTokens = [...tokens];
    for (const [k, v] of Object.entries(mlTermMap)) {
      if (transcript.includes(k)) expandedTokens.push(v);
    }

    const matchedMeds = medicines.filter((m) =>
      expandedTokens.some(
        (tok) =>
          m.name.toLowerCase().includes(tok) ||
          m.genericComposition.toLowerCase().includes(tok) ||
          m.category.toLowerCase().includes(tok)
      )
    );

    const isOrderIntent = /(order|buy|add to cart|വേണം|ഓർഡർ|വാങ്ങ)/i.test(lower);
    const isPharmacyIntent =
      matchedMeds.length > 0 ||
      /(medicine|pharmacy|paracetamol|panadol|tablet|syrup|prescription|മരുന്ന്|ഫാർമസി)/i.test(lower);

    if (isPharmacyIntent) {
      const topMeds = matchedMeds.slice(0, 3);
      const searchQ =
        expandedTokens.find((tok) =>
          medicines.some(
            (m) =>
              m.name.toLowerCase().includes(tok) ||
              m.genericComposition.toLowerCase().includes(tok)
          )
        ) || '';

      if (topMeds.length > 0) {
        const namesList = topMeds
          .map((m) => `${m.name} (₹${m.sellingPrice}, ${m.inStock ? 'In stock' : 'Out of stock'})`)
          .join('; ');
        const msgEn = isOrderIntent
          ? `I found ${topMeds.length} verified medicine option(s): ${namesList}. Please confirm below before I add an item to your cart — I never place orders without your confirmation.`
          : `Opening MEDICARE PLUS Pharmacy filtered for "${searchQ || topMeds[0].name}". Verified options include: ${namesList}.`;
        const msgMl = isOrderIntent
          ? `പരിശോധിച്ച ${topMeds.length} മരുന്നുകൾ കണ്ടെത്തി: ${namesList}. നിങ്ങളുടെ അനുമതിയില്ലാതെ ഓർഡർ ചെയ്യില്ല — കാർട്ടിലേക്ക് ചേർക്കാൻ താഴെ Confirm ചെയ്യുക.`
          : `"${searchQ || topMeds[0].name}" എന്നതിനുള്ള പരിശോധിച്ച മരുന്നുകൾ ഫാർമസിയിൽ തുറക്കുന്നു: ${namesList}.`;

        return {
          assistantMessage: lang === 'ml' ? msgMl : msgEn,
          spokenMessage: lang === 'ml' ? msgMl : msgEn,
          language: lang,
          isEmergency: false,
          intent: 'open_pharmacy',
          navigationTarget: 'pharmacy',
          searchQuery: searchQ || topMeds[0].name,
          categoryFilter: 'All',
          doctorSpeciality: '',
          districtFilter: '',
          matchedMedicineIds: topMeds.map((m) => m.id),
          requiresConfirmation: isOrderIntent,
        };
      }

      const msgEn = searchQ
        ? `I could not find "${searchQ}" in our current verified pharmacy stock. Opening MEDICARE PLUS Pharmacy so you can browse available medicines.`
        : 'Opening MEDICARE PLUS Pharmacy where you can search verified OTC & prescription medicines or upload your doctor prescription.';
      const msgMl =
        'പരിശോധിച്ച മരുന്നുകളുടെ പട്ടികയും പ്രിസ്ക്രിപ്ഷൻ അപ്‌ലോഡ് സൗകര്യവും ഉള്ള MEDICARE PLUS ഫാർമസി തുറക്കുന്നു.';
      return {
        assistantMessage: lang === 'ml' ? msgMl : msgEn,
        spokenMessage: lang === 'ml' ? msgMl : msgEn,
        language: lang,
        isEmergency: false,
        intent: 'open_pharmacy',
        navigationTarget: 'pharmacy',
        searchQuery: '',
        categoryFilter: 'All',
        doctorSpeciality: '',
        districtFilter: '',
        matchedMedicineIds: [] as string[],
        requiresConfirmation: false,
      };
    }

    if (/(hospital|hospitals|clinic|nearby hospital|ആശുപത്രി|ഹോസ്പിറ്റൽ)/i.test(lower)) {
      const distLabel = district || 'all 14 Kerala districts';
      const msgEn = `Opening the verified Hospital Directory across ${distLabel} (${hospitalsCount.toLocaleString('en-IN')} listed hospitals with phone numbers, casualty details, and locations).`;
      const msgMl = `${district || 'കേരളത്തിലെ 14 ജില്ലകളിലെയും'} പരിശോധിച്ച ആശുപത്രികളുടെ വിവരങ്ങൾ തുറക്കുന്നു.`;
      return {
        assistantMessage: lang === 'ml' ? msgMl : msgEn,
        spokenMessage: lang === 'ml' ? msgMl : msgEn,
        language: lang,
        isEmergency: false,
        intent: 'open_hospitals',
        navigationTarget: 'hospitals',
        searchQuery: '',
        categoryFilter: 'All',
        doctorSpeciality: '',
        districtFilter: district,
        matchedMedicineIds: [] as string[],
        requiresConfirmation: false,
      };
    }

    if (
      routing.detectedSpeciality ||
      /(doctor|specialist|physician|dermatolog|cardiolog|dentist|pediatric|orthoped|ent|gynecolog|ophthalmolog|ഡോക്ടർ|സ്പെഷ്യലിസ്റ്റ്|ചർമ്മ)/i.test(
        lower
      )
    ) {
      const spec = routing.detectedSpeciality || 'General Medicine';
      const docCount = VERIFIED_KERALA_DOCTORS.filter((d) => d.speciality === spec).length;
      const msgEn = `Opening Doctors directory filtered for ${spec} (${docCount} verified specialist(s) available for in-person or video consultation). Note: I help find doctors and never diagnose conditions.`;
      const msgMl = `${spec} വിഭാഗത്തിലെ പരിശോധിച്ച ${docCount} ഡോക്ടർമാരുടെ പട്ടിക തുറക്കുന്നു. ഇത് രോഗനിർണയത്തിന് പകരമല്ല.`;
      return {
        assistantMessage: lang === 'ml' ? msgMl : msgEn,
        spokenMessage: lang === 'ml' ? msgMl : msgEn,
        language: lang,
        isEmergency: false,
        intent: 'open_doctors',
        navigationTarget: 'doctors',
        searchQuery: '',
        categoryFilter: 'All',
        doctorSpeciality: spec,
        districtFilter: district,
        matchedMedicineIds: [] as string[],
        requiresConfirmation: false,
      };
    }

    const msgEn =
      'I can help you search or order verified medicines, find nearby hospitals across Kerala, find specialist doctors, locate blood test laboratories, view ambulance contacts, or track your medicine orders.';
    const msgMl =
      'മരുന്നുകൾ തിരയാനും ഓർഡർ ചെയ്യാനും, അടുത്തുള്ള ആശുപത്രികൾ, ഡോക്ടർമാർ, രക്തപരിശോധന ലാബുകൾ, ആംബുലൻസ് നമ്പറുകൾ, ഓർഡർ ട്രാക്കിംഗ് എന്നിവ കണ്ടെത്താനും ഞാൻ സഹായിക്കാം.';
    return {
      assistantMessage: lang === 'ml' ? msgMl : msgEn,
      spokenMessage: lang === 'ml' ? msgMl : msgEn,
      language: lang,
      isEmergency: false,
      intent: 'general_help',
      navigationTarget: 'none',
      searchQuery: '',
      categoryFilter: 'All',
      doctorSpeciality: '',
      districtFilter: '',
      matchedMedicineIds: [] as string[],
      requiresConfirmation: false,
    };
  }

  app.post('/api/voice-assistant', async (req: Request, res: Response) => {
    const body = req.body as {
      transcript?: unknown;
      language?: unknown;
      medicines?: unknown;
      hospitalsCount?: unknown;
      recentOrders?: unknown;
    };

    const transcript =
      typeof body.transcript === 'string' ? body.transcript.trim().slice(0, 500) : '';
    const preferredLang = body.language === 'ml' ? 'ml' : 'en';
    const hospitalsCount =
      typeof body.hospitalsCount === 'number' && Number.isFinite(body.hospitalsCount)
        ? body.hospitalsCount
        : KERALA_HOSPITALS.length;

    if (!transcript) {
      res.status(400).json({ error: 'Please speak or type a request.' });
      return;
    }

    const clientMedicines: VoiceAssistantMedicineSnapshot[] = Array.isArray(body.medicines)
      ? body.medicines
          .filter(
            (m): m is VoiceAssistantMedicineSnapshot =>
              Boolean(m) &&
              typeof m === 'object' &&
              typeof (m as { id?: unknown }).id === 'string' &&
              typeof (m as { name?: unknown }).name === 'string'
          )
          .slice(0, 60)
      : DEFAULT_MEDICINES.map((m) => ({
          id: m.id,
          name: m.name,
          genericComposition: m.genericComposition,
          category: m.category,
          sellingPrice: m.sellingPrice,
          mrp: m.mrp,
          inStock: m.inStock,
          stockQty: m.stockQty,
          prescriptionRequired: m.prescriptionRequired,
          pharmacyName: m.pharmacyName,
        }));

    const recentOrders: VoiceAssistantOrderSnapshot[] = Array.isArray(body.recentOrders)
      ? body.recentOrders
          .filter(
            (o): o is VoiceAssistantOrderSnapshot =>
              Boolean(o) &&
              typeof o === 'object' &&
              typeof (o as { id?: unknown }).id === 'string'
          )
          .slice(0, 10)
      : [];

    const fallback = buildDeterministicVoiceAssistantReply({
      transcript,
      preferredLang,
      medicines: clientMedicines,
      recentOrders,
      hospitalsCount,
    });

    if (fallback.isEmergency && analyzeDoctorConcern(transcript).intentMode === 'emergency') {
      res.json(fallback);
      return;
    }

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      res.json(fallback);
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const compactDoctors = VERIFIED_KERALA_DOCTORS.filter(
        (d) =>
          !fallback.doctorSpeciality ||
          d.speciality === fallback.doctorSpeciality ||
          (fallback.districtFilter && d.district === fallback.districtFilter)
      )
        .slice(0, 20)
        .map((d) => ({
          name: d.fullName,
          speciality: d.speciality,
          district: d.district,
        }));

      const groundedContext = {
        pharmaciesCount: VERIFIED_PHARMACIES.length,
        medicines: clientMedicines.map((m) => ({
          id: m.id,
          name: m.name,
          composition: m.genericComposition,
          category: m.category,
          priceINR: m.sellingPrice,
          mrpINR: m.mrp,
          inStock: m.inStock,
          rxRequired: m.prescriptionRequired,
        })),
        hospitalsCount,
        supportedDistricts: KERALA_DISTRICTS,
        supportedDoctorSpecialities: ALL_MEDICAL_SPECIALITIES,
        verifiedDoctorsSample: compactDoctors,
        verifiedLabs: VERIFIED_DIAGNOSTIC_CENTRES.slice(0, 12).map((l) => ({
          name: l.name,
          district: l.district,
          modalities: l.modalities,
        })),
        recentOrders,
      };

      const systemInstruction = [
        'You are the MEDICARE PLUS Healthcare & Pharmacy AI Voice Assistant for Kerala, India.',
        'You understand natural spoken & typed requests in BOTH English and Malayalam (including Manglish).',
        'Reply in the same language as the user (Malayalam if user spoke/wrote Malayalam or preferred language is ml; otherwise English).',
        'Keep responses concise (1-2 clear sentences suitable for voice read-aloud).',
        '',
        'STRICT SAFETY & FACTUAL GROUNDING RULES:',
        '1. ONLY reference verified medicines, prices, stock, doctors, labs, and orders provided in GROUNDED_APP_DATA. NEVER invent medicines, stock, prices, doctors, hospitals, or claim an ambulance has been dispatched.',
        '2. NEVER diagnose diseases or prescribe medicines/dosages.',
        '3. EMERGENCY TRIAGE: If user mentions chest pain, breathing distress, stroke, unconsciousness, severe bleeding, or immediate crisis, set isEmergency=true, intent="open_emergency", navigationTarget="emergency", and tell them to call 112 (or 108) immediately.',
        '4. CONFIRMATION RULE: When user asks to order or buy a medicine, match real medicine ID(s) into matchedMedicineIds and set requiresConfirmation=true, asking for explicit user confirmation before adding to cart.',
        '5. If a requested medicine is NOT in medicines list, honestly state it is not currently in the verified pharmacy catalogue.',
      ].join('\n');

      const promptText = [
        `User language preference: ${preferredLang}`,
        `User voice/text request: "${transcript}"`,
        `GROUNDED_APP_DATA (JSON):\n${JSON.stringify(groundedContext)}`,
      ].join('\n\n');

      const response = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: promptText,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                assistantMessage: { type: Type.STRING },
                spokenMessage: { type: Type.STRING },
                language: { type: Type.STRING, enum: ['en', 'ml'] },
                isEmergency: { type: Type.BOOLEAN },
                intent: {
                  type: Type.STRING,
                  enum: [
                    'open_pharmacy',
                    'open_hospitals',
                    'open_doctors',
                    'open_emergency',
                    'open_labs',
                    'open_packages',
                    'open_orders',
                    'general_help',
                  ],
                },
                navigationTarget: {
                  type: Type.STRING,
                  enum: [
                    'home',
                    'pharmacy',
                    'hospitals',
                    'doctors',
                    'emergency',
                    'labs',
                    'packages',
                    'orders',
                    'none',
                  ],
                },
                searchQuery: { type: Type.STRING },
                doctorSpeciality: { type: Type.STRING },
                districtFilter: { type: Type.STRING },
                matchedMedicineIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                requiresConfirmation: { type: Type.BOOLEAN },
              },
              required: [
                'assistantMessage',
                'spokenMessage',
                'language',
                'isEmergency',
                'intent',
                'navigationTarget',
                'searchQuery',
                'doctorSpeciality',
                'districtFilter',
                'matchedMedicineIds',
                'requiresConfirmation',
              ],
            },
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Voice assistant Gemini timeout')), 8000)
        ),
      ]);

      const raw = response.text;
      if (!raw) {
        res.json(fallback);
        return;
      }

      const parsed = JSON.parse(raw) as {
        assistantMessage: string;
        spokenMessage: string;
        language: 'en' | 'ml';
        isEmergency: boolean;
        intent: string;
        navigationTarget: string;
        searchQuery: string;
        doctorSpeciality: string;
        districtFilter: string;
        matchedMedicineIds: string[];
        requiresConfirmation: boolean;
      };

      const validMedIds = new Set(clientMedicines.map((m) => m.id));
      const safeMedIds = Array.isArray(parsed.matchedMedicineIds)
        ? parsed.matchedMedicineIds.filter((id) => validMedIds.has(id)).slice(0, 3)
        : fallback.matchedMedicineIds;

      const safeSpeciality = ALL_MEDICAL_SPECIALITIES.includes(
        parsed.doctorSpeciality as MedicalSpeciality
      )
        ? parsed.doctorSpeciality
        : fallback.doctorSpeciality;

      const safeDistrict = KERALA_DISTRICTS.includes(parsed.districtFilter)
        ? parsed.districtFilter
        : fallback.districtFilter;

      res.json({
        assistantMessage: parsed.assistantMessage || fallback.assistantMessage,
        spokenMessage: parsed.spokenMessage || parsed.assistantMessage || fallback.spokenMessage,
        language: parsed.language === 'ml' ? 'ml' : 'en',
        isEmergency: Boolean(parsed.isEmergency || fallback.isEmergency),
        intent: parsed.intent || fallback.intent,
        navigationTarget: parsed.navigationTarget || fallback.navigationTarget,
        searchQuery: (parsed.searchQuery || fallback.searchQuery || '').slice(0, 100),
        categoryFilter: 'All',
        doctorSpeciality: safeSpeciality,
        districtFilter: safeDistrict,
        matchedMedicineIds: safeMedIds,
        requiresConfirmation: Boolean(parsed.requiresConfirmation),
      });
    } catch {
      res.json(fallback);
    }
  });

  const issuedPaymentOrders = new Map<
    string,
    {
      uid: string;
      amountPaise: number;
      purpose: string;
      referenceId: string;
      verified: boolean;
      paymentId?: string;
    }
  >();
  const verifiedReferenceKeys = new Set<string>();

  app.get('/api/payments/config', (_req, res) => {
    res.json({
      gateway: 'internal_simulated',
      configured: getSimulatedPaymentMode(),
      mode: 'simulated',
      keyId: null,
    });
  });

  app.post('/api/payments/create-order', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      amountINR?: unknown;
      purpose?: unknown;
      referenceId?: unknown;
    };
    const amountINR = Number(body.amountINR);
    if (!Number.isFinite(amountINR) || amountINR < 1 || amountINR > 500000) {
      res.status(400).json({ error: 'Invalid payment amount (must be between ₹1 and ₹5,00,000).' });
      return;
    }

    const uid = req.firebaseUser?.uid || '';
    const purpose = String(body.purpose || 'booking').slice(0, 40);
    const referenceId = String(body.referenceId || '').trim().slice(0, 64);

    if (
      (purpose === 'medicine_order' || purpose === 'booking' || purpose === 'doctor_appointment') &&
      referenceId &&
      verifiedReferenceKeys.has(`${uid}:${purpose}:${referenceId}`)
    ) {
      res.status(409).json({
        duplicate: true,
        error: 'Payment has already been verified for this booking. Duplicate payment blocked.',
      });
      return;
    }

    const amountPaise = Math.round(amountINR * 100);
    const orderId = `SIM_ORD_${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`;

    issuedPaymentOrders.set(orderId, {
      uid,
      amountPaise,
      purpose,
      referenceId,
      verified: false,
    });

    res.json({
      configured: true,
      orderId,
      amount: amountPaise,
      currency: 'INR',
    });
  });

  app.post('/api/payments/verify', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      orderId?: unknown;
      paymentId?: unknown;
    };

    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const paymentId =
      typeof body.paymentId === 'string' && body.paymentId.trim()
        ? body.paymentId.trim()
        : `SIM_PAY_${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`;

    if (!orderId) {
      res.status(400).json({ verified: false, error: 'Order reference is required.' });
      return;
    }

    const orderRecord = issuedPaymentOrders.get(orderId);
    if (orderRecord && orderRecord.uid !== req.firebaseUser?.uid) {
      res.status(403).json({
        verified: false,
        error: 'Order ownership mismatch.',
      });
      return;
    }
    if (orderRecord?.verified) {
      res.status(409).json({
        verified: false,
        duplicate: true,
        error: 'This payment has already been completed. Duplicate payment prevented.',
      });
      return;
    }

    if (orderRecord) {
      orderRecord.verified = true;
      orderRecord.paymentId = paymentId;
      if (
        (orderRecord.purpose === 'medicine_order' ||
          orderRecord.purpose === 'booking' ||
          orderRecord.purpose === 'doctor_appointment') &&
        orderRecord.referenceId
      ) {
        verifiedReferenceKeys.add(
          `${orderRecord.uid}:${orderRecord.purpose}:${orderRecord.referenceId}`
        );
      }
    }

    res.json({
      verified: true,
      orderId,
      paymentId,
    });
  });

  app.post('/api/payments/refund', requireAuth, (req: AuthedRequest, res: Response) => {
    if (req.firebaseUser?.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      res.status(403).json({ error: 'Only verified MEDICARE PLUS administrators can issue refunds.' });
      return;
    }

    const body = req.body as { paymentId?: unknown; amountINR?: unknown };
    const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : '';
    const amountINR = Number(body.amountINR);
    if (!paymentId || !Number.isFinite(amountINR) || amountINR <= 0) {
      res.status(400).json({ error: 'Valid paymentId and positive refund amount required.' });
      return;
    }

    res.json({
      refunded: true,
      refundId: `SIM_RFD_${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`,
    });
  });

  app.post('/api/voice-transcribe', async (req: Request, res: Response) => {
    const body = req.body as {
      audioBase64?: unknown;
      mimeType?: unknown;
      language?: unknown;
    };
    const audioBase64 = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType =
      typeof body.mimeType === 'string' && body.mimeType.startsWith('audio/')
        ? body.mimeType.split(';')[0].trim()
        : 'audio/webm';
    const langHint = body.language === 'ml' ? 'Malayalam or English' : 'English or Malayalam';

    if (!audioBase64 || audioBase64.length > 4_000_000) {
      res.status(400).json({ error: 'Recorded audio clip is empty or exceeds 4 MB.' });
      return;
    }

    const apiKey = getGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error:
          'Voice audio transcription service requires GEMINI_API_KEY on the server when browser SpeechRecognition is unavailable. Please type your message below.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });
      const response = await Promise.race([
        ai.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    data: audioBase64,
                    mimeType,
                  },
                },
                {
                  text: `Transcribe the spoken ${langHint} audio accurately into plain text only, with no quotes or extra explanation. If no speech is audible, return an empty string.`,
                },
              ],
            },
          ],
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Audio transcription timeout')), 12000)
        ),
      ]);

      const transcript = (response.text || '').trim();
      res.json({ transcript });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? `Could not transcribe recorded audio: ${err.message}`
            : 'Unable to transcribe recorded audio right now.',
      });
    }
  });

  app.post('/api/prescriptions/verify', requireAuth, (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      rxVerification?: Record<string, unknown>;
    };
    const rx = body?.rxVerification;
    if (!rx || typeof rx !== 'object') {
      res.status(400).json({
        verified: false,
        error: 'Prescription verification payload is required.',
      });
      return;
    }

    const cleanField = (val: unknown, maxLen: number): string =>
      typeof val === 'string' ? val.trim().slice(0, maxLen) : '';

    const medicineName = cleanField(rx.medicineName, 150);
    const strength = cleanField(rx.strength, 120);
    const dosage = cleanField(rx.dosage, 120);
    const frequency = cleanField(rx.frequency, 120);
    const duration = cleanField(rx.duration, 120);

    const fields = [medicineName, strength, dosage, frequency, duration];
    if (fields.some((f) => f.length === 0)) {
      res.status(400).json({
        verified: false,
        error:
          'All five prescription fields (medicine name, strength, dosage, frequency, duration) must be entered manually.',
      });
      return;
    }

    if (fields.some((f) => f.includes('[CHECK:'))) {
      res.status(400).json({
        verified: false,
        error:
          'Unresolved [CHECK: ...] markers cannot be submitted. Verify each value against the original prescription image.',
      });
      return;
    }

    const allChecked =
      rx.checkedMedicineName === true &&
      rx.checkedStrength === true &&
      rx.checkedDosage === true &&
      rx.checkedFrequency === true &&
      rx.checkedDuration === true &&
      rx.reviewedAgainstOriginal === true;

    if (!allChecked) {
      res.status(400).json({
        verified: false,
        error:
          'Confirm all five comparison checkboxes against the original prescription photo before continuing.',
      });
      return;
    }

    const ocrDraftText =
      typeof rx.ocrDraftText === 'string' ? rx.ocrDraftText.slice(0, 4000) : '';
    const ocrFlaggedWordsCount = Math.max(
      0,
      Math.min(500, Math.round(Number(rx.ocrFlaggedWordsCount) || 0))
    );
    const pharmacistStatus =
      rx.pharmacistOrPrescriberCheckStatus === 'approved' ||
      rx.pharmacistOrPrescriberCheckStatus === 'rejected' ||
      rx.pharmacistOrPrescriberCheckStatus === 'not_required'
        ? rx.pharmacistOrPrescriberCheckStatus
        : 'pending_review';

    const sanitized = {
      medicineName,
      strength,
      dosage,
      frequency,
      duration,
      checkedMedicineName: true,
      checkedStrength: true,
      checkedDosage: true,
      checkedFrequency: true,
      checkedDuration: true,
      ocrDraftText,
      ocrFlaggedWordsCount,
      reviewedAgainstOriginal: true,
      pharmacistOrPrescriberCheckStatus: pharmacistStatus,
      verifiedAtIso:
        typeof rx.verifiedAtIso === 'string' && rx.verifiedAtIso.trim().length >= 8
          ? rx.verifiedAtIso.trim().slice(0, 40)
          : new Date().toISOString(),
    };

    res.json({
      verified: true,
      rxVerification: sanitized,
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MEDICARE PLUS server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
