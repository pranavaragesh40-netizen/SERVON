import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  CheckCircle2,
  Crown,
  ShieldCheck,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { DEFAULT_PRICING_RULES } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import type { EstimatorBreakdown, ServiceItem } from '../types';
import { formatINR } from '../utils/feedback';

interface PriceEstimatorModalProps {
  initialServiceId?: string;
  initialBrand?: string;
  initialProblemLabel?: string;
  onClose: () => void;
  onApproveAndBook: (
    service: ServiceItem,
    breakdown: EstimatorBreakdown
  ) => void;
}

const WORK_TYPES: {
  id: EstimatorBreakdown['workType'];
  label: string;
  desc: string;
}[] = [
  { id: 'repair', label: 'Repair / Fault Fix', desc: 'Inspection + repair labour' },
  { id: 'servicing', label: 'Deep Servicing', desc: 'Preventive jet/coil servicing' },
  { id: 'installation', label: 'Installation', desc: 'Mounting & setup check' },
  { id: 'cleaning', label: 'Deep Cleaning', desc: 'Fabric / vehicle spa cleaning' },
];

export const PriceEstimatorModal: React.FC<PriceEstimatorModalProps> = ({
  initialServiceId,
  initialBrand,
  initialProblemLabel,
  onClose,
  onApproveAndBook,
}) => {
  const { services, appConfig, membership, playTap } = useServeon();
  const activeServices = useMemo(
    () => services.filter((s) => s.isActive),
    [services]
  );

  const [serviceId, setServiceId] = useState(
    initialServiceId && activeServices.some((s) => s.id === initialServiceId)
      ? initialServiceId
      : activeServices[0]?.id || 'air-conditioner'
  );
  const [workType, setWorkType] = useState<EstimatorBreakdown['workType']>(
    initialServiceId === 'sofa-cleaning' || initialServiceId === 'car-cleaning'
      ? 'cleaning'
      : 'repair'
  );
  const [brand, setBrand] = useState(initialBrand || '');
  const [problemLabel, setProblemLabel] = useState(
    initialProblemLabel || 'Standard performance or maintenance check'
  );
  const [partsLikelyNeeded, setPartsLikelyNeeded] = useState(false);
  const [urgentSameDay, setUrgentSameDay] = useState(false);

  const selectedService = useMemo(
    () => activeServices.find((s) => s.id === serviceId) || activeServices[0],
    [activeServices, serviceId]
  );

  const pricingRule = useMemo(() => {
    const rules = appConfig.pricingRules?.length
      ? appConfig.pricingRules
      : DEFAULT_PRICING_RULES;
    return (
      rules.find((r) => r.serviceId === selectedService?.id) ||
      DEFAULT_PRICING_RULES[0]
    );
  }, [appConfig.pricingRules, selectedService]);

  const activePlanConfig = useMemo(
    () => appConfig.membershipPlans.find((p) => p.id === membership.tier),
    [appConfig.membershipPlans, membership.tier]
  );

  const breakdown: EstimatorBreakdown = useMemo(() => {
    const hasPlus =
      membership.status === 'active' &&
      membership.tier !== 'free' &&
      membership.discountPercent > 0;

    const baseInspection =
      workType === 'repair'
        ? hasPlus && activePlanConfig
          ? Math.min(pricingRule.inspectionFeeINR, activePlanConfig.reducedInspectionFeeINR)
          : pricingRule.inspectionFeeINR
        : 0;

    const labourCharge =
      workType === 'installation'
        ? pricingRule.installationBaseINR
        : workType === 'servicing' || workType === 'cleaning'
        ? pricingRule.servicingBaseINR
        : pricingRule.repairLabourINR;

    const estimatedPartsMin =
      partsLikelyNeeded || workType === 'repair'
        ? pricingRule.partsEstimateMinINR
        : 0;
    const estimatedPartsMax =
      partsLikelyNeeded || workType === 'repair'
        ? pricingRule.partsEstimateMaxINR
        : 0;

    const urgencySurcharge = urgentSameDay ? pricingRule.urgentSurchargeINR : 0;

    const subtotalMin = baseInspection + labourCharge + estimatedPartsMin + urgencySurcharge;
    const subtotalMax = baseInspection + labourCharge + estimatedPartsMax + urgencySurcharge;

    const memberDiscount = hasPlus
      ? Math.round(((labourCharge + baseInspection) * membership.discountPercent) / 100)
      : 0;

    return {
      serviceId: selectedService?.id || pricingRule.serviceId,
      serviceName: selectedService?.name || pricingRule.serviceName,
      workType,
      brand: brand.trim() || 'Standard / Any Brand',
      problemLabel: problemLabel.trim() || 'Standard doorstep visit',
      inspectionFee: baseInspection,
      labourCharge,
      estimatedPartsMin,
      estimatedPartsMax,
      urgencySurcharge,
      memberDiscount,
      totalEstimateMin: Math.max(0, subtotalMin - memberDiscount),
      totalEstimateMax: Math.max(0, subtotalMax - memberDiscount),
    };
  }, [
    membership,
    activePlanConfig,
    pricingRule,
    workType,
    partsLikelyNeeded,
    urgentSameDay,
    selectedService,
    brand,
    problemLabel,
  ]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 28, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 28, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg">
                Instant Service Price Estimator
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Live pricing rules configured by SERVEON operations
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close estimator"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Inputs */}
        <div className="space-y-3.5">
          <div>
            <label className="text-xs font-medium block mb-1">Select Service</label>
            <select
              value={serviceId}
              onChange={(e) => {
                const nextId = e.target.value;
                setServiceId(nextId);
                if (nextId === 'sofa-cleaning' || nextId === 'car-cleaning') {
                  setWorkType('cleaning');
                }
              }}
              className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15 outline-none"
            >
              {activeServices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (From ₹{s.startingPrice})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium block">Work Type</label>
            <div className="grid grid-cols-2 gap-2">
              {WORK_TYPES.map((wt) => {
                const active = workType === wt.id;
                return (
                  <button
                    key={wt.id}
                    type="button"
                    onClick={() => {
                      playTap();
                      setWorkType(wt.id);
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all ${
                      active
                        ? 'bg-sky-600/15 border-sky-500 ring-1 ring-sky-500/35'
                        : 'bg-white/55 dark:bg-white/5 border-black/5 dark:border-white/10'
                    }`}
                  >
                    <p className="text-xs font-bold">{wt.label}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {wt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">
                Appliance Brand / Model (optional)
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Daikin, Bosch, LG"
                className="w-full min-h-[42px] px-3.5 rounded-2xl text-xs sm:text-sm bg-white/65 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">
                Issue / Scope Summary
              </label>
              <input
                type="text"
                value={problemLabel}
                onChange={(e) => setProblemLabel(e.target.value)}
                placeholder="e.g. Cooling drop, drum noise"
                className="w-full min-h-[42px] px-3.5 rounded-2xl text-xs sm:text-sm bg-white/65 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer bg-white/55 dark:bg-white/5 px-3 py-2 rounded-xl border border-black/5 dark:border-white/10">
              <input
                type="checkbox"
                checked={partsLikelyNeeded}
                onChange={(e) => setPartsLikelyNeeded(e.target.checked)}
                className="w-4 h-4 accent-sky-600"
              />
              Include spare parts range estimate
            </label>
            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer bg-white/55 dark:bg-white/5 px-3 py-2 rounded-xl border border-black/5 dark:border-white/10">
              <input
                type="checkbox"
                checked={urgentSameDay}
                onChange={(e) => setUrgentSameDay(e.target.checked)}
                className="w-4 h-4 accent-sky-600"
              />
              Priority express visit (+₹{pricingRule.urgentSurchargeINR})
            </label>
          </div>
        </div>

        {/* Itemized Estimate Breakdown */}
        <div className="rounded-3xl bg-white/65 dark:bg-white/5 border border-sky-500/25 p-4 space-y-2.5 text-xs sm:text-sm">
          <div className="flex items-center justify-between text-xs font-bold text-sky-600 dark:text-sky-400">
            <span>Itemized Estimate Breakdown</span>
            <span>{pricingRule.defaultWarrantyDays}-Day Warranty Eligible</span>
          </div>

          <div className="flex justify-between">
            <span className="text-slate-600 dark:text-slate-300">
              Inspection &amp; Diagnostics Fee
            </span>
            <span className="font-mono-num font-semibold">
              {formatINR(breakdown.inspectionFee)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-600 dark:text-slate-300">
              Technician Labour ({workType})
            </span>
            <span className="font-mono-num font-semibold">
              {formatINR(breakdown.labourCharge)}
            </span>
          </div>
          {breakdown.estimatedPartsMax > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-300">
                Estimated OEM Spare Parts (if needed)
              </span>
              <span className="font-mono-num font-semibold">
                {formatINR(breakdown.estimatedPartsMin)} – {formatINR(breakdown.estimatedPartsMax)}
              </span>
            </div>
          )}
          {breakdown.urgencySurcharge > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600 dark:text-slate-300">
                Express Priority Dispatch
              </span>
              <span className="font-mono-num font-semibold">
                +{formatINR(breakdown.urgencySurcharge)}
              </span>
            </div>
          )}
          {breakdown.memberDiscount > 0 && (
            <div className="flex justify-between text-indigo-600 dark:text-indigo-400">
              <span className="flex items-center gap-1 font-medium">
                <Crown className="w-3.5 h-3.5" />
                SERVEON PLUS Member Savings ({membership.discountPercent}%)
              </span>
              <span className="font-mono-num font-semibold">
                -{formatINR(breakdown.memberDiscount)}
              </span>
            </div>
          )}

          <div className="pt-2.5 border-t border-black/5 dark:border-white/10 flex items-center justify-between">
            <span className="font-display font-bold text-base">Estimated Total</span>
            <span className="font-mono-num font-bold text-xl text-sky-600 dark:text-sky-400">
              {breakdown.totalEstimateMin === breakdown.totalEstimateMax
                ? formatINR(breakdown.totalEstimateMin)
                : `${formatINR(breakdown.totalEstimateMin)} – ${formatINR(breakdown.totalEstimateMax)}`}
            </span>
          </div>
        </div>

        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/20 p-3 flex items-start gap-2.5 text-xs text-emerald-900 dark:text-emerald-200">
          <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          <span>
            <strong>Transparent pricing. No unexpected charges.</strong> Extra spare parts or additional repair scope always require your digital approval in the tracker before work begins.
          </span>
        </div>

        {selectedService && (
          <button
            type="button"
            onClick={() => {
              playTap();
              onApproveAndBook(selectedService, breakdown);
            }}
            className="w-full min-h-[48px] rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-600/20"
          >
            <CheckCircle2 className="w-4 h-4" />
            Approve Estimate &amp; Book {selectedService.name}
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </motion.div>
    </motion.div>
  );
};
