import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Banknote,
  Building2,
  Calendar,
  CheckCircle2,
  CreditCard,
  Download,
  Landmark,
  Lock,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tag,
  Ticket,
  UserCheck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { PAYMENT_METHOD_META } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import type {
  DoctorAppointment,
  MedicineOrder,
  MembershipPlanConfig,
  PaymentMethodId,
  PaymentTransaction,
  PromoOffer,
} from '../types';
import { downloadPaymentReceipt, formatINR } from '../utils/feedback';
import { BrandLogo } from './BrandLogo';

interface PaymentCheckoutModalProps {
  medicineOrder?: MedicineOrder;
  doctorAppointment?: DoctorAppointment;
  membershipPlan?: MembershipPlanConfig;
  onClose: () => void;
  onPaid?: (tx: PaymentTransaction) => void;
  onMembershipActivated?: (tx: PaymentTransaction) => void;
}

const NET_BANKING_BANKS = [
  'SBI',
  'HDFC Bank',
  'ICICI Bank',
  'Axis Bank',
  'Federal Bank',
  'Kotak',
];

const UPI_HANDLES = ['@okicici', '@ybl', '@paytm', '@oksbi'];
const UPI_VPA_REGEX = /^[\w.-]{2,}@[a-zA-Z]{2,}$/;

