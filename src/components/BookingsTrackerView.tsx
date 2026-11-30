import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Crown,
  Download,
  FileText,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  Truck,
  UserCheck,
  UserRound,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { DEMO_TRACKING_BOOKING } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import type {
  BookingRecord,
  BookingStatus,
  DoctorAppointment,
  PaymentTransaction,
} from '../types';
import {
  downloadBookingInvoice,
  downloadPaymentReceipt,
  formatINR,
} from '../utils/feedback';
import { LiveTrackingMap } from './LiveTrackingMap';
import { PaymentCheckoutModal } from './PaymentCheckoutModal';
import { ServiceDetailsView } from './ServiceDetailsView';

interface BookingsTrackerViewProps {
  initialBookingId?: string | null;
  onBookNew: () => void;
  onOpenDoctorFinder?: () => void;
  onBookAgain?: (serviceId: string, subServiceName?: string) => void;
}

type BookingFilterTab = 'all' | 'active' | 'upcoming' | 'completed' | 'cancelled';

const STAGES: {
  key: BookingStatus;
  label: string;
  sublabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    key: 'received',
    label: 'Booking confirmed',
    sublabel: 'Request logged & slot locked',
    icon: ClipboardCheck,
  },
  {
    key: 'assigned',
    label: 'Technician assigned',
    sublabel: 'Verified specialist allocated',
    icon: UserCheck,
  },
  {
    key: 'on_the_way',
    label: 'Technician travelling',
    sublabel: 'En route to your doorstep',
    icon: Truck,
  },
  {
    key: 'arrived',
    label: 'Technician arrived',
    sublabel: 'Specialist at your doorstep',
    icon: MapPin,
  },
  {
    key: 'started',
    label: 'Service in progress',
    sublabel: 'Inspection & work underway',
    icon: Wrench,
  },
  {
    key: 'completed',
    label: 'Service completed',
    sublabel: 'Quality check & final wrap-up',
    icon: CheckCircle2,
  },
];

function stageIndex(status: BookingStatus): number {
  const idx = STAGES.findIndex((s) => s.key === status);
  return idx === -1 ? 0 : idx;
}

