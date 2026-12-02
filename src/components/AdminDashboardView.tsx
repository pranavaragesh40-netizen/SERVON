import React, { useMemo, useState } from 'react';
import {
  Ambulance,
  ArrowLeft,
  BadgeIndianRupee,
  Building2,
  Check,
  CreditCard,
  Download,
  FileCheck2,
  Pill,
  Plus,
  RefreshCcw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { KERALA_DISTRICTS } from '../data/keralaDoctors';
import {
  MEDICINE_CATEGORIES,
  ORDER_STAGE_STEPS,
} from '../data/pharmacyCatalog';
import { useServeon } from '../context/ServeonContext';
import type {
  AmbulanceService,
  AmbulanceServiceType,
  DeliveryTierId,
  MedicineCategory,
  MedicineItem,
  MedicineOrderStage,
  PaymentMethodId,
  PaymentTransaction,
  VerifiedPharmacy,
} from '../types';
import { formatINR } from '../utils/feedback';
import { BrandLogo } from './BrandLogo';

interface AdminDashboardViewProps {
  onBack: () => void;
}

type AdminTab =
  | 'overview'
  | 'rx_orders'
  | 'medicines'
  | 'pharmacies'
  | 'emergency'
  | 'payments'
  | 'config';

const AMBULANCE_TYPES: AmbulanceServiceType[] = [
  '108 Emergency',
  'Hospital Casualty',
  'ALS Cardiac Ambulance',
  'BLS Ambulance',
  'Private ICU Ambulance',
];

const ALL_STAGE_OPTIONS: MedicineOrderStage[] = [
  'order_received',
  'pharmacy_reviewing',
  'approved_and_packed',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'rejected',
];

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ onBack }) => {
  const {
    isAdmin,
    user,
    signInWithGoogle,
    pharmacies,
    medicines,
    medicineOrders,
    ambulanceServices,
    allKeralaHospitals,
    doctorAppointments,
    paymentTransactions,
    allMemberships,
    allCustomers,
    appConfig,
    adminSeedPharmacyCatalog,
    adminSavePharmacy,
    adminDeletePharmacy,
    adminSaveMedicine,
    adminDeleteMedicine,
    adminReviewPrescription,
    adminUpdateMedicineOrderStage,
    adminSaveAmbulanceService,
    adminDeleteAmbulanceService,
    adminVerifyKeralaHospital,
    adminProcessRefund,
    adminSaveAppConfig,
    downloadJsonBackup,
    showToast,
    playTap,
  } = useServeon();

  const [tab, setTab] = useState<AdminTab>('overview');

  // Pharmacist Rx Review inputs keyed by orderId
  const [rxInputs, setRxInputs] = useState<
    Record<string, { name: string; license: string; note: string }>
  >({});

  // Medicine Editor State
  const [medSearch, setMedSearch] = useState('');
  const [medFormOpen, setMedFormOpen] = useState(false);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [medName, setMedName] = useState('');
  const [medComposition, setMedComposition] = useState('');
  const [medManufacturer, setMedManufacturer] = useState('');
  const [medPackSize, setMedPackSize] = useState('');
  const [medCategory, setMedCategory] = useState<MedicineCategory>('Fever & Pain Relief');
  const [medPharmacyId, setMedPharmacyId] = useState(pharmacies[0]?.id || '');
  const [medMrp, setMedMrp] = useState('34');
  const [medSellingPrice, setMedSellingPrice] = useState('31');
  const [medStockQty, setMedStockQty] = useState('50');
  const [medRxRequired, setMedRxRequired] = useState(false);
  const [medProductType, setMedProductType] = useState('Tablet');
  const [medStrength, setMedStrength] = useState('');
  const [medUsedFor, setMedUsedFor] = useState('');
  const [medWarnings, setMedWarnings] = useState('');
  const [medDescription, setMedDescription] = useState('');
  const [medUsageNote, setMedUsageNote] = useState('');
  const [medImageUrl, setMedImageUrl] = useState('');
  const [medImageSource, setMedImageSource] = useState('');

  // Pharmacy Editor State
  const [pharmFormOpen, setPharmFormOpen] = useState(false);
  const [editingPharmId, setEditingPharmId] = useState<string | null>(null);
  const [pharmName, setPharmName] = useState('');
  const [pharmLicense, setPharmLicense] = useState('');
  const [pharmDistrict, setPharmDistrict] = useState('Ernakulam');
  const [pharmCity, setPharmCity] = useState('');
  const [pharmAddress, setPharmAddress] = useState('');
  const [pharmPincode, setPharmPincode] = useState('682011');
  const [pharmPhone, setPharmPhone] = useState('');
  const [pharmHours, setPharmHours] = useState('08:00 AM – 10:00 PM');
  const [pharmSource, setPharmSource] = useState('Kerala Drugs Control Dept Register');
  const [pharmVerified, setPharmVerified] = useState(true);

  // Ambulance Editor State
  const [ambFormOpen, setAmbFormOpen] = useState(false);
  const [ambName, setAmbName] = useState('');
  const [ambDistrict, setAmbDistrict] = useState('Ernakulam');
  const [ambCity, setAmbCity] = useState('');
  const [ambAddress, setAmbAddress] = useState('');
  const [ambPhone, setAmbPhone] = useState('');
  const [ambType, setAmbType] = useState<AmbulanceServiceType>('Hospital Casualty');
  const [ambSource, setAmbSource] = useState('Kerala Health Services / Official Emergency Desk');

  // Hospital Quick Verifier Search
  const [hospSearch, setHospSearch] = useState('');
  const [hospVerifySource, setHospVerifySource] = useState(
    'Kerala DHS / Clinical Establishment Register'
  );

  // Delivery & Payment Config State
  const [cfgEconomyFee, setCfgEconomyFee] = useState(
    String(appConfig.deliveryFees?.economy ?? 15)
  );
  const [cfgStandardFee, setCfgStandardFee] = useState(
    String(appConfig.deliveryFees?.standard ?? 25)
  );
  const [cfgExpressFee, setCfgExpressFee] = useState(
    String(appConfig.deliveryFees?.express ?? 39)
  );
  const [cfgFreeThreshold, setCfgFreeThreshold] = useState(
    String(appConfig.freeDeliveryThresholdINR ?? 499)
  );
  const [cfgCodEnabled, setCfgCodEnabled] = useState(appConfig.cashOnDeliveryEnabled);

  // Refund Prompt Modal
  const [refundTx, setRefundTx] = useState<PaymentTransaction | null>(null);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('Order cancelled before dispatch');

  const stats = useMemo(() => {
    const pendingRx = medicineOrders.filter(
      (o) =>
        o.prescriptionRequired &&
        o.pharmacistReviewStatus === 'pending_review' &&
        o.status !== 'cancelled'
    ).length;
    const paidRevenue = paymentTransactions
      .filter((t) => t.status === 'successful')
      .reduce((sum, t) => sum + t.finalAmount, 0);
    return {
      totalOrders: medicineOrders.length,
      pendingRx,
      verifiedPharmacies: pharmacies.filter((p) => p.isVerified).length,
      totalMedicines: medicines.length,
      paidRevenue,
      verifiedHospitals: allKeralaHospitals.filter((h) => h.detailsVerified).length,
    };
  }, [medicineOrders, paymentTransactions, pharmacies, medicines, allKeralaHospitals]);

  const filteredHospitals = useMemo(() => {
    const q = hospSearch.trim().toLowerCase();
    const list = q
      ? allKeralaHospitals.filter(
          (h) =>
            h.name.toLowerCase().includes(q) ||
            h.district.toLowerCase().includes(q) ||
            h.city.toLowerCase().includes(q)
        )
      : allKeralaHospitals;
    return list.slice(0, 20);
  }, [allKeralaHospitals, hospSearch]);

  if (!user || !isAdmin) {
    return (
      <div className="liquid-glass-strong rounded-[28px] p-8 text-center space-y-4">
        <ShieldAlert className="w-12 h-12 mx-auto text-amber-500" />
        <h2 className="font-display text-2xl font-bold">Admin &amp; Pharmacist Access Required</h2>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
          Sign in with the verified MEDICARE PLUS administrator account to review prescriptions, manage verified pharmacies, update legal MRP stock, and verify hospitals.
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-2xl bg-white/65 dark:bg-white/10 text-xs font-semibold"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="liquid-glass-button text-white px-5 py-2.5 rounded-2xl text-xs font-semibold"
          >
            Sign in with Google
          </button>
        </div>
      </div>
    );
  }

  const startNewMedicine = () => {
    setEditingMedId(null);
    setMedName('');
    setMedComposition('');
    setMedManufacturer('');
    setMedPackSize('Strip of 10 Tablets');
    setMedCategory('Fever & Pain Relief');
    setMedPharmacyId(pharmacies[0]?.id || '');
    setMedMrp('');
    setMedSellingPrice('');
    setMedStockQty('40');
    setMedRxRequired(false);
    setMedProductType('Tablet');
    setMedStrength('');
    setMedUsedFor('');
    setMedWarnings('');
    setMedDescription('');
    setMedUsageNote('');
    setMedImageUrl('');
    setMedImageSource('');
    setMedFormOpen(true);
  };

  const startEditMedicine = (m: MedicineItem) => {
    setEditingMedId(m.id);
    setMedName(m.name);
    setMedComposition(m.genericComposition);
    setMedManufacturer(m.manufacturer);
    setMedPackSize(m.packSize);
    setMedCategory(m.category);
    setMedPharmacyId(m.pharmacyId);
    setMedMrp(String(m.mrp));
    setMedSellingPrice(String(m.sellingPrice));
    setMedStockQty(String(m.stockQty));
    setMedRxRequired(m.prescriptionRequired);
    setMedProductType(m.productType || 'Tablet');
    setMedStrength(m.strength || '');
    setMedUsedFor(m.usedFor || '');
    setMedWarnings(m.warnings || '');
    setMedDescription(m.description);
    setMedUsageNote(m.usageNote);
    setMedImageUrl(m.imageUrl);
    setMedImageSource(m.imageSource || '');
    setMedFormOpen(true);
  };

  const handleSaveMedicine = async (e: React.FormEvent) => {
    e.preventDefault();
    const mrpVal = Number(medMrp);
    const sellVal = Number(medSellingPrice || medMrp);
    const stockVal = Math.max(0, Math.floor(Number(medStockQty) || 0));
    const pharmacy = pharmacies.find((p) => p.id === medPharmacyId);
    if (!pharmacy) {
      showToast('Select a verified licensed pharmacy first.');
      return;
    }
    if (!Number.isFinite(mrpVal) || mrpVal <= 0) {
      showToast('Enter a valid positive legal MRP.');
      return;
    }
    if (!Number.isFinite(sellVal) || sellVal <= 0 || sellVal > mrpVal) {
      showToast('Selling price must be greater than ₹0 and cannot exceed legal MRP.');
      return;
    }
    const id =
      editingMedId ||
      `med-${medName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${Date.now().toString().slice(-4)}`;
    await adminSaveMedicine({
      id,
      pharmacyId: pharmacy.id,
      pharmacyName: pharmacy.name,
      pharmacyLicenseNo: pharmacy.drugLicenseNo,
      name: medName.trim(),
      genericComposition: medComposition.trim(),
      manufacturer: medManufacturer.trim(),
      packSize: medPackSize.trim(),
      category: medCategory,
      productType: medProductType.trim() || undefined,
      strength: medStrength.trim() || undefined,
      usedFor: medUsedFor.trim() || undefined,
      warnings: medWarnings.trim() || undefined,
      description: medDescription.trim() || `${medName.trim()} (${medComposition.trim()})`,
      usageNote:
        medUsageNote.trim() ||
        (medRxRequired
          ? 'Dispensed only against a valid doctor prescription.'
          : 'Follow label instructions or doctor advice.'),
      imageUrl: medImageUrl.trim(),
      imageSource: medImageSource.trim() || undefined,
      mrp: mrpVal,
      sellingPrice: sellVal,
      stockQty: stockVal,
      inStock: stockVal > 0,
      prescriptionRequired: medRxRequired,
      isActive: true,
    });
    setMedFormOpen(false);
  };

  const handleSavePharmacy = async (e: React.FormEvent) => {
    e.preventDefault();
    const id =
      editingPharmId ||
      `pharm-${pharmCity.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 18)}-${Date.now().toString().slice(-4)}`;
    await adminSavePharmacy({
      id,
      name: pharmName.trim(),
      drugLicenseNo: pharmLicense.trim(),
      district: pharmDistrict,
      city: pharmCity.trim(),
      address: pharmAddress.trim(),
      pincode: pharmPincode.trim(),
      phone: pharmPhone.trim(),
      operatingHours: pharmHours.trim(),
      isVerified: pharmVerified,
      verifiedBySource: pharmSource.trim(),
      supportsCod: true,
      supportsExpressDelivery: true,
    });
    setPharmFormOpen(false);
  };

  const handleSaveAmbulance = async (e: React.FormEvent) => {
    e.preventDefault();
    const id = `amb-${Date.now().toString().slice(-6)}`;
    await adminSaveAmbulanceService({
      id,
      name: ambName.trim(),
      district: ambDistrict,
      city: ambCity.trim(),
      address: ambAddress.trim(),
      phone: ambPhone.trim(),
      serviceType: ambType,
      is24x7: true,
      verified: true,
      verificationSource: ambSource.trim(),
    });
    setAmbFormOpen(false);
    setAmbName('');
    setAmbPhone('');
    setAmbAddress('');
  };

  const handleSaveDeliveryConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    await adminSaveAppConfig({
      id: 'default',
      membershipPlans: appConfig.membershipPlans,
      enabledPaymentMethods: appConfig.enabledPaymentMethods,
      cashOnDeliveryEnabled: cfgCodEnabled,
      freeDeliveryThresholdINR: Math.max(0, Number(cfgFreeThreshold) || 499),
      deliveryFees: {
        economy: Math.max(0, Number(cfgEconomyFee) || 15),
        standard: Math.max(0, Number(cfgStandardFee) || 25),
        express: Math.max(0, Number(cfgExpressFee) || 39),
      } satisfies Record<DeliveryTierId, number>,
      healthCheckupPackages: appConfig.healthCheckupPackages,
    });
  };

  return (
    <div className="space-y-5 pb-6">
      {/* Header */}
      <section className="liquid-glass-strong rounded-[28px] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to account"
            className="w-10 h-10 rounded-2xl bg-white/65 dark:bg-white/10 flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <BrandLogo size="sm" />
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold">
              MEDICARE PLUS Admin &amp; Pharmacist Console
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user.email} · Prescription Compliance, Licensed Pharmacies &amp; Emergency Directory
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void adminSeedPharmacyCatalog()}
            className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <RefreshCcw className="w-3.5 h-3.5" />
            <span>Sync Starter Catalog</span>
          </button>
          <button
            type="button"
            onClick={downloadJsonBackup}
            className="px-3.5 py-2 rounded-xl bg-white/70 dark:bg-white/10 text-xs font-semibold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JSON Backup</span>
          </button>
        </div>
      </section>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            ['overview', 'Overview'],
            ['rx_orders', `Rx & Orders (${stats.pendingRx} Pending)`],
            ['medicines', `Medicines (${medicines.length})`],
            ['pharmacies', `Pharmacies (${pharmacies.length})`],
            ['emergency', 'Ambulances & Hospitals'],
            ['payments', 'Payments & Refunds'],
            ['config', 'Delivery & Config'],
          ] as Array<[AdminTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              playTap();
              setTab(id);
            }}
            className={`shrink-0 px-3.5 py-2 rounded-2xl text-xs font-semibold transition-colors ${
              tab === id
                ? 'bg-sky-600 text-white'
                : 'liquid-glass text-slate-700 dark:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
          {[
            ['Medicine Orders', String(stats.totalOrders), Pill],
            ['Pending Pharmacist Rx', String(stats.pendingRx), FileCheck2],
            ['Verified Pharmacies', String(stats.verifiedPharmacies), Building2],
            ['Active Medicines', String(stats.totalMedicines), ShieldCheck],
            ['Verified Revenue (Real)', formatINR(stats.paidRevenue), BadgeIndianRupee],
            ['Verified Hospitals', String(stats.verifiedHospitals), Ambulance],
          ].map(([label, val, Icon]) => {
            const Cmp = Icon as React.ComponentType<{ className?: string }>;
            return (
              <div key={String(label)} className="liquid-glass rounded-[24px] p-4 space-y-1.5">
                <Cmp className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <p className="text-xs text-slate-500 dark:text-slate-400">{String(label)}</p>
                <p className="font-display text-2xl font-bold font-mono-num">{String(val)}</p>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB: RX REVIEW & 5-STAGE ORDERS */}
      {tab === 'rx_orders' && (
        <div className="space-y-4">
          {medicineOrders.length === 0 ? (
            <div className="liquid-glass rounded-[24px] p-8 text-center text-sm text-slate-500">
              No medicine orders recorded yet.
            </div>
          ) : (
            medicineOrders.map((order) => {
              const rxState = rxInputs[order.id] || {
                name: order.pharmacistName || 'Dr. Meera Nair, B.Pharm',
                license: order.pharmacistLicenseNo || 'KSPC-44108',
                note: order.pharmacistReviewNote || '',
              };
              const setRxField = (patch: Partial<typeof rxState>) =>
                setRxInputs((prev) => ({
                  ...prev,
                  [order.id]: { ...rxState, ...patch },
                }));

              return (
                <div
                  key={order.id}
                  className="liquid-glass rounded-[26px] p-5 space-y-3.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="font-mono-num text-xs font-bold text-sky-600">
                        {order.id} · {order.customerName} ({order.customerPhone})
                      </p>
                      <p className="font-display font-bold text-base">
                        {order.pharmacyName}
                      </p>
                      <p className="text-xs text-slate-500">
                        {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                      </p>
                    </div>
                    <div className="text-left sm:text-right">
                      <p className="font-mono-num font-bold text-lg">
                        {formatINR(order.finalAmountINR)}
                      </p>
                      <p className="text-xs text-slate-500">
                        Payment: {order.paymentStatus}
                      </p>
                    </div>
                  </div>

                  {order.prescriptionRequired && (
                    <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold">
                          Prescription Status: {order.pharmacistReviewStatus.replace(/_/g, ' ').toUpperCase()}
                        </span>
                        <span className="font-mono-num text-slate-500">
                          {order.prescriptionDoctorNote}
                        </span>
                      </div>

                      {order.prescriptionImageUrl && (
                        <img
                          src={order.prescriptionImageUrl}
                          alt="Customer uploaded prescription"
                          className="max-h-44 rounded-xl border border-black/10 bg-white object-contain"
                        />
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={rxState.name}
                          onChange={(e) => setRxField({ name: e.target.value })}
                          placeholder="Pharmacist Full Name"
                          className="liquid-glass-input rounded-xl px-3 py-2 outline-none"
                        />
                        <input
                          type="text"
                          value={rxState.license}
                          onChange={(e) => setRxField({ license: e.target.value })}
                          placeholder="Pharmacy Council Reg #"
                          className="liquid-glass-input rounded-xl px-3 py-2 outline-none font-mono-num"
                        />
                        <input
                          type="text"
                          value={rxState.note}
                          onChange={(e) => setRxField({ note: e.target.value })}
                          placeholder="Verification / rejection note"
                          className="liquid-glass-input rounded-xl px-3 py-2 outline-none"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void adminReviewPrescription(
                              order.id,
                              'approved',
                              rxState.name,
                              rxState.license,
                              rxState.note
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve Rx &amp; Pack</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void adminReviewPrescription(
                              order.id,
                              'rejected',
                              rxState.name,
                              rxState.license,
                              rxState.note || 'Prescription unclear or invalid for Schedule H item.'
                            )
                          }
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold flex items-center gap-1.5"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject Rx</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Stage Selector */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/5 dark:border-white/10">
                    <span className="text-xs font-semibold text-slate-500">Order Stage:</span>
                    {ALL_STAGE_OPTIONS.map((stage) => {
                      const label =
                        ORDER_STAGE_STEPS.find((s) => s.id === stage)?.shortLabel || stage;
                      const active = order.status === stage;
                      return (
                        <button
                          key={stage}
                          type="button"
                          onClick={() => void adminUpdateMedicineOrderStage(order.id, stage)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize ${
                            active
                              ? 'bg-sky-600 text-white'
                              : 'bg-white/60 dark:bg-white/10 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB: MEDICINES & STOCK */}
      {tab === 'medicines' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2.5 justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={medSearch}
                onChange={(e) => setMedSearch(e.target.value)}
                placeholder="Filter medicines..."
                className="w-full liquid-glass-input rounded-2xl pl-9 pr-3 py-2.5 text-xs outline-none"
              />
            </div>
            <button
              type="button"
              onClick={startNewMedicine}
              className="liquid-glass-button text-white px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5 self-start"
            >
              <Plus className="w-4 h-4" />
              <span>Add Verified Medicine</span>
            </button>
          </div>

          {medFormOpen && (
            <form
              onSubmit={handleSaveMedicine}
              className="liquid-glass-strong rounded-[26px] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base">
                  {editingMedId ? 'Edit Medicine' : 'Add Medicine to Verified Pharmacy'}
                </h3>
                <button
                  type="button"
                  onClick={() => setMedFormOpen(false)}
                  className="p-1.5 rounded-full hover:bg-black/5"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                <input
                  required
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="Medicine Name (e.g. Dolo-650)"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <input
                  required
                  value={medComposition}
                  onChange={(e) => setMedComposition(e.target.value)}
                  placeholder="Generic Composition"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <input
                  required
                  value={medManufacturer}
                  onChange={(e) => setMedManufacturer(e.target.value)}
                  placeholder="Manufacturer"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <input
                  required
                  value={medPackSize}
                  onChange={(e) => setMedPackSize(e.target.value)}
                  placeholder="Pack Size (e.g. Strip of 15)"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <select
                  value={medCategory}
                  onChange={(e) => setMedCategory(e.target.value as MedicineCategory)}
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                >
                  {MEDICINE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={medPharmacyId}
                  onChange={(e) => setMedPharmacyId(e.target.value)}
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                >
                  {pharmacies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.drugLicenseNo})
                    </option>
                  ))}
                </select>
                <input
                  required
                  type="number"
                  min="1"
                  value={medMrp}
                  onChange={(e) => setMedMrp(e.target.value)}
                  placeholder="Legal MRP (INR)"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none font-mono-num"
                />
                <input
                  required
                  type="number"
                  min="1"
                  value={medSellingPrice}
                  onChange={(e) => setMedSellingPrice(e.target.value)}
                  placeholder="Selling Price (<= MRP)"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none font-mono-num"
                />
                <input
                  required
                  type="number"
                  min="0"
                  value={medStockQty}
                  onChange={(e) => setMedStockQty(e.target.value)}
                  placeholder="Stock Quantity"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none font-mono-num"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  value={medDescription}
                  onChange={(e) => setMedDescription(e.target.value)}
                  placeholder="Short description"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <input
                  value={medUsageNote}
                  onChange={(e) => setMedUsageNote(e.target.value)}
                  placeholder="Usage & safety guidance"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <input
                  type="url"
                  value={medImageUrl}
                  onChange={(e) => setMedImageUrl(e.target.value)}
                  placeholder="Authentic manufacturer product photo URL (optional)"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={medRxRequired}
                  onChange={(e) => setMedRxRequired(e.target.checked)}
                />
                <span>Requires valid doctor prescription (Schedule H / Pharmacist Check)</span>
              </label>
              <button
                type="submit"
                className="liquid-glass-button text-white px-5 py-2.5 rounded-xl text-xs font-bold"
              >
                Save Medicine
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {medicines
              .filter((m) =>
                !medSearch.trim()
                  ? true
                  : m.name.toLowerCase().includes(medSearch.toLowerCase()) ||
                    m.genericComposition.toLowerCase().includes(medSearch.toLowerCase())
              )
              .map((m) => (
                <div
                  key={m.id}
                  className="liquid-glass rounded-[22px] p-4 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-display font-bold text-sm truncate">{m.name}</p>
                    <p className="text-slate-500 truncate">
                      {m.genericComposition} · {m.pharmacyName}
                    </p>
                    <p className="font-mono-num font-semibold mt-0.5">
                      Sell {formatINR(m.sellingPrice)} / MRP {formatINR(m.mrp)} · Stock:{' '}
                      {m.stockQty} · {m.prescriptionRequired ? 'Rx' : 'OTC'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditMedicine(m)}
                      className="px-3 py-1.5 rounded-xl bg-sky-600/15 text-sky-700 dark:text-sky-300 font-semibold"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void adminDeleteMedicine(m.id)}
                      aria-label="Delete medicine"
                      className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB: VERIFIED PHARMACIES */}
      {tab === 'pharmacies' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setEditingPharmId(null);
                setPharmName('');
                setPharmLicense('');
                setPharmDistrict('Ernakulam');
                setPharmCity('');
                setPharmAddress('');
                setPharmPhone('');
                setPharmVerified(true);
                setPharmFormOpen(true);
              }}
              className="liquid-glass-button text-white px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add Licensed Pharmacy</span>
            </button>
          </div>

          {pharmFormOpen && (
            <form
              onSubmit={handleSavePharmacy}
              className="liquid-glass-strong rounded-[26px] p-5 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <input
                  required
                  value={pharmName}
                  onChange={(e) => setPharmName(e.target.value)}
                  placeholder="Pharmacy Name"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <input
                  required
                  value={pharmLicense}
                  onChange={(e) => setPharmLicense(e.target.value)}
                  placeholder="Drug License # (e.g. KL-EKM-20B/21B-...)"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none font-mono-num"
                />
                <select
                  value={pharmDistrict}
                  onChange={(e) => setPharmDistrict(e.target.value)}
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                >
                  {KERALA_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={pharmCity}
                  onChange={(e) => setPharmCity(e.target.value)}
                  placeholder="City / Town"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <input
                  required
                  value={pharmAddress}
                  onChange={(e) => setPharmAddress(e.target.value)}
                  placeholder="Street Address"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <input
                  required
                  value={pharmPhone}
                  onChange={(e) => setPharmPhone(e.target.value)}
                  placeholder="Phone Number"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none font-mono-num"
                />
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <input
                  value={pharmSource}
                  onChange={(e) => setPharmSource(e.target.value)}
                  placeholder="Verification Source"
                  className="flex-1 min-w-[220px] liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <label className="flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={pharmVerified}
                    onChange={(e) => setPharmVerified(e.target.checked)}
                  />
                  Verified Licensed Pharmacy
                </label>
                <button
                  type="submit"
                  className="liquid-glass-button text-white px-5 py-2.5 rounded-xl font-bold"
                >
                  Save Pharmacy
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pharmacies.map((p: VerifiedPharmacy) => (
              <div key={p.id} className="liquid-glass rounded-[22px] p-4 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display font-bold text-sm">{p.name}</p>
                    <p className="font-mono-num text-sky-600 dark:text-sky-400">
                      License: {p.drugLicenseNo}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void adminDeletePharmacy(p.id)}
                    aria-label="Delete pharmacy"
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-slate-600 dark:text-slate-300">
                  {p.address}, {p.city}, {p.district} — {p.pincode}
                </p>
                <p className="text-slate-500">
                  {p.operatingHours} · {p.verifiedBySource}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: AMBULANCES & KERALA HOSPITALS */}
      {tab === 'emergency' && (
        <div className="space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg">
                Verified Ambulance Services ({ambulanceServices.length})
              </h2>
              <button
                type="button"
                onClick={() => setAmbFormOpen((v) => !v)}
                className="liquid-glass-button text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Ambulance Contact</span>
              </button>
            </div>

            {ambFormOpen && (
              <form
                onSubmit={handleSaveAmbulance}
                className="liquid-glass-strong rounded-[24px] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs"
              >
                <input
                  required
                  value={ambName}
                  onChange={(e) => setAmbName(e.target.value)}
                  placeholder="Service / Casualty Name"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <select
                  value={ambDistrict}
                  onChange={(e) => setAmbDistrict(e.target.value)}
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                >
                  <option value="All Districts">All Districts</option>
                  {KERALA_DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  value={ambType}
                  onChange={(e) => setAmbType(e.target.value as AmbulanceServiceType)}
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                >
                  {AMBULANCE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={ambCity}
                  onChange={(e) => setAmbCity(e.target.value)}
                  placeholder="City"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <input
                  required
                  value={ambAddress}
                  onChange={(e) => setAmbAddress(e.target.value)}
                  placeholder="Address"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
                />
                <input
                  required
                  value={ambPhone}
                  onChange={(e) => setAmbPhone(e.target.value)}
                  placeholder="Verified Phone / Helpline"
                  className="liquid-glass-input rounded-xl px-3 py-2.5 outline-none font-mono-num"
                />
                <button
                  type="submit"
                  className="liquid-glass-button text-white px-4 py-2.5 rounded-xl font-bold sm:col-span-2 lg:col-span-3"
                >
                  Save Verified Ambulance Service
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {ambulanceServices.map((amb: AmbulanceService) => (
                <div
                  key={amb.id}
                  className="liquid-glass rounded-[20px] p-3.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold">{amb.name}</p>
                    <p className="text-slate-500">
                      {amb.district} · {amb.serviceType} ·{' '}
                      <span className="font-mono-num">{amb.phone}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void adminDeleteAmbulanceService(amb.id)}
                    aria-label="Delete ambulance contact"
                    className="p-2 text-rose-500 hover:bg-rose-500/10 rounded-xl"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Kerala Hospital Directory Verification Tool */}
          <div className="space-y-3">
            <h2 className="font-display font-bold text-lg">
              14-District Hospital Verification Manager
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <input
                type="search"
                value={hospSearch}
                onChange={(e) => setHospSearch(e.target.value)}
                placeholder="Search hospital name or Kerala district..."
                className="liquid-glass-input rounded-xl px-3.5 py-2.5 outline-none"
              />
              <input
                value={hospVerifySource}
                onChange={(e) => setHospVerifySource(e.target.value)}
                placeholder="Official Verification Source Label"
                className="liquid-glass-input rounded-xl px-3.5 py-2.5 outline-none"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {filteredHospitals.map((h) => (
                <div
                  key={h.id}
                  className="liquid-glass rounded-[20px] p-3.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold truncate">{h.name}</p>
                    <p className="text-slate-500">
                      {h.district} · {h.detailsVerified ? 'VERIFIED' : 'Not Yet Verified'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void adminVerifyKeralaHospital({
                        hospitalId: h.id,
                        detailsVerified: !h.detailsVerified,
                        photoVerified: h.photoVerified,
                        imageUrl: h.imageUrl,
                        photoSource: h.photoSource,
                        verificationSource: hospVerifySource,
                        verificationDate: new Date().toISOString().slice(0, 10),
                      })
                    }
                    className={`px-3 py-1.5 rounded-xl font-semibold shrink-0 ${
                      h.detailsVerified
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {h.detailsVerified ? 'Mark Unverified' : 'Mark Verified'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: PAYMENTS & REFUNDS */}
      {tab === 'payments' && (
        <div className="space-y-4">
          <h2 className="font-display font-bold text-lg">
            Transactions ({paymentTransactions.length}) · Active Memberships ({allMemberships.length}) · Doctor Visits ({doctorAppointments.length})
          </h2>
          <div className="space-y-2.5">
            {paymentTransactions.map((tx) => (
              <div
                key={tx.id}
                className="liquid-glass rounded-[22px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-mono-num font-bold">
                    {tx.id} · {tx.purpose.replace(/_/g, ' ').toUpperCase()} ({tx.bookingId})
                  </p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {tx.customerName} ({tx.customerEmail}) ·{' '}
                    {tx.method.replace(/_/g, ' ').toUpperCase()} · Status: {tx.status}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono-num font-bold text-base">
                    {formatINR(tx.finalAmount)}
                  </span>
                  {tx.status === 'successful' && (
                    <button
                      type="button"
                      onClick={() => {
                        setRefundTx(tx);
                        setRefundAmount(String(tx.finalAmount));
                      }}
                      className="px-3 py-1.5 rounded-xl bg-rose-600/15 text-rose-700 dark:text-rose-300 font-semibold flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Refund</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: DELIVERY & CONFIG */}
      {tab === 'config' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveDeliveryConfig}
            className="liquid-glass-strong rounded-[26px] p-5 space-y-4 text-xs"
          >
            <h2 className="font-display font-bold text-lg">
              Pharmacy Delivery Fees &amp; COD Configuration
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1">
                <span className="font-semibold">Economy Delivery Fee (INR)</span>
                <input
                  type="number"
                  min="0"
                  value={cfgEconomyFee}
                  onChange={(e) => setCfgEconomyFee(e.target.value)}
                  className="w-full liquid-glass-input rounded-xl px-3 py-2.5 font-mono-num outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Standard Delivery Fee (INR)</span>
                <input
                  type="number"
                  min="0"
                  value={cfgStandardFee}
                  onChange={(e) => setCfgStandardFee(e.target.value)}
                  className="w-full liquid-glass-input rounded-xl px-3 py-2.5 font-mono-num outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Express Delivery Fee (INR)</span>
                <input
                  type="number"
                  min="0"
                  value={cfgExpressFee}
                  onChange={(e) => setCfgExpressFee(e.target.value)}
                  className="w-full liquid-glass-input rounded-xl px-3 py-2.5 font-mono-num outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="font-semibold">Free Standard Order Threshold</span>
                <input
                  type="number"
                  min="0"
                  value={cfgFreeThreshold}
                  onChange={(e) => setCfgFreeThreshold(e.target.value)}
                  className="w-full liquid-glass-input rounded-xl px-3 py-2.5 font-mono-num outline-none"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={cfgCodEnabled}
                onChange={(e) => setCfgCodEnabled(e.target.checked)}
              />
              Enable Cash on Delivery (COD) for Medicine Orders
            </label>

            <button
              type="submit"
              className="liquid-glass-button text-white px-5 py-2.5 rounded-xl font-bold"
            >
              Save App Config
            </button>
          </form>

          <div className="liquid-glass rounded-[24px] p-5 space-y-2 text-xs">
            <h3 className="font-display font-bold text-base flex items-center gap-1.5">
              <Users className="w-4 h-4 text-sky-600" />
              <span>Registered Customers ({allCustomers.length})</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {allCustomers.slice(0, 12).map((c) => (
                <div
                  key={c.uid}
                  className="p-3 rounded-xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10"
                >
                  <p className="font-semibold">{c.fullName}</p>
                  <p className="text-slate-500">
                    {c.email} · {c.phone}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Refund Modal */}
      {refundTx && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRefundTx(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="liquid-glass-strong rounded-3xl max-w-md w-full p-5 space-y-4 text-xs"
          >
            <h3 className="font-display font-bold text-lg">
              Process Refund ({refundTx.id})
            </h3>
            <input
              type="number"
              min="1"
              max={refundTx.finalAmount}
              value={refundAmount}
              onChange={(e) => setRefundAmount(e.target.value)}
              className="w-full liquid-glass-input rounded-xl px-3 py-2.5 font-mono-num outline-none"
            />
            <input
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Refund reason"
              className="w-full liquid-glass-input rounded-xl px-3 py-2.5 outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundTx(null)}
                className="px-4 py-2 rounded-xl bg-white/60 dark:bg-white/10 font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await adminProcessRefund(
                    refundTx,
                    Number(refundAmount) || refundTx.finalAmount,
                    refundReason
                  );
                  setRefundTx(null);
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold"
              >
                Confirm Refund
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
