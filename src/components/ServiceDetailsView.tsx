import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CreditCard,
  Download,
  FileText,
  MapPin,
  Phone,
  RotateCcw,
  ShieldCheck,
  UserRound,
  Wrench,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useServeon } from '../context/ServeonContext';
import type { BookingRecord } from '../types';
import {
  downloadBookingInvoice,
  downloadPaymentReceipt,
  formatINR,
} from '../utils/feedback';

interface ServiceDetailsViewProps {
  booking: BookingRecord;
  onBack: () => void;
  onPayNow: (booking: BookingRecord) => void;
  onBookAgain: (serviceId: string, subServiceName?: string) => void;
}

export const ServiceDetailsView: React.FC<ServiceDetailsViewProps> = ({
  booking,
  onBack,
  onPayNow,
  onBookAgain,
}) => {
  const {
    user,
    appliances,
    paymentTransactions,
    updateCustomerBookingMeta,
    playTap,
  } = useServeon();

  const [selectedApplianceId, setSelectedApplianceId] = useState(
    booking.applianceId || ''
  );
  const [savingApplianceLink, setSavingApplianceLink] = useState(false);

  const matchingTx = useMemo(() => {
    if (booking.transactionId) {
      return (
        paymentTransactions.find((t) => t.id === booking.transactionId) || null
      );
    }
    return paymentTransactions.find((t) => t.bookingId === booking.id) || null;
  }, [paymentTransactions, booking.transactionId, booking.id]);

  const userAppliances = useMemo(
    () => (user ? appliances.filter((a) => a.userId === user.uid) : []),
    [appliances, user]
  );

  const isPaid =
    booking.paymentStatus === 'paid' || booking.paymentStatus === 'successful';

  const handleLinkAppliance = async (nextAppId: string) => {
    setSelectedApplianceId(nextAppId);
    if (booking.isDemoPreview || !user) return;
    setSavingApplianceLink(true);
    try {
      await updateCustomerBookingMeta(booking.id, { applianceId: nextAppId });
    } finally {
      setSavingApplianceLink(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-5 pb-8 max-w-4xl mx-auto"
    >
      {/* Header Bar */}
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
            Bookings
          </button>
          <div>
            <p className="font-mono-num text-xs font-semibold text-sky-600 dark:text-sky-400">
              {booking.id} · {booking.invoiceNumber || `INV-${booking.id}`}
            </p>
            <h1 className="font-display font-bold text-xl sm:text-2xl">
              {booking.subServiceName}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playTap();
              downloadBookingInvoice(booking);
            }}
            className="min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Download Invoice
          </button>
          {matchingTx && (
            <button
              type="button"
              onClick={() => {
                playTap();
                downloadPaymentReceipt(
                  matchingTx,
                  `${booking.serviceName} · ${booking.subServiceName}`
                );
              }}
              className="min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              Receipt
            </button>
          )}
          {!booking.isDemoPreview &&
            !isPaid &&
            booking.status !== 'cancelled' && (
              <button
                type="button"
                onClick={() => {
                  playTap();
                  onPayNow(booking);
                }}
                className="min-h-[42px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <CreditCard className="w-3.5 h-3.5" />
                Pay {formatINR(booking.estimatedTotal)}
              </button>
            )}
        </div>
      </div>

      {/* Overview & Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Service Summary Card */}
        <div className="liquid-glass-strong rounded-3xl p-5 space-y-3">
          <h2 className="font-display font-bold text-base">Service Details</h2>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Category</span>
              <span className="font-semibold text-right">{booking.serviceName}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Unit / Scope</span>
              <span className="font-medium text-right">
                {booking.applianceOrCleaningType}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Schedule</span>
              <span className="font-mono-num text-right">
                {booking.preferredDate} · {booking.timeSlot}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-slate-500 dark:text-slate-400">Job Status</span>
              <span className="capitalize font-semibold text-sky-600 dark:text-sky-400">
                {booking.status.replace(/_/g, ' ')}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-black/5 dark:border-white/10 text-xs">
            <span className="text-slate-500 dark:text-slate-400 block mb-1">
              Customer Notes / Reported Issue
            </span>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              {booking.problemDescription}
            </p>
          </div>
        </div>

        {/* Billing & Payment Breakdown */}
        <div className="liquid-glass-strong rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base">
              Payment &amp; Invoice Breakdown
            </h2>
            <span
              className={`text-[11px] font-semibold capitalize px-2.5 py-1 rounded-xl ${
                isPaid
                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : booking.paymentStatus === 'refunded'
                  ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                  : booking.paymentStatus === 'failed'
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              {booking.paymentStatus}
            </span>
          </div>

          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                Minimum Base Charge
              </span>
              <span className="font-mono-num font-medium">
                {formatINR(booking.minimumPrice)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500 dark:text-slate-400">
                Additional Parts / Labor
              </span>
              <span className="font-mono-num font-medium">
                {formatINR(booking.additionalCharges)}
              </span>
            </div>
            {booking.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>Promo ({booking.promoCode || 'OFFER'})</span>
                <span className="font-mono-num font-medium">
                  -{formatINR(booking.discountAmount)}
                </span>
              </div>
            )}
            {(booking.memberDiscountAmount || 0) > 0 && (
              <div className="flex justify-between text-indigo-600 dark:text-indigo-400">
                <span>SERVEON PLUS Savings</span>
                <span className="font-mono-num font-medium">
                  -{formatINR(booking.memberDiscountAmount || 0)}
                </span>
              </div>
            )}
            <div className="pt-2 border-t border-black/5 dark:border-white/10 flex justify-between font-bold text-base">
              <span>Total Amount</span>
              <span className="font-mono-num text-sky-600 dark:text-sky-400">
                {formatINR(booking.estimatedTotal)}
              </span>
            </div>
          </div>

          {(booking.paymentMethod || booking.receiptNumber) && (
            <div className="pt-2 border-t border-black/5 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 space-y-0.5">
              {booking.paymentMethod && (
                <p>
                  Method:{' '}
                  <strong className="uppercase">
                    {booking.paymentMethod.replace(/_/g, ' ')}
                  </strong>
                </p>
              )}
              {booking.receiptNumber && (
                <p className="font-mono-num">Receipt #: {booking.receiptNumber}</p>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Technician, Parts Replaced & Warranty */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="liquid-glass rounded-3xl p-5 space-y-3">
          <h2 className="font-display font-bold text-base">Assigned Technician</h2>
          {booking.technicianName ? (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl overflow-hidden bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  {booking.technicianPhotoUrl ? (
                    <img
                      src={booking.technicianPhotoUrl}
                      alt={booking.technicianName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <UserRound className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <p className="font-semibold text-sm">{booking.technicianName}</p>
                  <p className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                    {booking.technicianPhone || 'Phone shared after dispatch'}
                  </p>
                </div>
              </div>
              {booking.technicianPhone && (
                <a
                  href={`tel:${booking.technicianPhone}`}
                  className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call
                </a>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Specialist assignment is in progress.
            </p>
          )}

          <div className="pt-2 border-t border-black/5 dark:border-white/10 text-xs space-y-1">
            <p className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              Service Address ({booking.addressLabel})
            </p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {booking.addressLine}, {booking.city}, {booking.district},{' '}
              {booking.state} — {booking.pincode}
              {booking.landmark ? ` (Near ${booking.landmark})` : ''}
            </p>
          </div>
        </div>

        <div className="liquid-glass rounded-3xl p-5 space-y-3">
          <h2 className="font-display font-bold text-base">
            Parts Replaced &amp; Service Warranty
          </h2>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="rounded-2xl bg-white/50 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3 flex items-start gap-2.5">
              <Wrench className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-xs">Parts / Consumables Replaced</p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {booking.partsReplaced || 'No spare parts replaced for this visit.'}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-xs">Warranty Coverage</p>
                <p className="text-xs text-slate-700 dark:text-slate-200 mt-0.5">
                  {booking.warrantyInfo || '30-Day SERVEON Workmanship Warranty'}
                </p>
              </div>
            </div>
          </div>

          {/* Link to Home Care Appliance */}
          {!booking.isDemoPreview && userAppliances.length > 0 && (
            <div className="pt-2 border-t border-black/5 dark:border-white/10 space-y-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                Link to SERVEON Home Care Appliance
              </label>
              <select
                disabled={savingApplianceLink}
                value={selectedApplianceId}
                onChange={(e) => void handleLinkAppliance(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl text-xs bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15 outline-none"
              >
                <option value="">Not linked to an appliance</option>
                {userAppliances.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.name} ({app.brand || app.category})
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* Book Again Action */}
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            playTap();
            onBookAgain(booking.serviceId, booking.subServiceName);
          }}
          className="min-h-[46px] px-5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold flex items-center gap-2"
        >
          <RotateCcw className="w-4 h-4" />
          Book This Service Again
        </button>
      </div>
    </motion.div>
  );
};
