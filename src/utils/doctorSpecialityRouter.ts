import type { MedicalSpeciality } from '../types';

export const ALL_MEDICAL_SPECIALITIES: MedicalSpeciality[] = [
  'General Medicine',
  'Cardiology',
  'Dermatology',
  'Dentistry',
  'Ophthalmology',
  'Gastroenterology',
  'Orthopedics',
  'Pediatrics',
  'ENT',
  'Neurology',
  'Nephrology',
  'Urology',
  'Gynecology',
  'Endocrinology',
  'Pulmonology',
  'Psychiatry',
  'Oncology',
  'Rheumatology',
  'Hematology',
  'Infectious Disease',
];

export interface SpecialityRoutingResult {
  intentMode: 'recommend' | 'clarify' | 'emergency';
  detectedSpeciality: MedicalSpeciality | null;
  confidence: 'high' | 'medium' | 'low';
  matchedTerms: string[];
  clarificationQuestion?: string;
  clarificationOptions?: string[];
  emergencyAdvice?: string;
}

const EMERGENCY_TERMS: Array<{ term: string; label: string }> = [
  { term: 'heart attack', label: 'possible cardiac emergency' },
  { term: 'severe chest pain', label: 'severe chest pain' },
  { term: 'crushing chest pain', label: 'chest pain' },
  { term: 'chest tightness', label: 'chest tightness' },
  { term: 'cant breathe', label: 'breathing distress' },
  { term: "can't breathe", label: 'breathing distress' },
  { term: 'unable to breathe', label: 'breathing distress' },
  { term: 'severe shortness of breath', label: 'breathing distress' },
  { term: 'unconscious', label: 'loss of consciousness' },
  { term: 'fainted', label: 'fainting / collapse' },
  { term: 'stroke', label: 'possible stroke symptoms' },
  { term: 'face drooping', label: 'neurological emergency' },
  { term: 'slurred speech', label: 'neurological emergency' },
  { term: 'heavy bleeding', label: 'severe bleeding' },
  { term: 'uncontrolled bleeding', label: 'severe bleeding' },
  { term: 'poisoning', label: 'poisoning' },
  { term: 'overdose', label: 'overdose' },
  { term: 'suicidal', label: 'mental health crisis' },
  { term: 'self harm', label: 'mental health crisis' },
  { term: 'severe accident', label: 'trauma emergency' },
  { term: 'നെഞ്ചുവേദന', label: 'നെഞ്ചുവേദന (chest pain)' },
  { term: 'ബോധക്ഷയം', label: 'ബോധക്ഷയം (unconsciousness)' },
  { term: 'അമിത രക്തസ്രാവം', label: 'അമിത രക്തസ്രാവം (heavy bleeding)' },
  { term: 'കടുത്ത ശ്വാസതടസ്സം', label: 'കടുത്ത ശ്വാസതടസ്സം (severe breathing difficulty)' },
  { term: 'nenju vedana', label: 'severe chest pain' },
  { term: 'bodhakshayam', label: 'unconsciousness' },
  { term: 'shwasam muttal', label: 'severe breathing difficulty' },
];

interface SpecialityRule {
  speciality: MedicalSpeciality;
  strongTerms: string[];
  symptomTerms: string[];
}

