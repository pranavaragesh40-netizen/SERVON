import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Edit3,
  FileUp,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  APPLIANCE_CATEGORY_META,
  SAMPLE_HOME_CARE_APPLIANCES,
} from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import type {
  ApplianceCategory,
  ApplianceRecord,
  BookingRecord,
  ServiceItem,
} from '../types';
import {
  addDaysIso,
  compressImageFile,
  daysUntilIso,
  formatINR,
} from '../utils/feedback';
import { ServicePhoto } from './ServicePhoto';

interface HomeCareViewProps {
  onBookMaintenance: (
    service: ServiceItem,
    subServiceName?: string,
    applianceId?: string
  ) => void;
  onOpenBookingDetails?: (booking: BookingRecord) => void;
}

type HomeCareTab = 'appliances' | 'reminders' | 'calendar' | 'warranties';

const CATEGORY_KEYS = Object.keys(APPLIANCE_CATEGORY_META) as ApplianceCategory[];

export const HomeCareView: React.FC<HomeCareViewProps> = ({
  onBookMaintenance,
  onOpenBookingDetails,
}) => {
  const {
    user,
    services,
    bookings,
    appliances,
    appConfig,
    saveAppliance,
    deleteAppliance,
    setSignInOpen,
    showToast,
    playTap,
  } = useServeon();

  const [tab, setTab] = useState<HomeCareTab>('appliances');
  const [selectedAppliance, setSelectedAppliance] =
    useState<ApplianceRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);

  // Add/Edit form fields
  const todayIso = new Date().toISOString().slice(0, 10);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ApplianceCategory>('air-conditioner');
  const [brand, setBrand] = useState('');
  const [modelNumber, setModelNumber] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayIso);
  const [installationDate, setInstallationDate] = useState(todayIso);
  const [lastServiceDate, setLastServiceDate] = useState(todayIso);
  const [nextServiceDate, setNextServiceDate] = useState(
    addDaysIso(todayIso, 180)
  );
  const [customReminderDate, setCustomReminderDate] = useState('');
  const [warrantyExpiryDate, setWarrantyExpiryDate] = useState(
    addDaysIso(todayIso, 365)
  );
  const [warrantyDocUrl, setWarrantyDocUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const userAppliances = useMemo(
    () => (user ? appliances.filter((a) => a.userId === user.uid) : []),
    [appliances, user]
  );

  const usingSampleData = userAppliances.length === 0;
  const visibleAppliances = usingSampleData
    ? SAMPLE_HOME_CARE_APPLIANCES
    : userAppliances;

  const stats = useMemo(() => {
    const list = visibleAppliances;
    let upcoming = 0;
    let overdue = 0;
    let activeWarranties = 0;
    let recentlyServiced = 0;

    for (const item of list) {
      const targetDate = item.customReminderDate || item.nextServiceDate;
      const dueDays = daysUntilIso(targetDate);
      if (dueDays < 0) overdue += 1;
      else if (dueDays <= 30) upcoming += 1;

      if (item.warrantyExpiryDate && daysUntilIso(item.warrantyExpiryDate) >= 0) {
        activeWarranties += 1;
      }
      if (item.lastServiceDate && daysUntilIso(item.lastServiceDate) >= -45) {
        recentlyServiced += 1;
      }
    }

    return {
      total: list.length,
      upcoming,
      overdue,
      activeWarranties,
      recentlyServiced,
    };
  }, [visibleAppliances]);

  const calendarEvents = useMemo(() => {
    const events: {
      id: string;
      appliance: ApplianceRecord;
      date: string;
      kind: 'service' | 'custom' | 'warranty';
      label: string;
      daysDelta: number;
    }[] = [];

    for (const app of visibleAppliances) {
      if (app.nextServiceDate) {
        events.push({
          id: `svc-${app.id}`,
          appliance: app,
          date: app.nextServiceDate,
          kind: 'service',
          label: 'Recommended Maintenance Due',
          daysDelta: daysUntilIso(app.nextServiceDate),
        });
      }
      if (app.customReminderDate) {
        events.push({
          id: `cust-${app.id}`,
          appliance: app,
          date: app.customReminderDate,
          kind: 'custom',
          label: 'Custom Maintenance Reminder',
          daysDelta: daysUntilIso(app.customReminderDate),
        });
      }
      if (app.warrantyExpiryDate) {
        events.push({
          id: `war-${app.id}`,
          appliance: app,
          date: app.warrantyExpiryDate,
          kind: 'warranty',
          label: 'Warranty Expiration Date',
          daysDelta: daysUntilIso(app.warrantyExpiryDate),
        });
      }
    }
    events.sort((a, b) => a.date.localeCompare(b.date));
    return events;
  }, [visibleAppliances]);

  const openNewForm = () => {
    playTap();
    if (!user) {
      setSignInOpen(true);
      showToast('Sign in with Google to register your home appliances.');
      return;
    }
    const interval = appConfig.reminderIntervalsDays['air-conditioner'] || 180;
    setEditingId(undefined);
    setName('');
    setCategory('air-conditioner');
    setBrand('');
    setModelNumber('');
    setPurchaseDate(todayIso);
    setInstallationDate(todayIso);
    setLastServiceDate(todayIso);
    setNextServiceDate(addDaysIso(todayIso, interval));
    setCustomReminderDate('');
    setWarrantyExpiryDate(addDaysIso(todayIso, 365));
    setWarrantyDocUrl('');
    setNotes('');
    setRemindersEnabled(true);
    setFormOpen(true);
  };

  const openEditForm = (app: ApplianceRecord) => {
    playTap();
    if (app.isDemoSample) {
      openNewForm();
      return;
    }
    setEditingId(app.id);
    setName(app.name);
    setCategory(app.category);
    setBrand(app.brand);
    setModelNumber(app.modelNumber);
    setPurchaseDate(app.purchaseDate || todayIso);
    setInstallationDate(app.installationDate || todayIso);
    setLastServiceDate(app.lastServiceDate || todayIso);
    setNextServiceDate(app.nextServiceDate || addDaysIso(todayIso, 180));
    setCustomReminderDate(app.customReminderDate || '');
    setWarrantyExpiryDate(app.warrantyExpiryDate || '');
    setWarrantyDocUrl(app.warrantyDocUrl || '');
    setNotes(app.notes || '');
    setRemindersEnabled(app.remindersEnabled);
    setFormOpen(true);
  };

  const handleCategoryChange = (nextCat: ApplianceCategory) => {
    setCategory(nextCat);
    if (!editingId) {
      const interval = appConfig.reminderIntervalsDays[nextCat] || 180;
      setNextServiceDate(addDaysIso(lastServiceDate || todayIso, interval));
    }
  };

  const handleLastServiceChange = (nextLast: string) => {
    setLastServiceDate(nextLast);
    const interval = appConfig.reminderIntervalsDays[category] || 180;
    setNextServiceDate(addDaysIso(nextLast, interval));
  };

  const handleWarrantyUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    try {
      const dataUrl = await compressImageFile(file, 720, 0.65);
      setWarrantyDocUrl(dataUrl);
      showToast('Warranty card / invoice document attached.');
    } catch {
      showToast('Please select a valid image file for your warranty card.');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      showToast('Please enter an appliance nickname (e.g., Living Room Split AC).');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveAppliance({
        id: editingId,
        name,
        category,
        brand,
        modelNumber,
        purchaseDate,
        installationDate,
        lastServiceDate,
        nextServiceDate,
        customReminderDate,
        warrantyExpiryDate,
        warrantyDocUrl,
        notes,
        remindersEnabled,
      });
      setFormOpen(false);
      setSelectedAppliance(saved);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save appliance.');
    } finally {
      setSaving(false);
    }
  };

  const triggerBookForAppliance = (app: ApplianceRecord) => {
    playTap();
    const meta = APPLIANCE_CATEGORY_META[app.category];
    const srv = services.find((s) => s.id === meta.serviceId) || services[0];
    if (srv) {
      onBookMaintenance(
        srv,
        meta.defaultSubServiceName,
        app.isDemoSample ? undefined : app.id
      );
    }
  };

  const getLinkedBookings = (app: ApplianceRecord) => {
    if (app.isDemoSample) return [];
    const serviceId = APPLIANCE_CATEGORY_META[app.category].serviceId;
    return bookings.filter(
      (b) => b.applianceId === app.id || b.serviceId === serviceId
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6 pb-8"
    >
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">
        <div>
          <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
            Smart Appliance Care &amp; Preventive Maintenance
          </p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl tracking-tight">
            SERVEON Home Care
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Track appliances, warranties, maintenance reminders &amp; linked service history
          </p>
        </div>

        <button
          type="button"
          onClick={openNewForm}
          className="min-h-[46px] px-5 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 shadow-lg shadow-sky-600/20 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Add Appliance
        </button>
      </div>

      {/* Dashboard Summary Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="liquid-glass rounded-3xl p-4 space-y-1">
          <Wrench className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400" />
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            Total Appliances
          </p>
          <p className="font-mono-num font-bold text-2xl">{stats.total}</p>
        </div>
        <div className="liquid-glass rounded-3xl p-4 space-y-1">
          <CalendarClock className="w-4.5 h-4.5 text-amber-500" />
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            Upcoming (30d)
          </p>
          <p className="font-mono-num font-bold text-2xl">{stats.upcoming}</p>
        </div>
        <div className="liquid-glass rounded-3xl p-4 space-y-1">
          <AlertTriangle className="w-4.5 h-4.5 text-rose-500" />
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            Overdue Care
          </p>
          <p className="font-mono-num font-bold text-2xl text-rose-600 dark:text-rose-400">
            {stats.overdue}
          </p>
        </div>
        <div className="liquid-glass rounded-3xl p-4 space-y-1">
          <ShieldCheck className="w-4.5 h-4.5 text-emerald-500" />
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            Active Warranties
          </p>
          <p className="font-mono-num font-bold text-2xl">{stats.activeWarranties}</p>
        </div>
        <div className="liquid-glass rounded-3xl p-4 space-y-1 col-span-2 sm:col-span-1">
          <Sparkles className="w-4.5 h-4.5 text-indigo-500" />
          <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
            Recently Serviced
          </p>
          <p className="font-mono-num font-bold text-2xl">{stats.recentlyServiced}</p>
        </div>
      </div>

      {/* Clear Sample Preview Banner when user hasn't registered appliances */}
      {usingSampleData && (
        <div className="rounded-3xl bg-amber-500/10 border border-amber-500/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm">
          <div className="space-y-0.5">
            <p className="font-semibold text-amber-900 dark:text-amber-200">
              Sample Home Care Preview (Demo Records Shown Below)
            </p>
            <p className="text-slate-700 dark:text-slate-300 text-xs">
              {user
                ? 'Register your real home appliances to replace these sample cards with live warranty & reminder tracking.'
                : 'Sign in with Google and register your real appliances to unlock live maintenance alerts.'}
            </p>
          </div>
          <button
            type="button"
            onClick={openNewForm}
            className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shrink-0"
          >
            Register My Appliance
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="liquid-glass rounded-2xl p-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {(
          [
            { id: 'appliances', label: 'My Appliances' },
            { id: 'reminders', label: `Reminders (${stats.overdue + stats.upcoming})` },
            { id: 'calendar', label: 'Maintenance Calendar' },
            { id: 'warranties', label: 'Warranties & Docs' },
          ] as { id: HomeCareTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              playTap();
              setTab(t.id);
            }}
            className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-medium transition-all whitespace-nowrap px-2 ${
              tab === t.id
                ? 'bg-white/90 dark:bg-white/15 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Registered Appliances Visual Overview */}
      {tab === 'appliances' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleAppliances.map((app) => {
            const targetDate = app.customReminderDate || app.nextServiceDate;
            const dueDays = daysUntilIso(targetDate);
            const warrantyDays = daysUntilIso(app.warrantyExpiryDate);
            const linkedCount = getLinkedBookings(app).length;

            return (
              <div
                key={app.id}
                className="liquid-glass-strong liquid-specular-card rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="w-full sm:w-36 shrink-0">
                    <ServicePhoto src={app.imageUrl} alt={app.name} />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                          {APPLIANCE_CATEGORY_META[app.category].label}
                        </p>
                        <h3 className="font-display font-bold text-base sm:text-lg leading-snug">
                          {app.name}
                        </h3>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-xl shrink-0 font-mono-num ${
                          dueDays < 0
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : dueDays <= 14
                            ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {dueDays < 0
                          ? `Overdue ${Math.abs(dueDays)}d`
                          : dueDays === 0
                          ? 'Due Today'
                          : `Due in ${dueDays}d`}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {[app.brand, app.modelNumber].filter(Boolean).join(' · ') ||
                        'Model not specified'}
                    </p>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                      <div className="rounded-xl bg-white/55 dark:bg-white/5 px-2.5 py-1.5 border border-black/5 dark:border-white/10">
                        <span className="text-slate-500 dark:text-slate-400 block">
                          Next Service
                        </span>
                        <span className="font-mono-num font-semibold">
                          {targetDate || '—'}
                        </span>
                      </div>
                      <div className="rounded-xl bg-white/55 dark:bg-white/5 px-2.5 py-1.5 border border-black/5 dark:border-white/10">
                        <span className="text-slate-500 dark:text-slate-400 block">
                          Warranty
                        </span>
                        <span className="font-mono-num font-semibold">
                          {app.warrantyExpiryDate
                            ? warrantyDays >= 0
                              ? `Until ${app.warrantyExpiryDate}`
                              : 'Expired'
                            : 'Not set'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-black/5 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => triggerBookForAppliance(app)}
                    className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                  >
                    Book Maintenance
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTap();
                      setSelectedAppliance(app);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold"
                  >
                    Details{linkedCount > 0 ? ` (${linkedCount} jobs)` : ''}
                  </button>
                  {!app.isDemoSample && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditForm(app)}
                        className="min-h-[40px] px-3 rounded-xl hover:bg-white/70 dark:hover:bg-white/10 text-xs font-semibold flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteAppliance(app.id)}
                        className="min-h-[40px] px-2.5 rounded-xl text-rose-500 hover:bg-rose-500/10 text-xs font-semibold ml-auto"
                        aria-label={`Delete ${app.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Smart Maintenance Reminders */}
      {tab === 'reminders' && (
        <div className="space-y-3">
          {visibleAppliances
            .filter((a) => a.remindersEnabled)
            .sort((a, b) =>
              (a.customReminderDate || a.nextServiceDate).localeCompare(
                b.customReminderDate || b.nextServiceDate
              )
            )
            .map((app) => {
              const due = app.customReminderDate || app.nextServiceDate;
              const delta = daysUntilIso(due);
              const isOverdue = delta < 0;
              return (
                <div
                  key={`rem-${app.id}`}
                  className={`liquid-glass rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 border ${
                    isOverdue
                      ? 'border-rose-500/35 bg-rose-500/5'
                      : delta <= 14
                      ? 'border-amber-500/35 bg-amber-500/5'
                      : 'border-black/5 dark:border-white/10'
                  }`}
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                        isOverdue
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                      }`}
                    >
                      <Bell className="w-5 h-5" />
                    </div>
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-display font-bold text-sm sm:text-base truncate">
                        {app.name}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {isOverdue
                          ? `Overdue by ${Math.abs(delta)} day(s) · Target date ${due}`
                          : delta === 0
                          ? `Scheduled for Today (${due})`
                          : `Upcoming in ${delta} day(s) · ${due}`}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Last serviced: {app.lastServiceDate || 'Not logged yet'} · Auto interval:{' '}
                        {appConfig.reminderIntervalsDays[app.category] || 180} days
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {!app.isDemoSample && (
                      <button
                        type="button"
                        onClick={() => openEditForm(app)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold"
                      >
                        Set Custom Date
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => triggerBookForAppliance(app)}
                      className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
                    >
                      Book Service
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* Tab 3: Maintenance Calendar */}
      {tab === 'calendar' && (
        <div className="liquid-glass rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg flex items-center gap-2">
              <Calendar className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              Chronological Maintenance Calendar
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
              {calendarEvents.length} milestones
            </span>
          </div>

          <div className="space-y-2.5">
            {calendarEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-2xl bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="min-w-[82px] px-2.5 py-2 rounded-xl bg-sky-500/12 text-sky-700 dark:text-sky-300 text-center font-mono-num">
                    <span className="block text-[10px] uppercase">
                      {new Date(`${ev.date}T00:00:00`).toLocaleDateString('en-US', {
                        month: 'short',
                      })}
                    </span>
                    <span className="font-bold text-sm">
                      {ev.date.slice(8, 10)} · {ev.date.slice(0, 4)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm truncate">
                      {ev.appliance.name}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {ev.label} ·{' '}
                      <span
                        className={
                          ev.daysDelta < 0
                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }
                      >
                        {ev.daysDelta < 0
                          ? `${Math.abs(ev.daysDelta)}d ago`
                          : ev.daysDelta === 0
                          ? 'Today'
                          : `in ${ev.daysDelta}d`}
                      </span>
                    </p>
                  </div>
                </div>
                {ev.kind !== 'warranty' && (
                  <button
                    type="button"
                    onClick={() => triggerBookForAppliance(ev.appliance)}
                    className="min-h-[38px] px-3.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold shrink-0"
                  >
                    1-Tap Book
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Warranties & Documents */}
      {tab === 'warranties' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleAppliances.map((app) => {
            const wDays = daysUntilIso(app.warrantyExpiryDate);
            const active = app.warrantyExpiryDate && wDays >= 0;
            return (
              <div
                key={`war-${app.id}`}
                className="liquid-glass rounded-3xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-display font-bold text-base">{app.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {app.brand} {app.modelNumber}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-xl ${
                      active
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {active ? 'Warranty Active' : 'Expired / Unset'}
                  </span>
                </div>

                <div className="text-xs space-y-1 text-slate-600 dark:text-slate-300 font-mono-num">
                  <p>Purchased: {app.purchaseDate || '—'}</p>
                  <p>Warranty Expires: {app.warrantyExpiryDate || '—'}</p>
                </div>

                {app.warrantyDocUrl ? (
                  <div className="rounded-2xl overflow-hidden border border-black/10 dark:border-white/15 max-h-48">
                    <img
                      src={app.warrantyDocUrl}
                      alt={`${app.name} warranty document`}
                      className="w-full h-44 object-cover"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No warranty card uploaded yet.
                  </p>
                )}

                {!app.isDemoSample && (
                  <button
                    type="button"
                    onClick={() => openEditForm(app)}
                    className="min-h-[40px] px-4 rounded-xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold"
                  >
                    {app.warrantyDocUrl ? 'Update Document' : 'Upload Warranty Card'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Appliance Details & Linked Service History Modal */}
      <AnimatePresence>
        {selectedAppliance && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setSelectedAppliance(null)}
          >
            <motion.div
              initial={{ y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 28, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                    {APPLIANCE_CATEGORY_META[selectedAppliance.category].label}
                  </p>
                  <h2 className="font-display font-bold text-xl">
                    {selectedAppliance.name}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAppliance(null)}
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-2xl bg-white/60 dark:bg-white/5 p-3 border border-black/5 dark:border-white/10">
                  <span className="text-slate-500 block">Brand &amp; Model</span>
                  <span className="font-semibold">
                    {[selectedAppliance.brand, selectedAppliance.modelNumber]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </span>
                </div>
                <div className="rounded-2xl bg-white/60 dark:bg-white/5 p-3 border border-black/5 dark:border-white/10">
                  <span className="text-slate-500 block">Warranty Expiry</span>
                  <span className="font-mono-num font-semibold">
                    {selectedAppliance.warrantyExpiryDate || '—'}
                  </span>
                </div>
                <div className="rounded-2xl bg-white/60 dark:bg-white/5 p-3 border border-black/5 dark:border-white/10">
                  <span className="text-slate-500 block">Purchase / Install</span>
                  <span className="font-mono-num font-semibold">
                    {selectedAppliance.purchaseDate || '—'} /{' '}
                    {selectedAppliance.installationDate || '—'}
                  </span>
                </div>
                <div className="rounded-2xl bg-white/60 dark:bg-white/5 p-3 border border-black/5 dark:border-white/10">
                  <span className="text-slate-500 block">Last / Next Service</span>
                  <span className="font-mono-num font-semibold">
                    {selectedAppliance.lastServiceDate || '—'} →{' '}
                    {selectedAppliance.customReminderDate ||
                      selectedAppliance.nextServiceDate}
                  </span>
                </div>
              </div>

              {selectedAppliance.notes && (
                <p className="text-xs text-slate-600 dark:text-slate-300 rounded-2xl bg-white/50 dark:bg-white/5 p-3">
                  {selectedAppliance.notes}
                </p>
              )}

              {selectedAppliance.warrantyDocUrl && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold">Uploaded Warranty Document</p>
                  <img
                    src={selectedAppliance.warrantyDocUrl}
                    alt="Warranty document"
                    className="w-full max-h-52 object-cover rounded-2xl border border-black/10 dark:border-white/15"
                  />
                </div>
              )}

              {/* Linked Service History */}
              <div className="space-y-2 pt-2 border-t border-black/5 dark:border-white/10">
                <p className="font-display font-bold text-sm">
                  Service History for This Appliance
                </p>
                {getLinkedBookings(selectedAppliance).length > 0 ? (
                  <div className="space-y-2">
                    {getLinkedBookings(selectedAppliance).map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          setSelectedAppliance(null);
                          onOpenBookingDetails?.(b);
                        }}
                        className="w-full text-left rounded-2xl bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10 p-3 flex items-center justify-between gap-2 text-xs hover:bg-white dark:hover:bg-white/10"
                      >
                        <div>
                          <p className="font-semibold">{b.subServiceName}</p>
                          <p className="text-slate-500 font-mono-num">
                            {b.id} · {b.preferredDate} ·{' '}
                            <span className="capitalize">
                              {b.status.replace(/_/g, ' ')}
                            </span>
                          </p>
                        </div>
                        <span className="font-mono-num font-bold text-sky-600 dark:text-sky-400">
                          {formatINR(b.estimatedTotal)}
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No bookings linked to this appliance yet.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedAppliance;
                    setSelectedAppliance(null);
                    triggerBookForAppliance(target);
                  }}
                  className="flex-1 min-h-[46px] rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold"
                >
                  Book Maintenance Now
                </button>
                {!selectedAppliance.isDemoSample && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedAppliance;
                      setSelectedAppliance(null);
                      openEditForm(target);
                    }}
                    className="min-h-[46px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold"
                  >
                    Edit Appliance
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add / Edit Appliance Modal */}
      <AnimatePresence>
        {formOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setFormOpen(false)}
          >
            <motion.form
              initial={{ y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 28, opacity: 0 }}
              onSubmit={handleSubmitForm}
              onClick={(e) => e.stopPropagation()}
              className="liquid-glass-strong rounded-t-3xl sm:rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-3.5 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg">
                  {editingId ? 'Edit Home Appliance' : 'Register Home Appliance'}
                </h2>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Appliance Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      handleCategoryChange(e.target.value as ApplianceCategory)
                    }
                    className="w-full min-h-[44px] px-3 rounded-2xl text-sm bg-white/75 dark:bg-slate-900 border border-black/10 dark:border-white/15 outline-none"
                  >
                    {CATEGORY_KEYS.map((key) => (
                      <option key={key} value={key}>
                        {APPLIANCE_CATEGORY_META[key].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Appliance Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="E.g., Living Room Split AC"
                    className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">Brand</label>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="LG, Daikin, Bosch..."
                    className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Model Number
                  </label>
                  <input
                    type="text"
                    value={modelNumber}
                    onChange={(e) => setModelNumber(e.target.value)}
                    placeholder="E.g., FTKF50UV16U"
                    className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Purchase Date
                  </label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Installation Date
                  </label>
                  <input
                    type="date"
                    value={installationDate}
                    onChange={(e) => setInstallationDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Last Service Date
                  </label>
                  <input
                    type="date"
                    value={lastServiceDate}
                    onChange={(e) => handleLastServiceChange(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Next Recommended Service
                  </label>
                  <input
                    type="date"
                    value={nextServiceDate}
                    onChange={(e) => setNextServiceDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Custom Reminder Date (Optional)
                  </label>
                  <input
                    type="date"
                    value={customReminderDate}
                    onChange={(e) => setCustomReminderDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium block mb-1">
                    Warranty Expiration Date
                  </label>
                  <input
                    type="date"
                    value={warrantyExpiryDate}
                    onChange={(e) => setWarrantyExpiryDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={remindersEnabled}
                    onChange={(e) => setRemindersEnabled(e.target.checked)}
                    className="w-4 h-4 accent-sky-600 rounded"
                  />
                  Enable automatic maintenance notifications
                </label>

                <label className="min-h-[40px] px-3.5 rounded-xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                  <FileUp className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  {uploadingDoc
                    ? 'Processing...'
                    : warrantyDocUrl
                    ? 'Replace Warranty Photo'
                    : 'Upload Warranty Card'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleWarrantyUpload}
                    className="sr-only"
                  />
                </label>
              </div>

              {warrantyDocUrl && (
                <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Warranty document ready to save
                  </span>
                  <button
                    type="button"
                    onClick={() => setWarrantyDocUrl('')}
                    className="text-rose-500 font-semibold"
                  >
                    Remove
                  </button>
                </div>
              )}

              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes (filter type, room location, stabilizer info...)"
                className="w-full rounded-2xl p-3 text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
              />

              <button
                type="submit"
                disabled={saving}
                className="w-full min-h-[48px] rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm"
              >
                {saving
                  ? 'Saving Appliance...'
                  : editingId
                  ? 'Save Changes'
                  : 'Add to SERVEON Home Care'}
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