function getMethodIcon(id: PaymentMethodId) {
  switch (id) {
    case 'cash':
      return Banknote;
    case 'pay_at_hospital':
      return Building2;
    case 'upi_qr':
      return QrCode;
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
  medicineOrder,
  doctorAppointment,
  membershipPlan,
  onClose,
  onPaid,
  onMembershipActivated,
}) => {
  const {
    appConfig,
    offers,
    initiateMedicineOrderPayment,
    initiateDoctorAppointmentPayment,
    upgradePaidMembership,
    paymentTransactions,
    showToast,
    playTap,
  } = useServeon();

  const purpose: 'medicine_order' | 'doctor_appointment' | 'membership' = medicineOrder
    ? 'medicine_order'
    : doctorAppointment
      ? 'doctor_appointment'
      : 'membership';

  const availableMethods = useMemo(() => {
    return PAYMENT_METHOD_META.filter((m) => {
      if (!m.supportedContexts.includes(purpose)) return false;
      if (m.id === 'cash') {
        return purpose === 'medicine_order' && appConfig.cashOnDeliveryEnabled;
      }
      if (m.id === 'pay_at_hospital') {
        return (
          purpose === 'doctor_appointment' &&
          doctorAppointment?.consultationMode === 'In-Person Hospital Visit'
        );
      }
      if (!appConfig.enabledPaymentMethods.includes(m.id)) return false;
      return true;
    });
  }, [appConfig, purpose, doctorAppointment?.consultationMode]);

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>(
    availableMethods[0]?.id || 'gpay'
  );
  const [upiVpa, setUpiVpa] = useState('');
  const [upiError, setUpiError] = useState<string | null>(null);
  const [preferredBank, setPreferredBank] = useState<string>(NET_BANKING_BANKS[0]);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<PromoOffer | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  const [processing, setProcessing] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [failedState, setFailedState] = useState<{
    reason: string;
    method: PaymentMethodId;
  } | null>(null);
  const [cancelledState, setCancelledState] = useState<{
    method: PaymentMethodId;
    reason: string;
  } | null>(null);

  const isAlreadyPaid = useMemo(() => {
    if (
      medicineOrder &&
      (medicineOrder.paymentStatus === 'paid' || medicineOrder.paymentStatus === 'successful')
    ) {
      return true;
    }
    if (
      doctorAppointment &&
      (doctorAppointment.paymentStatus === 'paid' ||
        doctorAppointment.paymentStatus === 'successful')
    ) {
      return true;
    }
    return false;
  }, [medicineOrder, doctorAppointment]);

  const [completedTx, setCompletedTx] = useState<PaymentTransaction | null>(() => {
    const existingTxId = medicineOrder?.transactionId || doctorAppointment?.transactionId;
    if (existingTxId) {
      const found = paymentTransactions.find((t) => t.id === existingTxId);
      if (found && found.status !== 'failed') return found;
    }
    if (
      medicineOrder &&
      (medicineOrder.paymentStatus === 'paid' || medicineOrder.paymentStatus === 'successful')
    ) {
      return {
        id: medicineOrder.transactionId || `TX-${medicineOrder.id}`,
        userId: medicineOrder.userId,
        bookingId: medicineOrder.id,
        purpose: 'medicine_order',
        membershipPlanId: '',
        method: (medicineOrder.paymentMethod || 'upi') as PaymentMethodId,
        serviceCharge: medicineOrder.subtotalINR,
        additionalCharges: medicineOrder.deliveryChargeINR,
        discountAmount: medicineOrder.discountAmount || 0,
        finalAmount: medicineOrder.finalAmountINR,
        currency: 'INR',
        status: 'successful',
        gateway: medicineOrder.paymentMethod === 'cash' ? 'cash_on_delivery' : 'razorpay',
        gatewayOrderId: '',
        gatewayPaymentId: '',
        receiptNumber: medicineOrder.receiptNumber || `RCPT-${medicineOrder.id}`,
        customerName: medicineOrder.customerName,
        customerEmail: medicineOrder.customerEmail,
        refundAmount: 0,
        refundReason: '',
      };
    }
    if (
      doctorAppointment &&
      (doctorAppointment.paymentStatus === 'paid' ||
        doctorAppointment.paymentStatus === 'successful')
    ) {
      return {
        id: doctorAppointment.transactionId || `TX-${doctorAppointment.id}`,
        userId: doctorAppointment.userId,
        bookingId: doctorAppointment.id,
        purpose: 'doctor_appointment',
        membershipPlanId: '',
        method: (doctorAppointment.paymentMethod || 'upi') as PaymentMethodId,
        serviceCharge:
          doctorAppointment.originalFeeINR || doctorAppointment.consultationFeeINR,
        additionalCharges: 0,
        discountAmount: doctorAppointment.memberDiscountINR || 0,
        finalAmount: doctorAppointment.consultationFeeINR,
        currency: 'INR',
        status: 'successful',
        gateway:
          doctorAppointment.paymentMethod === 'pay_at_hospital'
            ? 'pay_at_hospital'
            : 'razorpay',
        gatewayOrderId: '',
        gatewayPaymentId: '',
        receiptNumber: doctorAppointment.receiptNumber || `RCPT-${doctorAppointment.id}`,
        customerName: doctorAppointment.patientName,
        customerEmail: doctorAppointment.patientEmail,
        refundAmount: 0,
        refundReason: '',
      };
    }
    return null;
  });

  useEffect(() => {
    if (availableMethods.length > 0 && !availableMethods.some((m) => m.id === selectedMethod)) {
      setSelectedMethod(availableMethods[0].id);
    }
  }, [availableMethods, selectedMethod]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const selectedMeta = PAYMENT_METHOD_META.find((m) => m.id === selectedMethod);

  const baseCharge = medicineOrder
    ? medicineOrder.subtotalINR
    : doctorAppointment
      ? doctorAppointment.originalFeeINR || doctorAppointment.consultationFeeINR
      : membershipPlan?.priceINR || 0;

  const additionalCharges = medicineOrder ? medicineOrder.deliveryChargeINR : 0;
  const orderDiscount = medicineOrder ? medicineOrder.discountAmount : 0;
  const memberDiscount = doctorAppointment ? doctorAppointment.memberDiscountINR || 0 : 0;

  const totalBeforeCoupon = medicineOrder
    ? Math.max(0, medicineOrder.finalAmountINR)
    : doctorAppointment
      ? Math.max(0, doctorAppointment.consultationFeeINR)
      : Math.max(0, membershipPlan?.priceINR || 0);

  const appliedCouponDiscount = useMemo(() => {
    if (!appliedCoupon) return 0;
    if (totalBeforeCoupon < appliedCoupon.minOrderAmount) return 0;
    const rawDiscount =
      appliedCoupon.discountType === 'percent'
        ? Math.round((totalBeforeCoupon * appliedCoupon.discountValue) / 100)
        : Math.round(appliedCoupon.discountValue);
    if (totalBeforeCoupon <= 1) return 0;
    return Math.max(0, Math.min(rawDiscount, totalBeforeCoupon - 1));
  }, [appliedCoupon, totalBeforeCoupon]);

  const finalPayable = Math.max(0, totalBeforeCoupon - appliedCouponDiscount);
  const includedGstINR = Math.round((baseCharge * 12) / 112);

  const itemTitle = medicineOrder
    ? `${medicineOrder.items.length} Medicine(s) · ${medicineOrder.items[0]?.name || 'Pharmacy Order'}${
        medicineOrder.items.length > 1 ? ` +${medicineOrder.items.length - 1} more` : ''
      }`
    : doctorAppointment
      ? `${doctorAppointment.doctorName} · ${doctorAppointment.speciality}`
      : `${membershipPlan?.name || 'MEDICARE PLUS'} (${membershipPlan?.durationDays || 30} days)`;

  const providerName = medicineOrder
    ? `${medicineOrder.pharmacyName} (DL: ${medicineOrder.pharmacyLicenseNo})`
    : doctorAppointment
      ? doctorAppointment.hospitalName
      : 'MEDICARE PLUS Pharmacy & Healthcare';

  const scheduleSummary = medicineOrder
    ? `${medicineOrder.deliveryTier.toUpperCase()} Delivery · ${medicineOrder.estimatedDeliveryLabel}`
    : doctorAppointment
      ? `${doctorAppointment.appointmentDate} · ${doctorAppointment.appointmentTime} (${doctorAppointment.consultationMode || 'In-Person Hospital Visit'})`
      : `${membershipPlan?.durationDays || 30} days instant membership activation`;

  const locationSummary = medicineOrder
    ? `${medicineOrder.addressLine}, ${medicineOrder.city}, ${medicineOrder.district} — ${medicineOrder.pincode}`
    : doctorAppointment
      ? `${doctorAppointment.district} · Patient: ${doctorAppointment.patientName}`
      : 'Verified Kerala Pharmacies & 14-District Hospitals';

  const refLabel = medicineOrder
    ? medicineOrder.id
    : doctorAppointment
      ? doctorAppointment.id
      : membershipPlan?.id.toUpperCase() || 'PLUS';

  const activeOffers = useMemo(() => offers.filter((o) => o.isActive), [offers]);

  useEffect(() => {
    if (selectedMethod !== 'upi_qr' || finalPayable <= 0) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    const upiUri = `upi://pay?pa=medicareplus@icici&pn=MEDICARE%20PLUS&tr=${encodeURIComponent(
      refLabel
    )}&tn=${encodeURIComponent(itemTitle.slice(0, 48))}&am=${finalPayable}&cu=INR`;

    QRCode.toDataURL(upiUri, {
      width: 220,
      margin: 1,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });

    return () => {
      cancelled = true;
    };
  }, [selectedMethod, finalPayable, refLabel, itemTitle]);

  const applyOfferByCode = (codeRaw: string) => {
    playTap();
    setCouponError(null);
    const cleaned = codeRaw.trim().toUpperCase();
    if (!cleaned) {
      setCouponError('Enter a coupon code to apply.');
      return;
    }
    const found = activeOffers.find((o) => o.code.toUpperCase() === cleaned);
    if (!found) {
      setCouponError(`Coupon "${cleaned}" is not active or unrecognized.`);
      return;
    }
    if (totalBeforeCoupon < found.minOrderAmount) {
      setCouponError(
        `${found.code} requires a minimum payable amount of ${formatINR(found.minOrderAmount)}.`
      );
      return;
    }
    setAppliedCoupon(found);
    setCouponInput(found.code);
    showToast(`Coupon ${found.code} applied!`);
  };

  const handleUpiHandleAppend = (handle: string) => {
    playTap();
    setUpiError(null);
    const base = upiVpa.split('@')[0].trim() || 'customer';
    setUpiVpa(`${base}${handle}`);
  };

  const handleProceedPayment = async () => {
    playTap();
    setFailedState(null);
    setCancelledState(null);
    setUpiError(null);

    if (isAlreadyPaid) {
      showToast('This order has already been paid.');
      return;
    }

    const cleanVpa = upiVpa.trim();
    if (selectedMethod === 'upi' && cleanVpa.length > 0 && !UPI_VPA_REGEX.test(cleanVpa)) {
      const msg = 'Enter a valid UPI ID (e.g. yourname@okaxis or 9876543210@ybl).';
      setUpiError(msg);
      showToast(msg);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setProcessing(true);

    const optionsPayload = {
      couponDiscountINR: appliedCouponDiscount,
      couponCode: appliedCoupon?.code,
      upiVpa:
        selectedMethod === 'upi' ? cleanVpa || 'customer@okicici' : undefined,
      preferredBank: selectedMethod === 'net_banking' ? preferredBank : undefined,
      signal: controller.signal,
    };

    try {
      let tx: PaymentTransaction;
      if (medicineOrder) {
        tx = await initiateMedicineOrderPayment(
          medicineOrder,
          selectedMethod,
          optionsPayload
        );
      } else if (doctorAppointment) {
        tx = await initiateDoctorAppointmentPayment(
          doctorAppointment,
          selectedMethod,
          optionsPayload
        );
      } else if (membershipPlan && membershipPlan.id !== 'free') {
        if (selectedMethod === 'cash' || selectedMethod === 'pay_at_hospital') {
          throw new Error('Online payment method is required for MEDICARE PLUS activation.');
        }
        tx = await upgradePaidMembership(
          membershipPlan.id,
          selectedMethod,
          optionsPayload
        );
        if (onMembershipActivated) onMembershipActivated(tx);
      } else {
        throw new Error('No valid payment item selected.');
      }
      setCompletedTx(tx);
      if (onPaid) onPaid(tx);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setCancelledState({
          method: selectedMethod,
          reason: 'Payment was cancelled before completion. No amount was charged.',
        });
        showToast('Payment cancelled.');
      } else {
        const msg = err instanceof Error ? err.message : 'Payment did not complete.';
        setFailedState({ reason: msg, method: selectedMethod });
        showToast(msg);
      }
    } finally {
      abortControllerRef.current = null;
      setProcessing(false);
    }
  };

  const handleCancelPayment = () => {
    playTap();
    if (processing && abortControllerRef.current) {
      abortControllerRef.current.abort();
      return;
    }
    setCancelledState({
      method: selectedMethod,
      reason: 'Payment cancelled by customer before authorization. No amount was charged.',
    });
  };

  const primaryCtaLabel = processing
    ? 'Processing Payment...'
    : selectedMethod === 'cash'
      ? `Confirm Cash on Delivery · ${formatINR(finalPayable)}`
      : selectedMethod === 'pay_at_hospital'
        ? `Confirm Pay at Hospital · ${formatINR(finalPayable)}`
        : `Confirm & Pay · ${formatINR(finalPayable)}`;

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
        className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-num">
              <BrandLogo size="xs" />
              <span className="font-semibold text-sky-600 dark:text-sky-400">
                MEDICARE PLUS · {refLabel} · Checkout
              </span>
            </div>
            <h2 className="font-display font-bold text-xl mt-1">
              {completedTx
                ? 'Payment Receipt & Confirmation'
                : failedState
                  ? 'Payment Unsuccessful'
                  : cancelledState
                    ? 'Payment Cancelled'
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

        {/* Summary Card */}
        <div className="rounded-2xl bg-white/65 dark:bg-white/5 border border-black/8 dark:border-white/12 p-3.5 sm:p-4 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-wider font-semibold text-sky-600 dark:text-sky-400">
                {medicineOrder
                  ? 'Licensed Pharmacy Order'
                  : doctorAppointment
                    ? 'Consultation Details'
                    : 'MEDICARE PLUS Subscription'}
              </p>
              <p className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white leading-snug">
                {itemTitle}
              </p>
            </div>
            <span className="font-mono-num text-sm sm:text-base font-bold text-sky-600 dark:text-sky-400 shrink-0">
              {formatINR(finalPayable)}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 text-xs text-slate-600 dark:text-slate-300 pt-1 border-t border-black/5 dark:border-white/10">
            <p className="flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="truncate">{providerName}</span>
            </p>
            <p className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="truncate">{scheduleSummary}</span>
            </p>
            <p className="flex items-start gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
              <span className="line-clamp-2">{locationSummary}</span>
            </p>
          </div>
        </div>

        {/* Coupon Options */}
        {!completedTx && !isAlreadyPaid && !failedState && !cancelledState && totalBeforeCoupon > 1 && (
          <div className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/8 dark:border-white/12 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold flex items-center gap-1.5">
                <Ticket className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                <span>Promo &amp; Health Coupons</span>
              </p>
              {appliedCoupon && (
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setAppliedCoupon(null);
                    setCouponInput('');
                    setCouponError(null);
                  }}
                  className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                >
                  Remove {appliedCoupon.code}
                </button>
              )}
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  setCouponError(null);
                }}
                placeholder="Enter promo code (e.g. HEALTH50)"
                aria-label="Promo coupon code"
                className="flex-1 min-h-[40px] rounded-xl px-3 text-xs font-mono-num bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 outline-none focus:ring-2 focus:ring-sky-500"
              />
              <button
                type="button"
                onClick={() => applyOfferByCode(couponInput)}
                className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shrink-0"
              >
                Apply
              </button>
            </div>

            {activeOffers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {activeOffers.map((offer) => {
                  const isApplied = appliedCoupon?.code === offer.code;
                  return (
                    <button
                      key={offer.id}
                      type="button"
                      onClick={() => applyOfferByCode(offer.code)}
                      className={`px-2.5 py-1 rounded-xl border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                        isApplied
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300 font-semibold'
                          : 'bg-white/75 dark:bg-white/10 border-black/10 dark:border-white/15 hover:border-sky-500/50'
                      }`}
                    >
                      <Tag className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                      <span className="font-mono-num font-semibold">{offer.code}</span>
                      <span className="text-slate-500 dark:text-slate-400">
                        · {offer.discountType === 'percent' ? `${offer.discountValue}% off` : `${formatINR(offer.discountValue)} off`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {couponError && (
              <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                {couponError}
              </p>
            )}
          </div>
        )}

        {/* Itemized Price Breakdown */}
        <div className="rounded-2xl bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-2 text-xs sm:text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-slate-600 dark:text-slate-300 truncate">
              {medicineOrder
                ? 'Medicines Subtotal (MRP Verified)'
                : doctorAppointment
                  ? 'Consultation Fee'
                  : 'MEDICARE PLUS Plan Fee'}
            </span>
            <span className="font-mono-num font-semibold shrink-0">
              {formatINR(baseCharge)}
            </span>
          </div>
          {medicineOrder && medicineOrder.mrpTotalINR > medicineOrder.subtotalINR && (
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400 text-xs">
              <span>Legal MRP Savings ({formatINR(medicineOrder.mrpTotalINR)} MRP)</span>
              <span className="font-mono-num font-semibold">
                Saved {formatINR(medicineOrder.mrpTotalINR - medicineOrder.subtotalINR)}
              </span>
            </div>
          )}
          {(purpose === 'medicine_order' || additionalCharges > 0) && (
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-300">
                Delivery Fee ({medicineOrder?.deliveryTier || 'standard'})
              </span>
              <span className="font-mono-num font-semibold">
                {medicineOrder?.plusDeliveryWaived
                  ? '₹0 (PLUS Free)'
                  : additionalCharges === 0
                    ? 'FREE'
                    : `+${formatINR(additionalCharges)}`}
              </span>
            </div>
          )}
          <div className="flex justify-between text-slate-500 dark:text-slate-400 text-xs">
            <span>Applicable GST (Included in MRP / Fee)</span>
            <span className="font-mono-num">{formatINR(includedGstINR)} (Included)</span>
          </div>
          {orderDiscount > 0 && (
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
              <span>Promo / PLUS Savings ({medicineOrder?.promoCode || 'OFFER'})</span>
              <span className="font-mono-num font-semibold">-{formatINR(orderDiscount)}</span>
            </div>
          )}
          {appliedCouponDiscount > 0 && appliedCoupon && (
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
              <span>Checkout Coupon ({appliedCoupon.code})</span>
              <span className="font-mono-num font-semibold">-{formatINR(appliedCouponDiscount)}</span>
            </div>
          )}
          {memberDiscount > 0 && (
            <div className="flex justify-between text-amber-700 dark:text-amber-300">
              <span>MEDICARE PLUS Member Savings</span>
              <span className="font-mono-num font-semibold">-{formatINR(memberDiscount)}</span>
            </div>
          )}
          <div className="pt-2.5 border-t border-black/5 dark:border-white/10 flex items-center justify-between font-bold text-base">
            <span>Final Payable Amount</span>
            <span className="font-mono-num text-xl text-sky-600 dark:text-sky-400">
              {formatINR(finalPayable)}
            </span>
          </div>
        </div>

        {/* Completed Screen */}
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
                  {completedTx.status === 'successful'
                    ? 'Payment Confirmed & Receipt Generated'
                    : selectedMethod === 'pay_at_hospital' ||
                        completedTx.method === 'pay_at_hospital'
                      ? 'Hospital Counter Payment Selected (Pending)'
                      : 'Cash on Delivery Confirmed (Pay at Doorstep)'}
                </p>
                <p className="font-mono-num text-xs">
                  Transaction ID: {completedTx.id}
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
          <div className="space-y-4">
            <div className="rounded-2xl bg-rose-500/12 border border-rose-500/35 p-4 flex items-start gap-3 text-rose-900 dark:text-rose-200">
              <XCircle className="w-6 h-6 text-rose-500 shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-xs sm:text-sm">
                <p className="font-bold">Payment Failed — Order Not Marked Paid</p>
                <p className="leading-relaxed">{failedState.reason}</p>
                <p className="text-[11px] opacity-85">
                  Channel attempted: {selectedMeta?.label || failedState.method.replace(/_/g, ' ').toUpperCase()}. No money was debited.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={processing}
                onClick={() => void handleProceedPayment()}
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
        ) : cancelledState ? (
          <div className="space-y-4">
            <div className="rounded-2xl bg-amber-500/12 border border-amber-500/35 p-4 flex items-start gap-3 text-amber-900 dark:text-amber-200">
              <AlertCircle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5 text-xs sm:text-sm">
                <p className="font-bold">Payment Cancelled</p>
                <p className="leading-relaxed">{cancelledState.reason}</p>
                <p className="text-[11px] opacity-85 font-mono-num">
                  Reference: {refLabel} · Selected Channel:{' '}
                  {selectedMeta?.label || cancelledState.method.replace(/_/g, ' ').toUpperCase()}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  playTap();
                  setCancelledState(null);
                }}
                className="flex-1 min-h-[48px] rounded-2xl liquid-glass-button text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                <RefreshCw className="w-4 h-4" />
                Resume Payment
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[48px] rounded-2xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-sm font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Select Payment Method
              </p>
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
                        setCancelledState(null);
                        setUpiError(null);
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
            </div>

            {selectedMethod === 'upi' && (
              <div className="rounded-2xl bg-sky-500/8 border border-sky-500/25 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="medicare-upi-vpa"
                    className="text-xs font-semibold text-slate-800 dark:text-slate-100"
                  >
                    UPI ID / VPA (Optional)
                  </label>
                  <span className="text-[10px] font-medium text-sky-700 dark:text-sky-300">
                    No UPI PIN Required
                  </span>
                </div>
                <input
                  id="medicare-upi-vpa"
                  type="text"
                  value={upiVpa}
                  onChange={(e) => {
                    setUpiVpa(e.target.value);
                    setUpiError(null);
                  }}
                  placeholder="yourname@okaxis"
                  className="w-full min-h-[42px] rounded-xl px-3 text-xs sm:text-sm font-mono-num bg-white/85 dark:bg-white/10 border border-black/10 dark:border-white/15 outline-none focus:ring-2 focus:ring-sky-500"
                />
                <div className="flex flex-wrap gap-1.5">
                  {UPI_HANDLES.map((handle) => (
                    <button
                      key={handle}
                      type="button"
                      onClick={() => handleUpiHandleAppend(handle)}
                      className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-white/10 border border-black/8 dark:border-white/15 text-[11px] font-mono-num font-semibold hover:border-sky-500/50"
                    >
                      {handle}
                    </button>
                  ))}
                </div>
                {upiError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                    {upiError}
                  </p>
                )}
              </div>
            )}

            {selectedMethod === 'upi_qr' && (
              <div className="rounded-2xl bg-sky-500/8 border border-sky-500/25 p-4 flex flex-col sm:flex-row items-center gap-4">
                <div className="bg-white p-2.5 rounded-2xl shadow-sm border border-black/5 shrink-0">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`UPI QR Code for ${formatINR(finalPayable)}`}
                      className="w-36 h-36 object-contain"
                    />
                  ) : (
                    <div className="w-36 h-36 flex items-center justify-center text-slate-400 text-xs">
                      Generating QR...
                    </div>
                  )}
                </div>
                <div className="space-y-1.5 text-center sm:text-left min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">
                    UPI QR Checkout · {formatINR(finalPayable)}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    Compatible with Google Pay, PhonePe, Paytm, and BHIM. Tap Confirm &amp; Pay below to complete checkout and generate your receipt.
                  </p>
                </div>
              </div>
            )}

            {(selectedMethod === 'debit_card' || selectedMethod === 'credit_card') && (
              <div className="rounded-2xl bg-sky-500/8 border border-sky-500/25 p-3.5 space-y-1">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  {selectedMethod === 'debit_card' ? 'Debit Card Checkout' : 'Credit Card Checkout'}
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Supports Visa, Mastercard, and RuPay simulated authorization. Card numbers, expiry dates, CVV, and banking PINs are never requested or stored.
                </p>
              </div>
            )}

            {selectedMethod === 'net_banking' && (
              <div className="rounded-2xl bg-sky-500/8 border border-sky-500/25 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    Select Your Bank
                  </p>
                  <span className="text-[10px] font-medium text-sky-700 dark:text-sky-300">
                    No Login Password Needed
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {NET_BANKING_BANKS.map((bank) => {
                    const active = preferredBank === bank;
                    return (
                      <button
                        key={bank}
                        type="button"
                        onClick={() => {
                          playTap();
                          setPreferredBank(bank);
                        }}
                        className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-white/80 dark:bg-white/10 border-black/10 dark:border-white/15 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {bank}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 flex items-start gap-2.5 text-[11px] text-slate-700 dark:text-slate-300">
              <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Simulated checkout runs automatically inside MEDICARE PLUS to issue digital receipts without transferring real funds or collecting card numbers, CVV, bank credentials, or UPI PINs.
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={processing || isAlreadyPaid}
                onClick={() => void handleProceedPayment()}
                className="flex-1 min-h-[50px] rounded-2xl liquid-glass-button disabled:opacity-55 text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2 px-4"
              >
                <ShieldCheck className="w-4.5 h-4.5" />
                {primaryCtaLabel}
              </button>
              <button
                type="button"
                onClick={handleCancelPayment}
                className="min-h-[50px] px-5 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-sm font-semibold hover:bg-rose-500/10 hover:text-rose-700 dark:hover:text-rose-300 transition-colors"
              >
                Cancel Payment
              </button>
            </div>
          </>
        )}
      </motion.div>
    </motion.div>
  );
};
