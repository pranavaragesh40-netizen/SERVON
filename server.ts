import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  KERALA_HOSPITALS,
  VERIFIED_KERALA_DOCTORS,
  buildDoctorSlots,
  getHospitalById,
} from './src/data/keralaDoctors.ts';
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

function getRazorpayCredentials(): { keyId: string; keySecret: string } | null {
  const keyId = (process.env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  if (!keyId || !keySecret || keyId === 'MY_RAZORPAY_KEY_ID') {
    return null;
  }
  return { keyId, keySecret };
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
          'User-Agent': 'SERVEON-India-LocationFinder/1.0',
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
      `You are a senior Indian home-appliance diagnostic engineer for SERVEON.`,
      `Analyze this household issue accurately, conservatively, and safely for an Indian homeowner.`,
      `Appliance: ${appliance}`,
      `Selected symptoms: ${symptoms.length > 0 ? symptoms.join(', ') : 'None specified'}`,
      `Customer description: ${description || 'None provided'}`,
      `Additional details (brand/age/noise/error code): ${additionalDetails || 'None provided'}`,
      imageDataUrl ? `An appliance/fault photo is attached; examine visual clues carefully without overclaiming what is not clearly visible.` : '',
      `Allowed SERVEON serviceId values: washing-machine, air-conditioner, refrigerator, cctv, fan, air-cooler, tv-installation, microwave, dishwasher, water-purifier.`,
      `Provide practical, non-alarmist causes, clear safety advice (e.g., switch off MCB/unplug before inspection — do not instruct unsafe DIY high-voltage or refrigerant repairs), recommended SERVEON inspection/service name, urgency level, and a typical Indian residential parts/repair cost guidance range in INR (clearly marked as preliminary guidance pending physical inspection).`,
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
          'Preliminary AI-assisted triage based on customer inputs and any uploaded photo. Visual/AI checks cannot guarantee exact internal component failure; a certified SERVEON technician confirms the final root cause and quote upon physical inspection.',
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
      'You are the SERVEON Medical Care Navigation Assistant for verified doctors and real hospitals across all 14 districts of Kerala, India.',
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

  app.get('/api/payments/config', (_req, res) => {
    const creds = getRazorpayCredentials();
    const mode = creds
      ? creds.keyId.startsWith('rzp_test_')
        ? 'test'
        : 'live'
      : 'unconfigured';
    res.json({
      gateway: 'razorpay',
      configured: Boolean(creds),
      mode,
      keyId: creds?.keyId || null,
    });
  });

  app.post('/api/payments/create-order', requireAuth, async (req: AuthedRequest, res: Response) => {
    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({
        configured: false,
        error:
          'Online payment gateway is not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Environment Secrets to process real UPI and card payments.',
      });
      return;
    }

    const body = req.body as {
      amountINR?: unknown;
      receipt?: unknown;
      purpose?: unknown;
      referenceId?: unknown;
    };
    const amountINR = Number(body.amountINR);
    if (!Number.isFinite(amountINR) || amountINR < 1 || amountINR > 500000) {
      res.status(400).json({ error: 'Invalid payment amount (must be between ₹1 and ₹5,00,000).' });
      return;
    }

    const amountPaise = Math.round(amountINR * 100);
    const receipt = String(body.receipt || `SRV_${Date.now()}`).slice(0, 40);
    const basicAuth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');

    try {
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            uid: req.firebaseUser?.uid || '',
            purpose: String(body.purpose || 'booking').slice(0, 40),
            referenceId: String(body.referenceId || '').slice(0, 64),
          },
        }),
      });

      const rzpData = (await rzpRes.json()) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };

      if (!rzpRes.ok || !rzpData.id) {
        res.status(502).json({
          error: rzpData.error?.description || 'Failed to create payment order with gateway.',
        });
        return;
      }

      res.json({
        configured: true,
        keyId: creds.keyId,
        orderId: rzpData.id,
        amount: rzpData.amount,
        currency: rzpData.currency || 'INR',
      });
    } catch {
      res.status(502).json({ error: 'Unable to reach Razorpay payment gateway.' });
    }
  });

  app.post('/api/payments/verify', requireAuth, (req: AuthedRequest, res: Response) => {
    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({
        verified: false,
        error: 'Payment gateway secrets are not configured on the server.',
      });
      return;
    }

    const body = req.body as {
      razorpay_order_id?: unknown;
      razorpay_payment_id?: unknown;
      razorpay_signature?: unknown;
    };

    const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : '';
    const paymentId =
      typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : '';
    const signature =
      typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : '';

    if (!orderId || !paymentId || !signature) {
      res.status(400).json({ verified: false, error: 'Incomplete payment verification payload.' });
      return;
    }

    const expectedHex = crypto
      .createHmac('sha256', creds.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expectedHex, 'utf8');

    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({
        verified: false,
        error: 'Payment signature verification failed.',
      });
      return;
    }

    res.json({
      verified: true,
      orderId,
      paymentId,
    });
  });

  app.post('/api/payments/refund', requireAuth, async (req: AuthedRequest, res: Response) => {
    if (req.firebaseUser?.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      res.status(403).json({ error: 'Only verified SERVEON administrators can issue refunds.' });
      return;
    }

    const creds = getRazorpayCredentials();
    if (!creds) {
      res.status(503).json({
        error: 'Razorpay credentials are not configured on the server.',
      });
      return;
    }

    const body = req.body as { paymentId?: unknown; amountINR?: unknown };
    const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : '';
    const amountINR = Number(body.amountINR);
    if (!paymentId || !Number.isFinite(amountINR) || amountINR <= 0) {
      res.status(400).json({ error: 'Valid paymentId and positive refund amount required.' });
      return;
    }

    const basicAuth = Buffer.from(`${creds.keyId}:${creds.keySecret}`).toString('base64');
    try {
      const rzpRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/refund`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basicAuth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: Math.round(amountINR * 100),
          }),
        }
      );
      const data = (await rzpRes.json()) as { id?: string; error?: { description?: string } };
      if (!rzpRes.ok) {
        res.status(502).json({
          error: data.error?.description || 'Gateway refund request failed.',
        });
        return;
      }
      res.json({ refunded: true, refundId: data.id || '' });
    } catch {
      res.status(502).json({ error: 'Unable to reach Razorpay refund endpoint.' });
    }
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
    console.log(`SERVEON server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
