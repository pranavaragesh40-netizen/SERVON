import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  MapPin,
  Navigation,
  Phone,
  ShieldAlert,
  Star,
  Truck,
  UserRound,
  Wrench,
} from 'lucide-react';
import { motion } from 'motion/react';
import { DIGIFEST_DEMO_BOOKINGS, DIGIFEST_DEMO_TECHNICIANS } from '../data/digifestDemoData';
import { useServeon } from '../context/ServeonContext';
import type { BookingRecord, BookingStatus, TechnicianProfile } from '../types';
import { formatINR } from '../utils/feedback';
import { LiveTrackingMap } from './LiveTrackingMap';

interface TechnicianDashboardViewProps {
  onBack: () => void;
}

const PROGRESS_FLOW: { status: BookingStatus; label: string }[] = [
  { status: 'assigned', label: 'Assigned' },
  { status: 'on_the_way', label: 'On The Way' },
  { status: 'arrived', label: 'Arrived' },
  { status: 'started', label: 'Work Started' },
  { status: 'completed', label: 'Completed' },
];

export const TechnicianDashboardView: React.FC<TechnicianDashboardViewProps> = ({
  onBack,
}) => {
  const {
    demoMode,
    myTechnicianProfile,
    technicianAssignedBookings,
    technicianUpdateJob,
    technicianSetAvailability,
    showToast,
    playTap,
  } = useServeon();

  const activeTech: TechnicianProfile | null = useMemo(() => {
    if (demoMode && !myTechnicianProfile) {
      return DIGIFEST_DEMO_TECHNICIANS[0];
    }
    return myTechnicianProfile;
  }, [demoMode, myTechnicianProfile]);

  const jobs: BookingRecord[] = useMemo(() => {
    if (demoMode && technicianAssignedBookings.length === 0) {
      return DIGIFEST_DEMO_BOOKINGS;
    }
    return technicianAssignedBookings;
  }, [demoMode, technicianAssignedBookings]);

  const [expandedMapId, setExpandedMapId] = useState<string | null>(null);
  const [partsDraft, setPartsDraft] = useState<Record<string, string>>({});
  const [quoteDraft, setQuoteDraft] = useState<
    Record<string, { amount: string; description: string }>
  >({});

  const handleDemoSafeStatusChange = async (
    booking: BookingRecord,
    nextStatus: BookingStatus
  ) => {
    playTap();
    if (booking.isDemoPreview) {
      showToast(`Demo Preview: Stage "${nextStatus.replace(/_/g, ' ')}" simulated for ${booking.id}.`);
      return;
    }
    await technicianUpdateJob(booking.id, { status: nextStatus });
  };

  const handleSaveParts = async (booking: BookingRecord) => {
    playTap();
    const text = (partsDraft[booking.id] ?? booking.partsReplaced ?? '').trim();
    if (booking.isDemoPreview) {
      showToast('Demo Preview: Parts note previewed (no real Firestore write).');
      return;
    }
    await technicianUpdateJob(booking.id, { partsReplaced: text });
  };

  const handleProposeExtraWork = async (booking: BookingRecord) => {
    playTap();
    const draft = quoteDraft[booking.id];
    const amt = Math.max(0, Number(draft?.amount) || 0);
    const desc = (draft?.description || '').trim();
    if (amt <= 0 || desc.length < 4) {
      showToast('Enter a valid extra charge amount (₹) and clear work description.');
      return;
    }
    if (booking.isDemoPreview) {
      showToast(`Demo Preview: Extra work quote of ${formatINR(amt)} submitted for customer approval.`);
      return;
    }
    await technicianUpdateJob(booking.id, {
      extraWorkQuote: {
        amount: amt,
        description: desc,
        status: 'pending',
        updatedAt: new Date().toISOString(),
      },
    });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6 pb-8 max-w-5xl mx-auto"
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
            Account
          </button>
          <div>
            <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
              Field Partner Operations
            </p>
            <h1 className="font-display font-bold text-xl sm:text-2xl">
              SERVEON Technician Portal
            </h1>
          </div>
        </div>
      </div>

      {!activeTech ? (
        <div className="liquid-glass rounded-3xl p-7 text-center space-y-3">
          <ShieldAlert className="w-10 h-10 text-amber-500 mx-auto" />
          <h2 className="font-display font-bold text-lg">
            No Technician Profile Linked to This Account
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Only verified technician emails registered by the SERVEON Admin receive assigned jobs and live GPS broadcast controls. You can preview this workflow anytime via DigiFest Demo Mode.
          </p>
        </div>
      ) : (
        <>
          {/* Technician Profile & Availability Switcher */}
          <section className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-sky-500/15 border border-white/60 dark:border-white/20 shrink-0 flex items-center justify-center">
                {activeTech.photoUrl ? (
                  <img
                    src={activeTech.photoUrl}
                    alt={activeTech.fullName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <UserRound className="w-8 h-8 text-sky-600" />
                )}
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display font-bold text-lg sm:text-xl">
                    {activeTech.fullName}
                  </h2>
                  {activeTech.verifiedByAdmin && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      Admin Verified
                    </span>
                  )}
                  {activeTech.isDemoSample && (
                    <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                      DEMO PARTNER
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  {activeTech.specialisation} · {activeTech.yearsExperience} yrs exp
                </p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 text-amber-500 font-mono-num font-semibold">
                    <Star className="w-3.5 h-3.5 fill-current" />
                    {activeTech.rating.toFixed(1)}
                  </span>
                  <span className="font-mono-num">
                    {activeTech.completedCount} completed jobs
                  </span>
                  <span>{activeTech.qualifications}</span>
                </div>
              </div>
            </div>

            <div className="space-y-1.5 shrink-0">
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Shift Availability Status
              </p>
              <div className="flex items-center gap-1.5 bg-white/50 dark:bg-white/5 p-1 rounded-2xl border border-black/5 dark:border-white/10">
                {(['available', 'on_job', 'offline'] as const).map((status) => {
                  const active = activeTech.availabilityStatus === status;
                  return (
                    <button
                      key={status}
                      type="button"
                      onClick={() => {
                        playTap();
                        if (activeTech.isDemoSample) {
                          showToast(`Demo Preview: Technician status "${status.replace('_', ' ')}".`);
                          return;
                        }
                        void technicianSetAvailability(activeTech.id, status);
                      }}
                      className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold capitalize transition-colors ${
                        active
                          ? status === 'available'
                            ? 'bg-emerald-600 text-white'
                            : status === 'on_job'
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-600 text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {status.replace('_', ' ')}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Assigned Jobs */}
          <section className="space-y-4">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              Assigned Doorstep Jobs ({jobs.length})
            </h2>

            {jobs.length === 0 ? (
              <div className="liquid-glass rounded-3xl p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No jobs assigned to {activeTech.email} right now.
              </div>
            ) : (
              <div className="space-y-4">
                {jobs.map((job) => {
                  const isMapOpen = expandedMapId === job.id;
                  const qDraft = quoteDraft[job.id] || {
                    amount: String(job.extraWorkQuote?.amount || ''),
                    description: job.extraWorkQuote?.description || '',
                  };
                  return (
                    <div
                      key={job.id}
                      className="liquid-glass-strong rounded-3xl p-5 space-y-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-xs font-bold text-sky-600 dark:text-sky-400">
                              {job.id}
                            </span>
                            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-xl bg-sky-500/15 text-sky-700 dark:text-sky-300 capitalize">
                              {job.status.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <h3 className="font-display font-bold text-lg">
                            {job.subServiceName} ({job.applianceOrCleaningType})
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-300">
                            Customer: <strong>{job.customerName}</strong> ·{' '}
                            <span className="font-mono-num">{job.customerPhone}</span>
                          </p>
                          <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                            {job.addressLine}, {job.city} — {job.pincode}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Reported Issue: {job.problemDescription}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <span className="font-mono-num font-bold text-lg">
                            {formatINR(job.estimatedTotal)}
                          </span>
                          <div className="flex items-center gap-2">
                            <a
                              href={`tel:${job.customerPhone}`}
                              className="min-h-[38px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              Call Customer
                            </a>
                            {!['completed', 'cancelled'].includes(job.status) && (
                              <button
                                type="button"
                                onClick={() => {
                                  playTap();
                                  setExpandedMapId(isMapOpen ? null : job.id);
                                }}
                                className="min-h-[38px] px-3 rounded-xl bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 text-xs font-semibold flex items-center gap-1"
                              >
                                <Navigation className="w-3.5 h-3.5" />
                                {isMapOpen ? 'Hide GPS' : 'GPS & Route'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Stage Progression Buttons */}
                      {!['completed', 'cancelled'].includes(job.status) && (
                        <div className="space-y-1.5 pt-2 border-t border-black/5 dark:border-white/10">
                          <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            Update Service Stage:
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {PROGRESS_FLOW.map((step) => {
                              const current = job.status === step.status;
                              return (
                                <button
                                  key={step.status}
                                  type="button"
                                  onClick={() =>
                                    void handleDemoSafeStatusChange(job, step.status)
                                  }
                                  className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors ${
                                    current
                                      ? 'bg-sky-600 text-white border-sky-600'
                                      : 'bg-white/60 dark:bg-white/5 border-black/10 dark:border-white/15 hover:bg-white dark:hover:bg-white/15'
                                  }`}
                                >
                                  {step.status === 'on_the_way' ? (
                                    <Truck className="w-3.5 h-3.5" />
                                  ) : step.status === 'completed' ? (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  ) : (
                                    <Wrench className="w-3.5 h-3.5" />
                                  )}
                                  {step.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {isMapOpen && <LiveTrackingMap booking={job} />}

                      {/* Parts & Extra Work Quote Proposal */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-black/5 dark:border-white/10">
                        <div className="space-y-2">
                          <label className="text-xs font-semibold block">
                            Parts Replaced / Work Log
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={partsDraft[job.id] ?? job.partsReplaced ?? ''}
                              onChange={(e) =>
                                setPartsDraft((prev) => ({
                                  ...prev,
                                  [job.id]: e.target.value,
                                }))
                              }
                              placeholder="e.g. Replaced 45uF Capacitor & Drain Elbow"
                              className="flex-1 min-h-[40px] px-3 rounded-xl text-xs bg-white/65 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveParts(job)}
                              className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shrink-0"
                            >
                              Save Log
                            </button>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-semibold">
                              Propose Extra Spare / Repair Quote
                            </label>
                            {job.extraWorkQuote && job.extraWorkQuote.status !== 'none' && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-lg uppercase ${
                                  job.extraWorkQuote.status === 'approved'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                    : job.extraWorkQuote.status === 'rejected'
                                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                Customer: {job.extraWorkQuote.status}
                              </span>
                            )}
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2">
                            <input
                              type="number"
                              min={1}
                              value={qDraft.amount}
                              onChange={(e) =>
                                setQuoteDraft((prev) => ({
                                  ...prev,
                                  [job.id]: { ...qDraft, amount: e.target.value },
                                }))
                              }
                              placeholder="₹ Amount"
                              className="sm:w-28 min-h-[40px] px-3 rounded-xl text-xs bg-white/65 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                            />
                            <input
                              type="text"
                              value={qDraft.description}
                              onChange={(e) =>
                                setQuoteDraft((prev) => ({
                                  ...prev,
                                  [job.id]: { ...qDraft, description: e.target.value },
                                }))
                              }
                              placeholder="Reason (requires customer approval)"
                              className="flex-1 min-h-[40px] px-3 rounded-xl text-xs bg-white/65 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => void handleProposeExtraWork(job)}
                              className="min-h-[40px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shrink-0"
                            >
                              Send Quote
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </motion.div>
  );
};
