import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  FileUp,
  Loader2,
  RotateCcw,
  ScanText,
  Search,
  ShieldAlert,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { createWorker, OEM, type Page, type Worker } from 'tesseract.js';
import type { RxVerificationRecord } from '../types';
import { compressImageFile } from '../utils/feedback';

export interface VerifiedPrescriptionResult {
  searchQuery: string;
  imageDataUrl: string;
  fileName: string;
  verifiedNote: string;
  rxVerification: RxVerificationRecord;
}

interface PrescriptionReaderModalProps {
  isOpen: boolean;
  initialImageUrl?: string;
  initialFileName?: string;
  onClose: () => void;
  onVerifiedSearch: (result: VerifiedPrescriptionResult) => void;
}

type FieldKey = 'medicineName' | 'strength' | 'dosage' | 'frequency' | 'duration';

interface FieldSpec {
  key: FieldKey;
  label: string;
  placeholder: string;
  checkLabel: string;
}

const VERIFICATION_FIELDS: FieldSpec[] = [
  {
    key: 'medicineName',
    label: 'Medicine name',
    placeholder: 'Type exact medicine name seen on photo',
    checkLabel: 'Verified medicine name against original photo',
  },
  {
    key: 'strength',
    label: 'Strength',
    placeholder: 'e.g. 500 mg, 650 mg, 5 ml',
    checkLabel: 'Verified strength against original photo',
  },
  {
    key: 'dosage',
    label: 'Dosage',
    placeholder: 'e.g. 1 tablet, 1 capsule, 10 ml',
    checkLabel: 'Verified dosage against original photo',
  },
  {
    key: 'frequency',
    label: 'Frequency',
    placeholder: 'e.g. Twice daily after meals',
    checkLabel: 'Verified frequency against original photo',
  },
  {
    key: 'duration',
    label: 'Duration',
    placeholder: 'e.g. 5 days, 1 week',
    checkLabel: 'Verified duration against original photo',
  },
];

const EMPTY_FIELDS: Record<FieldKey, string> = {
  medicineName: '',
  strength: '',
  dosage: '',
  frequency: '',
  duration: '',
};

const EMPTY_CHECKS: Record<FieldKey, boolean> = {
  medicineName: false,
  strength: false,
  dosage: false,
  frequency: false,
  duration: false,
};

const LOW_CONFIDENCE_THRESHOLD = 75;
const MAX_FIRESTORE_DATA_URL_BYTES = 340000;

function formatOcrDraftWithConfidenceFlags(page: Page): {
  draftText: string;
  flaggedCount: number;
  totalWords: number;
} {
  if (!page.blocks || page.blocks.length === 0) {
    return {
      draftText: (page.text || '').trim(),
      flaggedCount: 0,
      totalWords: 0,
    };
  }

  let flaggedCount = 0;
  let totalWords = 0;
  const lineOutputs: string[] = [];

  for (const block of page.blocks) {
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        const tokens: string[] = [];
        for (const word of line.words || []) {
          const clean = (word.text || '').trim();
          if (!clean) continue;
          totalWords += 1;
          if (word.confidence < LOW_CONFIDENCE_THRESHOLD) {
            flaggedCount += 1;
            tokens.push(`[CHECK: ${clean}]`);
          } else {
            tokens.push(clean);
          }
        }
        if (tokens.length > 0) {
          lineOutputs.push(tokens.join(' '));
        }
      }
    }
  }

  const joined = lineOutputs.join('\n').trim();
  return {
    draftText: joined || (page.text || '').trim(),
    flaggedCount,
    totalWords,
  };
}

function downscaleCanvasToFirestoreSafeJpeg(canvas: HTMLCanvasElement): string {
  const qualities = [0.78, 0.65, 0.52];
  for (const q of qualities) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= MAX_FIRESTORE_DATA_URL_BYTES) {
      return url;
    }
  }
  return canvas.toDataURL('image/jpeg', 0.42);
}