const SPECIALITY_RULES: SpecialityRule[] = [
  {
    speciality: 'Dermatology',
    strongTerms: [
      'dermatologist',
      'dermatology',
      'skin doctor',
      'skin specialist',
      'skin clinic',
      'ത്വക്ക് രോഗ വിദഗ്ധൻ',
      'ത്വക്ക് ഡോക്ടർ',
      'ചർമ്മരോഗ',
    ],
    symptomTerms: [
      'skin',
      'rash',
      'rashes',
      'acne',
      'pimple',
      'pimples',
      'eczema',
      'psoriasis',
      'itching',
      'itchy',
      'urticaria',
      'hives',
      'fungal',
      'ringworm',
      'dandruff',
      'hair fall',
      'hair loss',
      'scalp',
      'nail infection',
      'pigmentation',
      'vitiligo',
      'mole',
      'ത്വക്ക്',
      'ചർമ്മം',
      'ചൊറിച്ചിൽ',
      'മുഖക്കുരു',
      'മുടി കൊഴിച്ചിൽ',
      'നഖം',
      'thokku',
      'chorichil',
      'mudi kozhichil',
    ],
  },
  {
    speciality: 'Cardiology',
    strongTerms: [
      'cardiologist',
      'cardiology',
      'heart specialist',
      'heart doctor',
      'cardiac',
      'ഹൃദ്രോഗ വിദഗ്ധൻ',
      'ഹൃദയ ഡോക്ടർ',
      'ഹൃദയരോഗ വിദഗ്ധ',
      'ഹൃദയരോഗ',
    ],
    symptomTerms: [
      'heart',
      'palpitation',
      'palpitations',
      'irregular heartbeat',
      'fast heartbeat',
      'echocardiogram',
      'ecg',
      'cholesterol',
      'coronary',
      'hypertension',
      'high blood pressure',
      'blood pressure',
      'bp',
      'angina',
      'pacemaker',
      'ഹൃദയം',
      'ഹൃദ്രോഗം',
      'രക്തസമ്മർദ്ദം',
      'നെഞ്ചിടിപ്പ്',
      'hridayam',
      'hrudaya',
      'hrudayaroga',
      'nenjidippu',
    ],
  },
  {
    speciality: 'Dentistry',
    strongTerms: [
      'dentist',
      'dentistry',
      'dental',
      'orthodontist',
      'endodontist',
      'ദന്തഡോക്ടർ',
      'പല്ല് ഡോക്ടർ',
    ],
    symptomTerms: [
      'tooth',
      'teeth',
      'toothache',
      'tooth pain',
      'cavity',
      'cavities',
      'gum',
      'gums',
      'bleeding gums',
      'wisdom tooth',
      'root canal',
      'braces',
      'filling',
      'crown',
      'molar',
      'jaw pain',
      'mouth ulcer',
      'പല്ല്',
      'പല്ലുവേദന',
      'പല്ല് വേദന',
      'മോണ',
      'ദന്ത',
      'pallu',
      'pallu vedana',
      'mona vedana',
    ],
  },
  {
    speciality: 'Ophthalmology',
    strongTerms: [
      'ophthalmologist',
      'ophthalmology',
      'eye specialist',
      'eye doctor',
      'optometrist',
      'നേത്രരോഗ വിദഗ്ധൻ',
      'കണ്ണ് ഡോക്ടർ',
    ],
    symptomTerms: [
      'eye',
      'eyes',
      'vision',
      'blurry',
      'blurred vision',
      'blur',
      'cataract',
      'glaucoma',
      'retina',
      'red eye',
      'conjunctivitis',
      'dry eyes',
      'eye pain',
      'eye strain',
      'spectacles',
      'glasses power',
      'കണ്ണ്',
      'കണ്ണുവേദന',
      'കാഴ്ച',
      'തിമിരം',
      'kannu',
      'kannu vedana',
      'kazhcha',
    ],
  },
  {
    speciality: 'Gastroenterology',
    strongTerms: [
      'gastroenterologist',
      'gastroenterology',
      'gastro',
      'stomach specialist',
      'digestive specialist',
      'hepatologist',
      'ഉദരരോഗ വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'stomach',
      'stomach pain',
      'abdomen',
      'abdominal pain',
      'acidity',
      'acid reflux',
      'gerd',
      'gastritis',
      'ulcer',
      'bloating',
      'indigestion',
      'digestive',
      'digestion',
      'liver',
      'fatty liver',
      'jaundice',
      'gallbladder',
      'constipation',
      'diarrhea',
      'loose motion',
      'ibs',
      'nausea',
      'vomiting',
      'വയറുവേദന',
      'വയറു വേദന',
      'വയർ',
      'ഗ്യാസ്',
      'അസിഡിറ്റി',
      'ദഹനക്കേട്',
      'കരൾ',
      'മഞ്ഞപ്പിത്തം',
      'vayar vedana',
      'vayaru vedana',
      'gas trouble',
      'dahanam',
    ],
  },
  {
    speciality: 'Orthopedics',
    strongTerms: [
      'orthopedic',
      'orthopedics',
      'orthopaedic',
      'orthopedist',
      'bone specialist',
      'joint doctor',
      'അസ്ഥിരോഗ വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'bone',
      'bones',
      'joint',
      'joints',
      'knee pain',
      'knee',
      'back pain',
      'lower back',
      'spine',
      'slip disc',
      'sciatica',
      'shoulder pain',
      'frozen shoulder',
      'neck pain',
      'ankle',
      'sprain',
      'fracture',
      'ligament',
      'osteoarthritis',
      'elbow pain',
      'heel pain',
      'എല്ല്',
      'മുട്ടുവേദന',
      'മുട്ട് വേദന',
      'നടുവേദന',
      'അസ്ഥി',
      'സന്ധി',
      'elumbu',
      'muttu vedana',
      'nadu vedana',
    ],
  },
  {
    speciality: 'Pediatrics',
    strongTerms: [
      'pediatrician',
      'pediatrics',
      'paediatrician',
      'child specialist',
      'child doctor',
      'baby doctor',
      'ശിശുരോഗ വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'child',
      'children',
      'baby',
      'newborn',
      'infant',
      'toddler',
      'kid',
      'kids',
      'son',
      'daughter',
      'vaccination',
      'immunization',
      'growth checkup',
      'child fever',
      'pediatric',
      'കുട്ടി',
      'കുട്ടികൾ',
      'കുഞ്ഞ്',
      'ശിശു',
      'കുഞ്ഞുങ്ങൾക്ക്',
      'kutti',
      'kunj',
      'kunju',
    ],
  },
  {
    speciality: 'ENT',
    strongTerms: [
      'ent specialist',
      'ent doctor',
      'ent',
      'otorhinolaryngologist',
      'ear nose throat',
      'ഇഎൻടി',
    ],
    symptomTerms: [
      'ear',
      'ear pain',
      'earache',
      'hearing loss',
      'ringing in ear',
      'tinnitus',
      'nose',
      'sinus',
      'sinusitis',
      'nasal',
      'blocked nose',
      'throat',
      'sore throat',
      'tonsil',
      'tonsillitis',
      'voice hoarseness',
      'snoring',
      'vertigo',
      'ചെവി',
      'ചെവിവേദന',
      'മൂക്ക്',
      'തൊണ്ട',
      'തൊണ്ടവേദന',
      'സൈനസ്',
      'chevi',
      'chevi vedana',
      'mookku',
      'thonda',
      'thonda vedana',
    ],
  },
  {
    speciality: 'Neurology',
    strongTerms: [
      'neurologist',
      'neurology',
      'nerve specialist',
      'brain doctor',
      'നാഡീരോഗ വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'brain',
      'nerve',
      'nerves',
      'neuropathy',
      'migraine',
      'severe headache',
      'headache',
      'headaches',
      'dizziness',
      'epilepsy',
      'seizure',
      'fits',
      'tremor',
      'parkinson',
      'memory loss',
      'tingling',
      'numbness',
      'paralysis',
      'തലവേദന',
      'മൈഗ്രേൻ',
      'ഞരമ്പ്',
      'നാഡി',
      'തലകറക്കം',
      'അപസ്മാരം',
      'thala vedana',
      'thalakarakkam',
      'njarambu',
    ],
  },
  {
    speciality: 'Nephrology',
    strongTerms: [
      'nephrologist',
      'nephrology',
      'kidney specialist',
      'kidney doctor',
      'renal specialist',
      'വൃക്കരോഗ വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'kidney',
      'kidneys',
      'renal',
      'creatinine',
      'dialysis',
      'egfr',
      'proteinuria',
      'foamy urine',
      'swelling feet kidney',
      'ckd',
      'kidney failure',
      'വൃക്ക',
      'കിഡ്നി',
      'വൃക്കരോഗം',
      'vrikka',
    ],
  },
  {
    speciality: 'Urology',
    strongTerms: [
      'urologist',
      'urology',
      'urinary specialist',
      'മൂത്രാശയ രോഗ വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'urine',
      'urinary',
      'uti',
      'burning urination',
      'painful urination',
      'kidney stone',
      'renal stone',
      'bladder',
      'prostate',
      'frequent urination',
      'blood in urine',
      'incontinence',
      'മൂത്രം',
      'മൂത്രക്കല്ല്',
      'മൂത്രാശയ',
      'മൂത്രപ്പഴുപ്പ്',
      'mootram',
      'moothrakallu',
      'urine infection',
    ],
  },
  {
    speciality: 'Gynecology',
    strongTerms: [
      'gynecologist',
      'gynaecologist',
      'gynecology',
      'obstetrician',
      'obg',
      'women specialist',
      'സ്ത്രീരോഗ വിദഗ്ധ',
      'ഗൈനക്കോളജിസ്റ്റ്',
      'ഗൈനക്കോളജി',
    ],
    symptomTerms: [
      'pregnancy',
      'pregnant',
      'prenatal',
      'antenatal',
      'maternity',
      'periods',
      'period',
      'menstrual',
      'irregular periods',
      'pcos',
      'pcod',
      'menopause',
      'ovarian',
      'uterus',
      'fibroid',
      'pelvic pain',
      'women health',
      'ഗർഭം',
      'ഗർഭിണി',
      'ഗർഭകാല',
      'ആർത്തവം',
      'സ്ത്രീരോഗം',
      'garbham',
      'garbhakala',
      'arthavam',
    ],
  },
  {
    speciality: 'Endocrinology',
    strongTerms: [
      'endocrinologist',
      'endocrinology',
      'diabetes specialist',
      'thyroid specialist',
      'hormone doctor',
      'പ്രമേഹ തൈറോയ്ഡ് വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'diabetes',
      'diabetic',
      'blood sugar',
      'hba1c',
      'insulin',
      'thyroid',
      'hypothyroid',
      'hyperthyroid',
      'tsh',
      'hormone',
      'hormonal',
      'goiter',
      'adrenal',
      'pituitary',
      'metabolic',
      'പ്രമേഹം',
      'ഷുഗർ',
      'തൈറോയ്ഡ്',
      'ഹോർമോൺ',
      'prameham',
    ],
  },
  {
    speciality: 'Pulmonology',
    strongTerms: [
      'pulmonologist',
      'pulmonology',
      'lung specialist',
      'chest specialist',
      'respiratory specialist',
      'ശ്വാസകോശ വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'lung',
      'lungs',
      'asthma',
      'wheezing',
      'breathing problem',
      'shortness of breath',
      'breathlessness',
      'bronchitis',
      'copd',
      'pneumonia',
      'chronic cough',
      'phlegm',
      'sleep apnea',
      'inhaler',
      'ശ്വാസം',
      'ശ്വാസകോശം',
      'ആസ്ത്മ',
      'കടുത്ത ചുമ',
      'shwasam',
      'asthma',
    ],
  },
  {
    speciality: 'Psychiatry',
    strongTerms: [
      'psychiatrist',
      'psychiatry',
      'mental health doctor',
      'psychologist',
      'മനോരോഗ വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'depression',
      'depressed',
      'anxiety',
      'panic attack',
      'stress',
      'insomnia',
      'cant sleep',
      'sleep disorder',
      'mental health',
      'ocd',
      'bipolar',
      'adhd',
      'mood swing',
      'വിഷാദം',
      'ഉത്കണ്ഠ',
      'ഉറക്കക്കുറവ്',
      'മാനസിക',
      'manasika',
      'urakkakkuravu',
    ],
  },
  {
    speciality: 'Oncology',
    strongTerms: [
      'oncologist',
      'oncology',
      'cancer specialist',
      'cancer doctor',
      'ക്യാൻസർ വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'cancer',
      'tumor',
      'tumour',
      'chemotherapy',
      'radiation therapy',
      'biopsy',
      'carcinoma',
      'lymphoma',
      'leukemia',
      'oncology',
      'malignant',
      'കാൻസർ',
      'ക്യാൻസർ',
      'മുഴ',
    ],
  },
  {
    speciality: 'Rheumatology',
    strongTerms: [
      'rheumatologist',
      'rheumatology',
      'arthritis specialist',
      'വാതരോഗ വിദഗ്ധൻ',
      'വാതരോഗ',
    ],
    symptomTerms: [
      'rheumatoid',
      'arthritis',
      'lupus',
      'sle',
      'autoimmune',
      'gout',
      'uric acid',
      'morning stiffness',
      'multiple joint swelling',
      'ankylosing',
      'spondylitis',
      'fibromyalgia',
      'വാതം',
      'സന്ധിവാതം',
      'സന്ധി വീക്കം',
      'സന്ധിവീക്കം',
      'vatham',
      'sandhivatham',
    ],
  },
  {
    speciality: 'Hematology',
    strongTerms: [
      'hematologist',
      'haematologist',
      'hematology',
      'blood specialist',
      'രക്തരോഗ വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'anemia',
      'anaemia',
      'low hemoglobin',
      'low haemoglobin',
      'low platelets',
      'platelet',
      'thalassemia',
      'sickle cell',
      'hemophilia',
      'blood clot',
      'blood disorder',
      'wbc',
      'rbc',
      'വിളർച്ച',
      'രക്തക്കുറവ്',
      'പ്ലേറ്റ്ലെറ്റ്',
      'rakthakkuravu',
      'vilarcha',
    ],
  },
  {
    speciality: 'Infectious Disease',
    strongTerms: [
      'infectious disease',
      'infection specialist',
      'travel medicine',
      'പകർച്ചവ്യാധി വിദഗ്ധൻ',
    ],
    symptomTerms: [
      'dengue',
      'malaria',
      'typhoid',
      'chikungunya',
      'leptospirosis',
      'rat fever',
      'tuberculosis',
      'tb',
      'hiv',
      'covid',
      'viral infection',
      'bacterial infection',
      'persistent fever',
      'hepatitis',
      'പകർച്ചവ്യാധി',
      'ഡെങ്കിപ്പനി',
      'ടൈഫോയ്ഡ്',
      'എലിപ്പനി',
      'dengue',
      'elippani',
    ],
  },
  {
    speciality: 'General Medicine',
    strongTerms: [
      'general physician',
      'general medicine',
      'general doctor',
      'family doctor',
      'internal medicine',
      'physician',
      'ജനറൽ ഫിസിഷ്യൻ',
    ],
    symptomTerms: [
      'fever',
      'high fever',
      'cold',
      'flu',
      'viral fever',
      'body pain',
      'body ache',
      'fatigue',
      'tiredness',
      'weakness',
      'cough',
      'health checkup',
      'checkup',
      'പനി',
      'ജലദോഷം',
      'ക്ഷീണം',
      'ശരീരവേദന',
      'ചുമ',
      'pani',
      'jaladosham',
      'ksheenam',
    ],
  },
];