export const BookingsTrackerView: React.FC<BookingsTrackerViewProps> = ({
  initialBookingId,
  onBookNew,
  onOpenDoctorFinder,
  onBookAgain,
}) => {
  const {
    user,
    bookings,
    doctorAppointments,
    paymentTransactions,
    services,
    cancelBooking,
    cancelDoctorAppointment,
    submitBookingReview,
    setSignInOpen,
    playTap,
  } = useServeon();

  const [filter, setFilter] = useState<BookingFilterTab>('all');
  const [selectedId, setSelectedId] = useState<string | null>(initialBookingId || null);
  const [showDemoPreview, setShowDemoPreview] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [payingBooking, setPayingBooking] = useState<BookingRecord | null>(null);
  const [payingAppointment, setPayingAppointment] = useState<DoctorAppointment | null>(null);
  const [detailsBookingId, setDetailsBookingId] = useState<string | null>(null);

  const [ratingValue, setRatingValue] = useState(5);
  const [reviewInput, setReviewInput] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (filter === 'completed') return b.status === 'completed';
      if (filter === 'cancelled') return b.status === 'cancelled';
      if (filter === 'active') return !['completed', 'cancelled'].includes(b.status);
      if (filter === 'upcoming') {
        return (
          !['completed', 'cancelled'].includes(b.status) &&
          (b.preferredDate || '') >= todayIso
        );
      }
      return true;
    });
  }, [bookings, filter, todayIso]);

  const activeBooking: BookingRecord | null = useMemo(() => {
    if (showDemoPreview) return DEMO_TRACKING_BOOKING;
    if (selectedId) {
      const found = bookings.find((b) => b.id === selectedId);
      if (found) return found;
    }
    return filteredBookings[0] || bookings[0] || null;
  }, [bookings, filteredBookings, selectedId, showDemoPreview]);

  const detailsBooking: BookingRecord | null = useMemo(() => {
    if (!detailsBookingId) return null;
    if (detailsBookingId === DEMO_TRACKING_BOOKING.id && showDemoPreview) {
      return DEMO_TRACKING_BOOKING;
    }
    return bookings.find((b) => b.id === detailsBookingId) || null;
  }, [detailsBookingId, bookings, showDemoPreview]);

  const currentStage = activeBooking ? stageIndex(activeBooking.status) : 0;
  const progressPercent =
    activeBooking?.status === 'cancelled'
      ? 0
      : Math.round(((currentStage + 1) / STAGES.length) * 100);

  const handleReviewSubmit = async (booking: BookingRecord) => {
    setSubmittingReview(true);
    try {
      await submitBookingReview(booking, ratingValue, reviewInput);
      setReviewInput('');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (detailsBooking) {
    return (
      <>
        <ServiceDetailsView
          booking={detailsBooking}
          onBack={() => setDetailsBookingId(null)}
          onPayNow={(b) => setPayingBooking(b)}
          onBookAgain={(serviceId, subName) => {
            setDetailsBookingId(null);
            if (onBookAgain) {
              onBookAgain(serviceId, subName);
            } else if (services.some((s) => s.id === serviceId)) {
              onBookNew();
            } else {
              onBookNew();
            }
          }}
        />
        <AnimatePresence>
          {payingBooking && (
            <PaymentCheckoutModal
              booking={payingBooking}
              onClose={() => setPayingBooking(null)}
            />
          )}
        </AnimatePresence>
      </>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6 pb-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-2">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            Bookings, Live Tracking &amp; History
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            6-stage technician GPS tracking, itemized invoices &amp; service records
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            playTap();
            onBookNew();
          }}
          className="min-h-[44px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold self-start sm:self-auto transition-colors"
        >
          Book Another Service
        </button>
      </div>

      {/* History & Tracker Filter Tabs */}
      <div className="liquid-glass rounded-2xl p-1.5 grid grid-cols-3 sm:grid-cols-5 gap-1.5 max-w-2xl">
        {(
          [
            { id: 'all', label: `All (${bookings.length})` },
            { id: 'active', label: 'Active' },
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'completed', label: 'Completed' },
            { id: 'cancelled', label: 'Cancelled' },
          ] as { id: BookingFilterTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              playTap();
              setShowDemoPreview(false);
              setFilter(t.id);
            }}
            className={`min-h-[42px] px-2 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
              filter === t.id && !showDemoPreview
                ? 'bg-white/90 dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Empty / Guest State with Clear Demo Preview Option */}
      {bookings.length === 0 && !showDemoPreview ? (
        <div className="liquid-glass rounded-3xl p-7 sm:p-9 text-center space-y-4">
          <div className="w-14 h-14 rounded-3xl mx-auto bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
            <Navigation className="w-7 h-7" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="font-display font-bold text-xl">
              {user ? 'No real bookings yet' : 'Sign in to view your bookings & history'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {user
                ? 'Book any home appliance or cleaning service to track live technician arrival, payments, and invoices here.'
                : 'Your confirmed SERVEON bookings, live map tracking, and invoices are synced securely to your account.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {!user && (
              <button
                type="button"
                onClick={() => setSignInOpen(true)}
                className="min-h-[46px] px-5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold"
              >
                Sign In with Google
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                playTap();
                onBookNew();
              }}
              className="min-h-[46px] px-5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold"
            >
              Book a Service
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                setShowDemoPreview(true);
              }}
              className="min-h-[46px] px-5 rounded-2xl bg-white/65 dark:bg-white/10 border border-black/5 dark:border-white/15 text-sm font-semibold"
            >
              Preview 6-Stage Tracker (Demo)
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Bookings List / Service History Column */}
          <div className="lg:col-span-5 space-y-3">
            {showDemoPreview ? (
              <div className="liquid-glass rounded-3xl p-4 border-amber-500/40 space-y-2">
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  Sample Demo Preview · Not a real booking
                </p>
                <p className="text-sm font-semibold">
                  {DEMO_TRACKING_BOOKING.subServiceName}
                </p>
                <button
                  type="button"
                  onClick={() => setShowDemoPreview(false)}
                  className="text-xs font-semibold text-sky-600 dark:text-sky-400"
                >
                  Exit Demo Preview
                </button>
              </div>
            ) : filteredBookings.length > 0 ? (
              filteredBookings.map((b) => {
                const isSelected = activeBooking?.id === b.id;
                const isPaid =
                  b.paymentStatus === 'paid' || b.paymentStatus === 'successful';
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      playTap();
                      setSelectedId(b.id);
                    }}
                    className={`w-full text-left liquid-glass rounded-3xl p-4 space-y-2 transition-all ${
                      isSelected
                        ? 'ring-2 ring-sky-500'
                        : 'hover:bg-white/80 dark:hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-semibold text-sky-600 dark:text-sky-400">
                        {b.id}
                      </span>
                      <span className="text-xs font-medium capitalize text-slate-600 dark:text-slate-300">
                        {b.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="font-display font-semibold text-base">
                      {b.subServiceName}
                    </p>
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-num">
                        {b.preferredDate} · {b.timeSlot}
                      </span>
                      <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                        {formatINR(b.estimatedTotal)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] pt-1 border-t border-black/5 dark:border-white/10">
                      <span
                        className={`font-semibold capitalize ${
                          isPaid
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : b.paymentStatus === 'failed'
                              ? 'text-rose-600 dark:text-rose-400'
                              : b.paymentStatus === 'refunded'
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {b.paymentStatus === 'failed'
                          ? 'Payment Failed — Unpaid'
                          : `Payment: ${b.paymentStatus}`}
                      </span>
                      <span className="font-mono-num text-slate-500 dark:text-slate-400">
                        {b.invoiceNumber || `INV-${b.id}`}
                      </span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="liquid-glass rounded-3xl p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No {filter} bookings found.
              </div>
            )}
          </div>

          {/* 6-Stage Animated Tracker + Live Map + Invoice Detail */}
          {activeBooking && (
            <div className="lg:col-span-7 liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-6 space-y-6">
              {activeBooking.isDemoPreview && (
                <div className="rounded-2xl bg-amber-500/12 border border-amber-500/30 px-4 py-2.5 text-xs font-medium text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
                  <span>Sample Demo Tracker Preview (No real order placed)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowDemoPreview(false);
                      onBookNew();
                    }}
                    className="underline font-semibold shrink-0"
                  >
                    Book Real Service
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono-num text-xs font-semibold text-sky-600 dark:text-sky-400">
                    {activeBooking.id} · {activeBooking.invoiceNumber || `INV-${activeBooking.id}`}
                  </p>
                  <h2 className="font-display font-bold text-xl sm:text-2xl mt-0.5">
                    {activeBooking.subServiceName}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {activeBooking.serviceName} · {activeBooking.applianceOrCleaningType}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-500 dark:text-slate-400 block">
                    Total Amount
                  </span>
                  <span className="font-mono-num font-bold text-xl">
                    {formatINR(activeBooking.estimatedTotal)}
                  </span>
                  <span
                    className={`block text-[11px] capitalize font-semibold ${
                      activeBooking.paymentStatus === 'failed'
                        ? 'text-rose-600 dark:text-rose-400'
                        : activeBooking.paymentStatus === 'paid' ||
                            activeBooking.paymentStatus === 'successful'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-sky-600 dark:text-sky-400'
                    }`}
                  >
                    {activeBooking.paymentStatus === 'failed'
                      ? 'Payment Failed — Unpaid'
                      : `Payment: ${activeBooking.paymentStatus}`}
                  </span>
                </div>
              </div>

              {/* Quick Actions Bar: View Details, Download Invoice, Pay Now */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setDetailsBookingId(activeBooking.id);
                  }}
                  className="min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5 hover:bg-white dark:hover:bg-white/20"
                >
                  <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  Service Details &amp; Warranty
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    downloadBookingInvoice(activeBooking);
                  }}
                  className="min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5 hover:bg-white dark:hover:bg-white/20"
                >
                  <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  Download Invoice
                </button>
                {!activeBooking.isDemoPreview &&
                  activeBooking.status !== 'cancelled' &&
                  activeBooking.paymentStatus !== 'paid' &&
                  activeBooking.paymentStatus !== 'successful' &&
                  activeBooking.paymentStatus !== 'refunded' && (
                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        setPayingBooking(activeBooking);
                      }}
                      className={`min-h-[42px] px-4 rounded-2xl text-white text-xs font-semibold flex items-center gap-1.5 shadow-md ${
                        activeBooking.paymentStatus === 'failed'
                          ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/20'
                          : 'bg-sky-600 hover:bg-sky-500 shadow-sky-600/20'
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      {activeBooking.paymentStatus === 'failed'
                        ? 'Retry Payment'
                        : 'Pay Now / Options'}
                    </button>
                  )}
              </div>

              {/* Live Technician Map & Route (active bookings only) */}
              <LiveTrackingMap booking={activeBooking} />

              {/* Service Location Details */}
              <div className="rounded-2xl bg-white/50 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3.5 text-xs space-y-1">
                <p className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  Service Location ({activeBooking.addressLabel})
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeBooking.addressLine}
                  {activeBooking.city ? `, ${activeBooking.city}` : ''}
                  {activeBooking.district ? `, ${activeBooking.district}` : ''}
                  {activeBooking.state ? `, ${activeBooking.state}` : ''} —{' '}
                  <span className="font-mono-num">{activeBooking.pincode}</span>
                  {activeBooking.landmark ? ` (Near ${activeBooking.landmark})` : ''}
                </p>
              </div>

              {/* 6-Stage Animated Progress Track */}
              {activeBooking.status === 'cancelled' ? (
                <div className="rounded-2xl bg-rose-500/12 border border-rose-500/25 p-4 text-sm text-rose-600 dark:text-rose-300 font-medium">
                  This booking was cancelled. No charges were billed.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">Live Service Progress</span>
                    <span className="font-mono-num text-sky-600 dark:text-sky-400 font-semibold">
                      Stage {currentStage + 1} of {STAGES.length}
                    </span>
                  </div>

                  {/* Animated Bar */}
                  <div className="h-2.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progressPercent}%` }}
                      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                      className="h-full rounded-full bg-gradient-to-r from-sky-500 via-blue-500 to-emerald-400"
                    />
                  </div>

                  {/* 6 Stages List */}
                  <div className="space-y-2.5 pt-1">
                    {STAGES.map((stage, idx) => {
                      const Icon = stage.icon;
                      const done = idx < currentStage || activeBooking.status === 'completed';
                      const current = idx === currentStage && activeBooking.status !== 'completed';
                      return (
                        <div
                          key={stage.key}
                          className={`rounded-2xl p-3.5 border flex items-center gap-3.5 transition-all ${
                            current
                              ? 'bg-sky-500/12 border-sky-500/40'
                              : done
                              ? 'bg-emerald-500/10 border-emerald-500/25'
                              : 'bg-white/35 dark:bg-white/5 border-black/5 dark:border-white/10 opacity-65'
                          }`}
                        >
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                              current
                                ? 'bg-sky-600 text-white shadow-md shadow-sky-600/30'
                                : done
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-200/70 dark:bg-white/10 text-slate-500'
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold">{stage.label}</p>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {stage.sublabel}
                            </p>
                          </div>
                          {current && (
                            <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400 shrink-0">
                              In Progress
                            </span>
                          )}
                          {done && (
                            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                              Done
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Assigned Technician Info with Profile Photo */}
              {activeBooking.technicianName && (
                <div className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl overflow-hidden bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 border border-white/60 dark:border-white/15">
                      {activeBooking.technicianPhotoUrl ? (
                        <img
                          src={activeBooking.technicianPhotoUrl}
                          alt={activeBooking.technicianName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserRound className="w-6 h-6" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Assigned Specialist
                      </p>
                      <p className="font-semibold text-sm truncate">
                        {activeBooking.technicianName}
                      </p>
                      {activeBooking.technicianPhone && (
                        <p className="font-mono-num text-xs text-slate-600 dark:text-slate-300">
                          {activeBooking.technicianPhone}
                        </p>
                      )}
                    </div>
                  </div>
                  {activeBooking.technicianPhone && (
                    <a
                      href={`tel:${activeBooking.technicianPhone}`}
                      className="min-h-[44px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      Call
                    </a>
                  )}
                </div>
              )}

              {/* Parts Replaced, Warranty & Billing Transparency */}
              {(activeBooking.additionalCharges > 0 ||
                (activeBooking.memberDiscountAmount || 0) > 0 ||
                activeBooking.partsReplaced ||
                activeBooking.warrantyInfo) && (
                <div className="rounded-2xl bg-sky-500/10 border border-sky-500/20 p-4 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span>Minimum Base Price</span>
                    <span className="font-mono-num">{formatINR(activeBooking.minimumPrice)}</span>
                  </div>
                  {activeBooking.additionalCharges > 0 && (
                    <div className="flex justify-between">
                      <span>Approved Additional Parts / Labor</span>
                      <span className="font-mono-num">
                        +{formatINR(activeBooking.additionalCharges)}
                      </span>
                    </div>
                  )}
                  {activeBooking.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                      <span>Promo Discount</span>
                      <span className="font-mono-num">
                        -{formatINR(activeBooking.discountAmount)}
                      </span>
                    </div>
                  )}
                  {(activeBooking.memberDiscountAmount || 0) > 0 && (
                    <div className="flex justify-between text-indigo-600 dark:text-indigo-400">
                      <span>SERVEON PLUS Member Savings</span>
                      <span className="font-mono-num">
                        -{formatINR(activeBooking.memberDiscountAmount || 0)}
                      </span>
                    </div>
                  )}
                  {activeBooking.partsReplaced && (
                    <p className="pt-1 border-t border-black/5 dark:border-white/10">
                      <strong>Parts Replaced:</strong> {activeBooking.partsReplaced}
                    </p>
                  )}
                  {activeBooking.warrantyInfo && (
                    <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      {activeBooking.warrantyInfo}
                    </p>
                  )}
                </div>
              )}

              {/* Actions: Cancel or Rate Completed */}
              {!activeBooking.isDemoPreview &&
                ['received', 'assigned', 'on_the_way'].includes(activeBooking.status) && (
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setConfirmCancelId(activeBooking.id);
                    }}
                    className="w-full min-h-[44px] rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 text-sm font-semibold transition-colors"
                  >
                    Cancel Booking
                  </button>
                )}

              {!activeBooking.isDemoPreview &&
                activeBooking.status === 'completed' &&
                activeBooking.rating === 0 && (
                  <div className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      <p className="text-sm font-semibold">Rate your experience</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setRatingValue(star)}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center"
                          aria-label={`Rate ${star} stars`}
                        >
                          <Star
                            className={`w-6 h-6 ${
                              star <= ratingValue
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-400'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={reviewInput}
                      onChange={(e) => setReviewInput(e.target.value)}
                      placeholder="Share feedback on punctuality & workmanship..."
                      className="w-full rounded-xl p-3 text-sm bg-white/70 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                    />
                    <button
                      type="button"
                      disabled={submittingReview}
                      onClick={() => void handleReviewSubmit(activeBooking)}
                      className="min-h-[44px] px-5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                    >
                      {submittingReview ? 'Submitting...' : 'Submit Review'}
                    </button>
                  </div>
                )}

              {activeBooking.rating > 0 && (
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-4 space-y-1">
                  <div className="flex items-center gap-1 text-amber-500 text-xs font-semibold">
                    <Star className="w-4 h-4 fill-current" />
                    Rated {activeBooking.rating}/5
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    {activeBooking.reviewText}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Hospital Doctor Appointments Section */}
      {(doctorAppointments.length > 0 || onOpenDoctorFinder) && (
        <section className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg sm:text-xl flex items-center gap-2">
                <Stethoscope className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                Hospital Doctor Appointments ({doctorAppointments.length})
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Appointments booked via AI Smart Doctor Finder with verified Kerala specialists
              </p>
            </div>
            {onOpenDoctorFinder && (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  onOpenDoctorFinder();
                }}
                className="min-h-[42px] px-4 rounded-2xl liquid-glass text-xs font-semibold hover:bg-white/80 dark:hover:bg-white/15"
              >
                Find a Doctor
              </button>
            )}
          </div>

          {doctorAppointments.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {doctorAppointments.map((apt) => {
                const isAptPaid =
                  apt.paymentStatus === 'paid' || apt.paymentStatus === 'successful';
                const canPayApt =
                  apt.status !== 'cancelled' &&
                  !isAptPaid &&
                  apt.paymentStatus !== 'refunded' &&
                  apt.refundStatus !== 'refunded';
                const matchedTx = apt.transactionId
                  ? paymentTransactions.find((t) => t.id === apt.transactionId)
                  : undefined;

                const buildReceiptTx = (): PaymentTransaction =>
                  matchedTx || {
                    id: apt.transactionId || apt.id,
                    userId: apt.userId,
                    bookingId: apt.id,
                    purpose: 'doctor_appointment',
                    membershipPlanId: '',
                    method: apt.paymentMethod || 'upi',
                    serviceCharge: apt.originalFeeINR || apt.consultationFeeINR,
                    additionalCharges: 0,
                    discountAmount: apt.memberDiscountINR || 0,
                    finalAmount: apt.consultationFeeINR,
                    currency: 'INR',
                    status: isAptPaid
                      ? 'successful'
                      : apt.paymentStatus === 'refunded'
                        ? 'refunded'
                        : apt.paymentStatus === 'failed'
                          ? 'failed'
                          : 'pending',
                    gateway:
                      apt.paymentMethod === 'pay_at_hospital'
                        ? 'pay_at_hospital'
                        : 'razorpay',
                    gatewayOrderId: '',
                    gatewayPaymentId: '',
                    receiptNumber: apt.receiptNumber || `RCPT-${apt.id}`,
                    customerName: apt.patientName,
                    customerEmail: apt.patientEmail,
                    refundAmount: apt.refundStatus === 'refunded' ? apt.consultationFeeINR : 0,
                    refundReason: apt.refundStatus === 'refunded' ? 'Refunded consultation fee' : '',
                  };

                return (
                  <div
                    key={apt.id}
                    className="liquid-glass rounded-3xl p-4 sm:p-5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono-num text-xs font-semibold text-sky-600 dark:text-sky-400">
                          {apt.id} · {apt.speciality}
                        </p>
                        <h3 className="font-display font-bold text-base mt-0.5">
                          {apt.doctorName}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {apt.hospitalName} · {apt.district}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          apt.status === 'confirmed'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {apt.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold capitalize ${
                          isAptPaid
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : apt.paymentStatus === 'failed'
                              ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                              : apt.paymentStatus === 'refunded' || apt.refundStatus === 'refunded'
                                ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {apt.refundStatus === 'refunded'
                          ? 'Refunded'
                          : apt.paymentStatus === 'failed'
                            ? 'Payment Failed — Unpaid'
                            : `Fee: ${apt.paymentStatus || 'pending'}`}
                      </span>
                      {apt.plusDiscountApplied && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full plus-gold-badge font-bold">
                          <Crown className="w-3 h-3" />
                          PLUS Saved {formatINR(apt.memberDiscountINR || 0)}
                        </span>
                      )}
                      {apt.priorityApplied && (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-semibold">
                          Priority Slot
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/5 dark:border-white/10 text-xs">
                      <span className="font-mono-num">
                        {apt.appointmentDate} · {apt.appointmentTime} ·{' '}
                        <span className="font-sans font-medium text-sky-700 dark:text-sky-300">
                          {apt.consultationMode || 'In-Person Hospital Visit'}
                        </span>
                      </span>
                      <span className="font-mono-num font-bold">
                        {formatINR(apt.consultationFeeINR)}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {canPayApt && (
                        <button
                          type="button"
                          onClick={() => {
                            playTap();
                            setPayingAppointment(apt);
                          }}
                          className={`min-h-[38px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-1.5 ${
                            apt.paymentStatus === 'failed'
                              ? 'bg-rose-600 hover:bg-rose-500'
                              : 'bg-sky-600 hover:bg-sky-500'
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          {apt.paymentStatus === 'failed'
                            ? 'Retry Payment'
                            : 'Pay Consultation Fee'}
                        </button>
                      )}
                      {apt.transactionId && (
                        <button
                          type="button"
                          onClick={() => {
                            playTap();
                            downloadPaymentReceipt(
                              buildReceiptTx(),
                              `${apt.doctorName} · ${apt.hospitalName}`
                            );
                          }}
                          className="min-h-[38px] px-3.5 rounded-xl bg-white/70 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                          Download Receipt
                        </button>
                      )}
                      <a
                        href={`tel:${apt.hospitalPhone}`}
                        className="min-h-[38px] px-3.5 rounded-xl bg-white/70 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        Call Hospital
                      </a>
                      {apt.status === 'confirmed' && (
                        <button
                          type="button"
                          onClick={() => void cancelDoctorAppointment(apt.id)}
                          className="min-h-[38px] px-3.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs font-semibold"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Payment Options Checkout Modal */}
      <AnimatePresence>
        {(payingBooking || payingAppointment) && (
          <PaymentCheckoutModal
            booking={payingBooking || undefined}
            doctorAppointment={payingAppointment || undefined}
            onClose={() => {
              setPayingBooking(null);
              setPayingAppointment(null);
            }}
          />
        )}
      </AnimatePresence>

      {/* Glass Cancel Confirmation Modal */}
      <AnimatePresence>
        {confirmCancelId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setConfirmCancelId(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-3xl max-w-sm w-full p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg">Cancel Booking?</h3>
                <button
                  type="button"
                  onClick={() => setConfirmCancelId(null)}
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Are you sure you want to cancel booking <strong className="font-mono-num">{confirmCancelId}</strong>? You can rebook anytime.
              </p>
              <div className="flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setConfirmCancelId(null)}
                  className="flex-1 min-h-[44px] rounded-2xl bg-white/70 dark:bg-white/10 font-semibold text-sm"
                >
                  Keep Booking
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const id = confirmCancelId;
                    setConfirmCancelId(null);
                    await cancelBooking(id);
                  }}
                  className="flex-1 min-h-[44px] rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm"
                >
                  Yes, Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
