import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  FlaskConical,
  Landmark,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { PAYMENT_METHOD_META } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import type {
  BookingRecord,
  DoctorAppointment,
  MembershipPlanConfig,
  PaymentMethodId,
  PaymentTransaction,
} from '../types';
import { downloadPaymentReceipt, formatINR } from '../utils/feedback';

interface PaymentCheckoutModalProps {
  booking?: BookingRecord;
  doctorAppointment?: DoctorAppointment;
  membershipPlan?: MembershipPlanConfig;
  onClose: () => void;
  onPaid?: (tx: PaymentTransaction) => void;
  onMembershipActivated?: (tx: PaymentTransaction) => void;
}

function getMethodIcon(id: PaymentMethodId) {
  switch (id) {
    case 'cash':
      return Banknote;
    case 'pay_at_hospital':
      return Building2;
    case 'debit_card':
    case 'credit_card':
      return CreditCard;
    case 'net_banking':
      return Landmark;
    case 'wallet':
    case 'paytm':
      return Wallet;
    default:
      return Smartphone;
  }
}

export const PaymentCheckoutModal: React.FC<PaymentCheckoutModalProps> = ({
  booking,
  doctorAppointment,
  membershipPlan,
  onClose,
  onPaid,
  onMembershipActivated,
}) => {
  const {
    appConfig,
    demoMode,
    gatewayConfigured,
    gatewayMode,
    initiateBookingPayment,
    initiateDoctorAppointmentPayment,
    upgradePaidMembership,
    simulateDemoPayment,
    paymentTransactions,
    showToast,
    playTap,
  } = useServeon();

  const purpose: 'booking' | 'doctor_appointment' | 'membership' = booking
    ? 'booking'
    : doctorAppointment
      ? 'doctor_appointment'
      : 'membership';

  const availableMethods = useMemo(() => {
    return PAYMENT_METHOD_META.filter((m) => {
      if (!m.supportedContexts.includes(purpose)) return false;
      if (m.id === 'cash') {
        return purpose === 'booking' && appConfig.cashAfterServiceEnabled;
      }
      if (m.id === 'pay_at_hospital') {
        return (
          purpose === 'doctor_appointment' &&
          doctorAppointment?.consultationMode === 'In-Person Hospital Visit'
        );
      }
      return appConfig.enabledPaymentMethods.includes(m.id);
    });
  }, [appConfig, purpose, doctorAppointment?.consultationMode]);

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>(
    availableMethods[0]?.id || 'gpay'
  );
  const [demoPaymentActive, setDemoPaymentActive] = useState<boolean>(
    Boolean(demoMode || booking?.isDemoPreview)
  );
  const [processing, setProcessing] = useState(false);
  const [failedState, setFailedState] = useState<{
    reason: string;
    method: PaymentMethodId;
  } | null>(null);

  const [completedTx, setCompletedTx] = useState<PaymentTransaction | null>(() => {
    const existingTxId = booking?.transactionId || doctorAppointment?.transactionId;
    if (existingTxId) {
      const found = paymentTransactions.find((t) => t.id === existingTxId);
      if (found && found.status !== 'failed') return found;
    }
    return null;
  });

  useEffect(() => {
    if (!availableMethods.some((m) => m.id === selectedMethod)) {
      setSelectedMethod(availableMethods[0]?.id || 'gpay');
    }
  }, [availableMethods, selectedMethod]);

  const selectedMeta = PAYMENT_METHOD_META.find((m) => m.id === selectedMethod);

  const baseCharge = booking
    ? booking.minimumPrice
    : doctorAppointment
      ? doctorAppointment.originalFeeINR || doctorAppointment.consultationFeeINR
      : membershipPlan?.priceINR || 0;

  const additionalCharges = booking ? booking.additionalCharges : 0;
  const promoDiscount = booking ? booking.discountAmount : 0;
  const memberDiscount = booking
    ? booking.memberDiscountAmount || 0
    : doctorAppointment
      ? doctorAppointment.memberDiscountINR || 0
      : 0;

  const totalPayable = booking
    ? Math.max(0, booking.estimatedTotal)
    : doctorAppointment
      ? Math.max(0, doctorAppointment.consultationFeeINR)
      : Math.max(0, membershipPlan?.priceINR || 0);

  const itemTitle = booking
    ? `${booking.serviceName} · ${booking.subServiceName}`
    : doctorAppointment
      ? `${doctorAppointment.doctorName} · ${doctorAppointment.hospitalName}`
      : `${membershipPlan?.name || 'SERVEON PLUS'} (${membershipPlan?.durationDays || 30} days)`;

  const refLabel = booking
    ? booking.id
    : doctorAppointment
      ? doctorAppointment.id
      : membershipPlan?.id.toUpperCase() || 'PLUS';

  const handleRealProceed = async () => {
    playTap();
    setFailedState(null);
    setProcessing(true);
    try {
      let tx: PaymentTransaction;
      if (booking) {
        tx = await initiateBookingPayment(booking, selectedMethod);
      } else if (doctorAppointment) {
        tx = await initiateDoctorAppointmentPayment(doctorAppointment, selectedMethod);
      } else if (membershipPlan && membershipPlan.id !== 'free') {
        if (selectedMethod === 'cash' || selectedMethod === 'pay_at_hospital') {
          throw new Error('Online payment method is required for SERVEON PLUS activation.');
        }
        tx = await upgradePaidMembership(membershipPlan.id, selectedMethod);
        if (onMembershipActivated) onMembershipActivated(tx);
      } else {
        throw new Error('No valid payment item selected.');
      }
      setCompletedTx(tx);
      if (onPaid) onPaid(tx);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Payment did not complete.';
      setFailedState({ reason: msg, method: selectedMethod });
      showToast(msg);
    } finally {
      setProcessing(false);
    }
  };

  const handleDemoSimulate = async (outcome: 'successful' | 'failed') => {
    playTap();
    setFailedState(null);
    setProcessing(true);
    try {
      const tx = await simulateDemoPayment({
        purpose,
        booking,
        doctorAppointment,
        membershipPlan,
        method: selectedMethod,
        outcome,
        failureReason:
          outcome === 'failed'
            ? `Simulated Digi Fest ${selectedMeta?.label || selectedMethod} decline. Unpaid booking remains unpaid.`
            : undefined,
      });
      setCompletedTx(tx);
      if (onPaid) onPaid(tx);
      if (purpose === 'membership' && onMembershipActivated) {
        onMembershipActivated(tx);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Simulated payment failure.';
      setFailedState({ reason: msg, method: selectedMethod });
    } finally {
      setProcessing(false);
    }
  };

  const canUseRealOnlinePayment =
    selectedMethod === 'cash' ||
    selectedMethod === 'pay_at_hospital' ||
    Boolean(gatewayConfigured);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 28, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 28, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono-num font-semibold text-sky-600 dark:text-sky-400">
                {refLabel} · Secure Checkout
              </span>
              {gatewayMode === 'test' && !demoPaymentActive && (
                <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                  Razorpay Test Mode
                </span>
              )}
              {demoPaymentActive && (
                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-[10px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1">
                  <FlaskConical className="w-3 h-3" />
                  Digi Fest Demo Mode
                </span>
              )}
            </div>
            <h2 className="font-display font-bold text-xl mt-0.5">
              {completedTx
                ? 'Payment Receipt & Confirmation'
                : failedState
                  ? 'Payment Unsuccessful'
                  : 'Complete Payment'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment modal"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Digi Fest Demo Mode Toggle Strip */}
        {!completedTx && (
          <div className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/8 dark:border-white/12 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span>Digi Fest Presentation Demo Mode</span>
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {demoPaymentActive
                  ? 'Simulates checkout & digital receipts without charging real money.'
                  : 'Switch on for live stage demos without real Razorpay charges.'}
              </p>
            </div>
            <button
              type="button"
              disabled={Boolean(booking?.isDemoPreview)}
              onClick={() => {
                playTap();
                setFailedState(null);
                setDemoPaymentActive((v) => !v);
              }}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                demoPaymentActive
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15'
              } disabled:opacity-60`}
            >
              {demoPaymentActive ? 'Demo ON' : 'Demo OFF'}
            </button>
          </div>
        )}

        {/* Itemized Charge Breakdown (Always shown BEFORE payment) */}
        <div className="rounded-2xl bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-2 text-xs sm:text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-slate-600 dark:text-slate-300 truncate">{itemTitle}</span>
            <span className="font-mono-num font-semibold shrink-0">
              {formatINR(baseCharge)}
            </span>
          </div>
          {additionalCharges > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-300">
                Additional Parts / Labor
              </span>
              <span className="font-mono-num font-semibold">
                +{formatINR(additionalCharges)}
              </span>
            </div>
          )}
          {promoDiscount > 0 && (
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
              <span>Promo Discount ({booking?.promoCode || 'OFFER'})</span>
              <span className="font-mono-num font-semibold">
                -{formatINR(promoDiscount)}
              </span>
            </div>
          )}
          {memberDiscount > 0 && (
            <div className="flex justify-between text-amber-700 dark:text-amber-300">
              <span>SERVEON PLUS Member Savings</span>
              <span className="font-mono-num font-semibold">
                -{formatINR(memberDiscount)}
              </span>
            </div>
          )}
          <div className="pt-2.5 border-t border-black/5 dark:border-white/10 flex items-center justify-between font-bold text-base">
            <span>Total Payable Amount</span>
            <span className="font-mono-num text-xl text-sky-600 dark:text-sky-400">
              {formatINR(totalPayable)}
            </span>
          </div>
        </div>

        {/* SCREEN 1: PAYMENT SUCCESSFUL */}
        {completedTx ? (
          <div className="space-y-4">
            <div
              className={`rounded-2xl p-4 border flex items-start gap-3 ${
                completedTx.status === 'successful'
                  ? 'bg-emerald-500/12 border-emerald-500/35 text-emerald-900 dark:text-emerald-200'
                  : 'bg-amber-500/12 border-amber-500/35 text-amber-900 dark:text-amber-200'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs sm:text-sm min-w-0">
                <p className="font-bold">
                  {completedTx.id.startsWith('TXN-DEMO-')
                    ? 'Digi Fest Demo Payment Confirmed (No Real Charge)'
                    : completedTx.status === 'successful'
                      ? 'Payment Verified & Confirmed'
                      : selectedMethod === 'pay_at_hospital'
                        ? 'Hospital Counter Payment Selected (Pending)'
                        : 'Cash After Service Confirmed (Pending)'}
                </p>
                <p className="font-mono-num text-xs">
                  Receipt #{completedTx.receiptNumber} · Method:{' '}
                  {completedTx.method.replace(/_/g, ' ').toUpperCase()}
                </p>
                {completedTx.gatewayOrderId && (
                  <p className="font-mono-num text-[11px] opacity-90 truncate">
                    Order Ref: {completedTx.gatewayOrderId}
                  </p>
                )}
                {completedTx.gatewayPaymentId && (
                  <p className="font-mono-num text-[11px] opacity-90 truncate">
                    Payment Ref: {completedTx.gatewayPaymentId}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  playTap();
                  downloadPaymentReceipt(completedTx, itemTitle);
                }}
                className="flex-1 min-h-[48px] rounded-2xl liquid-glass-button text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Download Digital Receipt
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[48px] rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-sm font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        ) : failedState ? (
          /* SCREEN 2: PAYMENT FAILED */
          <div className="space-y-4">
            <div className="rounded-2xl bg-rose-500/12 border border-rose-500/35 p-4 flex items-start gap-3 text-rose-900 dark:text-rose-200">
              <XCircle className="w-6 h-6 text-rose-500 shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-xs sm:text-sm">
                <p className="font-bold">Payment Failed — Not Marked Paid</p>
                <p className="leading-relaxed">{failedState.reason}</p>
                <p className="text-[11px] opacity-85">
                  No amount was settled for {refLabel}. You can retry immediately or choose another payment method.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={processing}
                onClick={() => {
                  if (demoPaymentActive) {
                    void handleDemoSimulate('successful');
                  } else {
                    void handleRealProceed();
                  }
                }}
                className="flex-1 min-h-[48px] rounded-2xl liquid-glass-button text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Retry Payment
              </button>
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setFailedState(null);
                }}
                className="flex-1 min-h-[48px] rounded-2xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-sm font-semibold"
              >
                Switch Payment Method
              </button>
            </div>
          </div>
        ) : (
          /* SCREEN 3: METHOD SELECTION & PAY */
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {availableMethods.map((m) => {
                const Icon = getMethodIcon(m.id);
                const active = selectedMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      playTap();
                      setSelectedMethod(m.id);
                      setFailedState(null);
                    }}
                    className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-2.5 transition-all ${
                      active
                        ? 'bg-sky-600/12 border-sky-500 ring-1 ring-sky-500/35'
                        : 'bg-white/45 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white/75 dark:hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'bg-sky-500/12 text-sky-600 dark:text-sky-400'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-xs sm:text-sm truncate">{m.label}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {m.badge}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {!demoPaymentActive && selectedMeta?.isOnline && gatewayConfigured === false && (
              <div className="rounded-2xl bg-amber-500/12 border border-amber-500/30 p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Live Razorpay keys are not set in Environment Secrets yet (`RAZORPAY_KEY_ID` &amp; `RAZORPAY_KEY_SECRET`). Enable <strong>Digi Fest Demo Mode</strong> above to demonstrate verified checkout &amp; receipts without real money, or select an offline method if eligible.
                </span>
              </div>
            )}

            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 flex items-start gap-2.5 text-[11px] text-slate-700 dark:text-slate-300">
              <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                {demoPaymentActive
                  ? 'Demo Mode: Generates non-charge simulated receipt without modifying real Firestore payment ledgers.'
                  : 'Razorpay orders and HMAC-SHA256 signatures are verified server-side. Card numbers, CVV, and UPI PINs are never stored.'}
              </span>
            </div>

            {demoPaymentActive ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleDemoSimulate('successful')}
                  className="min-h-[48px] px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-55 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {processing ? 'Simulating...' : `Demo Success · ${formatINR(totalPayable)}`}
                </button>
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => void handleDemoSimulate('failed')}
                  className="min-h-[48px] px-4 rounded-2xl bg-rose-600/90 hover:bg-rose-600 disabled:opacity-55 text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4" />
                  Simulate Failure
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={processing || !canUseRealOnlinePayment}
                onClick={() => void handleRealProceed()}
                className="w-full min-h-[50px] rounded-2xl liquid-glass-button disabled:opacity-55 text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4.5 h-4.5" />
                {processing
                  ? 'Verifying with Server...'
                  : selectedMethod === 'cash'
                    ? `Confirm Cash on Service · ${formatINR(totalPayable)}`
                    : selectedMethod === 'pay_at_hospital'
                      ? `Reserve & Pay at Hospital · ${formatINR(totalPayable)}`
                      : `Pay Securely via ${selectedMeta?.label || 'Razorpay'} · ${formatINR(totalPayable)}`}
              </button>
            )}
          </>
        )}
      </motion.div>
    </motion.div>
  );
};
