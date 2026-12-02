import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Crown,
  FileUp,
  Heart,
  ImageOff,
  MapPin,
  Minus,
  PackageCheck,
  Phone,
  Pill,
  Plus,
  ScanText,
  Search,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { AnimatePresence, motion } from 'motion/react';
import { DELIVERY_TIERS, MEDICINE_CATEGORIES } from '../data/pharmacyCatalog';
import { useServeon } from '../context/ServeonContext';
import type {
  DeliveryTierId,
  MedicineCategory,
  MedicineItem,
  MedicineOrder,
  RxVerificationRecord,
  SavedAddress,
  VerifiedPharmacy,
} from '../types';
import { compressImageFile, formatINR } from '../utils/feedback';
import { formatCompleteAddress } from '../utils/indiaLocations';
import { AddressForm } from './AddressForm';
import { PaymentCheckoutModal } from './PaymentCheckoutModal';
import {
  PrescriptionReaderModal,
  type VerifiedPrescriptionResult,
} from './PrescriptionReaderModal';

interface PharmacyViewProps {
  initialSearchQuery?: string;
  initialCategory?: MedicineCategory | 'All';
  openCartInitially?: boolean;
  openRxUploadInitially?: boolean;
  onCartDrawerClose?: () => void;
  onOrderPlaced?: (order: MedicineOrder) => void;
}

