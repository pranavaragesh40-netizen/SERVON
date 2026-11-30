import React, { useState } from 'react';
import {
  Activity,
  Award,
  Bell,
  Building2,
  CalendarClock,
  CheckCircle2,
  Crown,
  Download,
  HeartPulse,
  Plus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Trash2,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useServeon } from '../context/ServeonContext';
import type { FamilyMember, MembershipPlanConfig } from '../types';
import { downloadPaymentReceipt, formatINR } from '../utils/feedback';
import { PaymentCheckoutModal } from './PaymentCheckoutModal';

interface PremiumMembershipDashboardProps {
  onNavigateToDoctors?: () => void;
  onNavigateToServices?: () => void;
}

export const PremiumMembershipDashboard: React.FC<PremiumMembershipDashboardProps> = ({
  onNavigateToDoctors,
  onNavigateToServices,
}) => {
  const {
    user,
    setSignInOpen,
    profile,
    membership,
    appConfig,
    doctorAppointments,
    paymentTransactions,
    consultationsUsedThisPeriod,
    consultationsRemaining,
    saveFamilyMembers,
    activateFreeMembership,
    playTap,
    showToast,
  } = useServeon();

  const [checkoutPlan, setCheckoutPlan] = useState<MembershipPlanConfig | null>(null);
  const [familyModalOpen, setFamilyModalOpen] = useState(false);
  const [memberName, setMemberName] = useState('');
  const [memberRelation, setMemberRelation] = useState('Spouse');
  const [memberAge, setMemberAge] = useState('');
  const [memberPhone, setMemberPhone] = useState('');
  const [memberBlood, setMemberBlood] = useState('');
  const [savingFamily, setSavingFamily] = useState(false);

  const isPlusActive = membership.status === 'active' && membership.tier !== 'free';
  const currentPlanConfig =
    appConfig.membershipPlans.find((p) => p.id === membership.tier) ||
    appConfig.membershipPlans[0];

  const totalQuota = currentPlanConfig?.includedDoctorConsultations || 0;
  const quotaPercent =
    totalQuota > 0 ? Math.min(100, Math.round((consultationsUsedThisPeriod / totalQuota) * 100)) : 0;

  const healthCheckups = (appConfig.healthCheckupPackages || []).filter((p) => p.isActive);
  const familyList = profile.familyMembers || [];

  const upcomingDoctorApts = doctorAppointments.filter((d) => d.status !== 'cancelled').slice(0, 3);
  const recentHealthOrPlusTx = paymentTransactions
    .filter((t) => t.purpose === 'membership' || t.purpose === 'doctor_appointment')
    .slice(0, 4);

  const handleAddFamilyMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      setSignInOpen(true);
      return;
    }
    if (!memberName.trim()) {
      showToast('Enter family member name.');
      return;
    }
    setSavingFamily(true);
    try {
      const newMember: FamilyMember = {
        id: `fam-${Date.now()}`,
        fullName: memberName.trim(),
        relation: memberRelation.trim() || 'Family',
        age: Math.max(0, Math.min(120, Number(memberAge) || 0)),
        phone: memberPhone.trim(),
        bloodGroup: memberBlood.trim().toUpperCase(),
      };
      await saveFamilyMembers([...familyList, newMember]);
      setMemberName('');
      setMemberAge('');
      setMemberPhone('');
      setMemberBlood('');
      setFamilyModalOpen(false);
    } finally {
      setSavingFamily(false);
    }
  };

  const handleDeleteFamilyMember = async (id: string) => {
    playTap();
    await saveFamilyMembers(familyList.filter((m) => m.id !== id));
  };

  return (
    <div id="serveon-plus-section" className="space-y-6">
      {/* Luxurious Gold & Dark Liquid Glass Membership Hero */}
      <div className="plus-gold-glass rounded-3xl p-5 sm:p-7 space-y-5 relative overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full plus-gold-badge text-[11px] font-bold tracking-wide uppercase">
              <Crown className="w-3.5 h-3.5" />
              {isPlusActive ? `${currentPlanConfig?.name || 'SERVEON PLUS'} ACTIVE` : 'SERVEON PLUS MEMBERSHIP'}
            </div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
              Healthcare &amp; Home Care Privileges
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
              {isPlusActive
                ? `Valid until ${membership.validUntil || 'Next Billing'} · Priority technician dispatch & verified Kerala doctor privileges active.`
                : 'Unlock priority hospital appointments, discounted verified doctor visits, family profiles, and exclusive appliance savings across India.'}
            </p>
          </div>

          {isPlusActive && (
            <div className="rounded-2xl bg-white/65 dark:bg-white/10 border border-amber-500/30 px-4 py-3 text-right shrink-0">
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Consultations Remaining
              </p>
              <p className="font-mono-num font-bold text-2xl text-amber-700 dark:text-amber-300">
                {consultationsRemaining} <span className="text-xs font-normal">/ {totalQuota}</span>
              </p>
            </div>
          )}
        </div>

        {/* Quota Progress & Benefit Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-white/65 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Stethoscope className="w-4 h-4" />
              Doctor Consultations
            </div>
            <p className="font-mono-num font-bold text-lg">
              {isPlusActive
                ? `${currentPlanConfig?.doctorDiscountPercent || 0}% Off Participating`
                : 'Up to 35% Off'}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              {isPlusActive
                ? `${consultationsUsedThisPeriod} used · ${consultationsRemaining} discounted slots left`
                : 'Up to 12 discounted consultations/year with participating doctors'}
            </p>
            {isPlusActive && totalQuota > 0 && (
              <div className="h-1.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden pt-0">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all"
                  style={{ width: `${quotaPercent}%` }}
                />
              </div>
            )}
          </div>

          <div className="rounded-2xl bg-white/65 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <Wrench className="w-4 h-4" />
              AC, Fridge &amp; Washer
            </div>
            <p className="font-mono-num font-bold text-lg">
              {isPlusActive
                ? `${currentPlanConfig?.acDiscountPercent || 20}% AC · ${currentPlanConfig?.fridgeWasherDiscountPercent || 15}% Appliance`
                : 'Up to 25% Off'}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Plus reduced ₹{currentPlanConfig?.reducedInspectionFeeINR ?? 99} inspection fee
            </p>
          </div>

          <div className="rounded-2xl bg-white/65 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CalendarClock className="w-4 h-4" />
              Installations &amp; Priority
            </div>
            <p className="font-mono-num font-bold text-lg">
              {isPlusActive
                ? `${currentPlanConfig?.installationDiscountPercent || 18}% Install Off`
                : 'Priority Dispatch'}
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              AC, TV &amp; CCTV installation discount + faster appointment queues
            </p>
          </div>

          <div className="rounded-2xl bg-white/65 dark:bg-white/5 border border-black/5 dark:border-white/10 p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
              <Bell className="w-4 h-4" />
              Appointment Reminders
            </div>
            <p className="font-mono-num font-bold text-lg">
              {upcomingDoctorApts.length} Upcoming
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              Digital health logs &amp; family reminders synced to your account
            </p>
          </div>
        </div>

        {/* Plan Comparison Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {appConfig.membershipPlans
            .filter((p) => p.isActive)
            .map((plan) => {
              const isCurrent = membership.tier === plan.id && membership.status === 'active';
              const isYearly = plan.id === 'yearly';
              return (
                <div
                  key={plan.id}
                  className={`rounded-3xl p-5 border flex flex-col justify-between gap-4 transition-all ${
                    isCurrent
                      ? 'bg-amber-500/12 border-amber-500/50 ring-1 ring-amber-500/30'
                      : isYearly
                        ? 'bg-white/80 dark:bg-slate-900/75 border-amber-500/35'
                        : 'bg-white/65 dark:bg-white/5 border-black/8 dark:border-white/10'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-lg">{plan.name}</span>
                      {isYearly && (
                        <span className="px-2.5 py-0.5 rounded-full plus-gold-badge text-[10px] font-bold">
                          BEST VALUE
                        </span>
                      )}
                      {isCurrent && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold">
                          CURRENT PLAN
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      <span className="font-mono-num font-bold text-3xl">
                        {plan.priceINR === 0 ? '₹0' : formatINR(plan.priceINR)}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {plan.durationDays > 0 ? `/ ${plan.durationDays} days` : 'Forever'}
                      </span>
                    </div>

                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                      {plan.benefits.map((b, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 border-t border-black/5 dark:border-white/10 pt-2">
                      {plan.renewalTerms}
                    </p>
                  </div>

                  {plan.id === 'free' ? (
                    <button
                      type="button"
                      disabled={isCurrent}
                      onClick={() => void activateFreeMembership()}
                      className="w-full min-h-[44px] rounded-2xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold disabled:opacity-55"
                    >
                      {isCurrent ? 'Active Free Tier' : 'Switch to Free Tier'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        if (!user || !user.emailVerified) {
                          setSignInOpen(true);
                          return;
                        }
                        setCheckoutPlan(plan);
                      }}
                      className={`w-full min-h-[46px] rounded-2xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 ${
                        isYearly ? 'plus-gold-btn' : 'liquid-glass-button text-white'
                      }`}
                    >
                      <Award className="w-4 h-4" />
                      {isCurrent
                        ? `Renew ${plan.name}`
                        : `Activate ${plan.name} · ${formatINR(plan.priceINR)}`}
                    </button>
                  )}
                </div>
              );
            })}
        </div>
      </div>

      {/* Family Members & Digital Health Appointments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="liquid-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-lg flex items-center gap-2">
                <Users className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                Family Member Health Profiles
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pre-fill doctor appointments for parents, spouse, or children in one tap.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                playTap();
                setFamilyModalOpen((v) => !v);
              }}
              className="min-h-[38px] px-3 rounded-xl liquid-glass-button text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Add Member
            </button>
          </div>

          {familyModalOpen && (
            <form
              onSubmit={handleAddFamilyMember}
              className="rounded-2xl bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 p-3.5 space-y-2.5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  required
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder="Full Name"
                  className="min-h-[40px] px-3 rounded-xl text-xs bg-white/80 dark:bg-slate-900/60 border border-black/10 dark:border-white/15 outline-none"
                />
                <select
                  value={memberRelation}
                  onChange={(e) => setMemberRelation(e.target.value)}
                  className="min-h-[40px] px-3 rounded-xl text-xs bg-white/80 dark:bg-slate-900 border border-black/10 dark:border-white/15 outline-none"
                >
                  <option value="Spouse">Spouse</option>
                  <option value="Parent">Parent</option>
                  <option value="Child">Child</option>
                  <option value="Sibling">Sibling</option>
                  <option value="Other">Other</option>
                </select>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={memberAge}
                  onChange={(e) => setMemberAge(e.target.value)}
                  placeholder="Age"
                  className="min-h-[40px] px-3 rounded-xl text-xs bg-white/80 dark:bg-slate-900/60 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                />
                <input
                  type="tel"
                  value={memberPhone}
                  onChange={(e) => setMemberPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  className="min-h-[40px] px-3 rounded-xl text-xs bg-white/80 dark:bg-slate-900/60 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                />
                <input
                  type="text"
                  value={memberBlood}
                  onChange={(e) => setMemberBlood(e.target.value)}
                  placeholder="Blood Group (e.g. O+)"
                  className="sm:col-span-2 min-h-[40px] px-3 rounded-xl text-xs bg-white/80 dark:bg-slate-900/60 border border-black/10 dark:border-white/15 outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setFamilyModalOpen(false)}
                  className="min-h-[36px] px-3 rounded-xl text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFamily}
                  className="min-h-[36px] px-4 rounded-xl bg-sky-600 text-white text-xs font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {savingFamily ? 'Saving...' : 'Save Member'}
                </button>
              </div>
            </form>
          )}

          {familyList.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No family members added yet. Add parents or children for faster priority doctor booking.
            </p>
          ) : (
            <div className="space-y-2">
              {familyList.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {m.fullName}{' '}
                      <span className="text-xs font-normal text-sky-600 dark:text-sky-400">
                        ({m.relation})
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                      {m.age > 0 ? `${m.age} yrs` : 'Age N/A'}
                      {m.bloodGroup ? ` · ${m.bloodGroup}` : ''}
                      {m.phone ? ` · ${m.phone}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteFamilyMember(m.id)}
                    aria-label={`Remove ${m.fullName}`}
                    className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Verified Hospital Health Check-up Packages */}
        <div className="liquid-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-lg flex items-center gap-2">
                <HeartPulse className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                Exclusive Health Check-up Packages
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Offered directly by verified Kerala partner hospitals with PLUS savings.
              </p>
            </div>
            {onNavigateToDoctors && (
              <button
                type="button"
                onClick={onNavigateToDoctors}
                className="min-h-[36px] px-3 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
              >
                Doctor Finder
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {healthCheckups.map((pkg) => (
              <div
                key={pkg.id}
                className="rounded-2xl bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm">{pkg.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Building2 className="w-3 h-3 shrink-0" />
                      {pkg.hospitalName} · {pkg.district}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono-num font-bold text-sm text-emerald-600 dark:text-emerald-400">
                      {isPlusActive ? formatINR(pkg.memberPriceINR) : formatINR(pkg.regularPriceINR)}
                    </p>
                    <p className="font-mono-num text-[10px] text-slate-500 line-through">
                      {isPlusActive ? formatINR(pkg.regularPriceINR) : `PLUS: ${formatINR(pkg.memberPriceINR)}`}
                    </p>
                  </div>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Includes: {pkg.testsIncluded.join(' · ')}
                </p>
              </div>
            ))}
          </div>

          {onNavigateToServices && (
            <button
              type="button"
              onClick={onNavigateToServices}
              className="w-full min-h-[42px] rounded-2xl bg-white/70 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center justify-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Use Member Home Service Discounts Across All 15 Services
            </button>
          )}
        </div>
      </div>

      {/* Digital Health & Membership Transaction History */}
      {recentHealthOrPlusTx.length > 0 && (
        <div className="liquid-glass rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-base flex items-center gap-2">
              <Activity className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              Recent Membership &amp; Consultation Receipts
            </h3>
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Verified Ledger
            </span>
          </div>
          <div className="divide-y divide-black/5 dark:divide-white/10">
            {recentHealthOrPlusTx.map((tx) => (
              <div
                key={tx.id}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <p className="font-semibold">
                    {tx.purpose === 'membership'
                      ? `SERVEON PLUS (${tx.membershipPlanId.toUpperCase()})`
                      : `Doctor Consultation (${tx.bookingId})`}
                  </p>
                  <p className="font-mono-num text-[11px] text-slate-500">
                    {tx.receiptNumber || tx.id} · {tx.status.toUpperCase()}
                    {tx.id.startsWith('TXN-DEMO-') ? ' · DIGI FEST DEMO' : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono-num font-bold">{formatINR(tx.finalAmount)}</span>
                  <button
                    type="button"
                    onClick={() => downloadPaymentReceipt(tx)}
                    className="min-h-[34px] px-2.5 rounded-xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 font-semibold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Receipt
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <AnimatePresence>
        {checkoutPlan && (
          <PaymentCheckoutModal
            membershipPlan={checkoutPlan}
            onClose={() => setCheckoutPlan(null)}
            onMembershipActivated={() => setCheckoutPlan(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
