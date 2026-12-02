import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Clock,
  ExternalLink,
  FlaskConical,
  MapPin,
  Phone,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { KERALA_DISTRICTS } from '../data/keralaDoctors';
import {
  DIAGNOSTIC_MODALITIES,
  VERIFIED_DIAGNOSTIC_CENTRES,
  type DiagnosticModality,
} from '../data/diagnosticsCatalog';
import { useServeon } from '../context/ServeonContext';
import { BrandLogo } from './BrandLogo';

interface LabsAndScansViewProps {
  onBack: () => void;
  onOpenHealthPackages: () => void;
  initialSearchQuery?: string;
  initialDistrict?: string;
}

export const LabsAndScansView: React.FC<LabsAndScansViewProps> = ({
  onBack,
  onOpenHealthPackages,
  initialSearchQuery = '',
  initialDistrict = 'All Districts',
}) => {
  const { playTap } = useServeon();
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [selectedDistrict, setSelectedDistrict] = useState(initialDistrict);
  const [selectedModality, setSelectedModality] = useState<DiagnosticModality | 'All'>('All');

  React.useEffect(() => {
    setSearchQuery(initialSearchQuery);
  }, [initialSearchQuery]);

  React.useEffect(() => {
    setSelectedDistrict(initialDistrict || 'All Districts');
  }, [initialDistrict]);

  const filteredCentres = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return VERIFIED_DIAGNOSTIC_CENTRES.filter((c) => {
      if (
        selectedDistrict !== 'All Districts' &&
        c.district.toLowerCase() !== selectedDistrict.toLowerCase()
      ) {
        return false;
      }
      if (selectedModality !== 'All' && !c.modalities.includes(selectedModality)) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.district.toLowerCase().includes(q) ||
        c.highlights.toLowerCase().includes(q) ||
        c.modalities.join(' ').toLowerCase().includes(q)
      );
    });
  }, [searchQuery, selectedDistrict, selectedModality]);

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
              <p className="text-xs font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                <BrandLogo size="xs" />
                <span>MEDICARE PLUS · Pathology · Digital X-Ray · CT · 3T MRI · Ultrasound</span>
              </p>
              <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight mt-0.5">
                Laboratory &amp; Scan Centres
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              playTap();
              onOpenHealthPackages();
            }}
            className="min-h-[44px] px-4 rounded-2xl liquid-glass-button text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0"
          >
            View Health Checkup Packages
          </button>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
          Locate NABL-accredited laboratories and hospital radiology wings across Kerala for blood panels, X-ray, CT, and MRI scans. Contact each centre directly for slot timing, contrast preparation, and home sample collection availability.
        </p>

        {/* Search & District Filter */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-7 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search diagnostic lab, city, MRI, CT, HbA1c, Thyroid..."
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
              aria-label="Filter labs by Kerala district"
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

        {/* Modality Filter Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => {
              playTap();
              setSelectedModality('All');
            }}
            className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
              selectedModality === 'All'
                ? 'bg-sky-600 text-white'
                : 'bg-white/60 dark:bg-white/10 text-slate-700 dark:text-slate-200'
            }`}
          >
            All Services ({VERIFIED_DIAGNOSTIC_CENTRES.length})
          </button>
          {DIAGNOSTIC_MODALITIES.map((mod) => (
            <button
              key={mod}
              type="button"
              onClick={() => {
                playTap();
                setSelectedModality(mod);
              }}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap ${
                selectedModality === mod
                  ? 'bg-sky-600 text-white'
                  : 'bg-white/60 dark:bg-white/10 text-slate-700 dark:text-slate-200'
              }`}
            >
              {mod}
            </button>
          ))}
        </div>
      </section>

      {/* Diagnostic Centres Grid */}
      {filteredCentres.length === 0 ? (
        <div className="liquid-glass rounded-2xl p-10 text-center space-y-3">
          <FlaskConical className="w-10 h-10 mx-auto text-slate-400" />
          <h3 className="font-display font-bold text-lg">No diagnostic centres match these filters</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select All Kerala Districts or clear your search term to inspect available lab &amp; imaging departments.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCentres.map((centre) => (
            <article
              key={centre.id}
              className="liquid-glass rounded-2xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {centre.accreditation}
                  </span>
                  <span>{centre.district}</span>
                </div>

                <h2 className="font-display font-bold text-lg leading-snug">{centre.name}</h2>

                <p className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                  <span>{centre.address}</span>
                </p>

                <p className="text-xs text-slate-600 dark:text-slate-300">
                  <strong className="text-slate-800 dark:text-slate-100">Services:</strong>{' '}
                  {centre.modalities.join(' · ')}
                </p>

                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {centre.highlights}
                </p>

                <div className="pt-2 border-t border-black/5 dark:border-white/10 space-y-1 text-xs">
                  <p className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
                    <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <span>{centre.operatingHours}</span>
                  </p>
                  <p className="flex items-start gap-1.5 text-slate-600 dark:text-slate-300">
                    <CalendarClock className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{centre.appointmentInfo}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/5 dark:border-white/10">
                <a
                  href={`tel:${centre.phone}`}
                  onClick={() => playTap()}
                  className="flex-1 min-w-[140px] min-h-[44px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 font-mono-num"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>Call {centre.phone}</span>
                </a>
                <a
                  href={centre.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-4 rounded-xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5"
                >
                  <span>Directions</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