export const StudioMedicinePhoto: React.FC<{
  src?: string;
  alt: string;
  subLabel?: string;
  aspectClass?: string;
}> = ({ src, alt, subLabel, aspectClass = 'aspect-square' }) => {
  const [retryCount, setRetryCount] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setRetryCount(0);
    setFailed(false);
  }, [src]);

  const cleanSrc = (src || '').trim();
  const effectiveSrc = useMemo(() => {
    if (!cleanSrc) return '';
    if (retryCount === 0 || cleanSrc.startsWith('data:')) return cleanSrc;
    const sep = cleanSrc.includes('?') ? '&' : '?';
    return `${cleanSrc}${sep}retry=${retryCount}`;
  }, [cleanSrc, retryCount]);

  if (!effectiveSrc || failed) {
    return (
      <div
        className={`${aspectClass} w-full rounded-[18px] bg-white border border-slate-200/90 flex flex-col items-center justify-center text-center px-4 select-none`}
      >
        <ImageOff className="w-6 h-6 text-slate-400 mb-1.5" />
        <span className="text-xs font-semibold text-slate-600">
          Image Not Available
        </span>
        {subLabel && (
          <span className="text-[10px] text-slate-400 mt-0.5 truncate max-w-full">
            {subLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`${aspectClass} w-full rounded-[18px] bg-white border border-slate-200/90 flex items-center justify-center overflow-hidden p-3`}
    >
      <img
        src={effectiveSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        loading="eager"
        decoding="async"
        onError={() => {
          if (retryCount < 1) {
            setRetryCount((c) => c + 1);
          } else {
            setFailed(true);
          }
        }}
        className="w-full h-full object-contain"
      />
    </div>
  );
};

export const PharmacyView: React.FC<PharmacyViewProps> = ({
  initialSearchQuery = '',
  initialCategory = 'All',
  openCartInitially = false,
  openRxUploadInitially = false,
  onCartDrawerClose,
  onOrderPlaced,
}) => {
  const {
    user,
    setSignInOpen,
    profile,
    pharmacies,
    medicines,
    cart,
    cartItemsDetailed,
    cartTotalQty,
    cartRequiresPrescription,
    cartSubtotalINR,
    cartMrpTotalINR,
    offers,
    membership,
    appConfig,
    recentSearches,
    addRecentSearch,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    computeDeliveryCharge,
    createMedicineOrder,
    toggleFavouriteMedicine,
    saveAddresses,
    playTap,
    showToast,
  } = useServeon();

  const [searchTerm, setSearchTerm] = useState(initialSearchQuery);
  const [selectedCategory, setSelectedCategory] = useState<MedicineCategory | 'All'>(
    initialCategory
  );
  const [selectedPharmacyId, setSelectedPharmacyId] = useState<string>('all');
  const [rxFilter, setRxFilter] = useState<'all' | 'otc' | 'rx'>('all');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [selectedMedicine, setSelectedMedicine] = useState<MedicineItem | null>(null);

  const [cartOpen, setCartOpen] = useState(openCartInitially || openRxUploadInitially);
  const [deliveryTier, setDeliveryTier] = useState<DeliveryTierId>('standard');
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState('');
  const [prescriptionImageUrl, setPrescriptionImageUrl] = useState('');
  const [prescriptionFileName, setPrescriptionFileName] = useState('');
  const [prescriptionDoctorNote, setPrescriptionDoctorNote] = useState('');
  const [rxVerification, setRxVerification] = useState<RxVerificationRecord | null>(null);
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    () =>
      profile.savedAddresses.find((a) => a.isDefault)?.id ||
      profile.savedAddresses[0]?.id ||
      ''
  );
  const [addingNewAddress, setAddingNewAddress] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [orderToPay, setOrderToPay] = useState<MedicineOrder | null>(null);
  const [rxReaderOpen, setRxReaderOpen] = useState(false);
  const rxSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSearchTerm(initialSearchQuery);
  }, [initialSearchQuery]);

  useEffect(() => {
    setSelectedCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    if (openCartInitially || openRxUploadInitially) {
      setCartOpen(true);
    }
  }, [openCartInitially, openRxUploadInitially]);

  useEffect(() => {
    if (openRxUploadInitially && cartOpen) {
      const timer = window.setTimeout(() => {
        rxSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 250);
      return () => window.clearTimeout(timer);
    }
  }, [openRxUploadInitially, cartOpen]);

  useEffect(() => {
    if (
      !profile.savedAddresses.some((a) => a.id === selectedAddressId) &&
      profile.savedAddresses.length > 0
    ) {
      const def =
        profile.savedAddresses.find((a) => a.isDefault) || profile.savedAddresses[0];
      setSelectedAddressId(def.id);
    }
  }, [profile.savedAddresses, selectedAddressId]);

  const verifiedPharmacies = useMemo(
    () => pharmacies.filter((p) => p.isVerified),
    [pharmacies]
  );

  const pharmacyMap = useMemo(() => {
    const map = new Map<string, VerifiedPharmacy>();
    verifiedPharmacies.forEach((p) => map.set(p.id, p));
    return map;
  }, [verifiedPharmacies]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    cart.forEach((c) => map.set(c.medicineId, c.quantity));
    return map;
  }, [cart]);

  const filteredMedicines = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return medicines.filter((m) => {
      if (!m.isActive) return false;
      if (selectedCategory !== 'All' && m.category !== selectedCategory) return false;
      if (selectedPharmacyId !== 'all' && m.pharmacyId !== selectedPharmacyId) return false;
      if (rxFilter === 'otc' && m.prescriptionRequired) return false;
      if (rxFilter === 'rx' && !m.prescriptionRequired) return false;
      if (onlyInStock && (!m.inStock || m.stockQty <= 0)) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.genericComposition.toLowerCase().includes(q) ||
        m.manufacturer.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        (m.productType || '').toLowerCase().includes(q) ||
        (m.usedFor || '').toLowerCase().includes(q) ||
        m.pharmacyName.toLowerCase().includes(q)
      );
    });
  }, [
    medicines,
    searchTerm,
    selectedCategory,
    selectedPharmacyId,
    rxFilter,
    onlyInStock,
  ]);

  const deliveryCalc = useMemo(
    () => computeDeliveryCharge(deliveryTier, cartSubtotalINR),
    [computeDeliveryCharge, deliveryTier, cartSubtotalINR]
  );

  const activePlusPlan = useMemo(
    () =>
      appConfig.membershipPlans.find((p) => p.id === membership.tier) ||
      appConfig.membershipPlans[0],
    [appConfig.membershipPlans, membership.tier]
  );

  const isPlusActive = membership.status === 'active' && membership.tier !== 'free';

  const promoCalculation = useMemo(() => {
    let promoDiscount = 0;
    const clean = appliedPromoCode.trim().toUpperCase();
    if (clean) {
      const matched = offers.find(
        (o) =>
          o.isActive &&
          o.code.toUpperCase() === clean &&
          cartSubtotalINR >= o.minOrderAmount
      );
      if (matched) {
        promoDiscount =
          matched.discountType === 'flat'
            ? matched.discountValue
            : Math.round((cartSubtotalINR * matched.discountValue) / 100);
      }
    }
    const plusDiscount =
      isPlusActive && (activePlusPlan?.pharmacyDiscountPercent || 0) > 0
        ? Math.round(
            (cartSubtotalINR * (activePlusPlan?.pharmacyDiscountPercent || 0)) / 100
          )
        : 0;
    const raw = Math.max(promoDiscount, plusDiscount);
    const applied = cartSubtotalINR > 1 ? Math.min(raw, cartSubtotalINR - 1) : 0;
    return {
      discountINR: applied,
      sourceLabel:
        plusDiscount >= promoDiscount && plusDiscount > 0
          ? `MEDICARE PLUS (${activePlusPlan?.pharmacyDiscountPercent}% off)`
          : applied > 0
            ? `Promo ${clean}`
            : '',
    };
  }, [appliedPromoCode, offers, cartSubtotalINR, isPlusActive, activePlusPlan]);

  const totalPayableINR = Math.max(
    0,
    cartSubtotalINR - promoCalculation.discountINR + deliveryCalc.chargeINR
  );
  const mrpSavingsINR = Math.max(0, cartMrpTotalINR - cartSubtotalINR);

  const closeCartDrawer = () => {
    setCartOpen(false);
    onCartDrawerClose?.();
  };

  const handleApplyPromo = () => {
    const clean = promoCodeInput.trim().toUpperCase();
    if (!clean) {
      setAppliedPromoCode('');
      return;
    }
    const matched = offers.find((o) => o.isActive && o.code.toUpperCase() === clean);
    if (!matched) {
      showToast(`Promo code ${clean} is not active.`);
      return;
    }
    if (cartSubtotalINR < matched.minOrderAmount) {
      showToast(`Add ${formatINR(matched.minOrderAmount - cartSubtotalINR)} more to use ${clean}.`);
      return;
    }
    setAppliedPromoCode(clean);
    playTap();
    showToast(`Applied ${clean}`);
  };

  const handleUploadPrescription = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 960, 0.72);
      setPrescriptionImageUrl(compressed);
      setPrescriptionFileName(file.name);
      setRxVerification(null);
      setRxReaderOpen(true);
      playTap();
      showToast('Prescription attached. Complete the 5-field manual check against the original photo.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to read prescription image.');
    }
  };

  const handleVerifiedPrescriptionSearch = (result: VerifiedPrescriptionResult) => {
    setRxReaderOpen(false);
    setSelectedCategory('All');
    setSelectedPharmacyId('all');
    setRxFilter('all');
    setSearchTerm(result.searchQuery);
    addRecentSearch(result.searchQuery);
    setPrescriptionImageUrl(result.imageDataUrl);
    setPrescriptionFileName(result.fileName);
    setPrescriptionDoctorNote(result.verifiedNote.slice(0, 300));
    setRxVerification(result.rxVerification);
    if (cartItemsDetailed.length === 0) {
      setCartOpen(false);
    }
    playTap();
    showToast(
      `Verified Rx "${result.searchQuery}" (${result.rxVerification.strength}). Saved for pharmacist check.`
    );
  };

  const handleSaveNewDeliveryAddress = async (addr: SavedAddress) => {
    const updated = [
      { ...addr, isDefault: true },
      ...profile.savedAddresses.map((a) => ({ ...a, isDefault: false })),
    ];
    await saveAddresses(updated);
    setSelectedAddressId(addr.id);
    setAddingNewAddress(false);
  };

  const handlePlaceOrderAndPay = async () => {
    if (!user || !user.emailVerified) {
      setSignInOpen(true);
      showToast('Sign in with Google to place your medicine order.');
      return;
    }
    if (cartItemsDetailed.length === 0) {
      showToast('Your medicine cart is empty.');
      return;
    }
    if (cartRequiresPrescription && (!prescriptionImageUrl || !rxVerification)) {
      setRxReaderOpen(true);
      showToast('Complete the 5-field prescription check against the original photo before checkout.');
      return;
    }
    const chosenAddress =
      profile.savedAddresses.find((a) => a.id === selectedAddressId) ||
      profile.savedAddresses[0];
    if (!chosenAddress) {
      setAddingNewAddress(true);
      showToast('Please add a delivery address first.');
      return;
    }

    setPlacingOrder(true);
    try {
      const created = await createMedicineOrder({
        customerName: chosenAddress.fullName || profile.fullName,
        customerPhone: chosenAddress.mobileNumber || profile.phone,
        addressLabel: String(chosenAddress.label || chosenAddress.addressType),
        addressLine: formatCompleteAddress(chosenAddress),
        city: chosenAddress.city,
        district: chosenAddress.district,
        state: chosenAddress.state,
        pincode: chosenAddress.pincode,
        landmark: chosenAddress.landmark || '',
        deliveryTier,
        prescriptionImageUrl,
        prescriptionDoctorNote,
        rxVerification: rxVerification || undefined,
        promoCode: appliedPromoCode,
      });
      setPrescriptionImageUrl('');
      setPrescriptionFileName('');
      setPrescriptionDoctorNote('');
      setRxVerification(null);
      setAppliedPromoCode('');
      setPromoCodeInput('');
      closeCartDrawer();
      setOrderToPay(created);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not place medicine order.');
    } finally {
      setPlacingOrder(false);
    }
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Top Licensed Pharmacy Header */}
      <section className="liquid-glass-strong rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Verified Licensed Pharmacies Only · Legal MRP Guarantee</span>
            </div>
            <div className="flex items-center gap-2.5 mt-1.5">
              <BrandLogo size="sm" />
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
                MEDICARE PLUS Pharmacy
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              Genuine medicines sourced strictly from licensed Kerala pharmacies. Schedule H &amp; prescription items require a doctor prescription checked by a licensed pharmacist before packing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                playTap();
                setRxReaderOpen(true);
              }}
              className="px-4 py-3 rounded-2xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 hover:border-sky-500/40 text-xs sm:text-sm font-semibold flex items-center gap-2 min-h-[46px] whitespace-nowrap"
            >
              <ScanText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>Scan &amp; Read Rx</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                setCartOpen(true);
                window.setTimeout(() => {
                  rxSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 220);
              }}
              className="px-4 py-3 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs sm:text-sm font-semibold flex items-center gap-2 min-h-[46px] whitespace-nowrap"
            >
              <FileUp className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              <span>Upload Rx</span>
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                setCartOpen(true);
              }}
              className="liquid-glass-button text-white rounded-2xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 min-h-[46px]"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Cart ({cartTotalQty})</span>
              {cartSubtotalINR > 0 && (
                <span className="font-mono-num text-xs bg-white/20 px-2 py-0.5 rounded-lg">
                  {formatINR(cartSubtotalINR)}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Search Input + Pharmacy Select */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (searchTerm.trim()) addRecentSearch(searchTerm.trim());
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search medicines by name, composition (e.g. Paracetamol), brand or pharmacy..."
              className="w-full liquid-glass-input rounded-2xl pl-10 pr-9 py-3 text-sm outline-none focus:ring-2 focus:ring-sky-500/40"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear medicine search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <select
            value={selectedPharmacyId}
            onChange={(e) => setSelectedPharmacyId(e.target.value)}
            aria-label="Filter by verified pharmacy"
            className="liquid-glass-input rounded-2xl px-3.5 py-3 text-xs sm:text-sm font-medium outline-none sm:max-w-[260px]"
          >
            <option value="all">All Verified Pharmacies ({verifiedPharmacies.length})</option>
            {verifiedPharmacies.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </form>

        {/* Recent Searches & Quick Rx/OTC Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {recentSearches.slice(0, 4).map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  playTap();
                  setSearchTerm(term);
                }}
                className="px-2.5 py-1 rounded-xl text-xs bg-white/60 dark:bg-white/10 border border-black/5 dark:border-white/10 hover:border-sky-400/50 transition-colors"
              >
                {term}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'otc', 'rx'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  playTap();
                  setRxFilter(mode);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  rxFilter === mode
                    ? 'bg-sky-600 text-white'
                    : 'bg-white/55 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                }`}
              >
                {mode === 'all' ? 'All Items' : mode === 'otc' ? 'OTC Only' : 'Rx Required'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                playTap();
                setOnlyInStock((v) => !v);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                onlyInStock
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white/55 dark:bg-white/10 text-slate-700 dark:text-slate-300'
              }`}
            >
              In Stock Only
            </button>
          </div>
        </div>
      </section>

      {/* Category Filter Strip (Clean text controls without stock images) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          type="button"
          onClick={() => {
            playTap();
            setSelectedCategory('All');
          }}
          className={`shrink-0 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-colors whitespace-nowrap ${
            selectedCategory === 'All'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'liquid-glass text-slate-700 dark:text-slate-200'
          }`}
        >
          All Categories ({medicines.filter((m) => m.isActive).length})
        </button>
        {MEDICINE_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => {
              playTap();
              setSelectedCategory(cat);
            }}
            className={`shrink-0 px-3.5 py-2.5 rounded-2xl text-xs font-semibold transition-colors whitespace-nowrap ${
              selectedCategory === cat
                ? 'bg-sky-600 text-white shadow-sm'
                : 'liquid-glass text-slate-700 dark:text-slate-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Results Count + Curated Catalogue Information Banner */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600 dark:text-slate-400">
          <span>
            Showing <strong className="font-mono-num">{filteredMedicines.length}</strong> medicine(s) from verified pharmacies
          </span>
          {isPlusActive && (
            <span className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1">
              <Crown className="w-3.5 h-3.5" />
              MEDICARE PLUS: ₹0 Standard Delivery &amp; {activePlusPlan?.pharmacyDiscountPercent}% Member Savings
            </span>
          )}
        </div>
        <p className="px-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Curated catalogue of commonly used OTC medicines, prescription items, and home health devices stocked by licensed Kerala partner pharmacies (this is not an exhaustive list of every medicine sold in India). Product descriptions are general reference only — always follow your doctor’s advice or pack instructions.
        </p>
      </div>

      {/* Medicine Grid */}
      {filteredMedicines.length === 0 ? (
        <div className="liquid-glass rounded-2xl p-10 text-center space-y-3">
          <Pill className="w-10 h-10 mx-auto text-slate-400" />
          <h3 className="font-display font-bold text-lg">No matching medicines found</h3>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Try clearing your category or pharmacy filter, or search by generic salt name such as Paracetamol, ORS, or Metformin.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchTerm('');
              setSelectedCategory('All');
              setSelectedPharmacyId('all');
              setRxFilter('all');
              setOnlyInStock(false);
            }}
            className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMedicines.map((med) => {
            const qtyInCart = cartQtyMap.get(med.id) || 0;
            const isFav = profile.favouriteMedicineIds.includes(med.id);
            const pharmacy = pharmacyMap.get(med.pharmacyId);
            const outOfStock = !med.inStock || med.stockQty <= 0;
            const discountPct =
              med.mrp > med.sellingPrice
                ? Math.round(((med.mrp - med.sellingPrice) / med.mrp) * 100)
                : 0;

            return (
              <article
                key={med.id}
                className="liquid-glass rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  {/* Product Studio Container */}
                  <div
                    onClick={() => {
                      playTap();
                      setSelectedMedicine(med);
                    }}
                    className="relative cursor-pointer"
                  >
                    <StudioMedicinePhoto
                      src={med.imageUrl}
                      alt={`${med.name} by ${med.manufacturer}`}
                      subLabel={`${med.manufacturer} · ${med.packSize}`}
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void toggleFavouriteMedicine(med.id);
                      }}
                      aria-label={isFav ? 'Remove from saved medicines' : 'Save medicine'}
                      className="absolute top-2.5 right-2.5 w-9 h-9 rounded-full bg-white/90 dark:bg-slate-900/80 border border-black/10 dark:border-white/15 flex items-center justify-center shadow-sm"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          isFav
                            ? 'fill-rose-500 text-rose-500'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      />
                    </button>
                  </div>

                  {/* Medicine Details */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                      <span
                        className={
                          med.prescriptionRequired
                            ? 'text-amber-700 dark:text-amber-300'
                            : 'text-emerald-700 dark:text-emerald-300'
                        }
                      >
                        {med.prescriptionRequired ? 'Rx Required · Pharmacist Review' : 'OTC · No Prescription Needed'}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {med.category}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        setSelectedMedicine(med);
                      }}
                      className="text-left w-full"
                    >
                      <h3 className="font-display font-bold text-base leading-snug hover:text-sky-600 dark:hover:text-sky-400 transition-colors">
                        {med.name}
                      </h3>
                    </button>

                    <p className="text-xs font-medium text-slate-700 dark:text-slate-200 line-clamp-1">
                      {med.genericComposition}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {med.manufacturer}
                      {med.productType ? ` · ${med.productType}` : ''}
                      {med.strength ? ` · ${med.strength}` : ''}
                      {` · ${med.packSize}`}
                    </p>
                    {med.usedFor && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {med.usedFor}
                      </p>
                    )}

                    <div className="pt-1 border-t border-black/5 dark:border-white/10 text-[11px] text-slate-600 dark:text-slate-300 space-y-0.5">
                      <div className="flex items-center gap-1.5 font-medium truncate">
                        <Building2 className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                        <span className="truncate">{pharmacy?.name || med.pharmacyName}</span>
                      </div>
                      <div className="font-mono-num text-[10px] text-slate-500 dark:text-slate-400">
                        License: {pharmacy?.drugLicenseNo || med.pharmacyLicenseNo}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Legal MRP + Action */}
                <div className="pt-2 border-t border-black/5 dark:border-white/10 flex items-end justify-between gap-3">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-display font-bold text-lg font-mono-num">
                        {formatINR(med.sellingPrice)}
                      </span>
                      {med.mrp > med.sellingPrice && (
                        <span className="text-xs text-slate-400 line-through font-mono-num">
                          MRP {formatINR(med.mrp)}
                        </span>
                      )}
                      {discountPct > 0 && (
                        <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 font-mono-num">
                          {discountPct}% off
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[11px] font-medium font-mono-num ${
                        outOfStock
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {outOfStock
                        ? 'Currently out of stock'
                        : `In stock (${med.stockQty} available)`}
                    </p>
                  </div>

                  {qtyInCart > 0 ? (
                    <div className="flex items-center gap-1.5 bg-sky-600 text-white rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => updateCartQty(med.id, qtyInCart - 1)}
                        aria-label="Decrease quantity"
                        className="w-8 h-8 rounded-lg hover:bg-white/15 flex items-center justify-center"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="font-mono-num text-sm font-bold min-w-[22px] text-center">
                        {qtyInCart}
                      </span>
                      <button
                        type="button"
                        onClick={() => addToCart(med, 1)}
                        disabled={qtyInCart >= med.stockQty}
                        aria-label="Increase quantity"
                        className="w-8 h-8 rounded-lg hover:bg-white/15 disabled:opacity-40 flex items-center justify-center"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => addToCart(med, 1)}
                      className="px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:bg-slate-400/50 text-white text-xs font-semibold min-h-[40px] transition-colors shrink-0"
                    >
                      {outOfStock ? 'Out of stock' : 'Add to Cart'}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Floating Cart Summary Bar */}
      {cartTotalQty > 0 && !cartOpen && (
        <div className="fixed bottom-21 left-1/2 -translate-x-1/2 z-30 w-full max-w-xl px-3">
          <button
            type="button"
            onClick={() => {
              playTap();
              setCartOpen(true);
            }}
            className="w-full liquid-glass-button text-white rounded-2xl px-4 py-3 flex items-center justify-between gap-3 shadow-2xl"
          >
            <div className="flex items-center gap-2.5 text-left">
              <ShoppingBag className="w-5 h-5 shrink-0" />
              <div>
                <p className="text-xs font-bold font-mono-num">
                  {cartTotalQty} item(s) · {formatINR(cartSubtotalINR)}
                </p>
                <p className="text-[11px] text-white/90">
                  {cartRequiresPrescription
                    ? 'Prescription upload required at checkout'
                    : 'Verified OTC medicines ready for delivery'}
                </p>
              </div>
            </div>
            <span className="text-xs font-bold bg-white/20 px-3 py-1.5 rounded-xl shrink-0">
              Checkout →
            </span>
          </button>
        </div>
      )}

      {/* Medicine Details Modal */}
      <AnimatePresence>
        {selectedMedicine && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelectedMedicine(null)}
          >
            <motion.div
              initial={{ y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 28, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5 mb-1">
                    <BrandLogo size="xs" />
                    <span className="text-[11px] font-bold tracking-wide text-sky-700 dark:text-sky-300">
                      MEDICARE PLUS PHARMACY
                    </span>
                  </div>
                  <p
                    className={`text-xs font-semibold ${
                      selectedMedicine.prescriptionRequired
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {selectedMedicine.prescriptionRequired
                      ? 'Schedule H / Prescription Medicine · Pharmacist Approval Required'
                      : 'Over-the-Counter (OTC) Medicine'}
                  </p>
                  <h2 className="font-display text-xl font-bold mt-0.5">
                    {selectedMedicine.name}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {selectedMedicine.genericComposition} · {selectedMedicine.packSize}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMedicine(null)}
                  aria-label="Close medicine details"
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="max-w-[260px] w-full mx-auto">
                <StudioMedicinePhoto
                  src={selectedMedicine.imageUrl}
                  alt={selectedMedicine.name}
                  subLabel={`${selectedMedicine.manufacturer} · ${selectedMedicine.packSize}`}
                  aspectClass="aspect-square"
                />
              </div>

              {/* Structured Medicine Fact Sheet */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Brand &amp; Manufacturer
                  </p>
                  <p className="font-semibold mt-0.5">{selectedMedicine.manufacturer}</p>
                </div>
                <div className="p-2.5 rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Type, Strength &amp; Pack
                  </p>
                  <p className="font-semibold mt-0.5">
                    {[selectedMedicine.productType, selectedMedicine.strength, selectedMedicine.packSize]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="col-span-2 p-2.5 rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Active Ingredient / Composition
                  </p>
                  <p className="font-semibold mt-0.5">{selectedMedicine.genericComposition}</p>
                </div>
              </div>

              <div className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    What It Is Generally Used For
                  </p>
                  <p className="mt-0.5 leading-relaxed">
                    {selectedMedicine.usedFor || selectedMedicine.description}
                  </p>
                </div>

                {selectedMedicine.usageNote && (
                  <div className="p-3 rounded-2xl bg-sky-500/10 border border-sky-500/20 text-xs text-slate-800 dark:text-slate-100">
                    <strong>General Handling &amp; Guidance:</strong> {selectedMedicine.usageNote}
                  </div>
                )}

                {selectedMedicine.warnings && (
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-950 dark:text-amber-200">
                    <strong>Important Warnings &amp; Precautions:</strong> {selectedMedicine.warnings}
                  </div>
                )}
              </div>

              {(() => {
                const ph = pharmacyMap.get(selectedMedicine.pharmacyId);
                return (
                  <div className="p-3.5 rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{ph?.name || selectedMedicine.pharmacyName}</span>
                      </p>
                      <span
                        className={`font-mono-num font-bold ${
                          selectedMedicine.inStock && selectedMedicine.stockQty > 0
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {selectedMedicine.inStock && selectedMedicine.stockQty > 0
                          ? `In stock (${selectedMedicine.stockQty})`
                          : 'Out of stock'}
                      </span>
                    </div>
                    <p className="font-mono-num text-slate-600 dark:text-slate-300">
                      Drug License #: {ph?.drugLicenseNo || selectedMedicine.pharmacyLicenseNo}
                    </p>
                    {ph && (
                      <>
                        <p className="text-slate-500 dark:text-slate-400">
                          {ph.address}, {ph.city} — {ph.pincode}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5" />
                          <span className="font-mono-num">{ph.phone}</span>
                          <span>· {ph.operatingHours}</span>
                        </p>
                      </>
                    )}
                  </div>
                );
              })()}

              <div className="flex items-center justify-between pt-2 border-t border-black/5 dark:border-white/10">
                <div>
                  <span className="font-display font-bold text-2xl font-mono-num">
                    {formatINR(selectedMedicine.sellingPrice)}
                  </span>
                  {selectedMedicine.mrp > selectedMedicine.sellingPrice && (
                    <span className="ml-2 text-xs text-slate-400 line-through font-mono-num">
                      MRP {formatINR(selectedMedicine.mrp)}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!selectedMedicine.inStock || selectedMedicine.stockQty <= 0}
                  onClick={() => {
                    addToCart(selectedMedicine, 1);
                    setSelectedMedicine(null);
                    setCartOpen(true);
                  }}
                  className="liquid-glass-button text-white px-5 py-3 rounded-2xl text-sm font-semibold disabled:opacity-50"
                >
                  Add &amp; Open Cart
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cart & Checkout Drawer */}
      <AnimatePresence>
        {cartOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-end"
            onClick={closeCartDrawer}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 320, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong w-full max-w-xl h-full overflow-y-auto p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-black/10 dark:border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <ShoppingBag className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                  <div>
                    <h2 className="font-display text-lg font-bold">
                      Pharmacy Cart &amp; Prescription Upload
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {cartTotalQty} item(s) · Legal MRP Verified
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeCartDrawer}
                  aria-label="Close cart drawer"
                  className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Prescription Upload Box (Accessible immediately even before checkout) */}
              <div
                ref={rxSectionRef}
                className={`p-4 rounded-2xl border space-y-3 ${
                  cartRequiresPrescription
                    ? 'bg-amber-500/10 border-amber-500/35'
                    : 'bg-white/50 dark:bg-white/5 border-black/5 dark:border-white/10'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {cartRequiresPrescription ? (
                    <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <PackageCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="text-sm font-bold">
                      {cartRequiresPrescription
                        ? 'Doctor Prescription Upload Required'
                        : 'Upload Doctor Prescription'}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                      {cartRequiresPrescription
                        ? 'Your cart includes Schedule H / Rx medicine(s). A licensed pharmacist must verify your prescription before packing and dispatch.'
                        : 'Attach a valid doctor prescription before adding Rx medicines, or proceed without one for OTC items.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setRxReaderOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-white/85 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center gap-2"
                  >
                    <ScanText className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>{prescriptionImageUrl ? 'Inspect / Verify Rx' : 'Scan & Read Rx'}</span>
                  </button>
                  <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center gap-2">
                    <FileUp className="w-4 h-4" />
                    <span>
                      {prescriptionImageUrl ? 'Replace Rx Image' : 'Upload Prescription Photo'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadPrescription}
                      className="hidden"
                    />
                  </label>
                  {prescriptionFileName && (
                    <span className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {prescriptionFileName}
                    </span>
                  )}
                  {prescriptionImageUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setPrescriptionImageUrl('');
                        setPrescriptionFileName('');
                        setRxVerification(null);
                      }}
                      className="text-xs text-rose-600 hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>

                {prescriptionImageUrl && (
                  <img
                    src={prescriptionImageUrl}
                    alt="Uploaded doctor prescription preview"
                    className="max-h-36 rounded-xl border border-black/10 dark:border-white/15 object-contain bg-white"
                  />
                )}

                {rxVerification ? (
                  <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1">
                    <p className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>5-Field Rx Check Completed (Pharmacist Verification Pending)</span>
                    </p>
                    <p className="text-slate-700 dark:text-slate-200">
                      {rxVerification.medicineName} · {rxVerification.strength} · {rxVerification.dosage} · {rxVerification.frequency} · {rxVerification.duration}
                    </p>
                  </div>
                ) : (
                  cartRequiresPrescription && (
                    <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-amber-800 dark:text-amber-200">
                        Manual 5-field check against the original Rx photo is required before checkout.
                      </span>
                      <button
                        type="button"
                        onClick={() => setRxReaderOpen(true)}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
                      >
                        Complete Check
                      </button>
                    </div>
                  )
                )}

                <input
                  type="text"
                  value={prescriptionDoctorNote}
                  onChange={(e) => setPrescriptionDoctorNote(e.target.value)}
                  placeholder="Optional patient/doctor note for pharmacist..."
                  className="w-full liquid-glass-input rounded-xl px-3 py-2 text-xs outline-none"
                />
              </div>

              {cartItemsDetailed.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <ShoppingBag className="w-10 h-10 mx-auto text-slate-400" />
                  <h3 className="font-display font-bold text-base">Your cart is empty</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                    Add verified OTC or prescription medicines from licensed Kerala pharmacies to complete checkout.
                  </p>
                  <button
                    type="button"
                    onClick={closeCartDrawer}
                    className="px-5 py-2.5 rounded-2xl bg-sky-600 text-white text-xs font-semibold"
                  >
                    Browse Medicines
                  </button>
                </div>
              ) : (
                <>
                  {/* Items List */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                      <span>Medicines</span>
                      <button
                        type="button"
                        onClick={clearCart}
                        className="text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Clear Cart
                      </button>
                    </div>
                    {cartItemsDetailed.map(({ item, medicine, pharmacy }) => (
                      <div
                        key={medicine.id}
                        className="p-3.5 rounded-2xl bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-sm truncate">{medicine.name}</p>
                            {medicine.prescriptionRequired && (
                              <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 shrink-0">
                                Rx
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {medicine.packSize} · {pharmacy?.name || medicine.pharmacyName}
                          </p>
                          <p className="text-xs font-mono-num font-bold">
                            {formatINR(medicine.sellingPrice)} × {item.quantity} ={' '}
                            {formatINR(medicine.sellingPrice * item.quantity)}
                            {medicine.mrp > medicine.sellingPrice && (
                              <span className="ml-1.5 text-[11px] font-normal text-slate-400 line-through">
                                MRP {formatINR(medicine.mrp * item.quantity)}
                              </span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 bg-slate-900/5 dark:bg-white/10 rounded-xl p-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => updateCartQty(medicine.id, item.quantity - 1)}
                            aria-label="Decrease quantity"
                            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/60 dark:hover:bg-white/10"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="font-mono-num text-xs font-bold min-w-[20px] text-center">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => addToCart(medicine, 1)}
                            disabled={item.quantity >= medicine.stockQty}
                            aria-label="Increase quantity"
                            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-white/60 dark:hover:bg-white/10 disabled:opacity-40"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(medicine.id)}
                            aria-label="Remove item"
                            className="w-7 h-7 rounded-lg text-rose-500 flex items-center justify-center hover:bg-rose-500/10"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Delivery Address */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-sky-600" />
                        Delivery Address
                      </span>
                      <button
                        type="button"
                        onClick={() => setAddingNewAddress((v) => !v)}
                        className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                      >
                        {addingNewAddress ? 'Choose Saved Address' : '+ Add New Address'}
                      </button>
                    </div>

                    {addingNewAddress ? (
                      <div className="p-3.5 rounded-2xl bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10">
                        <AddressForm
                          defaultFullName={profile.fullName}
                          defaultPhone={profile.phone}
                          submitLabel="Use This Delivery Address"
                          onSubmit={handleSaveNewDeliveryAddress}
                          onCancel={() => setAddingNewAddress(false)}
                        />
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {profile.savedAddresses.map((addr) => {
                          const active = addr.id === selectedAddressId;
                          return (
                            <button
                              key={addr.id}
                              type="button"
                              onClick={() => setSelectedAddressId(addr.id)}
                              className={`w-full text-left p-3 rounded-2xl border transition-colors ${
                                active
                                  ? 'border-sky-500 bg-sky-500/10'
                                  : 'border-black/5 dark:border-white/10 bg-white/50 dark:bg-white/5'
                              }`}
                            >
                              <div className="flex items-center justify-between text-xs font-semibold">
                                <span>
                                  {addr.addressType} · {addr.fullName}
                                </span>
                                <span className="font-mono-num text-slate-500">
                                  {addr.pincode}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                                {formatCompleteAddress(addr)}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Delivery Speed Tier */}
                  <div className="space-y-2">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                      <Truck className="w-4 h-4 text-sky-600" />
                      Delivery Speed
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {DELIVERY_TIERS.map((tier) => {
                        const calc = computeDeliveryCharge(tier.id, cartSubtotalINR);
                        const selected = deliveryTier === tier.id;
                        return (
                          <button
                            key={tier.id}
                            type="button"
                            onClick={() => {
                              playTap();
                              setDeliveryTier(tier.id);
                            }}
                            className={`p-3 rounded-2xl border text-left transition-colors ${
                              selected
                                ? 'border-sky-500 bg-sky-500/10'
                                : 'border-black/5 dark:border-white/10 bg-white/50 dark:bg-white/5'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold">{tier.label}</span>
                              <span className="text-xs font-mono-num font-bold text-emerald-600 dark:text-emerald-400">
                                {calc.chargeINR === 0 ? 'FREE' : formatINR(calc.chargeINR)}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {tier.etaLabel}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Promo Input */}
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={promoCodeInput}
                        onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                        placeholder="Promo code (e.g. HEALTH50, FIRST10)"
                        className="w-full liquid-glass-input rounded-xl pl-9 pr-3 py-2.5 text-xs uppercase outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                    >
                      Apply
                    </button>
                  </div>

                  {/* Price Summary */}
                  <div className="p-4 rounded-2xl bg-white/65 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span>Medicines Subtotal (Legal MRP {formatINR(cartMrpTotalINR)})</span>
                      <span className="font-mono-num font-semibold">
                        {formatINR(cartSubtotalINR)}
                      </span>
                    </div>
                    {mrpSavingsINR > 0 && (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                        <span>Savings below MRP</span>
                        <span className="font-mono-num">-{formatINR(mrpSavingsINR)}</span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span>
                        Delivery ({DELIVERY_TIERS.find((t) => t.id === deliveryTier)?.label})
                      </span>
                      <span className="font-mono-num font-semibold">
                        {deliveryCalc.chargeINR === 0
                          ? deliveryCalc.waivedByPlus
                            ? 'FREE (PLUS)'
                            : 'FREE'
                          : formatINR(deliveryCalc.chargeINR)}
                      </span>
                    </div>
                    {promoCalculation.discountINR > 0 && (
                      <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                        <span>{promoCalculation.sourceLabel}</span>
                        <span className="font-mono-num">
                          -{formatINR(promoCalculation.discountINR)}
                        </span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-black/10 dark:border-white/10 flex justify-between text-sm font-bold">
                      <span>Total Payable</span>
                      <span className="font-mono-num text-base">
                        {formatINR(totalPayableINR)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={placingOrder}
                    onClick={handlePlaceOrderAndPay}
                    className="w-full liquid-glass-button text-white rounded-2xl py-3.5 text-sm font-bold min-h-[50px] disabled:opacity-60"
                  >
                    {placingOrder
                      ? 'Creating Verified Order...'
                      : `Proceed to Payment (${formatINR(totalPayableINR)})`}
                  </button>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Prescription Photo Reader Modal */}
      <PrescriptionReaderModal
        isOpen={rxReaderOpen}
        initialImageUrl={prescriptionImageUrl}
        initialFileName={prescriptionFileName}
        onClose={() => setRxReaderOpen(false)}
        onVerifiedSearch={handleVerifiedPrescriptionSearch}
      />

      {/* Secure Payment Checkout Modal */}
      {orderToPay && (
        <PaymentCheckoutModal
          medicineOrder={orderToPay}
          onClose={() => {
            const placed = orderToPay;
            setOrderToPay(null);
            onOrderPlaced?.(placed);
          }}
          onPaid={() => {
            const placed = orderToPay;
            setOrderToPay(null);
            onOrderPlaced?.(placed);
          }}
        />
      )}
    </div>
  );
};