export const PrescriptionReaderModal: React.FC<PrescriptionReaderModalProps> = ({
  isOpen,
  initialImageUrl = '',
  initialFileName = '',
  onClose,
  onVerifiedSearch,
}) => {
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [zoomed, setZoomed] = useState(false);

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // OCR state (draft only; never auto-fills manual verification fields)
  const [ocrRunning, setOcrRunning] = useState(false);
  const [ocrStatusLabel, setOcrStatusLabel] = useState('');
  const [ocrProgressPct, setOcrProgressPct] = useState(0);
  const [ocrDraft, setOcrDraft] = useState('');
  const [ocrFlaggedCount, setOcrFlaggedCount] = useState(0);
  const [ocrTotalWords, setOcrTotalWords] = useState(0);
  const [ocrError, setOcrError] = useState('');
  const workerRef = useRef<Worker | null>(null);
  const ocrRunIdRef = useRef(0);

  // Manual verification fields — always initialized blank and never auto-filled from OCR
  const [fields, setFields] = useState<Record<FieldKey, string>>({ ...EMPTY_FIELDS });
  const [checks, setChecks] = useState<Record<FieldKey, boolean>>({ ...EMPTY_CHECKS });

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraStarting(false);
  }, []);

  const terminateOcrWorker = useCallback(async () => {
    ocrRunIdRef.current += 1;
    const activeWorker = workerRef.current;
    workerRef.current = null;
    if (activeWorker) {
      try {
        await activeWorker.terminate();
      } catch {
        // Ignore worker teardown errors
      }
    }
    setOcrRunning(false);
  }, []);

  const resetVerificationForm = useCallback(() => {
    setFields({ ...EMPTY_FIELDS });
    setChecks({ ...EMPTY_CHECKS });
  }, []);

  const runBrowserOcr = useCallback(
    async (dataUrl: string) => {
      if (!dataUrl) return;
      await terminateOcrWorker();
      const runId = ocrRunIdRef.current + 1;
      ocrRunIdRef.current = runId;

      setOcrRunning(true);
      setOcrError('');
      setOcrDraft('');
      setOcrFlaggedCount(0);
      setOcrTotalWords(0);
      setOcrProgressPct(5);
      setOcrStatusLabel('Initializing browser OCR engine...');

      try {
        const worker = await createWorker('eng', OEM.LSTM_ONLY, {
          logger: (msg) => {
            if (ocrRunIdRef.current !== runId) return;
            const pct = Math.min(99, Math.max(5, Math.round((msg.progress || 0) * 100)));
            setOcrProgressPct(pct);
            if (msg.status === 'loading tesseract core') {
              setOcrStatusLabel('Loading OCR runtime in browser...');
            } else if (msg.status === 'loading language traineddata') {
              setOcrStatusLabel('Loading English OCR dictionary...');
            } else if (msg.status === 'recognizing text') {
              setOcrStatusLabel(`Reading prescription text (${pct}%)...`);
            } else if (msg.status) {
              setOcrStatusLabel(msg.status);
            }
          },
        });

        if (ocrRunIdRef.current !== runId) {
          await worker.terminate();
          return;
        }
        workerRef.current = worker;

        const result = await worker.recognize(
          dataUrl,
          { rotateAuto: true },
          { text: true, blocks: true }
        );

        if (ocrRunIdRef.current !== runId) {
          await worker.terminate();
          return;
        }

        const formatted = formatOcrDraftWithConfidenceFlags(result.data);
        setOcrDraft(formatted.draftText);
        setOcrFlaggedCount(formatted.flaggedCount);
        setOcrTotalWords(formatted.totalWords);
        setOcrProgressPct(100);
        setOcrStatusLabel('Draft complete — verify manually against original image');
        await worker.terminate();
        if (workerRef.current === worker) {
          workerRef.current = null;
        }
      } catch (err) {
        if (ocrRunIdRef.current !== runId) return;
        setOcrError(
          err instanceof Error
            ? `Browser OCR could not process this photo (${err.message}). Read directly from the original photo below.`
            : 'Browser OCR could not process this photo. Read directly from the original photo below.'
        );
      } finally {
        if (ocrRunIdRef.current === runId) {
          setOcrRunning(false);
        }
      }
    },
    [terminateOcrWorker]
  );

  // Sync open/close lifecycle without touching localStorage
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      void terminateOcrWorker();
      return;
    }

    resetVerificationForm();
    setCameraError('');
    setOcrError('');
    setOcrDraft('');
    setOcrFlaggedCount(0);
    setOcrTotalWords(0);
    setZoomed(false);

    if (initialImageUrl) {
      setImageDataUrl(initialImageUrl);
      setFileName(initialFileName || 'prescription.jpg');
      void runBrowserOcr(initialImageUrl);
    } else {
      setImageDataUrl('');
      setFileName('');
    }
  }, [
    isOpen,
    initialImageUrl,
    initialFileName,
    stopCamera,
    terminateOcrWorker,
    resetVerificationForm,
    runBrowserOcr,
  ]);

  // Attach MediaStream to <video> whenever camera becomes active
  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => {
        // Autoplay fallback handled by muted + playsInline
      });
    }
  }, [cameraActive]);

  // Clean teardown on component unmount
  useEffect(() => {
    return () => {
      stopCamera();
      void terminateOcrWorker();
    };
  }, [stopCamera, terminateOcrWorker]);

  const handleOpenCamera = async () => {
    setCameraError('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        'Live camera access is unavailable in this browser context. Use "Upload Photo" to select a prescription image from your device.'
      );
      return;
    }

    setCameraStarting(true);
    stopCamera();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1600 },
          height: { ideal: 1200 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraError(
          'Camera permission was denied. Allow camera access in your browser settings or use "Upload Photo".'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraError('No camera was detected on this device. Use "Upload Photo" instead.');
      } else {
        setCameraError(
          'Unable to start camera here (HTTPS or localhost is required). Use "Upload Photo" instead.'
        );
      }
    } finally {
      setCameraStarting(false);
    }
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera stream is still warming up. Wait a moment and capture again.');
      return;
    }

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('Unable to capture image frame. Try "Upload Photo" instead.');
      return;
    }

    ctx.drawImage(video, 0, 0, width, height);
    const dataUrl = downscaleCanvasToFirestoreSafeJpeg(canvas);
    stopCamera();
    resetVerificationForm();
    setZoomed(false);
    setImageDataUrl(dataUrl);
    setFileName(`rx-camera-${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.jpg`);
    void runBrowserOcr(dataUrl);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCameraError('');
    stopCamera();

    try {
      let compressed = await compressImageFile(file, 960, 0.72);
      if (compressed.length > MAX_FIRESTORE_DATA_URL_BYTES) {
        compressed = await compressImageFile(file, 760, 0.56);
      }
      resetVerificationForm();
      setZoomed(false);
      setImageDataUrl(compressed);
      setFileName(file.name);
      void runBrowserOcr(compressed);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'Unable to read the selected prescription image.'
      );
    }
  };

  const hasUnresolvedCheckMarker = useMemo(
    () => VERIFICATION_FIELDS.some((f) => fields[f.key].includes('[CHECK:')),
    [fields]
  );

  const allFieldsFilled = useMemo(
    () =>
      VERIFICATION_FIELDS.every((f) => fields[f.key].trim().length > 0) &&
      !hasUnresolvedCheckMarker,
    [fields, hasUnresolvedCheckMarker]
  );

  const allChecksComplete = useMemo(
    () => VERIFICATION_FIELDS.every((f) => checks[f.key]),
    [checks]
  );

  const remainingChecksCount = useMemo(
    () =>
      VERIFICATION_FIELDS.filter(
        (f) =>
          fields[f.key].trim().length === 0 ||
          fields[f.key].includes('[CHECK:') ||
          !checks[f.key]
      ).length,
    [fields, checks]
  );

  const canProceed = Boolean(imageDataUrl) && allFieldsFilled && allChecksComplete;

  const handleConfirmVerifiedSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canProceed) return;

    const cleanMed = fields.medicineName.trim().slice(0, 150);
    const cleanStrength = fields.strength.trim().slice(0, 120);
    const cleanDosage = fields.dosage.trim().slice(0, 120);
    const cleanFrequency = fields.frequency.trim().slice(0, 120);
    const cleanDuration = fields.duration.trim().slice(0, 120);

    const noteParts = [
      `Rx Verified: ${cleanMed}`,
      cleanStrength,
      cleanDosage,
      cleanFrequency,
      cleanDuration,
    ].filter(Boolean);
    const verifiedNote = noteParts.join(' · ').slice(0, 300);

    onVerifiedSearch({
      searchQuery: cleanMed,
      imageDataUrl,
      fileName: fileName || 'prescription-verified.jpg',
      verifiedNote,
      rxVerification: {
        medicineName: cleanMed,
        strength: cleanStrength,
        dosage: cleanDosage,
        frequency: cleanFrequency,
        duration: cleanDuration,
        checkedMedicineName: true,
        checkedStrength: true,
        checkedDosage: true,
        checkedFrequency: true,
        checkedDuration: true,
        ocrDraftText: ocrDraft.slice(0, 4000),
        ocrFlaggedWordsCount: ocrFlaggedCount,
        reviewedAgainstOriginal: true,
        pharmacistOrPrescriberCheckStatus: 'pending_review',
        verifiedAtIso: new Date().toISOString(),
      },
    });
  };

  const flaggedCheckTokens = useMemo(() => {
    if (!ocrDraft) return [];
    const matches = ocrDraft.match(/\[CHECK:\s[^\]]+\]/g) || [];
    return Array.from(new Set(matches)).slice(0, 12);
  }, [ocrDraft]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ y: 28, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 28, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="rx-reader-title"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-black/10 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-sky-600/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <ScanText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 id="rx-reader-title" className="font-display text-lg font-bold truncate">
                    Prescription Photo Reader &amp; Verification
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                    Browser-only OCR draft · Compare every detail against the original photo
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close prescription reader"
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              {/* Capture / Upload Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-black/10 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={cameraStarting}
                    onClick={() => void handleOpenCamera()}
                    className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 min-h-[42px] whitespace-nowrap shrink-0 transition-colors"
                  >
                    {cameraStarting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Camera className="w-4 h-4" />
                    )}
                    <span>{cameraActive ? 'Restart Camera' : 'Take Photo (Camera)'}</span>
                  </button>

                  <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 hover:border-sky-500/40 text-xs sm:text-sm font-semibold flex items-center gap-2 min-h-[42px] whitespace-nowrap shrink-0 transition-colors">
                    <FileUp className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>Upload Photo</span>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={(e) => void handleUploadFile(e)}
                      className="hidden"
                    />
                  </label>
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Processed locally in your browser · Photo is not saved to device storage
                </p>
              </div>

              {cameraError && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-100">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{cameraError}</p>
                </div>
              )}

              {/* Live Rear-Camera Viewfinder */}
              {cameraActive && (
                <div className="rounded-2xl overflow-hidden bg-slate-950 border border-white/15 space-y-3 p-3">
                  <div className="relative rounded-xl overflow-hidden bg-black aspect-[4/3] max-h-[380px] mx-auto flex items-center justify-center">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      autoPlay
                      className="w-full h-full object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={handleCapturePhoto}
                      className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold flex items-center gap-2 min-h-[44px]"
                    >
                      <Camera className="w-4 h-4" />
                      Capture Prescription Photo
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-medium min-h-[44px]"
                    >
                      Cancel Camera
                    </button>
                  </div>
                </div>
              )}

              {/* Empty Prompt Before Photo Selection */}
              {!imageDataUrl && !cameraActive && (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/40 dark:bg-white/5 p-8 text-center space-y-3">
                  <Camera className="w-10 h-10 mx-auto text-sky-600 dark:text-sky-400" />
                  <h3 className="font-display font-bold text-base">
                    Capture or upload a clear prescription photo
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
                    Use good lighting and hold your phone steady over the printed or handwritten prescription. Browser OCR creates a rough reading draft while keeping your original photo visible side-by-side for manual verification.
                  </p>
                </div>
              )}

              {/* Persistent Photo + OCR Draft + Manual Verification Split */}
              {imageDataUrl && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  {/* Persistent Original Photo Column */}
                  <div className="lg:col-span-5 lg:sticky lg:top-0 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        Original Prescription Photo
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setZoomed((z) => !z)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center gap-1"
                        >
                          {zoomed ? (
                            <>
                              <ZoomOut className="w-3.5 h-3.5" />
                              <span>Fit</span>
                            </>
                          ) : (
                            <>
                              <ZoomIn className="w-3.5 h-3.5" />
                              <span>Zoom</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={ocrRunning}
                          onClick={() => void runBrowserOcr(imageDataUrl)}
                          className="px-2.5 py-1.5 rounded-lg bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Re-read</span>
                        </button>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-black/10 dark:border-white/15 bg-white dark:bg-slate-950 overflow-auto max-h-[340px] lg:max-h-[520px] p-2">
                      <img
                        src={imageDataUrl}
                        alt="Original uploaded prescription kept visible for manual comparison"
                        className={
                          zoomed
                            ? 'w-[165%] max-w-none h-auto object-contain mx-auto'
                            : 'w-full h-auto max-h-[310px] lg:max-h-[490px] object-contain mx-auto'
                        }
                      />
                    </div>
                    {fileName && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Source: {fileName}
                      </p>
                    )}
                  </div>

                  {/* OCR Draft & Mandatory 5-Field Verification Column */}
                  <div className="lg:col-span-7 space-y-5">
                    {/* Medical Safety Disclaimer */}
                    <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-950 dark:text-amber-100">
                      <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1 leading-relaxed">
                        <p className="font-bold">
                          Handwriting &amp; OCR Safety Notice
                        </p>
                        <p>
                          Automated OCR frequently misreads doctor handwriting, units (mg vs mcg), and abbreviations. Words marked{' '}
                          <span className="font-mono font-semibold">[CHECK: ...]</span> had low recognition confidence. Nothing is auto-filled — read the original photo yourself before confirming each field.
                        </p>
                      </div>
                    </div>

                    {/* Editable OCR Draft Box (Reference Only — Never Auto-Fills Order Fields) */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="rx-ocr-draft-textarea"
                          className="text-xs font-bold text-slate-700 dark:text-slate-200"
                        >
                          Editable OCR Draft (Text-Recognition Output — Unverified)
                        </label>
                        {!ocrRunning && ocrTotalWords > 0 && (
                          <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                            {ocrTotalWords} word(s) scanned · {ocrFlaggedCount} flagged [CHECK]
                          </span>
                        )}
                      </div>

                      {ocrRunning ? (
                        <div className="p-4 rounded-2xl bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/10 space-y-2">
                          <div className="flex items-center justify-between text-xs font-medium">
                            <span className="flex items-center gap-2">
                              <Loader2 className="w-4 h-4 animate-spin text-sky-600 dark:text-sky-400" />
                              {ocrStatusLabel}
                            </span>
                            <span className="font-mono-num font-bold">{ocrProgressPct}%</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-sky-600 transition-all duration-150"
                              style={{ width: `${ocrProgressPct}%` }}
                            />
                          </div>
                        </div>
                      ) : ocrError ? (
                        <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 text-xs text-rose-700 dark:text-rose-200">
                          {ocrError}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {flaggedCheckTokens.length > 0 && (
                            <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-900 dark:text-amber-100 flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold">Low-confidence tokens:</span>
                              {flaggedCheckTokens.map((tok) => (
                                <span
                                  key={tok}
                                  className="px-1.5 py-0.5 rounded bg-amber-200/80 dark:bg-amber-500/30 font-mono font-semibold"
                                >
                                  {tok}
                                </span>
                              ))}
                            </div>
                          )}
                          <textarea
                            id="rx-ocr-draft-textarea"
                            value={ocrDraft}
                            onChange={(e) => setOcrDraft(e.target.value)}
                            rows={5}
                            placeholder="No readable text detected automatically — edit draft notes here or read directly from the original photo."
                            className="w-full liquid-glass-input rounded-2xl p-3.5 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-sky-500/40 resize-y"
                          />
                        </div>
                      )}
                    </div>

                    {/* 5 Separate Blank Verification Inputs + Individual Checkboxes */}
                    <form onSubmit={handleConfirmVerifiedSearch} className="space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-sm sm:text-base font-bold">
                          Manual Entry &amp; Photo Verification
                        </h3>
                        <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                          {5 - remainingChecksCount} / 5 verified
                        </span>
                      </div>

                      <div className="space-y-3">
                        {VERIFICATION_FIELDS.map((field) => {
                          const value = fields[field.key];
                          const isChecked = checks[field.key];
                          const inputId = `rx-field-${field.key}`;
                          const checkId = `rx-check-${field.key}`;

                          return (
                            <div
                              key={field.key}
                              className="p-3.5 rounded-2xl bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/10 space-y-2.5"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                <label
                                  htmlFor={inputId}
                                  className="text-xs font-bold text-slate-800 dark:text-slate-100 sm:w-32 shrink-0"
                                >
                                  {field.label}
                                </label>
                                <input
                                  id={inputId}
                                  type="text"
                                  value={value}
                                  onChange={(e) => {
                                    const next = e.target.value;
                                    setFields((prev) => ({ ...prev, [field.key]: next }));
                                    if (!next.trim() && checks[field.key]) {
                                      setChecks((prev) => ({ ...prev, [field.key]: false }));
                                    }
                                  }}
                                  placeholder={field.placeholder}
                                  autoComplete="off"
                                  className="flex-1 liquid-glass-input rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-sky-500/40"
                                />
                              </div>

                              <label
                                htmlFor={checkId}
                                className="flex items-center gap-2.5 cursor-pointer select-none text-xs text-slate-700 dark:text-slate-200"
                              >
                                <input
                                  id={checkId}
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={(e) =>
                                    setChecks((prev) => ({
                                      ...prev,
                                      [field.key]: e.target.checked,
                                    }))
                                  }
                                  className="w-4 h-4 rounded border-slate-400 text-sky-600 focus:ring-sky-500 shrink-0"
                                />
                                <span>{field.checkLabel}</span>
                              </label>
                            </div>
                          );
                        })}
                      </div>

                      {/* Footer Action Gate */}
                      <div className="pt-2 border-t border-black/10 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {hasUnresolvedCheckMarker
                            ? 'Replace any unresolved [CHECK: ...] markers with verified text read directly from the original photo.'
                            : canProceed
                              ? 'All 5 fields verified. Attaches this verified prescription for pharmacist check and searches MEDICARE PLUS Pharmacy without auto-ordering.'
                              : `Complete all 5 blank fields and tick all 5 verification checkboxes (${remainingChecksCount} remaining).`}
                        </p>
                        <button
                          type="submit"
                          disabled={!canProceed}
                          className="px-5 py-3 rounded-2xl bg-sky-600 hover:bg-sky-500 disabled:bg-slate-400/50 disabled:cursor-not-allowed text-white text-sm font-semibold flex items-center justify-center gap-2 min-h-[46px] whitespace-nowrap shrink-0 transition-colors"
                        >
                          {canProceed ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <Search className="w-4 h-4" />
                          )}
                          <span>Confirm Rx &amp; Search Medicine</span>
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