const VAGUE_QUERY_TERMS = new Set([
  'doctor',
  'help',
  'hi',
  'hello',
  'need doctor',
  'i need a doctor',
  'not feeling well',
  'unwell',
  'sick',
  'appointment',
  'book appointment',
  'ഡോക്ടർ',
  'സഹായം',
]);

function includesPhrase(haystack: string, needle: string): boolean {
  const cleanNeedle = needle.trim().toLowerCase();
  if (!cleanNeedle) return false;
  // Use unicode-safe boundaries for ASCII words; direct substring for Malayalam Unicode or multi-word phrases
  const isAsciiWord = /^[a-z0-9\s'-]+$/i.test(cleanNeedle);
  if (!isAsciiWord) {
    return haystack.includes(cleanNeedle);
  }
  const escaped = cleanNeedle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
  return regex.test(haystack);
}

export function analyzeDoctorConcern(rawQuery: string): SpecialityRoutingResult {
  const query = rawQuery.trim();
  const normalized = query.toLowerCase();

  if (!query) {
    return {
      intentMode: 'clarify',
      detectedSpeciality: null,
      confidence: 'low',
      matchedTerms: [],
      clarificationQuestion:
        'Please tell us what symptom, body part, or type of doctor you are looking for (in English or Malayalam).',
      clarificationOptions: [
        'I have fever and body pain',
        'I need a heart specialist',
        'I have tooth pain',
        'I need an eye doctor',
        'I have stomach acidity',
        'I need a skin doctor',
      ],
    };
  }

  // 1. Emergency triage check first
  for (const em of EMERGENCY_TERMS) {
    if (includesPhrase(normalized, em.term)) {
      return {
        intentMode: 'emergency',
        detectedSpeciality: null,
        confidence: 'high',
        matchedTerms: [em.term],
        emergencyAdvice: `Your message mentions ${em.label}. Please do not wait for an outpatient booking — call emergency services (108 / 112 in Kerala) or visit the nearest hospital Emergency / Casualty department immediately.`,
      };
    }
  }

  // 2. Score all 20 specialities independently
  const scores: Array<{
    speciality: MedicalSpeciality;
    score: number;
    matchedTerms: string[];
  }> = [];

  for (const rule of SPECIALITY_RULES) {
    let score = 0;
    const matchedTerms: string[] = [];

    for (const strong of rule.strongTerms) {
      if (includesPhrase(normalized, strong)) {
        score += 12;
        matchedTerms.push(strong);
      }
    }
    for (const sym of rule.symptomTerms) {
      if (includesPhrase(normalized, sym)) {
        score += 5;
        matchedTerms.push(sym);
      }
    }

    if (score > 0) {
      scores.push({ speciality: rule.speciality, score, matchedTerms });
    }
  }

  scores.sort((a, b) => b.score - a.score);

  if (scores.length > 0) {
    const top = scores[0];
    // Handle combination queries intelligently:
    // e.g. "child has fever" -> Pediatrics wins over General Medicine when Pediatric term is present
    const pediatricsHit = scores.find((s) => s.speciality === 'Pediatrics');
    if (
      pediatricsHit &&
      top.speciality === 'General Medicine' &&
      pediatricsHit.score >= 5
    ) {
      return {
        intentMode: 'recommend',
        detectedSpeciality: 'Pediatrics',
        confidence: 'high',
        matchedTerms: pediatricsHit.matchedTerms,
      };
    }

    // e.g. "severe asthma breathing" -> Pulmonology wins over General Medicine "cough"
    const pulmHit = scores.find((s) => s.speciality === 'Pulmonology');
    if (pulmHit && top.speciality === 'General Medicine' && pulmHit.score >= 5) {
      return {
        intentMode: 'recommend',
        detectedSpeciality: 'Pulmonology',
        confidence: 'high',
        matchedTerms: pulmHit.matchedTerms,
      };
    }

    // e.g. "diabetic sugar check" -> Endocrinology wins over General Medicine
    const endoHit = scores.find((s) => s.speciality === 'Endocrinology');
    if (endoHit && top.speciality === 'General Medicine' && endoHit.score >= 5) {
      return {
        intentMode: 'recommend',
        detectedSpeciality: 'Endocrinology',
        confidence: 'high',
        matchedTerms: endoHit.matchedTerms,
      };
    }

    return {
      intentMode: 'recommend',
      detectedSpeciality: top.speciality,
      confidence: top.score >= 10 ? 'high' : 'medium',
      matchedTerms: top.matchedTerms,
    };
  }

  // 3. Vague / unrecognized query -> ask a simple clarification question (NEVER default to Dermatology!)
  if (VAGUE_QUERY_TERMS.has(normalized) || normalized.length < 4) {
    return {
      intentMode: 'clarify',
      detectedSpeciality: null,
      confidence: 'low',
      matchedTerms: [],
      clarificationQuestion:
        'Could you briefly share which health concern, symptom, or medical speciality you need?',
      clarificationOptions: [
        'Fever, cold & general checkup',
        'Heart or blood pressure check',
        'Stomach & digestive care',
        'Bone, knee or back pain',
        'Tooth & gum problem',
        'Eye & vision checkup',
      ],
    };
  }

  // Safe uncertain fallback: clarify while offering General Medicine as primary entry point
  return {
    intentMode: 'clarify',
    detectedSpeciality: 'General Medicine',
    confidence: 'low',
    matchedTerms: [],
    clarificationQuestion:
      'I want to match you to the right specialist rather than guessing. Could you pick the closest concern below or consult a General Physician?',
    clarificationOptions: [
      'Consult a General Physician',
      'Stomach / Digestive care',
      'Heart / Blood Pressure',
      'Bone / Joint / Back pain',
      'Skin / Hair / Nail care',
      'Eye / Ear / Dental care',
    ],
  };
}
