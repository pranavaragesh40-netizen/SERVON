import React, { useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Compass,
  LogOut,
  MapPin,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useServeon } from '../context/ServeonContext';

export type DemoTourStepId =
  | 'diagnosis'
  | 'estimator'
  | 'tracking'
  | 'homecare'
  | 'warranty'
  | 'admin';

interface DigiFestDemoBarProps {
  onNavigateTourStep: (step: DemoTourStepId) => void;
}

const TOUR_STEPS: {
  id: DemoTourStepId;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'diagnosis',
    title: '1. SERVEON Smart Diagnosis',
    subtitle: 'Symptom triage, photo upload & AI safety analysis before booking.',
    icon: Stethoscope,
  },
  {
    id: 'estimator',
    title: '2. Instant Price Estimator',
    subtitle: 'Transparent upfront breakdown with SERVEON PLUS member discounts.',
    icon: Calculator,
  },
  {
    id: 'tracking',
    title: '3. Dynamic Map Zoom & Tracking',
    subtitle: 'Auto-zoom dual-marker GPS framing + 6-stage tracker & extra quote.',
    icon: MapPin,
  },
  {
    id: 'homecare',
    title: '4. Home Health Score & Passport',
    subtitle: '0–100 appliance health score, linked service history & passport export.',
    icon: Sparkles,
  },
  {
    id: 'warranty',
    title: '5. Verified Digital Warranty',
    subtitle: 'Admin-issued warranty certificate tied to completed jobs & parts.',
    icon: ShieldCheck,
  },
  {
    id: 'admin',
    title: '6. Operations & SVG Analytics',
    subtitle: 'Admin booking trends, revenue analytics, technician & warranty controls.',
    icon: Wrench,
  },
];

export const DigiFestDemoBar: React.FC<DigiFestDemoBarProps> = ({
  onNavigateTourStep,
}) => {
  const { demoMode, setDemoMode, demoRole, setDemoRole, playTap, showToast } =
    useServeon();
  const [tourOpen, setTourOpen] = useState(false);

  if (!demoMode) return null;

  return (
    <>
      <div className="sticky top-[62px] z-25 px-3 sm:px-6 pb-1">
        <div className="max-w-6xl mx-auto rounded-2xl bg-gradient-to-r from-indigo-600/90 via-sky-600/90 to-emerald-600/90 backdrop-blur-md text-white px-3.5 py-2 shadow-lg flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-lg bg-white/20 font-bold tracking-wide text-[10px] uppercase">
              DEMO MODE · SAMPLE DATA
            </span>
            <span className="hidden md:inline opacity-90">
              Showcasing DigiFest ecosystem features without modifying live Firestore data.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center bg-black/20 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setDemoRole('customer');
                  showToast('Demo Role: Customer view active');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  demoRole === 'customer'
                    ? 'bg-white text-slate-900'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                Customer
              </button>
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setDemoRole('technician');
                  showToast('Demo Role: Verified Technician portal active');
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                  demoRole === 'technician'
                    ? 'bg-white text-slate-900'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                <UserCheck className="w-3 h-3" />
                Technician
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                playTap();
                setTourOpen(true);
              }}
              className="min-h-[32px] px-3 rounded-xl bg-white text-slate-900 font-bold text-[11px] flex items-center gap-1 hover:bg-sky-50"
            >
              <Compass className="w-3.5 h-3.5 text-sky-600" />
              Guided Tour
            </button>

            <button
              type="button"
              onClick={() => {
                playTap();
                setDemoMode(false);
                showToast('Exited DigiFest Demo Mode.');
              }}
              className="min-h-[32px] px-2.5 rounded-xl bg-black/25 hover:bg-black/40 text-white font-semibold text-[11px] flex items-center gap-1"
            >
              <LogOut className="w-3 h-3" />
              Exit Demo
            </button>
          </div>
        </div>
      </div>

      {/* Guided Tour Modal */}
      <AnimatePresence>
        {tourOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setTourOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-bold text-lg">
                    SERVEON DigiFest Guided Tour
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Jump directly to any ecosystem capability using isolated sample data
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTourOpen(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-2.5">
                {TOUR_STEPS.map((step) => {
                  const Icon = step.icon;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => {
                        playTap();
                        setTourOpen(false);
                        onNavigateTourStep(step.id);
                      }}
                      className="w-full rounded-2xl bg-white/65 dark:bg-white/5 hover:bg-white dark:hover:bg-white/15 border border-black/5 dark:border-white/15 p-3.5 flex items-center justify-between gap-3 text-left transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                          <Icon className="w-4.5 h-4.5" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-bold text-sm">
                            {step.title}
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            {step.subtitle}
                          </p>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
