import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  Camera,
  CheckCircle2,
  Info,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Trash2,
  Wrench,
} from 'lucide-react';
import { motion } from 'motion/react';
import { DIAGNOSIS_APPLIANCES_META } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import type {
  ApplianceCategory,
  DiagnosisResult,
  ServiceItem,
} from '../types';
import { compressImageFile } from '../utils/feedback';

interface SmartDiagnosisViewProps {
  onBack: () => void;
  onBookRecommended: (
    service: ServiceItem,
    subServiceName?: string,
    prefill?: { brand?: string; problemDescription?: string }
  ) => void;
  onOpenEstimator: (serviceId: string, brand?: string, problemLabel?: string) => void;
}

export const SmartDiagnosisView: React.FC<SmartDiagnosisViewProps> = ({
  onBack,
  onBookRecommended,
  onOpenEstimator,
}) => {
  const { services, showToast, playTap } = useServeon();

  const [selectedCategory, setSelectedCategory] =
    useState<ApplianceCategory>('air-conditioner');
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [brand, setBrand] = useState('');
  const [applianceAge, setApplianceAge] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [aiConfigured, setAiConfigured] = useState<boolean | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<DiagnosisResult | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/diagnosis/status')
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => {
        if (active) setAiConfigured(Boolean(d.configured));
      })
      .catch(() => {
        if (active) setAiConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const currentMeta = useMemo(
    () =>
      DIAGNOSIS_APPLIANCES_META.find((m) => m.id === selectedCategory) ||
      DIAGNOSIS_APPLIANCES_META[0],
    [selectedCategory]
  );

  const matchedService = useMemo(() => {
    const targetId = result?.recommendedServiceId || selectedCategory;
    return services.find((s) => s.id === targetId) || services[0];
  }, [result, selectedCategory, services]);

  const handleToggleSymptom = (symptom: string) => {
    playTap();
    setSelectedSymptoms((prev) =>
      prev.includes(symptom)
        ? prev.filter((item) => item !== symptom)
        : [...prev, symptom]
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const compressed = await compressImageFile(file, 900, 0.72);
      setPhotoDataUrl(compressed);
      showToast('Appliance photograph attached for diagnosis.');
    } catch {
      showToast('Could not read the selected photograph.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleRunDiagnosis = async (e: React.FormEvent) => {
    e.preventDefault();
    playTap();
    setErrorMsg('');

    if (selectedSymptoms.length === 0 && description.trim().length < 5) {
      setErrorMsg('Please select at least one symptom or describe the appliance issue.');
      return;
    }

    setAnalyzing(true);
    try {
      const resp = await fetch('/api/diagnosis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          applianceCategory: selectedCategory,
          applianceLabel: currentMeta.label,
          selectedSymptoms,
          description: description.trim(),
          brand: brand.trim(),
          applianceAge: applianceAge.trim(),
          photoDataUrl: photoDataUrl || undefined,
        }),
      });

      const data = (await resp.json()) as {
        error?: string;
        configured?: boolean;
        diagnosis?: DiagnosisResult;
      };

      if (!resp.ok) {
        if (resp.status === 503 || data.configured === false) {
          setAiConfigured(false);
        }
        setErrorMsg(
          data.error ||
            'Smart diagnosis service is currently unavailable. Please book an inspection directly.'
        );
        return;
      }

      if (data.diagnosis) {
        setResult(data.diagnosis);
        showToast('Preliminary diagnosis ready.');
      }
    } catch {
      setErrorMsg('Unable to reach the SERVEON diagnosis server. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6 pb-8 max-w-4xl mx-auto"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              playTap();
              onBack();
            }}
            className="min-h-[44px] px-3.5 rounded-2xl liquid-glass flex items-center gap-2 text-sm font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </button>
          <div>
            <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1">
              <Stethoscope className="w-3.5 h-3.5" />
              SERVEON Smart Diagnosis
            </p>
            <h1 className="font-display font-bold text-xl sm:text-2xl">
              Intelligent Appliance Troubleshooting
            </h1>
          </div>
        </div>
      </div>

      {aiConfigured === false && (
        <div className="rounded-3xl bg-amber-500/12 border border-amber-500/30 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="space-y-1">
            <p className="font-semibold">
              AI Smart Diagnosis server key (`GEMINI_API_KEY`) is not configured yet.
            </p>
            <p className="text-xs opacity-90">
              SERVEON never generates fake AI results. You can still select symptoms and jump straight to the Instant Price Estimator or book an on-site inspection.
            </p>
          </div>
        </div>
      )}

      {/* Step 1: Select Appliance */}
      <section className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display font-bold text-lg">
            1. Which appliance needs troubleshooting?
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Choose an appliance to load common fault symptoms and safety checks.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {DIAGNOSIS_APPLIANCES_META.map((item) => {
            const active = selectedCategory === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  playTap();
                  setSelectedCategory(item.id);
                  setSelectedSymptoms([]);
                  setResult(null);
                  setErrorMsg('');
                }}
                className={`rounded-2xl p-2.5 border text-left transition-all flex flex-col gap-2 ${
                  active
                    ? 'bg-sky-600/15 border-sky-500 ring-2 ring-sky-500/40'
                    : 'bg-white/55 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white/80 dark:hover:bg-white/10'
                }`}
              >
                <div className="aspect-[4/3] w-full rounded-[14px] overflow-hidden">
                  <img
                    src={item.imageUrl}
                    alt={item.label}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="font-display font-semibold text-xs truncate">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Symptoms, Description & Photo */}
      <form
        onSubmit={handleRunDiagnosis}
        className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-5"
      >
        <div className="space-y-2.5">
          <h2 className="font-display font-bold text-lg">
            2. Describe the {currentMeta.label} problem
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Select common symptoms or type exact error codes / sounds.
          </p>

          <div className="flex flex-wrap gap-2 pt-1">
            {currentMeta.commonSymptoms.map((sym) => {
              const selected = selectedSymptoms.includes(sym);
              return (
                <button
                  key={sym}
                  type="button"
                  onClick={() => handleToggleSymptom(sym)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border transition-colors ${
                    selected
                      ? 'bg-sky-600 text-white border-sky-600'
                      : 'bg-white/65 dark:bg-white/5 border-black/10 dark:border-white/15 hover:bg-white dark:hover:bg-white/10'
                  }`}
                >
                  {sym}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium block mb-1">
              Brand (optional)
            </label>
            <input
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder={`e.g. ${currentMeta.popularBrands.slice(0, 3).join(', ')}`}
              className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/65 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-medium block mb-1">
              Approximate Age / Capacity (optional)
            </label>
            <input
              type="text"
              value={applianceAge}
              onChange={(e) => setApplianceAge(e.target.value)}
              placeholder="e.g. 3 years old, 1.5 Ton Inverter"
              className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/65 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium block">
            Additional Issue Details
          </label>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe any blinking LED error codes, leaks, unusual smells, or when the issue started..."
            className="w-full rounded-2xl p-3.5 text-sm bg-white/65 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none focus:ring-2 focus:ring-sky-500/50"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <label className="min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center gap-2 cursor-pointer hover:bg-white dark:hover:bg-white/15">
              <Camera className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              {uploadingPhoto
                ? 'Processing...'
                : photoDataUrl
                ? 'Change Appliance Photo'
                : 'Upload Appliance Photo (optional)'}
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="sr-only"
              />
            </label>
            {photoDataUrl && (
              <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-white/50">
                <img
                  src={photoDataUrl}
                  alt="Appliance issue"
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl('')}
                  aria-label="Remove uploaded photo"
                  className="absolute inset-0 bg-black/50 text-white opacity-0 hover:opacity-100 flex items-center justify-center transition-opacity"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenEstimator(
                  selectedCategory,
                  brand.trim() || currentMeta.popularBrands[0],
                  selectedSymptoms[0] || description.trim().slice(0, 60)
                );
              }}
              className="min-h-[46px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs sm:text-sm font-semibold flex items-center gap-1.5"
            >
              <Calculator className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              Estimate Price
            </button>

            <button
              type="submit"
              disabled={analyzing}
              className="min-h-[46px] px-5 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-lg shadow-sky-600/20"
            >
              <Sparkles className="w-4 h-4" />
              {analyzing ? 'Analysing Symptoms...' : 'Analyse Issue'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-2xl bg-rose-500/12 border border-rose-500/25 p-3.5 text-xs sm:text-sm text-rose-700 dark:text-rose-300 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-1.5 flex-1">
              <p>{errorMsg}</p>
              {matchedService && (
                <button
                  type="button"
                  onClick={() =>
                    onBookRecommended(
                      matchedService,
                      matchedService.subServices[0]?.name,
                      {
                        brand: brand.trim(),
                        problemDescription:
                          [...selectedSymptoms, description.trim()]
                            .filter(Boolean)
                            .join(' — ') || '',
                      }
                    )
                  }
                  className="underline font-semibold text-sky-700 dark:text-sky-300"
                >
                  Skip diagnosis &amp; book {matchedService.name} inspection (From ₹
                  {matchedService.startingPrice})
                </button>
              )}
            </div>
          </div>
        )}
      </form>

      {/* AI Diagnosis Result Card */}
      {result && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-6 space-y-5 border border-sky-500/30"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-sky-600 dark:text-sky-400">
                  Preliminary Diagnosis Result
                </span>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-xl uppercase ${
                    result.severity === 'urgent'
                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      : result.severity === 'moderate'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {result.severity} Priority
                </span>
              </div>
              <p className="font-display font-bold text-lg sm:text-xl leading-snug">
                {result.summary}
              </p>
            </div>
            <div className="rounded-2xl bg-sky-500/12 border border-sky-500/25 px-4 py-2 text-right shrink-0">
              <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                Typical Cost Guidance
              </span>
              <span className="font-mono-num font-bold text-sm sm:text-base text-sky-600 dark:text-sky-400">
                {result.estimatedCostRangeINR}
              </span>
            </div>
          </div>

          {result.shouldAvoidOperating && (
            <div className="rounded-2xl bg-rose-500/15 border border-rose-500/30 p-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-rose-800 dark:text-rose-200 font-medium">
              <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <span>
                Safety Recommendation: Switch off and unplug the appliance from mains power until a certified SERVEON technician inspects it.
              </span>
            </div>
          )}

          {/* Likely Causes */}
          <div className="space-y-2.5">
            <h3 className="font-display font-bold text-sm uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Possible Causes
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {result.likelyCauses.map((cause, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3.5 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm">{cause.title}</p>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-lg ${
                        cause.likelihood === 'High'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : cause.likelihood === 'Medium'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-500/15 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {cause.likelihood}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {cause.explanation}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Safety & Quick Checks */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {result.safetyAdvice.length > 0 && (
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/20 p-4 space-y-2">
                <p className="text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4" />
                  Safety Precautions
                </p>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                  {result.safetyAdvice.map((tip, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-bold">•</span>
                      <span>{tip}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.quickChecks.length > 0 && (
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-4 space-y-2">
                <p className="text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Safe Non-Technical Checks
                </p>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                  {result.quickChecks.map((chk, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-bold">•</span>
                      <span>{chk}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Recommended Service Action */}
          {matchedService && (
            <div className="rounded-2xl bg-white/75 dark:bg-white/10 border border-sky-500/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5" />
                  Recommended SERVEON Service
                </p>
                <p className="font-display font-bold text-base">
                  {matchedService.name} — {result.recommendedSubService}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 font-mono-num">
                  Starting from ₹{matchedService.startingPrice} · Transparent quote before repair
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    onOpenEstimator(
                      matchedService.id,
                      brand.trim() || currentMeta.popularBrands[0],
                      result.recommendedSubService
                    );
                  }}
                  className="min-h-[44px] px-4 rounded-2xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Calculator className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  Estimate Price First
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    onBookRecommended(
                      matchedService,
                      result.recommendedSubService,
                      {
                        brand: brand.trim(),
                        problemDescription: [
                          ...selectedSymptoms,
                          description.trim(),
                          `AI Diagnosis Summary: ${result.summary}`,
                        ]
                          .filter(Boolean)
                          .join(' | '),
                      }
                    );
                  }}
                  className="min-h-[44px] px-5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold shadow-md shadow-sky-600/20"
                >
                  Book Recommended Service
                </button>
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              Disclaimer: This preliminary analysis assists with common symptoms only. Final root cause and spare part pricing are always verified on-site by a certified SERVEON technician prior to approval.
            </span>
          </p>
        </motion.section>
      )}
    </motion.div>
  );
};
