import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  FileText,
  MapPin,
  Phone,
  Pill,
  ShieldCheck,
  Stethoscope,
  X,
  XCircle,
} from 'lucide-react';
import { VERIFIED_KERALA_DOCTORS, buildDoctorSlots } from '../data/keralaDoctors';
import { ORDER_STAGE_STEPS } from '../data/pharmacyCatalog';
import { useServeon } from '../context/ServeonContext';
import type { DoctorAppointment, MedicineOrder } from '../types';
import {
  downloadMedicineOrderInvoice,
  downloadPaymentReceipt,
  formatINR,
} from '../utils/feedback';
import { PaymentCheckoutModal } from './PaymentCheckoutModal';
import { BrandLogo } from './BrandLogo';

interface OrdersTrackerViewProps {
  initialOrderId?: string | null;
  autoOpenPayOrderId?: string | null;
  onClearAutoPay?: () => void;
  onBrowsePharmacy: () => void;
  onOpenDoctorFinder: () => void;
}

export const OrdersTrackerView: React.FC<OrdersTrackerViewProps> = ({
  initialOrderId,
  autoOpenPayOrderId,
  onClearAutoPay,
  onBrowsePharmacy,
  onOpenDoctorFinder,
}) => {
  const {
    user,
    setSignInOpen,
    medicineOrders,
    doctorAppointments,
    paymentTransactions,
    cancelMedicineOrder,
    rescheduleDoctorAppointment,
    cancelDoctorAppointment,
    appointmentRemindersEnabled,
    sendAppointmentReminderPreview,
    playTap,
    showToast,
  } = useServeon();

  const [section, setSection] = useState<'medicines' | 'doctors'>('medicines');
  const [payingOrder, setPayingOrder] = useState<MedicineOrder | null>(null);
  const [payingAppointment, setPayingAppointment] = useState<DoctorAppointment | null>(null);
  const [expandedRxOrderId, setExpandedRxOrderId] = useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<DoctorAppointment | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [rescheduleBusy, setRescheduleBusy] = useState(false);

  const groupedAppointments = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const upcoming: DoctorAppointment[] = [];
    const pastOrCancelled: DoctorAppointment[] = [];
    for (const apt of doctorAppointments) {
      if (apt.status === 'confirmed' && apt.appointmentDate >= todayIso) {
        upcoming.push(apt);
      } else {
        pastOrCancelled.push(apt);
      }
    }
    upcoming.sort((a, b) => a.appointmentDate.localeCompare(b.appointmentDate));
    return { upcoming, pastOrCancelled };
  }, [doctorAppointments]);

  const rescheduleSlots = useMemo(() => {
    if (!rescheduleTarget) return [];
    const matchedDoc = VERIFIED_KERALA_DOCTORS.find((d) => d.id === rescheduleTarget.doctorId);
    if (!matchedDoc) return [];
    return buildDoctorSlots(matchedDoc);
  }, [rescheduleTarget]);

  useEffect(() => {
    if (autoOpenPayOrderId) {
      const matched = medicineOrders.find((o) => o.id === autoOpenPayOrderId);
      if (matched && matched.paymentStatus !== 'paid' && matched.paymentStatus !== 'successful') {
        setPayingOrder(matched);
      }
      onClearAutoPay?.();
    }
  }, [autoOpenPayOrderId, medicineOrders, onClearAutoPay]);

  if (!user) {
    return (
      <div className="liquid-glass-strong rounded-2xl p-8 text-center space-y-4">
        <ClipboardList className="w-12 h-12 mx-auto text-sky-600 dark:text-sky-400" />
        <h2 className="font-display text-2xl font-bold">Track Your Medicine Orders &amp; Visits</h2>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
          Sign in with Google to view live 5-stage medicine delivery progress, pharmacist prescription approvals, and doctor consultations.
        </p>
        <button
          type="button"
          onClick={() => setSignInOpen(true)}
          className="liquid-glass-button text-white px-6 py-3 rounded-xl text-sm font-semibold"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-6">
      {/* Header + Sub-tabs */}
      <section className="liquid-glass-strong rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300 mb-1">
            <BrandLogo size="xs" />
            <span>MEDICARE PLUS</span>
          </div>
          <h1 className="font-display text-2xl font-bold">Orders &amp; Appointments</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Live pharmacist verification, medicine dispatch status, and hospital visits
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              playTap();
              setSection('medicines');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
              section === 'medicines'
                ? 'bg-sky-600 text-white'
                : 'bg-white/60 dark:bg-white/10 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Pill className="w-3.5 h-3.5" />
            <span>Medicines ({medicineOrders.length})</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playTap();
              setSection('doctors');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
              section === 'doctors'
                ? 'bg-sky-600 text-white'
                : 'bg-white/60 dark:bg-white/10 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5" />
            <span>Doctors ({doctorAppointments.length})</span>
          </button>
        </div>
      </section>

      {section === 'medicines' ? (
        medicineOrders.length === 0 ? (
          <div className="liquid-glass rounded-2xl p-10 text-center space-y-3">
            <Pill className="w-10 h-10 mx-auto text-slate-400" />
            <h3 className="font-display font-bold text-lg">No medicine orders yet</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Order OTC or prescription medicines from verified licensed Kerala pharmacies.
            </p>
            <button
              type="button"
              onClick={onBrowsePharmacy}
              className="liquid-glass-button text-white px-5 py-2.5 rounded-xl text-xs font-semibold"
            >
              Browse MEDICARE PLUS Pharmacy
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {medicineOrders.map((order) => {
              const stageIdx = ORDER_STAGE_STEPS.findIndex((s) => s.id === order.status);
              const isTerminalBad =
                order.status === 'cancelled' || order.status === 'rejected';
              const isPaid =
                order.paymentStatus === 'paid' || order.paymentStatus === 'successful';
              const matchedTx = paymentTransactions.find(
                (t) =>
                  (t.bookingId === order.id || t.id === order.transactionId) &&
                  t.status === 'successful'
              );
              const isFocused = initialOrderId === order.id;

              return (
                <article
                  key={order.id}
                  className={`liquid-glass rounded-2xl p-5 space-y-4 ${
                    isFocused ? 'ring-2 ring-sky-500' : ''
                  }`}
                >
                  {/* Order Top Row */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono-num text-slate-500 dark:text-slate-400">
                        <span className="font-bold text-slate-800 dark:text-slate-100">
                          {order.id}
                        </span>
                        <span>·</span>
                        <span>{order.estimatedDeliveryLabel}</span>
                      </div>
                      <h3 className="font-display font-bold text-base mt-0.5 flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-sky-600 shrink-0" />
                        <span>{order.pharmacyName}</span>
                      </h3>
                      <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                        Drug License: {order.pharmacyLicenseNo}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="font-display font-bold text-xl font-mono-num">
                        {formatINR(order.finalAmountINR)}
                      </p>
                      <p
                        className={`text-xs font-semibold ${
                          isPaid
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : order.paymentStatus === 'refunded'
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : order.paymentStatus === 'failed'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {isPaid
                          ? `Paid (${(order.paymentMethod || 'online').replace(/_/g, ' ').toUpperCase()})`
                          : order.paymentStatus === 'refunded'
                            ? 'Refunded'
                            : order.paymentStatus === 'failed'
                              ? 'Payment Failed — Retry'
                              : order.paymentMethod === 'cash'
                                ? 'Cash on Delivery Confirmed'
                                : 'Payment Pending'}
                      </p>
                    </div>
                  </div>

                  {/* 5-Stage Progress Stepper */}
                  {isTerminalBad ? (
                    <div className="p-3 rounded-2xl bg-rose-500/12 border border-rose-500/25 flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>
                        Order {order.status === 'rejected' ? 'Rejected by Pharmacist' : 'Cancelled'}
                        {order.pharmacistReviewNote ? ` — ${order.pharmacistReviewNote}` : ''}
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-5 gap-1.5 pt-1">
                      {ORDER_STAGE_STEPS.map((step, idx) => {
                        const reached = stageIdx >= idx;
                        return (
                          <div key={step.id} className="space-y-1.5">
                            <div
                              className={`h-2 rounded-full transition-colors ${
                                reached
                                  ? 'bg-emerald-500'
                                  : 'bg-slate-300/60 dark:bg-white/15'
                              }`}
                            />
                            <p
                              className={`text-[10px] leading-tight font-medium ${
                                reached
                                  ? 'text-slate-900 dark:text-slate-100 font-semibold'
                                  : 'text-slate-400'
                              }`}
                            >
                              {step.shortLabel}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Pharmacist Rx Review Status */}
                  {order.prescriptionRequired && (
                    <div className="p-3.5 rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-sky-600" />
                          <span>
                            Pharmacist Rx Review:{' '}
                            <strong className="capitalize">
                              {order.pharmacistReviewStatus.replace(/_/g, ' ')}
                            </strong>
                          </span>
                        </span>
                        {order.prescriptionImageUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRxOrderId((id) => (id === order.id ? null : order.id))
                            }
                            className="text-sky-600 dark:text-sky-400 font-semibold hover:underline"
                          >
                            {expandedRxOrderId === order.id ? 'Hide Rx Photo' : 'View Rx Photo'}
                          </button>
                        )}
                      </div>
                      {order.pharmacistName && (
                        <p className="text-slate-600 dark:text-slate-300 font-mono-num">
                          Reviewed by {order.pharmacistName} · Pharmacist Reg #: {order.pharmacistLicenseNo}
                        </p>
                      )}
                      {order.pharmacistReviewNote && (
                        <p className="text-slate-600 dark:text-slate-300">
                          Note: {order.pharmacistReviewNote}
                        </p>
                      )}
                      {order.rxVerification && (
                        <div className="rounded-xl bg-emerald-500/8 border border-emerald-500/20 px-3 py-2 text-[11px] text-slate-700 dark:text-slate-200 space-y-0.5">
                          <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                            5-Field Customer Check Completed
                          </p>
                          <p>
                            {order.rxVerification.medicineName} · {order.rxVerification.strength} · {order.rxVerification.dosage} · {order.rxVerification.frequency} · {order.rxVerification.duration}
                          </p>
                        </div>
                      )}
                      {expandedRxOrderId === order.id && order.prescriptionImageUrl && (
                        <img
                          src={order.prescriptionImageUrl}
                          alt="Uploaded prescription"
                          className="max-h-48 rounded-xl border border-black/10 dark:border-white/15 object-contain bg-white"
                        />
                      )}
                    </div>
                  )}

                  {/* Items & Delivery Address */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1">
                      <p className="font-semibold text-slate-500">Medicines Ordered</p>
                      {order.items.map((item) => (
                        <div
                          key={item.medicineId}
                          className="flex justify-between gap-2 text-slate-700 dark:text-slate-200"
                        >
                          <span className="truncate">
                            {item.quantity} × {item.name} ({item.packSize})
                          </span>
                          <span className="font-mono-num shrink-0 font-semibold">
                            {formatINR(item.lineTotal)}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1">
                      <p className="font-semibold text-slate-500">Deliver To</p>
                      <p className="flex items-start gap-1.5 text-slate-700 dark:text-slate-200">
                        <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                        <span>
                          {order.customerName} · {order.addressLine}, {order.city},{' '}
                          {order.district} — {order.pincode}
                        </span>
                      </p>
                      <p className="text-slate-500 font-mono-num">
                        Delivery: {order.plusDeliveryWaived ? 'FREE (PLUS)' : formatINR(order.deliveryChargeINR)}
                        {order.discountAmount > 0 ? ` · Saved ${formatINR(order.discountAmount)}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/5 dark:border-white/10">
                    {!isTerminalBad &&
                      !isPaid &&
                      order.paymentMethod !== 'cash' && (
                        <button
                          type="button"
                          onClick={() => {
                            playTap();
                            setPayingOrder(order);
                          }}
                          className="liquid-glass-button text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>
                            {order.paymentStatus === 'failed' ? 'Retry Payment' : 'Pay Now'}
                          </span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => downloadMedicineOrderInvoice(order)}
                      className="px-3.5 py-2 rounded-xl bg-white/65 dark:bg-white/10 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>Pharmacy Bill</span>
                    </button>

                    {matchedTx && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadPaymentReceipt(matchedTx, `Medicine Order ${order.id}`)
                        }
                        className="px-3.5 py-2 rounded-xl bg-white/65 dark:bg-white/10 text-xs font-semibold flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Payment Receipt</span>
                      </button>
                    )}

                    {(order.status === 'order_received' ||
                      order.status === 'pharmacy_reviewing') && (
                      <button
                        type="button"
                        onClick={() => void cancelMedicineOrder(order.id)}
                        className="px-3.5 py-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold ml-auto"
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : doctorAppointments.length === 0 ? (
        <div className="liquid-glass rounded-2xl p-10 text-center space-y-3">
          <Stethoscope className="w-10 h-10 mx-auto text-slate-400" />
          <h3 className="font-display font-bold text-lg">No doctor appointments yet</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
            Book verified doctors across 14 Kerala districts with MEDICARE PLUS priority consultations.
          </p>
          <button
            type="button"
            onClick={onOpenDoctorFinder}
            className="liquid-glass-button text-white px-5 py-2.5 rounded-xl text-xs font-semibold"
          >
            Find Verified Doctors
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {[
            {
              title: `Upcoming Visits (${groupedAppointments.upcoming.length})`,
              items: groupedAppointments.upcoming,
              emptyNote: 'No upcoming confirmed visits.',
            },
            {
              title: `Past & Cancelled Visits (${groupedAppointments.pastOrCancelled.length})`,
              items: groupedAppointments.pastOrCancelled,
              emptyNote: '',
            },
          ]
            .filter((group) => group.items.length > 0 || group.emptyNote)
            .map((group) => (
              <div key={group.title} className="space-y-3">
                <h2 className="font-display font-bold text-sm uppercase tracking-wide text-slate-500 dark:text-slate-400 px-1">
                  {group.title}
                </h2>
                {group.items.length === 0 ? (
                  <div className="liquid-glass rounded-2xl p-5 text-xs text-slate-500">
                    {group.emptyNote}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {group.items.map((apt) => {
                      const isPaid =
                        apt.paymentStatus === 'paid' || apt.paymentStatus === 'successful';
                      const matchedTx = paymentTransactions.find(
                        (t) =>
                          (t.bookingId === apt.id || t.id === apt.transactionId) &&
                          t.status === 'successful'
                      );
                      return (
                        <article
                          key={apt.id}
                          className="liquid-glass rounded-2xl p-5 space-y-3"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-xs font-mono-num text-slate-500">
                                <span className="font-bold text-slate-800 dark:text-slate-100">
                                  {apt.id}
                                </span>
                                <span>·</span>
                                <span className="capitalize font-semibold">{apt.status}</span>
                                {apt.status === 'confirmed' && appointmentRemindersEnabled && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                                    <Bell className="w-3 h-3" />
                                    Reminder Active
                                  </span>
                                )}
                              </div>
                              <h3 className="font-display font-bold text-base mt-0.5">
                                {apt.doctorName} · {apt.speciality}
                              </h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {apt.doctorQualifications} · Reg: {apt.doctorRegistrationNo}
                              </p>
                            </div>

                            <div className="text-left sm:text-right">
                              <p className="font-display font-bold text-xl font-mono-num">
                                {apt.consultationFeeINR === 0
                                  ? 'FREE'
                                  : formatINR(apt.consultationFeeINR)}
                              </p>
                              <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                                {apt.consultationMode}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300">
                            <p className="flex items-center gap-1.5">
                              <Calendar className="w-3.5 h-3.5 text-sky-600" />
                              <span className="font-mono-num">
                                {apt.appointmentDate} at {apt.appointmentTime}
                              </span>
                            </p>
                            <p className="flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-sky-600" />
                              <span>
                                {apt.hospitalName} ({apt.district})
                              </span>
                            </p>
                          </div>

                          {apt.status === 'confirmed' && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              Slot booked on verified OPD schedule — final check-in subject to hospital desk confirmation (live EMR sync unavailable).
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/5 dark:border-white/10">
                            {apt.status !== 'cancelled' &&
                              !isPaid &&
                              apt.consultationFeeINR > 0 &&
                              apt.paymentMethod !== 'pay_at_hospital' && (
                                <button
                                  type="button"
                                  onClick={() => setPayingAppointment(apt)}
                                  className="liquid-glass-button text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>Pay Consultation Fee</span>
                                </button>
                              )}

                            {isPaid && (
                              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Payment Verified
                              </span>
                            )}

                            {apt.status === 'confirmed' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playTap();
                                    setRescheduleTarget(apt);
                                    setRescheduleDate(apt.appointmentDate);
                                    setRescheduleTime(apt.appointmentTime);
                                  }}
                                  className="px-3.5 py-2 rounded-xl bg-white/75 dark:bg-white/10 text-xs font-semibold flex items-center gap-1.5"
                                >
                                  <CalendarClock className="w-3.5 h-3.5 text-sky-600" />
                                  <span>Reschedule</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playTap();
                                    sendAppointmentReminderPreview(apt);
                                  }}
                                  className="px-3.5 py-2 rounded-xl bg-white/75 dark:bg-white/10 text-xs font-semibold flex items-center gap-1.5"
                                >
                                  <Bell className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Test Reminder</span>
                                </button>
                              </>
                            )}

                            {apt.hospitalPhone && (
                              <a
                                href={`tel:${apt.hospitalPhone}`}
                                className="px-3.5 py-2 rounded-xl bg-white/65 dark:bg-white/10 text-xs font-semibold flex items-center gap-1.5 font-mono-num"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>Call Hospital</span>
                              </a>
                            )}

                            {matchedTx && (
                              <button
                                type="button"
                                onClick={() =>
                                  downloadPaymentReceipt(matchedTx, `Doctor Visit ${apt.doctorName}`)
                                }
                                className="px-3.5 py-2 rounded-xl bg-white/65 dark:bg-white/10 text-xs font-semibold flex items-center gap-1.5"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Receipt</span>
                              </button>
                            )}

                            {apt.status === 'confirmed' && (
                              <button
                                type="button"
                                onClick={() => void cancelDoctorAppointment(apt.id)}
                                className="px-3.5 py-2 rounded-xl text-rose-600 hover:bg-rose-500/10 text-xs font-semibold ml-auto"
                              >
                                Cancel Visit
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
        </div>
      )}

      {/* Appointment Reschedule Modal */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRescheduleTarget(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!rescheduleDate || !rescheduleTime) {
                showToast('Select a new date and consultation slot.');
                return;
              }
              setRescheduleBusy(true);
              try {
                await rescheduleDoctorAppointment(
                  rescheduleTarget.id,
                  rescheduleDate,
                  rescheduleTime
                );
                setRescheduleTarget(null);
              } finally {
                setRescheduleBusy(false);
              }
            }}
            className="liquid-glass-strong rounded-3xl max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-lg">Reschedule Appointment</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {rescheduleTarget.doctorName} · {rescheduleTarget.hospitalName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {rescheduleSlots.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Available Schedule Slots:
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {rescheduleSlots.map((slot) => {
                    const active =
                      rescheduleDate === slot.dateIso && rescheduleTime === slot.time;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        onClick={() => {
                          setRescheduleDate(slot.dateIso);
                          setRescheduleTime(slot.time);
                        }}
                        className={`p-2.5 rounded-xl border text-left text-xs ${
                          active
                            ? 'bg-sky-600 text-white border-sky-500'
                            : 'bg-white/75 dark:bg-white/10 border-black/8 dark:border-white/12'
                        }`}
                      >
                        <p className="font-semibold">{slot.dayLabel}</p>
                        <p className="font-mono-num opacity-90">{slot.time}</p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Date
                </label>
                <input
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  required
                  className="w-full min-h-[42px] px-3 rounded-xl text-xs font-mono-num liquid-glass-input outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Time Slot
                </label>
                <input
                  type="text"
                  value={rescheduleTime}
                  onChange={(e) => setRescheduleTime(e.target.value)}
                  required
                  placeholder="10:30 AM"
                  className="w-full min-h-[42px] px-3 rounded-xl text-xs font-mono-num liquid-glass-input outline-none"
                />
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="flex-1 min-h-[44px] rounded-2xl bg-white/75 dark:bg-white/10 text-xs font-semibold"
              >
                Keep Original
              </button>
              <button
                type="submit"
                disabled={rescheduleBusy}
                className="flex-1 min-h-[44px] rounded-2xl liquid-glass-button text-white text-xs font-semibold disabled:opacity-60"
              >
                {rescheduleBusy ? 'Updating...' : 'Save New Time'}
              </button>
            </div>
          </form>
        </div>
      )}

      {payingOrder && (
        <PaymentCheckoutModal
          medicineOrder={payingOrder}
          onClose={() => setPayingOrder(null)}
          onPaid={() => setPayingOrder(null)}
        />
      )}

      {payingAppointment && (
        <PaymentCheckoutModal
          doctorAppointment={payingAppointment}
          onClose={() => setPayingAppointment(null)}
          onPaid={() => setPayingAppointment(null)}
        />
      )}
    </div>
  );
};
