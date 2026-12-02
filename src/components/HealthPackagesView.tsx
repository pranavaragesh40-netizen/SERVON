import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Crown,
  FlaskConical,
  HeartPulse,
  Phone,
  Search,
  Stethoscope,
} from 'lucide-react';
import { KERALA_DISTRICTS } from '../data/keralaDoctors';
import { DEFAULT_HEALTH_CHECKUP_PACKAGES } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import { formatINR } from '../utils/feedback';
import { BrandLogo } from './BrandLogo';

interface HealthPackagesViewProps {
  onBack: () => void;
  onOpenDoctors: () => void;
  onOpenLabs: () => void;
  onOpenMembership: () => void;
}

export const HealthPackagesView: React.FC<HealthPackagesViewProps> = ({
  onBack,
  onOpenDoctors,
  onOpenLabs,
  onOpenMembership,
}) => {
  const { appConfig, allKeralaHospitals, membership, playTap } = useServeon();

  const [selectedDistrict, setSelectedDistrict] = useState('All Districts');
  const [searchQuery, setSearchQuery] = useState('');

  const isPlusActive = membership.status === 'active' && membership.tier !== 'free';

  const packages = useMemo(() => {
    const base =
      appConfig.healthCheckupPackages && appConfig.healthCheckupPackages.length > 0
        ? appConfig.healthCheckupPackages
        : DEFAULT_HEALTH_CHECKUP_PACKAGES;
    const q = searchQuery.trim().toLowerCase();
    return base.filter((pkg) => {
      if (!pkg.isActive) return false;
      if (
        selectedDistrict !== 'All Districts' &&
        pkg.district.toLowerCase() !== selectedDistrict.toLowerCase()
      ) {
        return false;
      }
      if (!q) return true;
      return (
        pkg.title.toLowerCase().includes(q) ||
        pkg.hospitalName.toLowerCase().includes(q) ||
        pkg.description.toLowerCase().includes(q) ||
        pkg.testsIncluded.join(' ').toLowerCase().includes(q)
      );
    });
  }, [appConfig.healthCheckupPackages, selectedDistrict, searchQuery]);

  return (
    <div className="space-y-5 pb-8">
      {/* Header */}
      <section className="liquid-glass-strong rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                playTap();
                onBack();
              }}
              className="min-h-[44px] px-3.5 rounded-xl liquid-glass flex items-center gap-2 text-sm font-medium shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              Home
            </button>
            <div>
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <BrandLogo size="xs" />
                <span>MEDICARE PLUS · General Check-ups · Preventive Screening · Diagnostic Panels</span>
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
                Preventive &amp; Laboratory Health Packages
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTap();
              onOpenLabs();
            }}
            className="min-h-[44px] px-4 rounded-xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs sm:text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <FlaskConical className="w-4 h-4 text-sky-600" />
            <span>Explore Scan &amp; Lab Centres</span>
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
          Transparent hospital and laboratory health check-up packages across Kerala. Active MEDICARE PLUS members automatically receive reduced participating hospital rates.
        </p>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-7 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search checkup packages, thyroid, cardiac, diabetes, CBC..."
              className="w-full min-h-[44px] liquid-glass-input rounded-2xl pl-10 pr-3 text-sm outline-none"
            />
          </div>
          <div className="md:col-span-5">
            <select
              value={selectedDistrict}
              onChange={(e) => {
                playTap();
                setSelectedDistrict(e.target.value);
              }}
              aria-label="Filter health packages by district"
              className="w-full min-h-[44px] liquid-glass-input rounded-2xl px-3.5 text-sm font-medium outline-none"
            >
              <option value="All Districts">All Kerala Districts</option>
              {KERALA_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Packages Grid */}
      {packages.length === 0 ? (
        <div className="liquid-glass rounded-2xl p-10 text-center space-y-3">
          <HeartPulse className="w-10 h-10 mx-auto text-slate-400" />
          <h3 className="font-display font-bold text-lg">No matching packages in this district</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select All Kerala Districts to browse available preventive health and laboratory packages.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {packages.map((pkg) => {
            const matchedHospital = allKeralaHospitals.find((h) => h.id === pkg.hospitalId);
            const hospitalPhone = matchedHospital?.phone || '';
            return (
              <article
                key={pkg.id}
                className="liquid-glass rounded-2xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      {pkg.hospitalName}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">
                      {pkg.district}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-display font-bold text-lg leading-snug">{pkg.title}</h2>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                      {pkg.description}
                    </p>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-black/5 dark:border-white/10">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Tests &amp; Reviews Included ({pkg.testsIncluded.length})
                    </p>
                    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-slate-700 dark:text-slate-200">
                      {pkg.testsIncluded.map((testName) => (
                        <li key={testName} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                          <span>{testName}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-3 border-t border-black/5 dark:border-white/10 space-y-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <div>
                      <span className="text-xs text-slate-500 dark:text-slate-400 block">
                        {isPlusActive ? 'Your MEDICARE PLUS Rate' : 'Member Rate'}
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span className="font-display font-bold text-2xl font-mono-num text-emerald-700 dark:text-emerald-300">
                          {formatINR(pkg.memberPriceINR)}
                        </span>
                        <span className="text-xs text-slate-400 line-through font-mono-num">
                          Regular {formatINR(pkg.regularPriceINR)}
                        </span>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-amber-700 dark:text-amber-300 font-mono-num">
                      Save {pkg.discountPercent}% with PLUS
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        onOpenDoctors();
                      }}
                      className="flex-1 min-w-[160px] min-h-[44px] px-4 rounded-xl liquid-glass-button text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      <Stethoscope className="w-3.5 h-3.5" />
                      <span>Book Physician Review</span>
                    </button>

                    {hospitalPhone && (
                      <a
                        href={`tel:${hospitalPhone}`}
                        onClick={() => playTap()}
                        className="min-h-[44px] px-3.5 rounded-xl bg-white/75 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5 font-mono-num"
                      >
                        <Phone className="w-3.5 h-3.5 text-sky-600" />
                        <span>Call Hospital</span>
                      </a>
                    )}

                    {!isPlusActive && (
                      <button
                        type="button"
                        onClick={() => {
                          playTap();
                          onOpenMembership();
                        }}
                        className="min-h-[44px] px-3.5 rounded-xl plus-gold-btn text-xs font-bold flex items-center gap-1.5"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        <span>Get PLUS</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* MEDICARE PLUS Promo Banner */}
      {!isPlusActive && (
        <section className="plus-gold-glass rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
              <Crown className="w-4 h-4" />
              MEDICARE PLUS Preventive Care
            </p>
            <h3 className="font-display font-bold text-lg">
              Save up to 30% on Participating Hospital Checkup Packages
            </h3>
            <p className="text-xs text-slate-700 dark:text-slate-200">
              Includes ₹0 standard pharmacy delivery, priority doctor slots, and family member health profiles.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              playTap();
              onOpenMembership();
            }}
            className="plus-gold-btn px-5 py-3 rounded-2xl text-xs sm:text-sm font-bold shrink-0"
          >
            View PLUS Plans
          </button>
        </section>
      )}
    </div>
  );
};
