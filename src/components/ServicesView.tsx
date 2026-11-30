import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Heart,
  Info,
  MapPin,
  Star,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useServeon } from '../context/ServeonContext';
import type { ServiceItem } from '../types';
import { formatINR } from '../utils/feedback';
import { IndiaLocationFinder } from './IndiaLocationFinder';
import { ServicePhoto } from './ServicePhoto';

interface ServicesViewProps {
  onSelectService: (service: ServiceItem, preselectedSubName?: string) => void;
}

type FilterTab = 'all' | 'appliance' | 'cleaning' | 'favourites';

export const ServicesView: React.FC<ServicesViewProps> = ({ onSelectService }) => {
  const {
    services,
    profile,
    checkedPincode,
    setCheckedPincode,
    checkPincodeAvailability,
    toggleFavouriteService,
    playTap,
  } = useServeon();
  const [filter, setFilter] = useState<FilterTab>('all');
  const [sortAsc, setSortAsc] = useState(false);
  const [showIndiaFinder, setShowIndiaFinder] = useState(false);

  const pinAvailability = useMemo(() => {
    if (!checkedPincode) return null;
    return checkPincodeAvailability(checkedPincode);
  }, [checkedPincode, checkPincodeAvailability]);

  const filteredServices = useMemo(() => {
    const base = services.filter((s) => s.isActive);
    const matched = base.filter((s) => {
      if (filter === 'appliance') return s.categoryGroup === 'appliance';
      if (filter === 'cleaning') return s.categoryGroup === 'cleaning';
      if (filter === 'favourites') return profile.favouriteServiceIds.includes(s.id);
      return true;
    });
    if (sortAsc) {
      return [...matched].sort((a, b) => a.startingPrice - b.startingPrice);
    }
    return matched;
  }, [services, filter, sortAsc, profile.favouriteServiceIds]);

  const itemizedPrices = useMemo(() => {
    const rows: {
      service: ServiceItem;
      label: string;
      price: number;
      duration: string;
    }[] = [];
    for (const srv of services.filter((s) => s.isActive)) {
      for (const sub of srv.subServices) {
        rows.push({
          service: srv,
          label: sub.name,
          price: sub.startingPrice,
          duration: sub.duration,
        });
      }
    }
    return rows;
  }, [services]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-8 pb-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
        <div>
          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            All Services &amp; Pricing ({services.filter((s) => s.isActive).length})
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            Appliance installation, repairs, electrical, plumbing &amp; cleaning across all 28 States &amp; 8 Union Territories
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              playTap();
              setShowIndiaFinder((v) => !v);
            }}
            className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold flex items-center gap-2 border transition-colors ${
              showIndiaFinder
                ? 'bg-sky-600 text-white border-sky-500'
                : 'liquid-glass hover:bg-white/80 dark:hover:bg-white/15'
            }`}
          >
            <MapPin className="w-3.5 h-3.5" />
            All-India Providers (36 States &amp; UTs)
            {showIndiaFinder ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              playTap();
              setSortAsc((v) => !v);
            }}
            className={`min-h-[44px] px-4 rounded-2xl text-xs font-semibold flex items-center gap-2 border transition-colors ${
              sortAsc
                ? 'bg-sky-600 text-white border-sky-500'
                : 'liquid-glass hover:bg-white/80 dark:hover:bg-white/15'
            }`}
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            {sortAsc ? 'Sorted: Lowest Price' : 'Sort by Price'}
          </button>
        </div>
      </div>

      {showIndiaFinder && <IndiaLocationFinder onSelectService={onSelectService} />}

      {pinAvailability && (
        <div
          className={`liquid-glass rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm border ${
            pinAvailability.available
              ? 'border-emerald-500/30 bg-emerald-500/10'
              : 'border-amber-500/30 bg-amber-500/10'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {pinAvailability.available ? (
              <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4.5 h-4.5 text-amber-600 dark:text-amber-400 shrink-0" />
            )}
            <span>
              <MapPin className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />
              {pinAvailability.available && pinAvailability.area
                ? `PIN ${pinAvailability.pincode} (${pinAvailability.area.city}): ${pinAvailability.supportedServices.length} of ${services.filter((s) => s.isActive).length} services active.`
                : `PIN ${pinAvailability.pincode} is not currently in an active SERVEON zone.`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setCheckedPincode('')}
            className="text-xs font-semibold flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:underline"
          >
            <X className="w-3.5 h-3.5" />
            Clear PIN Filter
          </button>
        </div>
      )}

      {/* Segmented Glass Filter Tabs */}
      <div className="liquid-glass rounded-2xl p-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {(
          [
            { id: 'all', label: 'All Services' },
            { id: 'appliance', label: 'Home Appliances' },
            { id: 'cleaning', label: 'Cleaning Care' },
            { id: 'favourites', label: 'Favourites' },
          ] as { id: FilterTab; label: string }[]
        ).map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                playTap();
                setFilter(tab.id);
              }}
              className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap ${
                active
                  ? 'bg-white/90 dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Service Cards Grid */}
      {filteredServices.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filteredServices.map((srv) => {
            const isFav = profile.favouriteServiceIds.includes(srv.id);
            return (
              <div
                key={srv.id}
                className="group liquid-glass liquid-specular-card rounded-3xl p-4 sm:p-5 flex flex-col gap-4"
              >
                <div className="flex flex-col sm:flex-row gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      onSelectService(srv);
                    }}
                    className="sm:w-44 shrink-0 block text-left"
                  >
                    <ServicePhoto src={srv.imageUrl} alt={srv.name} />
                  </button>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-display font-bold text-lg">{srv.name}</h3>
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          <span className="inline-flex items-center gap-1 text-amber-500 font-mono-num font-semibold">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            {srv.rating.toFixed(1)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{srv.reviewCount.toLocaleString('en-IN')} reviews</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {srv.durationEstimate}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleFavouriteService(srv.id)}
                        aria-label={`Favourite ${srv.name}`}
                        className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
                      >
                        <Heart
                          className={`w-4.5 h-4.5 ${
                            isFav ? 'fill-rose-500 text-rose-500' : 'text-slate-500'
                          }`}
                        />
                      </button>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {srv.description}
                    </p>
                  </div>
                </div>

                {/* Sub-services quick selection */}
                <div className="space-y-1.5 pt-2 border-t border-black/5 dark:border-white/10">
                  {srv.subServices.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        playTap();
                        onSelectService(srv, sub.name);
                      }}
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl flex items-center justify-between gap-3 bg-white/45 dark:bg-white/5 hover:bg-white/80 dark:hover:bg-white/15 border border-black/5 dark:border-white/10 transition-colors text-left"
                    >
                      <span className="text-xs sm:text-sm font-medium truncate">
                        {sub.name}
                      </span>
                      <span className="text-xs font-mono-num font-semibold text-sky-600 dark:text-sky-400 shrink-0">
                        Starting from {formatINR(sub.startingPrice)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="liquid-glass rounded-3xl p-8 text-center space-y-2">
          <p className="font-semibold">No favourite services saved yet</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Tap the heart icon on any service card to save it here for quick booking.
          </p>
        </div>
      )}

      {/* Complete Transparent Minimum Price Directory */}
      <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl">
              Transparent Minimum Starting Prices
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              Final prices may vary depending on spare parts, unit capacity, or job complexity. Any additional charges are displayed and approved before service begins.
            </p>
          </div>
        </div>

        <div className="divide-y divide-black/5 dark:divide-white/10">
          {itemizedPrices.map((row, idx) => (
            <button
              key={`${row.service.id}-${row.label}-${idx}`}
              type="button"
              onClick={() => {
                playTap();
                onSelectService(row.service, row.label);
              }}
              className="w-full min-h-[48px] py-2.5 px-2 flex items-center justify-between gap-4 text-left hover:bg-white/40 dark:hover:bg-white/5 rounded-xl transition-colors"
            >
              <div>
                <p className="text-sm font-medium">{row.label}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {row.service.name} · {row.duration}
                </p>
              </div>
              <span className="font-mono-num text-sm font-bold text-sky-600 dark:text-sky-400 shrink-0">
                Starting from {formatINR(row.price)}
              </span>
            </button>
          ))}
        </div>
      </section>
    </motion.div>
  );
};
