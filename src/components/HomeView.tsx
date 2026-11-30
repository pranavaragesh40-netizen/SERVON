import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Crown,
  Heart,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  Tag,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { HERO_BANNER_IMAGE, SERVICE_REMINDERS } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import type { ServiceItem } from '../types';
import { daysUntilIso, formatINR, getGreetingCopy } from '../utils/feedback';
import { IndiaLocationFinder } from './IndiaLocationFinder';
import { ServicePhoto } from './ServicePhoto';

interface HomeViewProps {
  onSelectService: (service: ServiceItem, preselectedSubName?: string) => void;
  onExploreServices: () => void;
  onOpenBookings: () => void;
  onOpenMembership?: () => void;
  onOpenHomeCare?: () => void;
  onOpenDoctorFinder?: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  onSelectService,
  onExploreServices,
  onOpenBookings,
  onOpenMembership,
  onOpenHomeCare,
  onOpenDoctorFinder,
}) => {
  const {
    user,
    profile,
    services,
    offers,
    reviews,
    bookings,
    appliances,
    membership,
    appConfig,
    recentSearches,
    addRecentSearch,
    toggleFavouriteService,
    showToast,
    playTap,
  } = useServeon();

  const [queryText, setQueryText] = useState('');

  const copy = getGreetingCopy(profile.language);

  const activeServices = useMemo(
    () => services.filter((s) => s.isActive),
    [services]
  );

  const searchResults = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return [];
    const results: { service: ServiceItem; matchLabel: string; price: number }[] = [];
    for (const srv of activeServices) {
      if (
        srv.name.toLowerCase().includes(q) ||
        srv.tagline.toLowerCase().includes(q)
      ) {
        results.push({
          service: srv,
          matchLabel: srv.name,
          price: srv.startingPrice,
        });
      }
      for (const sub of srv.subServices) {
        if (sub.name.toLowerCase().includes(q)) {
          results.push({
            service: srv,
            matchLabel: `${srv.name} · ${sub.name}`,
            price: sub.startingPrice,
          });
        }
      }
    }
    return results.slice(0, 6);
  }, [activeServices, queryText]);

  const favouriteServices = useMemo(
    () => activeServices.filter((s) => profile.favouriteServiceIds.includes(s.id)),
    [activeServices, profile.favouriteServiceIds]
  );

  const recentBookedServices = useMemo(() => {
    const seen = new Set<string>();
    const list: ServiceItem[] = [];
    for (const b of bookings) {
      if (!seen.has(b.serviceId)) {
        const found = activeServices.find((s) => s.id === b.serviceId);
        if (found) {
          seen.add(b.serviceId);
          list.push(found);
        }
      }
      if (list.length >= 4) break;
    }
    return list;
  }, [bookings, activeServices]);

  const featuredOffer = offers.find((o) => o.isActive) || offers[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-8 pb-6"
    >
      {/* Greeting + Large Liquid Glass Search Bar */}
      <section className="space-y-4 pt-2">
        <div className="max-w-2xl space-y-1.5">
          <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
            Verified Doorstep Care · Transparent Minimum Pricing
          </p>
          <h1
            className="font-display font-bold text-2xl sm:text-4xl tracking-tight leading-[1.15]"
            style={{ textWrap: 'balance' }}
          >
            {copy.greeting}
          </h1>
        </div>

        <div className="relative max-w-2xl">
          <div className="liquid-glass-strong rounded-2xl flex items-center px-4 min-h-[54px] gap-3 focus-within:ring-2 focus-within:ring-sky-500/60 transition-all">
            <Search className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder={copy.searchPlaceholder}
              aria-label="Search home services"
              className="w-full bg-transparent text-sm sm:text-base outline-none placeholder:text-slate-500 dark:placeholder:text-slate-400"
            />
            {queryText && (
              <button
                type="button"
                onClick={() => setQueryText('')}
                aria-label="Clear search"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Search Suggestions Dropdown */}
          {queryText.trim().length > 0 && (
            <div className="mt-2 liquid-glass-strong rounded-2xl p-2 space-y-1">
              {searchResults.length > 0 ? (
                searchResults.map((res, idx) => (
                  <button
                    key={`${res.service.id}-${idx}`}
                    type="button"
                    onClick={() => {
                      playTap();
                      addRecentSearch(queryText);
                      setQueryText('');
                      onSelectService(
                        res.service,
                        res.matchLabel.includes('·')
                          ? res.matchLabel.split('·')[1].trim()
                          : undefined
                      );
                    }}
                    className="w-full min-h-[48px] px-3.5 py-2 rounded-xl flex items-center justify-between gap-3 text-left hover:bg-white/60 dark:hover:bg-white/10 transition-colors"
                  >
                    <span className="text-sm font-medium truncate">{res.matchLabel}</span>
                    <span className="text-xs font-mono-num font-semibold text-sky-600 dark:text-sky-400 shrink-0">
                      From {formatINR(res.price)}
                    </span>
                  </button>
                ))
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 p-3">
                  No matching service found for &ldquo;{queryText}&rdquo;.
                </p>
              )}
            </div>
          )}

          {/* Quick recent search buttons */}
          {!queryText && recentSearches.length > 0 && (
            <div className="flex items-center gap-2 mt-2.5 overflow-x-auto no-scrollbar pb-1">
              <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                Recent:
              </span>
              {recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    playTap();
                    setQueryText(term);
                  }}
                  className="min-h-[34px] px-3 rounded-xl text-xs font-medium bg-white/55 dark:bg-white/10 border border-black/5 dark:border-white/10 hover:bg-white/80 dark:hover:bg-white/15 transition-colors whitespace-nowrap shrink-0"
                >
                  {term}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* AI Smart Doctor Finder & All-Kerala Hospital Directory Spotlight Card */}
      {onOpenDoctorFinder && (
        <section aria-labelledby="doctor-finder-spotlight">
          <div className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-cyan-500/30">
            <div className="relative z-10 flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-500 via-sky-600 to-cyan-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-sky-600/25 ring-1 ring-white/35">
                <Stethoscope className="w-5.5 h-5.5" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                  All 14 Kerala Districts · Verified Hospitals &amp; AI Doctor Finder
                </p>
                <h2
                  id="doctor-finder-spotlight"
                  className="font-display font-bold text-lg sm:text-xl tracking-tight"
                >
                  Doctor Consultation &amp; Real Kerala Hospital Directory
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                  Explore verified hospitals across all 14 districts of Kerala with real photos, Google Maps locations &amp; official contacts. Describe your concern in English or Malayalam to match across 20 medical specialities for In-Person or Online Video visits.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenDoctorFinder();
              }}
              className="relative z-10 min-h-[48px] px-5 rounded-2xl liquid-glass-button text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              Explore Kerala Doctors
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* All-India 36-Region Location & Verified Service Provider Finder */}
      <IndiaLocationFinder onSelectService={onSelectService} />

      {/* Promotional Hero Banner */}
      <section>
        <div className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 space-y-3.5">
            <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
              Certified Home Care &amp; Cleaning
            </p>
            <h2
              className="font-display font-bold text-2xl sm:text-4xl tracking-tight leading-tight"
              style={{ textWrap: 'balance' }}
            >
              Your Home, Our Responsibility.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-md leading-relaxed">
              Book trusted services at your doorstep. Transparent minimum starting prices with zero hidden charges.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  playTap();
                  onExploreServices();
                }}
                className="min-h-[46px] px-5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm flex items-center gap-2 shadow-lg shadow-sky-600/25 transition-transform active:scale-[0.98] whitespace-nowrap"
              >
                Explore Services
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  playTap();
                  onOpenBookings();
                }}
                className="min-h-[46px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 hover:bg-white dark:hover:bg-white/20 border border-black/5 dark:border-white/15 font-medium text-sm transition-colors whitespace-nowrap"
              >
                Track Booking
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-2 gap-3">
            <div className="rounded-[18px] overflow-hidden border border-white/75 dark:border-white/20 shadow-sm aspect-[4/3]">
              <img
                src={HERO_BANNER_IMAGE}
                alt="Technician servicing an indoor split AC unit"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="rounded-[18px] overflow-hidden border border-white/75 dark:border-white/20 shadow-sm aspect-[4/3]">
              <img
                src="/assets/aistudio/SOFA_09681602.jpg"
                alt="Specialist deep-cleaning a sofa with upholstery extractor"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* SERVEON PLUS & Smart Maintenance / Offers Section */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Prominent SERVEON PLUS Membership Promo Card */}
        <div className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 flex flex-col justify-between gap-4 border border-indigo-500/25">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400">
              <Crown className="w-4 h-4" />
              <span>
                {membership.tier !== 'free' && membership.status === 'active'
                  ? `SERVEON PLUS ACTIVE (${membership.discountPercent}% OFF)`
                  : 'SERVEON PLUS MEMBERSHIP'}
              </span>
            </div>
            <h3 className="font-display font-bold text-lg">
              {membership.tier !== 'free' && membership.status === 'active'
                ? 'Priority Doorstep Member'
                : 'Save up to 20% on every service'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {membership.tier !== 'free' && membership.status === 'active'
                ? `Valid until ${membership.validUntil || 'Active'} · Priority technician slots unlocked.`
                : `Plans start at ₹${
                    appConfig.membershipPlans.find((p) => p.id === 'monthly')?.priceINR ?? 299
                  }/mo with zero hidden charges & priority dispatch.`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              playTap();
              onOpenMembership?.();
            }}
            className="min-h-[42px] px-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-sky-600 hover:from-indigo-500 hover:to-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Crown className="w-3.5 h-3.5" />
            {membership.tier !== 'free' && membership.status === 'active'
              ? 'Manage Membership'
              : 'Explore SERVEON PLUS'}
          </button>
        </div>

        {featuredOffer && (
          <div className="liquid-glass liquid-specular-card rounded-3xl p-5 flex flex-col justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-sky-600 dark:text-sky-400">
                Limited Offer · Code {featuredOffer.code}
              </p>
              <h3 className="font-display font-semibold text-lg">
                {featuredOffer.title}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {featuredOffer.description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                playTap();
                navigator.clipboard?.writeText(featuredOffer.code).catch(() => {});
                showToast(`Promo code ${featuredOffer.code} copied for checkout`);
              }}
              className="min-h-[42px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Tag className="w-3.5 h-3.5" />
              Copy Code
            </button>
          </div>
        )}

        {/* Smart Home Care Reminder Card */}
        {(() => {
          const userApps = user
            ? appliances.filter((a) => a.userId === user.uid && a.remindersEnabled)
            : [];
          const urgent = userApps
            .map((a) => ({
              app: a,
              delta: daysUntilIso(a.customReminderDate || a.nextServiceDate),
            }))
            .sort((x, y) => x.delta - y.delta)[0];

          return (
            <div className="liquid-glass liquid-specular-card rounded-3xl p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  SERVEON Home Care
                </p>
                <h3 className="font-display font-semibold text-lg">
                  {urgent ? urgent.app.name : SERVICE_REMINDERS[0].title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {urgent
                    ? urgent.delta < 0
                      ? `Maintenance overdue by ${Math.abs(urgent.delta)} day(s). Schedule preventive care.`
                      : `Next maintenance due in ${urgent.delta} day(s) (${urgent.app.customReminderDate || urgent.app.nextServiceDate}).`
                    : SERVICE_REMINDERS[0].subtitle}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    if (onOpenHomeCare) {
                      onOpenHomeCare();
                    } else {
                      const ac = activeServices.find((s) => s.id === 'air-conditioner');
                      if (ac) onSelectService(ac, 'AC servicing');
                    }
                  }}
                  className="flex-1 min-h-[42px] px-4 rounded-2xl bg-white/75 dark:bg-white/15 border border-black/5 dark:border-white/15 text-xs font-semibold hover:bg-white dark:hover:bg-white/25 transition-colors"
                >
                  Open Home Care
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playTap();
                    const ac = activeServices.find((s) => s.id === 'air-conditioner');
                    if (ac) onSelectService(ac, 'AC servicing');
                  }}
                  className="min-h-[42px] px-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0"
                >
                  Book ₹599
                </button>
              </div>
            </div>
          );
        })()}
      </section>

      {/* Recently Booked Services (if user has real bookings) */}
      {recentBookedServices.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-xl tracking-tight">
              Recently Booked
            </h2>
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenBookings();
              }}
              className="text-xs font-semibold text-sky-600 dark:text-sky-400 min-h-[44px] px-2"
            >
              View History
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {recentBookedServices.map((srv) => (
              <button
                key={`recent-${srv.id}`}
                type="button"
                onClick={() => {
                  playTap();
                  onSelectService(srv);
                }}
                className="liquid-glass rounded-3xl p-3.5 text-left flex items-center gap-3.5 hover:scale-[1.01] transition-transform"
              >
                <div className="w-16 h-16 shrink-0">
                  <ServicePhoto src={srv.imageUrl} alt={srv.name} aspectClass="aspect-square" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{srv.name}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-mono-num">
                    Starting from {formatINR(srv.startingPrice)}
                  </p>
                  <span className="text-xs font-medium text-sky-600 dark:text-sky-400 mt-0.5 inline-block">
                    Book again
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* All Service Categories Grid */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-xl sm:text-2xl tracking-tight">
              Home, Appliance &amp; Cleaning Services ({activeServices.length})
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              Select any category across India to view sub-services and transparent starting prices
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              playTap();
              onExploreServices();
            }}
            className="text-xs sm:text-sm font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap min-h-[44px] px-2"
          >
            All Prices
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {activeServices.map((srv) => {
            const isFav = profile.favouriteServiceIds.includes(srv.id);
            return (
              <motion.div
                key={srv.id}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.18 }}
                className="group liquid-glass liquid-specular-card rounded-3xl p-3.5 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-3">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => {
                        playTap();
                        onSelectService(srv);
                      }}
                      className="w-full block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-2xl"
                    >
                      <ServicePhoto src={srv.imageUrl} alt={srv.name} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleFavouriteService(srv.id)}
                      aria-label={isFav ? `Remove ${srv.name} from favourites` : `Save ${srv.name} to favourites`}
                      className="absolute top-2.5 right-2.5 min-h-[40px] min-w-[40px] rounded-full bg-white/75 dark:bg-slate-900/70 backdrop-blur-md border border-white/60 dark:border-white/15 flex items-center justify-center shadow-sm transition-transform active:scale-90"
                    >
                      <Heart
                        className={`w-4.5 h-4.5 ${
                          isFav
                            ? 'fill-rose-500 text-rose-500'
                            : 'text-slate-700 dark:text-slate-200'
                        }`}
                      />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      onSelectService(srv);
                    }}
                    className="w-full text-left space-y-1 px-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-semibold text-base sm:text-lg truncate">
                        {srv.name}
                      </h3>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 shrink-0 font-mono-num">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        {srv.rating.toFixed(1)}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {srv.tagline}
                    </p>

                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                      <span>{srv.subServices.length} options</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {srv.durationEstimate}
                      </span>
                    </div>
                  </button>
                </div>

                <div className="pt-2.5 border-t border-black/5 dark:border-white/10 flex items-center justify-between gap-2 px-0.5">
                  <div>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Starting from
                    </span>
                    <span className="font-mono-num font-bold text-base">
                      {formatINR(srv.startingPrice)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      onSelectService(srv);
                    }}
                    className="min-h-[42px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Book Now
                  </button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Favourites Strip */}
      {favouriteServices.length > 0 && (
        <section className="space-y-4">
          <h2 className="font-display font-semibold text-xl tracking-tight">
            Your Favourites
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {favouriteServices.map((srv) => (
              <button
                key={`fav-${srv.id}`}
                type="button"
                onClick={() => {
                  playTap();
                  onSelectService(srv);
                }}
                className="liquid-glass rounded-3xl p-3.5 text-left flex items-center gap-3.5 hover:bg-white/80 dark:hover:bg-white/10 transition-colors"
              >
                <div className="w-16 h-16 shrink-0">
                  <ServicePhoto src={srv.imageUrl} alt={srv.name} aspectClass="aspect-square" />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-sm truncate">{srv.name}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 font-mono-num mt-0.5">
                    Starting from {formatINR(srv.startingPrice)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Verified Customer Reviews */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display font-semibold text-xl tracking-tight">
              Customer Reviews
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              Feedback from completed doorstep visits
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reviews.slice(0, 4).map((rev) => (
            <div key={rev.id} className="liquid-glass rounded-3xl p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-sm">{rev.customerName}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {rev.serviceName}
                  </p>
                </div>
                <div className="flex items-center gap-1 text-amber-500 text-xs font-mono-num font-semibold">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {rev.rating.toFixed(1)}
                </div>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                &ldquo;{rev.comment}&rdquo;
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Transparent Pricing Footer Notice */}
      <section className="liquid-glass rounded-3xl p-5 flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="font-display font-semibold text-sm sm:text-base">
            Transparent Pricing Guarantee
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            All prices displayed as &ldquo;Starting from ₹&rdquo; represent minimum inspection or standard service charges. Final costs may adjust depending on spare parts or job scope—and are always shared for your approval before work begins.
          </p>
        </div>
      </section>
    </motion.div>
  );
};
