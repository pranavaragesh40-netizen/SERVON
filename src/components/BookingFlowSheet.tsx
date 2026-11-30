import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  Briefcase,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Download,
  Home,
  Info,
  MapPin,
  Plus,
  ShieldCheck,
  Star,
  Tag,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { TIME_SLOTS } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import type { BookingRecord, SavedAddress, ServiceItem } from '../types';
import {
  compressImageFile,
  downloadBookingInvoice,
  formatINR,
} from '../utils/feedback';
import { formatCompleteAddress } from '../utils/indiaLocations';
import { AddressForm } from './AddressForm';
import { PaymentCheckoutModal } from './PaymentCheckoutModal';
import { ServicePhoto } from './ServicePhoto';

interface BookingFlowSheetProps {
  service: ServiceItem;
  initialSubServiceName?: string;
  initialApplianceId?: string;
  onBack: () => void;
  onBooked: (booking: BookingRecord) => void;
  onOpenMembership?: () => void;
}

function buildUpcomingDates(days = 7): { iso: string; dayName: string; dayNum: string }[] {
  const result: { iso: string; dayName: string; dayNum: string }[] = [];
  const today = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    result.push({
      iso: d.toISOString().slice(0, 10),
      dayName: i === 0 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short' }),
      dayNum: String(d.getDate()),
    });
  }
  return result;
}

