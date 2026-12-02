import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Mic,
  MicOff,
  Phone,
  Send,
  ShieldCheck,
  ShoppingBag,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useServeon } from '../context/ServeonContext';
import type { MedicalSpeciality, MedicineCategory, MedicineItem } from '../types';
import { formatINR } from '../utils/feedback';
import { BrandLogo } from './BrandLogo';

export type VoiceNavigationTarget =
  | 'home'
  | 'pharmacy'
  | 'hospitals'
  | 'doctors'
  | 'emergency'
  | 'labs'
  | 'packages'
  | 'orders'
  | 'none';

export interface VoiceAssistantNavigationPayload {
  target: VoiceNavigationTarget;
  searchQuery?: string;
  category?: MedicineCategory | 'All';
  speciality?: MedicalSpeciality | 'All';
  district?: string;
  openCart?: boolean;
}

interface VoiceAssistantResponsePayload {
  assistantMessage: string;
  spokenMessage: string;
  language: 'en' | 'ml';
  isEmergency: boolean;
  intent: string;
  navigationTarget: VoiceNavigationTarget;
  searchQuery: string;
  categoryFilter?: string;
  doctorSpeciality: string;
  districtFilter: string;
  matchedMedicineIds: string[];
  requiresConfirmation: boolean;
}

interface VoiceTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  isEmergency?: boolean;
  navigationPayload?: VoiceAssistantNavigationPayload;
  matchedMedicines?: MedicineItem[];
  requiresConfirmation?: boolean;
  confirmedMedicineId?: string;
}

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: BrowserSpeechRecognitionAlternative;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<BrowserSpeechRecognitionResult> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface VoiceAssistantModalProps {
  onNavigate: (payload: VoiceAssistantNavigationPayload) => void;
}

const SAMPLE_PROMPTS_EN = [
  'Find a nearby hospital.',
  'Order paracetamol.',
  'Find a skin specialist.',
  'Show ambulance services.',
  'Find a blood testing laboratory.',
  'Track my medicine order.',
];

const SAMPLE_PROMPTS_ML = [
  'അടുത്തുള്ള ആശുപത്രി കണ്ടെത്തുക.',
  'പാരസെറ്റമോൾ ഓർഡർ ചെയ്യുക.',
  'ചർമ്മരോഗ വിദഗ്ധനെ കാണണം.',
  'ആംബുലൻസ് സേവനങ്ങൾ കാണിക്കുക.',
  'രക്തപരിശോധന ലാബ് കണ്ടെത്തുക.',
  'എന്റെ മരുന്ന് ഓർഡർ ട്രാക്ക് ചെയ്യുക.',
];

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to encode audio recording.'));
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