export const BookingFlowSheet: React.FC<BookingFlowSheetProps> = ({
  service,
  initialSubServiceName,
  initialApplianceId,
  onBack,
  onBooked,
  onOpenMembership,
}) => {
  const {
    user,
    profile,
    offers,
    appliances,
    membership,
    getServiceMemberDiscountPercent,
    areaRequests,
    checkedPincode,
    checkPincodeAvailability,
    submitAreaInterestRequest,
    saveAddresses,
    createBooking,
    setSignInOpen,
    showToast,
    playTap,
  } = useServeon();

  const initialSub =
    service.subServices.find((s) => s.name === initialSubServiceName) ||
    service.subServices[0];

  const applianceOptions = service.applianceTypes?.length
    ? service.applianceTypes
    : ['Standard Model', 'Premium Model', 'Commercial Unit'];

  const userAppliances = useMemo(
    () => (user ? appliances.filter((a) => a.userId === user.uid) : []),
    [appliances, user]
  );

  const dateChips = useMemo(() => buildUpcomingDates(7), []);
  const checkedMatchingAddr = checkedPincode
    ? profile.savedAddresses.find((a) => a.pincode === checkedPincode)
    : undefined;
  const defaultAddr =
    checkedMatchingAddr ||
    profile.savedAddresses.find((a) => a.isDefault) ||
    profile.savedAddresses[0];

  const [selectedSubId, setSelectedSubId] = useState(initialSub?.id || '');
  const [selectedType, setSelectedType] = useState(applianceOptions[0]);
  const [linkedApplianceId, setLinkedApplianceId] = useState(
    initialApplianceId || ''
  );
  const [problemDescription, setProblemDescription] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [showAddAddressForm, setShowAddAddressForm] = useState(
    profile.savedAddresses.length === 0
  );
  const [selectedAddressId, setSelectedAddressId] = useState(defaultAddr?.id || '');
  const [customerPhone, setCustomerPhone] = useState(
    defaultAddr?.mobileNumber || profile.phone || '+91 98450 12345'
  );

  const [preferredDate, setPreferredDate] = useState(dateChips[0].iso);
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[1]);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notifyingPin, setNotifyingPin] = useState('');
  const [submittingNotify, setSubmittingNotify] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const selectedAddress: SavedAddress | undefined = useMemo(
    () =>
      profile.savedAddresses.find((a) => a.id === selectedAddressId) ||
      profile.savedAddresses.find((a) => a.isDefault) ||
      profile.savedAddresses[0],
    [profile.savedAddresses, selectedAddressId]
  );

  const addressAvailability = useMemo(() => {
    if (!selectedAddress?.pincode) return null;
    return checkPincodeAvailability(selectedAddress.pincode);
  }, [selectedAddress?.pincode, checkPincodeAvailability]);

  const isServiceSupportedInSelectedPin = Boolean(
    addressAvailability?.available &&
      addressAvailability.area?.supportedServiceIds.includes(service.id)
  );

  const alreadyNotifiedForSelectedPin = useMemo(() => {
    if (!selectedAddress?.pincode) return false;
    if (notifyingPin === selectedAddress.pincode) return true;
    return areaRequests.some(
      (r) => r.pincode === selectedAddress.pincode && r.status === 'waiting'
    );
  }, [selectedAddress?.pincode, notifyingPin, areaRequests]);

  const selectedSub =
    service.subServices.find((s) => s.id === selectedSubId) || service.subServices[0];

  const minimumPrice = selectedSub?.startingPrice ?? service.startingPrice;

  const appliedOffer = useMemo(() => {
    if (!appliedPromoCode) return null;
    return (
      offers.find(
        (o) => o.isActive && o.code.toUpperCase() === appliedPromoCode.toUpperCase()
      ) || null
    );
  }, [offers, appliedPromoCode]);

  const discountAmount = useMemo(() => {
    if (!appliedOffer) return 0;
    if (minimumPrice < appliedOffer.minOrderAmount) return 0;
    if (appliedOffer.discountType === 'flat') {
      return Math.min(minimumPrice, appliedOffer.discountValue);
    }
    return Math.round((minimumPrice * appliedOffer.discountValue) / 100);
  }, [appliedOffer, minimumPrice]);

  const hasPlusBenefit =
    membership.status === 'active' &&
    membership.tier !== 'free' &&
    membership.discountPercent > 0;

  const memberDiscountPercent = useMemo(() => {
    if (!hasPlusBenefit) return 0;
    return getServiceMemberDiscountPercent(service.id, selectedSub?.name);
  }, [hasPlusBenefit, getServiceMemberDiscountPercent, service.id, selectedSub?.name]);

  const memberDiscountAmount = useMemo(() => {
    if (!hasPlusBenefit || memberDiscountPercent <= 0) return 0;
    const baseAfterPromo = Math.max(0, minimumPrice - discountAmount);
    return Math.round((baseAfterPromo * memberDiscountPercent) / 100);
  }, [hasPlusBenefit, minimumPrice, discountAmount, memberDiscountPercent]);

  const estimatedTotal = Math.max(
    0,
    minimumPrice - discountAmount - memberDiscountAmount
  );

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (photoUrls.length >= 4) {
      showToast('Maximum 4 photos can be attached.');
      return;
    }
    setUploadingPhoto(true);
    try {
      const remaining = 4 - photoUrls.length;
      const compressed = await Promise.all(
        files.slice(0, remaining).map((f) => compressImageFile(f))
      );
      setPhotoUrls((prev) => [...prev, ...compressed].slice(0, 4));
      showToast('Photo attached');
    } catch {
      showToast('Could not process selected photo.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleApplyPromo = (codeToApply?: string) => {
    playTap();
    const clean = (codeToApply ?? promoInput).trim().toUpperCase();
    if (!clean) {
      setAppliedPromoCode('');
      return;
    }
    const found = offers.find(
      (o) => o.isActive && o.code.toUpperCase() === clean
    );
    if (!found) {
      showToast(`Promo code "${clean}" is not active.`);
      return;
    }
    if (minimumPrice < found.minOrderAmount) {
      showToast(`${clean} requires minimum ₹${found.minOrderAmount} service charge.`);
      return;
    }
    setPromoInput(clean);
    setAppliedPromoCode(clean);
    showToast(`Applied ${clean}`);
  };

  const handleSaveNewAddress = async (newAddr: SavedAddress) => {
    const shouldBeDefault = newAddr.isDefault || profile.savedAddresses.length === 0;
    const updatedList = [
      ...(shouldBeDefault
        ? profile.savedAddresses.map((a) => ({ ...a, isDefault: false }))
        : profile.savedAddresses),
      { ...newAddr, isDefault: shouldBeDefault },
    ];
    await saveAddresses(updatedList);
    setSelectedAddressId(newAddr.id);
    setCustomerPhone(newAddr.mobileNumber);
    setShowAddAddressForm(false);
  };

  const handleConfirm = async () => {
    playTap();
    if (!user) {
      setSignInOpen(true);
      showToast('Sign in with Google to confirm your real booking.');
      return;
    }

    if (showAddAddressForm) {
      showToast('Please save the new address form first before confirming your booking.');
      return;
    }

    if (!selectedAddress) {
      setShowAddAddressForm(true);
      showToast('Please add and select a service address first.');
      return;
    }

    if (!isServiceSupportedInSelectedPin) {
      showToast(
        `SERVEON ${service.name} is not active in PIN ${selectedAddress.pincode} yet. Tap Notify Me to request coverage.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await createBooking({
        service,
        subServiceName: selectedSub.name,
        applianceOrCleaningType: selectedType,
        problemDescription:
          problemDescription.trim() || `${selectedSub.name} for ${selectedType}`,
        photoUrls,
        customerName: selectedAddress.fullName || profile.fullName,
        customerPhone: customerPhone.trim() || selectedAddress.mobileNumber,
        addressLabel: selectedAddress.addressType || selectedAddress.label,
        addressLine: selectedAddress.addressLine,
        city: selectedAddress.city,
        district: selectedAddress.district,
        state: selectedAddress.state,
        landmark: selectedAddress.landmark || '',
        pincode: selectedAddress.pincode,
        preferredDate,
        timeSlot,
        minimumPrice,
        discountAmount,
        memberDiscountAmount,
        promoCode: discountAmount > 0 ? appliedPromoCode : '',
        estimatedTotal,
        applianceId: linkedApplianceId,
      });

      setConfirmedBooking(created);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to confirm booking.');
    } finally {
      setSubmitting(false);
    }
  };

  // Confirmation Screen with Multi-Payment Trigger & Invoice Download
  if (confirmedBooking) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.25 }}
        className="max-w-xl mx-auto py-4 space-y-6 pb-8"
      >
        <div className="liquid-glass-strong liquid-specular-card rounded-3xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-3xl mx-auto bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/30">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              Booking Confirmed
            </p>
            <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
              We have received your request
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {hasPlusBenefit
                ? 'Priority SERVEON PLUS dispatch requested for your booking.'
                : 'A verified SERVEON specialist will be assigned shortly.'}
            </p>
          </div>

          <div className="rounded-2xl bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-2.5 text-left">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Booking ID</span>
              <span className="font-mono-num font-bold text-sky-600 dark:text-sky-400">
                {confirmedBooking.id}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Customer</span>
              <span className="font-semibold text-right">
                {confirmedBooking.customerName} · {confirmedBooking.customerPhone}
              </span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Service</span>
              <span className="font-semibold text-right">{confirmedBooking.subServiceName}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Type</span>
              <span>{confirmedBooking.applianceOrCleaningType}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Schedule</span>
              <span className="font-mono-num">
                {confirmedBooking.preferredDate} · {confirmedBooking.timeSlot}
              </span>
            </div>
            <div className="pt-1 border-t border-black/5 dark:border-white/10 space-y-1 text-xs">
              <span className="text-slate-500 dark:text-slate-400 block">
                Complete Service Location
              </span>
              <p className="font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                {confirmedBooking.addressLine}, {confirmedBooking.city}, {confirmedBooking.district},{' '}
                {confirmedBooking.state} —{' '}
                <span className="font-mono-num">{confirmedBooking.pincode}</span>
                {confirmedBooking.landmark ? ` (Near ${confirmedBooking.landmark})` : ''}
              </p>
            </div>
            <div className="pt-2 border-t border-black/5 dark:border-white/10 flex items-center justify-between text-sm font-bold">
              <span>Payable Total</span>
              <span className="font-mono-num text-emerald-600 dark:text-emerald-400">
                {formatINR(confirmedBooking.estimatedTotal)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTap();
              setPaymentModalOpen(true);
            }}
            className="w-full min-h-[50px] rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-600/25"
          >
            <CreditCard className="w-4 h-4" />
            Pay Now (UPI / GPay / PhonePe / Cards) or Cash After Service
          </button>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => {
                playTap();
                onBooked(confirmedBooking);
              }}
              className="flex-1 min-h-[46px] rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm transition-colors"
            >
              Track Live Service
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                downloadBookingInvoice(confirmedBooking);
              }}
              className="min-h-[46px] px-4 rounded-2xl bg-white/70 dark:bg-white/10 border border-black/5 dark:border-white/15 font-semibold text-sm flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              Invoice
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                onBack();
              }}
              className="min-h-[46px] px-4 rounded-2xl bg-white/70 dark:bg-white/10 border border-black/5 dark:border-white/15 font-semibold text-sm hover:bg-white dark:hover:bg-white/15 transition-colors"
            >
              Home
            </button>
          </div>
        </div>

        <AnimatePresence>
          {paymentModalOpen && (
            <PaymentCheckoutModal
              booking={confirmedBooking}
              onClose={() => setPaymentModalOpen(false)}
              onPaid={(tx) =>
                setConfirmedBooking((prev) =>
                  prev
                    ? {
                        ...prev,
                        paymentStatus:
                          tx.status === 'successful' ? 'successful' : 'pending',
                        paymentMethod: tx.method,
                        transactionId: tx.id,
                        receiptNumber: tx.receiptNumber,
                      }
                    : null
                )
              }
            />
          )}
        </AnimatePresence>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22 }}
      className="space-y-6 pb-8"
    >
      {/* Back Bar */}
      <div className="flex items-center gap-3 pt-1">
        <button
          type="button"
          onClick={() => {
            playTap();
            onBack();
          }}
          className="min-h-[44px] px-3.5 rounded-2xl liquid-glass flex items-center gap-2 text-sm font-medium hover:bg-white/80 dark:hover:bg-white/15 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>
        <div className="min-w-0">
          <h1 className="font-display font-bold text-xl sm:text-2xl truncate">
            Book {service.name}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {service.tagline}
          </p>
        </div>
      </div>

      {/* 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {/* Hero Service Card */}
          <div className="liquid-glass rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row gap-4 items-start">
            <div className="w-full sm:w-44 shrink-0">
              <ServicePhoto src={service.imageUrl} alt={service.name} />
            </div>
            <div className="space-y-2">
              <h2 className="font-display font-bold text-lg">{service.name}</h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {service.description}
              </p>
              <div className="flex items-start gap-2 text-xs text-sky-700 dark:text-sky-300 pt-1">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Prices start from ₹{service.startingPrice}. Final quote is confirmed after inspection if spare parts or extra scope are needed.
                </span>
              </div>
            </div>
          </div>

          {/* 1. Select Specific Sub-Service */}
          <section className="liquid-glass rounded-3xl p-5 space-y-3.5">
            <h3 className="font-display font-semibold text-base sm:text-lg">
              1. Select Service Option
            </h3>
            <div className="space-y-2.5">
              {service.subServices.map((sub) => {
                const active = sub.id === selectedSubId;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => {
                      playTap();
                      setSelectedSubId(sub.id);
                    }}
                    className={`w-full min-h-[56px] p-4 rounded-2xl text-left border transition-all flex items-start justify-between gap-3 ${
                      active
                        ? 'bg-sky-600/12 border-sky-500 ring-1 ring-sky-500/40'
                        : 'bg-white/45 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white/75 dark:hover:bg-white/10'
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="font-semibold text-sm">{sub.name}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {sub.description}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Est. duration: {sub.duration}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                        Starting from
                      </span>
                      <span className="font-mono-num font-bold text-sm sm:text-base text-sky-600 dark:text-sky-400">
                        {formatINR(sub.startingPrice)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Appliance / Cleaning Type & Problem Description + Photos */}
          <section className="liquid-glass rounded-3xl p-5 space-y-4">
            <h3 className="font-display font-semibold text-base sm:text-lg">
              2. Appliance / Cleaning Details
            </h3>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                Select {service.categoryGroup === 'cleaning' ? 'cleaning type' : 'appliance model type'}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {applianceOptions.map((opt) => {
                  const active = selectedType === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        playTap();
                        setSelectedType(opt);
                      }}
                      className={`min-h-[44px] px-3 py-2 rounded-2xl text-xs sm:text-sm font-medium border text-left transition-all ${
                        active
                          ? 'bg-sky-600 text-white border-sky-500'
                          : 'bg-white/50 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white/80 dark:hover:bg-white/10'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {userAppliances.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                  Link to Registered SERVEON Home Care Appliance (optional)
                </label>
                <select
                  value={linkedApplianceId}
                  onChange={(e) => setLinkedApplianceId(e.target.value)}
                  className="w-full min-h-[44px] px-3 rounded-2xl text-xs sm:text-sm bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15 outline-none"
                >
                  <option value="">None (general doorstep booking)</option>
                  {userAppliances.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.name} ({app.brand || app.category})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="problem-desc" className="text-xs font-medium text-slate-600 dark:text-slate-300 block">
                Describe the issue or special instructions
              </label>
              <textarea
                id="problem-desc"
                rows={3}
                value={problemDescription}
                onChange={(e) => setProblemDescription(e.target.value)}
                placeholder="E.g., AC cooling is low and indoor unit makes mild rattling noise..."
                className="w-full rounded-2xl p-3.5 text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none focus:ring-2 focus:ring-sky-500/60"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Attach photos (optional, up to 4)
                </span>
                <label className="min-h-[40px] px-3.5 rounded-xl bg-white/70 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-white dark:hover:bg-white/15 transition-colors">
                  <Camera className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  {uploadingPhoto ? 'Processing...' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              {photoUrls.length > 0 && (
                <div className="grid grid-cols-4 gap-2.5 pt-1">
                  {photoUrls.map((src, idx) => (
                    <div key={idx} className="relative aspect-square rounded-xl overflow-hidden border border-white/40">
                      <img src={src} alt={`Issue upload ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setPhotoUrls((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove photo"
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 3. Address & Contact */}
          <section className="liquid-glass rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-semibold text-base sm:text-lg">
                3. Service Address &amp; Contact
              </h3>
              {profile.savedAddresses.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    setShowAddAddressForm((v) => !v);
                  }}
                  className="text-xs font-semibold text-sky-600 dark:text-sky-400 min-h-[40px] px-2.5 rounded-xl hover:bg-sky-500/10 flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showAddAddressForm ? 'Choose Saved Address' : 'Add New Address'}
                </button>
              )}
            </div>

            {!showAddAddressForm && profile.savedAddresses.length > 0 ? (
              <div className="space-y-2.5">
                {profile.savedAddresses.map((addr) => {
                  const active = selectedAddress?.id === addr.id;
                  const TypeIcon =
                    addr.addressType === 'Work'
                      ? Briefcase
                      : addr.addressType === 'Other'
                      ? MapPin
                      : Home;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => {
                        playTap();
                        setSelectedAddressId(addr.id);
                        if (addr.mobileNumber) {
                          setCustomerPhone(addr.mobileNumber);
                        }
                      }}
                      className={`w-full p-4 rounded-2xl text-left border flex items-start justify-between gap-3 transition-all ${
                        active
                          ? 'bg-sky-600/12 border-sky-500 ring-1 ring-sky-500/35'
                          : 'bg-white/45 dark:bg-white/5 border-black/5 dark:border-white/10 hover:bg-white/75 dark:hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                          <TypeIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold">{addr.fullName}</span>
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              · {addr.addressType || addr.label}
                            </span>
                            {addr.isDefault && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                                <Star className="w-3 h-3 fill-current" />
                                Default
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {formatCompleteAddress(addr)}
                          </p>
                          <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                            {addr.mobileNumber} · {addr.district}, {addr.state} — {addr.pincode}
                          </p>
                        </div>
                      </div>
                      {active && (
                        <Check className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400 shrink-0 mt-1" />
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-2xl bg-white/45 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200 mb-3">
                  Enter New India Service Address
                </p>
                <AddressForm
                  defaultFullName={profile.fullName}
                  defaultPhone={customerPhone}
                  submitLabel="Save & Select Address"
                  onSubmit={handleSaveNewAddress}
                  onCancel={
                    profile.savedAddresses.length > 0
                      ? () => setShowAddAddressForm(false)
                      : undefined
                  }
                />
              </div>
            )}

            {!showAddAddressForm && (
              <div className="space-y-3">
                {selectedAddress && addressAvailability && (
                  <div
                    className={`rounded-2xl p-3.5 border text-xs space-y-2 ${
                      isServiceSupportedInSelectedPin
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-800 dark:text-emerald-200'
                        : 'bg-amber-500/10 border-amber-500/25 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      {isServiceSupportedInSelectedPin ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-0.5 flex-1">
                        {isServiceSupportedInSelectedPin && addressAvailability.area ? (
                          <>
                            <p className="font-semibold">
                              Great! SERVEON is available in PIN{' '}
                              <span className="font-mono-num">{selectedAddress.pincode}</span>
                            </p>
                            <p className="opacity-90">
                              {[
                                addressAvailability.area.locality,
                                addressAvailability.area.city,
                                addressAvailability.area.state,
                              ]
                                .filter(Boolean)
                                .join(', ')}{' '}
                              ·{' '}
                              {addressAvailability.area.technicianStatus === 'limited'
                                ? `Limited slots (${addressAvailability.area.technicianCount} technicians)`
                                : `${addressAvailability.area.technicianCount} technicians active`}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="font-semibold">
                              {addressAvailability.available
                                ? `${service.name} is not enabled for PIN ${selectedAddress.pincode} yet.`
                                : `We're not available in PIN ${selectedAddress.pincode} yet.`}
                            </p>
                            <p className="opacity-90">
                              Select a different active service address or register your interest so we can notify you when coverage expands.
                            </p>
                          </>
                        )}
                      </div>
                    </div>

                    {!isServiceSupportedInSelectedPin && (
                      <div className="pt-1">
                        {alreadyNotifiedForSelectedPin ? (
                          <p className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            Notify Me registered for PIN {selectedAddress.pincode}
                          </p>
                        ) : (
                          <button
                            type="button"
                            disabled={submittingNotify}
                            onClick={async () => {
                              playTap();
                              if (!user) {
                                setSignInOpen(true);
                                showToast('Sign in with Google to register Notify Me.');
                                return;
                              }
                              setSubmittingNotify(true);
                              try {
                                await submitAreaInterestRequest({
                                  pincode: selectedAddress.pincode,
                                  state: selectedAddress.state,
                                  district: selectedAddress.district,
                                  city: selectedAddress.city,
                                  customerName: selectedAddress.fullName || profile.fullName,
                                  customerPhone: customerPhone || selectedAddress.mobileNumber,
                                  requestedServiceId: service.id,
                                  requestedServiceName: service.name,
                                  notes: `Requested from booking flow (${selectedAddress.locality || selectedAddress.city})`,
                                });
                                setNotifyingPin(selectedAddress.pincode);
                              } catch (err) {
                                showToast(
                                  err instanceof Error ? err.message : 'Unable to save request.'
                                );
                              } finally {
                                setSubmittingNotify(false);
                              }
                            }}
                            className="min-h-[38px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                          >
                            <Bell className="w-3.5 h-3.5" />
                            {submittingNotify
                              ? 'Registering...'
                              : `Notify Me for PIN ${selectedAddress.pincode}`}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label
                    htmlFor="booking-phone"
                    className="text-xs font-medium text-slate-600 dark:text-slate-300 block"
                  >
                    Contact Phone Number for Technician Coordination
                  </label>
                  <input
                    id="booking-phone"
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
              </div>
            )}
          </section>

          {/* 4. Preferred Date & Time Slot */}
          <section className="liquid-glass rounded-3xl p-5 space-y-4">
            <h3 className="font-display font-semibold text-base sm:text-lg flex items-center gap-2">
              <Calendar className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400" />
              4. Preferred Date &amp; Time Slot
            </h3>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {dateChips.map((d) => {
                const active = preferredDate === d.iso;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => {
                      playTap();
                      setPreferredDate(d.iso);
                    }}
                    className={`min-w-[66px] min-h-[60px] rounded-2xl px-3 py-2 flex flex-col items-center justify-center border transition-all shrink-0 ${
                      active
                        ? 'bg-sky-600 text-white border-sky-500 shadow-md shadow-sky-600/20'
                        : 'bg-white/55 dark:bg-white/5 border-black/5 dark:border-white/10'
                    }`}
                  >
                    <span className="text-[11px] opacity-80">{d.dayName}</span>
                    <span className="font-mono-num font-bold text-base">{d.dayNum}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TIME_SLOTS.map((slot) => {
                const active = timeSlot === slot;
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => {
                      playTap();
                      setTimeSlot(slot);
                    }}
                    className={`min-h-[44px] px-3.5 rounded-2xl text-xs sm:text-sm font-medium border flex items-center gap-2 transition-all font-mono-num ${
                      active
                        ? 'bg-sky-600 text-white border-sky-500'
                        : 'bg-white/50 dark:bg-white/5 border-black/5 dark:border-white/10'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5 shrink-0" />
                    {slot}
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Sticky Transparent Price Breakdown & Confirm Column */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 space-y-4">
          <div className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-6 space-y-5">
            <div className="space-y-1">
              <h3 className="font-display font-bold text-lg">
                Transparent Price Summary
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                No hidden charges. Pay online or Cash After Service.
              </p>
            </div>

            {/* SERVEON PLUS Banner */}
            {hasPlusBenefit ? (
              <div className="rounded-2xl plus-gold-glass p-3 flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-semibold text-amber-800 dark:text-amber-200">
                  <Crown className="w-4 h-4 shrink-0 text-amber-500" />
                  SERVEON PLUS Active ({memberDiscountPercent}% OFF + Priority)
                </span>
              </div>
            ) : (
              onOpenMembership && (
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    onOpenMembership();
                  }}
                  className="w-full rounded-2xl bg-gradient-to-r from-indigo-500/15 to-sky-500/15 border border-indigo-500/25 p-3 text-left flex items-center justify-between gap-2 text-xs hover:border-indigo-500/45 transition-colors"
                >
                  <span className="flex items-center gap-2 font-semibold text-indigo-700 dark:text-indigo-300">
                    <Crown className="w-4 h-4 shrink-0" />
                    Unlock up to 20% OFF + Priority Dispatch with SERVEON PLUS
                  </span>
                  <span className="font-bold text-sky-600 dark:text-sky-400 shrink-0">
                    View Plans
                  </span>
                </button>
              )
            )}

            {/* Promo Code Input */}
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  placeholder="Promo code (e.g. SERVE150)"
                  className="flex-1 min-h-[44px] px-3.5 rounded-2xl text-xs sm:text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => handleApplyPromo()}
                  className="min-h-[44px] px-4 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold shrink-0"
                >
                  Apply
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {offers
                  .filter((o) => o.isActive)
                  .map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => handleApplyPromo(o.code)}
                      className="min-h-[34px] px-2.5 rounded-xl text-[11px] font-medium bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-500/20 flex items-center gap-1"
                    >
                      <Tag className="w-3 h-3" />
                      {o.code}
                    </button>
                  ))}
              </div>
            </div>

            {/* Itemized Pricing */}
            <div className="space-y-2.5 pt-2 border-t border-black/5 dark:border-white/10 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300">
                  {selectedSub.name} (Starting min.)
                </span>
                <span className="font-mono-num font-semibold">
                  {formatINR(minimumPrice)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-600 dark:text-slate-300">
                  Visit &amp; Safety Kit Fee
                </span>
                <span className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                  ₹0
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex items-center justify-between gap-2 text-emerald-600 dark:text-emerald-400">
                  <span>Offer Discount ({appliedPromoCode})</span>
                  <span className="font-mono-num font-semibold">
                    -{formatINR(discountAmount)}
                  </span>
                </div>
              )}
              {memberDiscountAmount > 0 && (
                <div className="flex items-center justify-between gap-2 text-amber-700 dark:text-amber-300">
                  <span>SERVEON PLUS ({memberDiscountPercent}% OFF)</span>
                  <span className="font-mono-num font-semibold">
                    -{formatINR(memberDiscountAmount)}
                  </span>
                </div>
              )}
              <div className="pt-3 border-t border-black/5 dark:border-white/10 flex items-center justify-between">
                <div>
                  <span className="font-display font-bold text-base">Estimated Total</span>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Pay online (UPI / Cards) or Cash After Service
                  </span>
                </div>
                <span className="font-mono-num font-bold text-2xl text-sky-600 dark:text-sky-400">
                  {formatINR(estimatedTotal)}
                </span>
              </div>
            </div>

            {/* Complete Service Location Preview */}
            {selectedAddress && !showAddAddressForm && (
              <div className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    Complete Service Location
                  </span>
                  <span>{selectedAddress.addressType || selectedAddress.label}</span>
                </div>
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  {selectedAddress.fullName} ·{' '}
                  <span className="font-mono-num">
                    {customerPhone || selectedAddress.mobileNumber}
                  </span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {formatCompleteAddress(selectedAddress)}
                </p>
              </div>
            )}

            <div className="rounded-2xl bg-sky-500/10 border border-sky-500/20 p-3 flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300">
              <ShieldCheck className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
              <span>
                Final price may change only if spare parts or extra repairs are required, and you approve any added cost first.
              </span>
            </div>

            <button
              type="button"
              disabled={
                submitting ||
                showAddAddressForm ||
                !selectedAddress ||
                !isServiceSupportedInSelectedPin
              }
              onClick={() => void handleConfirm()}
              className="w-full min-h-[52px] rounded-2xl bg-sky-600 hover:bg-sky-500 disabled:opacity-55 disabled:cursor-not-allowed text-white font-semibold text-sm sm:text-base shadow-lg shadow-sky-600/25 transition-all active:scale-[0.98]"
            >
              {submitting
                ? 'Confirming Booking...'
                : showAddAddressForm
                ? 'Save Address Above to Continue'
                : !selectedAddress
                ? 'Select Service Address to Continue'
                : !isServiceSupportedInSelectedPin
                ? `Unavailable in PIN ${selectedAddress.pincode}`
                : user
                ? `Confirm Booking · ${formatINR(estimatedTotal)}`
                : 'Sign In to Confirm Booking'}
            </button>
          </div>
        </aside>
      </div>
    </motion.div>
  );
};