export const VoiceAssistantModal: React.FC<VoiceAssistantModalProps> = ({ onNavigate }) => {
  const {
    profile,
    medicines,
    medicineOrders,
    allKeralaHospitals,
    addToCart,
    playTap,
    showToast,
  } = useServeon();

  const [open, setOpen] = useState(false);
  const [speechLang, setSpeechLang] = useState<'en' | 'ml'>(
    profile.language === 'മലയാളം' ? 'ml' : 'en'
  );
  const [readAloud, setReadAloud] = useState(true);
  const [listeningMode, setListeningMode] = useState<'idle' | 'speech_api' | 'recorder'>('idle');
  const [transcribingAudio, setTranscribingAudio] = useState(false);
  const [voiceCapturedHint, setVoiceCapturedHint] = useState(false);
  const [micError, setMicError] = useState('');
  const [textInput, setTextInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [turns, setTurns] = useState<VoiceTurn[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello! I am the MEDICARE PLUS Healthcare Assistant (English & മലയാളം). Tap the microphone or type below to find verified Kerala hospitals, search doctors, inspect medicines, view ambulance services, find diagnostic labs, or track orders.',
    },
  ]);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const baseTextBeforeMicRef = useRef<string>('');
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  const isListening = listeningMode !== 'idle';

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [turns, busy, transcribingAudio]);

  const stopActiveStreams = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore stop error
    }
    recognitionRef.current = null;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // Ignore stop error
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopActiveStreams();
      try {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore cleanup errors
      }
    };
  }, [stopActiveStreams]);

  const medicineById = useMemo(() => {
    const map = new Map<string, MedicineItem>();
    medicines.forEach((m) => map.set(m.id, m));
    return map;
  }, [medicines]);

  const speakText = useCallback(
    (text: string, lang: 'en' | 'ml') => {
      if (!readAloud || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang === 'ml' ? 'ml-IN' : 'en-IN';
        utter.rate = 1;
        window.speechSynthesis.speak(utter);
      } catch {
        // Ignore speech synthesis errors on restricted browsers
      }
    },
    [readAloud]
  );

  const handleSubmitQuery = useCallback(
    async (rawText: string) => {
      const clean = rawText.trim();
      if (!clean || busy) return;

      setMicError('');
      setVoiceCapturedHint(false);
      setTextInput('');
      const userTurnId = `u-${Date.now()}`;
      setTurns((prev) => [...prev, { id: userTurnId, role: 'user', text: clean }]);
      setBusy(true);

      try {
        const res = await fetch('/api/voice-assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: clean,
            language: speechLang,
            hospitalsCount: allKeralaHospitals.length,
            medicines: medicines.map((m) => ({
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
            })),
            recentOrders: medicineOrders.slice(0, 5).map((o) => ({
              id: o.id,
              status: o.status,
              totalPayableINR: o.finalAmountINR,
              itemCount: o.items.length,
              etaLabel: o.estimatedDeliveryLabel,
            })),
          }),
        });

        const data = (await res.json()) as VoiceAssistantResponsePayload;
        const matchedMeds = (data.matchedMedicineIds || [])
          .map((id) => medicineById.get(id))
          .filter((m): m is MedicineItem => Boolean(m));

        const navPayload: VoiceAssistantNavigationPayload | undefined =
          data.navigationTarget && data.navigationTarget !== 'none'
            ? {
                target: data.navigationTarget,
                searchQuery: data.searchQuery || undefined,
                category: (data.categoryFilter as MedicineCategory | 'All') || 'All',
                speciality: (data.doctorSpeciality as MedicalSpeciality | 'All') || 'All',
                district: data.districtFilter || undefined,
              }
            : undefined;

        setTurns((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.assistantMessage,
            isEmergency: data.isEmergency,
            navigationPayload: navPayload,
            matchedMedicines: matchedMeds,
            requiresConfirmation: data.requiresConfirmation,
          },
        ]);

        speakText(data.spokenMessage || data.assistantMessage, data.language || speechLang);
      } catch {
        setTurns((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            text: 'Unable to process your request right now. Please try typing or select a quick prompt below.',
          },
        ]);
      } finally {
        setBusy(false);
      }
    },
    [
      busy,
      speechLang,
      allKeralaHospitals.length,
      medicines,
      medicineOrders,
      medicineById,
      speakText,
    ]
  );

  const startMediaRecorderFallback = useCallback(
    async (existingStream?: MediaStream) => {
      try {
        if (
          typeof MediaRecorder === 'undefined' ||
          !navigator.mediaDevices ||
          typeof navigator.mediaDevices.getUserMedia !== 'function'
        ) {
          setListeningMode('idle');
          setMicError(
            'Audio recording is not supported in this browser. Please type your request below.'
          );
          return;
        }

        const stream =
          existingStream && existingStream.active
            ? existingStream
            : await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;

        const preferredMimeTypes = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/ogg',
        ];
        const chosenMime =
          preferredMimeTypes.find((mt) =>
            typeof MediaRecorder.isTypeSupported === 'function'
              ? MediaRecorder.isTypeSupported(mt)
              : false
          ) || '';

        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);

        recordedChunksRef.current = [];
        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recordedChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          setListeningMode('idle');
          stream.getTracks().forEach((t) => t.stop());
          if (mediaStreamRef.current === stream) {
            mediaStreamRef.current = null;
          }

          const mime = recorder.mimeType || 'audio/webm';
          const blob = new Blob(recordedChunksRef.current, { type: mime });
          recordedChunksRef.current = [];

          if (blob.size < 400) {
            setMicError('No clear audio captured. Speak close to the microphone or type below.');
            return;
          }

          setTranscribingAudio(true);
          try {
            const audioBase64 = await blobToBase64(blob);
            const resp = await fetch('/api/voice-transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: mime,
                language: speechLang,
              }),
            });
            const data = (await resp.json()) as {
              transcript?: string;
              error?: string;
              configured?: boolean;
            };
            if (!resp.ok) {
              setMicError(
                data.error ||
                  'Server audio transcription is not configured. Please type your request below.'
              );
              return;
            }
            const cleanTranscript = (data.transcript || '').trim();
            if (!cleanTranscript) {
              setMicError('No speech detected in the recording. Please try again or type below.');
              return;
            }
            const prefix = baseTextBeforeMicRef.current.trim();
            setTextInput(prefix ? `${prefix} ${cleanTranscript}` : cleanTranscript);
            setVoiceCapturedHint(true);
          } catch {
            setMicError('Could not transcribe audio. Please check connection or type below.');
          } finally {
            setTranscribingAudio(false);
          }
        };

        mediaRecorderRef.current = recorder;
        setListeningMode('recorder');
        recorder.start();
      } catch {
        setListeningMode('idle');
        setMicError(
          'Microphone permission was denied or unavailable. Allow microphone access in browser settings or type below.'
        );
      }
    },
    [speechLang]
  );

  const toggleMicrophone = async () => {
    playTap();
    setMicError('');

    if (isListening) {
      if (listeningMode === 'recorder') {
        try {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
          } else {
            setListeningMode('idle');
          }
        } catch {
          setListeningMode('idle');
        }
      } else {
        try {
          recognitionRef.current?.stop();
        } catch {
          // Ignore stop errors
        }
        setListeningMode('idle');
      }
      return;
    }

    if (typeof window === 'undefined') return;
    baseTextBeforeMicRef.current = textInput;
    setVoiceCapturedHint(false);

    let grantedStream: MediaStream | undefined;
    if (navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function') {
      try {
        grantedStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        setMicError(
          'Microphone permission was denied. Please allow microphone access in your browser settings or type your message below.'
        );
        return;
      }
    }

    const SpeechRecCtor =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .webkitSpeechRecognition;

    if (!SpeechRecCtor) {
      await startMediaRecorderFallback(grantedStream);
      return;
    }

    // Stop initial permission-check stream before SpeechRecognition acquires mic,
    // unless we need fallback later
    if (grantedStream) {
      grantedStream.getTracks().forEach((t) => t.stop());
    }

    try {
      const rec = new SpeechRecCtor();
      rec.lang = speechLang === 'ml' ? 'ml-IN' : 'en-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.continuous = false;

      let capturedAnyText = false;

      rec.onresult = (event) => {
        let fullTranscript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          fullTranscript += `${event.results[i]?.[0]?.transcript || ''} `;
        }
        const cleaned = fullTranscript.trim();
        if (cleaned) {
          capturedAnyText = true;
          const prefix = baseTextBeforeMicRef.current.trim();
          setTextInput(prefix ? `${prefix} ${cleaned}` : cleaned);
          setVoiceCapturedHint(true);
        }
      };

      rec.onerror = (ev) => {
        recognitionRef.current = null;
        setListeningMode('idle');
        if (ev.error === 'not-allowed') {
          setMicError('Microphone permission blocked. Allow mic access or type below.');
        } else if (
          ev.error === 'network' ||
          ev.error === 'service-not-allowed' ||
          ev.error === 'audio-capture'
        ) {
          // Automatic fallback to MediaRecorder + server transcription
          void startMediaRecorderFallback();
        } else if (ev.error !== 'aborted' && ev.error !== 'no-speech') {
          setMicError('Speech service unavailable — switching to audio recorder or type below.');
        } else if (ev.error === 'no-speech') {
          setMicError('No speech detected. Speak clearly and try again.');
        }
      };

      rec.onend = () => {
        recognitionRef.current = null;
        setListeningMode((prev) => (prev === 'speech_api' ? 'idle' : prev));
        if (capturedAnyText) {
          setVoiceCapturedHint(true);
        }
      };

      recognitionRef.current = rec;
      setListeningMode('speech_api');
      rec.start();
    } catch {
      setListeningMode('idle');
      await startMediaRecorderFallback();
    }
  };

  const handleConfirmAddMedicine = (turnId: string, med: MedicineItem) => {
    playTap();
    addToCart(med, 1);
    setTurns((prev) =>
      prev.map((t) => (t.id === turnId ? { ...t, confirmedMedicineId: med.id } : t))
    );
    showToast(`Added ${med.name} to cart.`);
  };

  const samplePrompts = speechLang === 'ml' ? SAMPLE_PROMPTS_ML : SAMPLE_PROMPTS_EN;

  return (
    <>
      {/* Subtle Clinical Voice Assistant Trigger */}
      <button
        type="button"
        onClick={() => {
          playTap();
          setOpen(true);
        }}
        aria-label="Open MEDICARE PLUS AI Voice Assistant"
        className="fixed bottom-20 right-4 z-40 bg-sky-600 hover:bg-sky-500 text-white rounded-xl h-11 px-4 flex items-center gap-2 shadow-md border border-sky-500/30 transition-colors"
      >
        <Mic className="w-4 h-4 shrink-0" />
        <span className="text-xs font-semibold whitespace-nowrap">Voice AI</span>
      </button>

      {/* Clinical AI Voice Assistant Drawer Modal */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => {
              stopActiveStreams();
              setListeningMode('idle');
              setOpen(false);
            }}
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden"
            >
              {/* Clean Clinical Header */}
              <div className="p-4 sm:p-5 border-b border-black/8 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <BrandLogo size="sm" />
                  <div>
                    <h2 className="font-display font-bold text-base sm:text-lg leading-tight">
                      MEDICARE PLUS Healthcare Assistant
                    </h2>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      English &amp; മലയാളം · Grounded in verified hospital &amp; pharmacy records
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <div className="flex rounded-xl bg-white/70 dark:bg-white/10 p-0.5 border border-black/8 dark:border-white/12 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        setSpeechLang('en');
                      }}
                      className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                        speechLang === 'en'
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        setSpeechLang('ml');
                      }}
                      className={`px-2.5 py-1.5 rounded-lg transition-colors ${
                        speechLang === 'ml'
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      മലയാളം
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      const next = !readAloud;
                      setReadAloud(next);
                      if (!next && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                        window.speechSynthesis.cancel();
                      }
                    }}
                    aria-label={readAloud ? 'Mute spoken replies' : 'Read replies aloud'}
                    className="w-9 h-9 rounded-xl bg-white/70 dark:bg-white/10 border border-black/8 dark:border-white/12 flex items-center justify-center"
                    title={readAloud ? 'Spoken replies ON' : 'Spoken replies OFF'}
                  >
                    {readAloud ? (
                      <Volume2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    ) : (
                      <VolumeX className="w-4 h-4 text-slate-400" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      stopActiveStreams();
                      setListeningMode('idle');
                      setOpen(false);
                    }}
                    aria-label="Close voice assistant"
                    className="w-9 h-9 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Quick Suggested Prompts */}
              <div className="px-4 py-2.5 border-b border-black/5 dark:border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {samplePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      playTap();
                      void handleSubmitQuery(prompt);
                    }}
                    className="shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium bg-white/75 dark:bg-white/8 border border-black/8 dark:border-white/12 hover:border-sky-500/40 whitespace-nowrap transition-colors"
                  >
                    {prompt}
                  </button>
                ))}
              </div>

              {/* Conversation Thread */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                {turns.map((turn) => (
                  <div
                    key={turn.id}
                    className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[90%] rounded-2xl p-3.5 text-xs sm:text-sm space-y-2.5 ${
                        turn.role === 'user'
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'bg-white/85 dark:bg-white/10 border border-black/6 dark:border-white/12'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {turn.role === 'assistant' && (
                          <Bot className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                        )}
                        <p className="leading-relaxed whitespace-pre-line">{turn.text}</p>
                      </div>

                      {turn.isEmergency && (
                        <div className="p-3 rounded-xl bg-rose-600/12 border border-rose-600/30 space-y-2">
                          <p className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            <span>Emergency Help — Call Directly</span>
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <a
                              href="tel:112"
                              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1.5 font-mono-num"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              Call 112 (Emergency)
                            </a>
                            <a
                              href="tel:108"
                              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 font-mono-num"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              Call 108 (Ambulance)
                            </a>
                          </div>
                        </div>
                      )}

                      {turn.matchedMedicines && turn.matchedMedicines.length > 0 && (
                        <div className="space-y-2 pt-1">
                          {turn.matchedMedicines.map((med) => {
                            const isConfirmed = turn.confirmedMedicineId === med.id;
                            return (
                              <div
                                key={med.id}
                                className="p-2.5 rounded-xl bg-white dark:bg-slate-900/75 border border-black/8 dark:border-white/15 flex items-center justify-between gap-2.5"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {med.imageUrl && (
                                    <img
                                      src={med.imageUrl}
                                      alt={med.name}
                                      className="w-11 h-11 rounded-lg bg-white border border-slate-200 object-contain p-1 shrink-0"
                                    />
                                  )}
                                  <div className="min-w-0 text-xs">
                                    <p className="font-bold truncate">{med.name}</p>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                      {formatINR(med.sellingPrice)} · {med.packSize} ·{' '}
                                      {med.prescriptionRequired ? 'Rx Required' : 'OTC'}
                                    </p>
                                  </div>
                                </div>

                                {isConfirmed ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onNavigate({ target: 'pharmacy', openCart: true });
                                      setOpen(false);
                                    }}
                                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1 shrink-0"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>Open Cart</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={!med.inStock || med.stockQty <= 0}
                                    onClick={() => handleConfirmAddMedicine(turn.id, med)}
                                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1 shrink-0 disabled:opacity-50"
                                  >
                                    <ShoppingBag className="w-3.5 h-3.5" />
                                    <span>
                                      {turn.requiresConfirmation ? 'Confirm & Add' : 'Add to Cart'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {turn.navigationPayload && turn.navigationPayload.target !== 'none' && (
                        <button
                          type="button"
                          onClick={() => {
                            playTap();
                            onNavigate(turn.navigationPayload!);
                            setOpen(false);
                          }}
                          className="px-3.5 py-2 rounded-xl bg-sky-600/12 hover:bg-sky-600/20 border border-sky-500/25 text-sky-700 dark:text-sky-300 text-xs font-semibold flex items-center gap-1.5"
                        >
                          <span>
                            Open{' '}
                            {turn.navigationPayload.target === 'labs'
                              ? 'Labs & Scan Centres'
                              : turn.navigationPayload.target === 'packages'
                                ? 'Health Packages'
                                : turn.navigationPayload.target.charAt(0).toUpperCase() +
                                  turn.navigationPayload.target.slice(1)}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {(busy || transcribingAudio) && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl px-4 py-2.5 bg-white/80 dark:bg-white/10 border border-black/6 dark:border-white/12 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                      <span className="flex gap-1" aria-hidden="true">
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-bounce" />
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-bounce [animation-delay:120ms]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-bounce [animation-delay:240ms]" />
                      </span>
                      <span>
                        {transcribingAudio
                          ? 'Transcribing voice recording...'
                          : 'Checking verified MEDICARE PLUS records...'}
                      </span>
                    </div>
                  </div>
                )}
                <div ref={scrollEndRef} />
              </div>

              {/* Status, Listening Indicator & Privacy Disclaimer */}
              <div className="px-4 py-2.5 border-t border-black/6 dark:border-white/10 space-y-1.5 bg-white/30 dark:bg-white/[0.02]">
                {isListening && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-300">
                    <span className="flex items-center gap-2 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-rose-600 animate-ping" />
                      {listeningMode === 'recorder'
                        ? speechLang === 'ml'
                          ? 'ഓഡിയോ റെക്കോർഡ് ചെയ്യുന്നു — നിർത്തി ട്രാൻസ്ക്രൈബ് ചെയ്യാൻ Stop അമർത്തുക'
                          : 'Recording voice — tap Stop when finished speaking'
                        : speechLang === 'ml'
                          ? 'കേൾക്കുന്നു… സംസാരിക്കുക'
                          : 'Listening… speech fills the text box for review before sending'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void toggleMicrophone()}
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold shrink-0"
                    >
                      Stop
                    </button>
                  </div>
                )}

                {voiceCapturedHint && !isListening && textInput.trim() && (
                  <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300">
                    Voice transcript added below — edit if needed and tap Send to confirm.
                  </p>
                )}

                {micError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {micError}
                  </p>
                )}

                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>
                    Voice input always awaits your review before sending. Assistant does not diagnose or prescribe; calls 112/108 for emergencies.
                  </span>
                </p>
              </div>

              {/* Editable Composer + Microphone Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSubmitQuery(textInput);
                }}
                className="p-3.5 sm:p-4 border-t border-black/8 dark:border-white/10 flex items-end gap-2"
              >
                <button
                  type="button"
                  disabled={busy || transcribingAudio}
                  onClick={() => void toggleMicrophone()}
                  aria-label={isListening ? 'Stop voice capture' : 'Start voice capture'}
                  className={`min-h-[46px] min-w-[46px] rounded-2xl flex items-center justify-center transition-colors shrink-0 disabled:opacity-50 ${
                    isListening
                      ? 'bg-rose-600 text-white shadow-md shadow-rose-600/25'
                      : 'bg-sky-600 hover:bg-sky-500 text-white'
                  }`}
                >
                  {isListening ? (
                    listeningMode === 'recorder' ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : (
                      <MicOff className="w-5 h-5" />
                    )
                  ) : (
                    <Mic className="w-5 h-5" />
                  )}
                </button>
                <textarea
                  rows={1}
                  value={textInput}
                  onChange={(e) => {
                    setTextInput(e.target.value);
                    if (voiceCapturedHint && !e.target.value.trim()) {
                      setVoiceCapturedHint(false);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSubmitQuery(textInput);
                    }
                  }}
                  placeholder={
                    isListening
                      ? speechLang === 'ml'
                        ? 'സംസാരിക്കുക...'
                        : 'Listening... text will appear here'
                      : speechLang === 'ml'
                        ? 'മലയാളത്തിലോ ഇംഗ്ലീഷിലോ ചോദിക്കുക...'
                        : 'Ask in English or മലയാളം (review voice text before sending)...'
                  }
                  className="flex-1 liquid-glass-input rounded-2xl px-3.5 py-2.5 min-h-[46px] max-h-28 text-sm outline-none focus:ring-2 focus:ring-sky-500/40 resize-none"
                />
                <button
                  type="submit"
                  disabled={busy || transcribingAudio || !textInput.trim()}
                  aria-label="Send message"
                  className="min-h-[46px] px-4 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center gap-1.5 text-xs font-semibold disabled:opacity-40 shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
