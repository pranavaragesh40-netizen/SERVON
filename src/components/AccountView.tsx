import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Crown,
  Download,
  Edit3,
  FileText,
  FlaskConical,
  Heart,
  HelpCircle,
  Home,
  LifeBuoy,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  MessageSquareWarning,
  Phone,
  Plus,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  UserRound,
  X,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FAQ_ITEMS } from '../data/catalog';
import { useServeon } from '../context/ServeonContext';
import type {
  BookingRecord,
  DoctorAppointment,
  MembershipPlanConfig,
  SavedAddress,
  ServiceItem,
} from '../types';
import { downloadPaymentReceipt, formatINR } from '../utils/feedback';
import { formatCompleteAddress } from '../utils/indiaLocations';
import { AddressForm } from './AddressForm';
import { PaymentCheckoutModal } from './PaymentCheckoutModal';
import { PremiumMembershipDashboard } from './PremiumMembershipDashboard';

interface AccountViewProps {
  onOpenSettings: () => void;
  onOpenAdmin: () => void;
  onOpenBookings: () => void;
  onOpenHomeCare?: () => void;
  onOpenDoctors?: () => void;
  onOpenServices?: () => void;
  onSelectService: (service: ServiceItem) => void;
}

type ModalType =
  | 'editProfile'
  | 'addresses'
  | 'favourites'
  | 'payments'
  | 'support'
  | 'faq'
  | 'help'
  | 'privacyPolicy'
  | 'terms'
  | null;

type PaymentHistoryFilter = 'all' | 'successful' | 'failed' | 'pending' | 'refunded';

export const AccountView: React.FC<AccountViewProps> = ({
  onOpenSettings,
  onOpenAdmin,
  onOpenBookings,
  onOpenHomeCare,
  onOpenDoctors,
  onOpenServices,
  onSelectService,
}) => {
  const {
    user,
    isAdmin,
    profile,
    services,
    bookings,
    doctorAppointments,
    appliances,
    paymentTransactions,
    membership,
    appConfig,
    supportTickets,
    signInWithGoogle,
    signOutUser,
    updateProfileDetails,
    saveAddresses,
    toggleFavouriteService,
    submitSupportTicket,
    playTap,
    showToast,
  } = useServeon();

  const [modal, setModal] = useState<ModalType>(null);
  const [editName, setEditName] = useState(profile.fullName);
  const [editPhone, setEditPhone] = useState(profile.phone);
  const [editPhoto, setEditPhoto] = useState(profile.photoUrl || '');

  const [editingAddress, setEditingAddress] = useState<SavedAddress | null>(null);
  const [paymentFilter, setPaymentFilter] = useState<PaymentHistoryFilter>('all');
  const [retryCheckoutTarget, setRetryCheckoutTarget] = useState<{
    booking?: BookingRecord;
    doctorAppointment?: DoctorAppointment;
    membershipPlan?: MembershipPlanConfig;
  } | null>(null);

  const [supportMode, setSupportMode] = useState<'support' | 'problem'>('support');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketBody, setTicketBody] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);

  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const completedBookings = useMemo(
    () => bookings.filter((b) => b.status === 'completed'),
    [bookings]
  );
  const cancelledBookings = useMemo(
    () => bookings.filter((b) => b.status === 'cancelled'),
    [bookings]
  );
  const favouriteServices = useMemo(
    () => services.filter((s) => profile.favouriteServiceIds.includes(s.id)),
    [services, profile.favouriteServiceIds]
  );
  const userAppliancesCount = useMemo(
    () => (user ? appliances.filter((a) => a.userId === user.uid).length : 0),
    [appliances, user]
  );

  const filteredTransactions = useMemo(() => {
    if (paymentFilter === 'all') return paymentTransactions;
    return paymentTransactions.filter((tx) => tx.status === paymentFilter);
  }, [paymentTransactions, paymentFilter]);

  const openEditProfile = () => {
    playTap();
    setEditName(profile.fullName);
    setEditPhone(profile.phone);
    setEditPhoto(profile.photoUrl || '');
    setModal('editProfile');
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProfileDetails({
      fullName: editName,
      phone: editPhone,
      photoUrl: editPhoto,
    });
    setModal(null);
  };

  const openAddAddressModal = () => {
    playTap();
    setEditingAddress(null);
    setModal('addresses');
  };

  const openEditAddressModal = (addr: SavedAddress) => {
    playTap();
    setEditingAddress(addr);
    setModal('addresses');
  };

  const handleAddressFormSubmit = async (saved: SavedAddress) => {
    const exists = profile.savedAddresses.some((a) => a.id === saved.id);
    const shouldBeDefault = saved.isDefault || profile.savedAddresses.length === 0;
    const updatedList = exists
      ? profile.savedAddresses.map((a) => {
          if (a.id === saved.id) {
            return { ...saved, isDefault: shouldBeDefault };
          }
          return shouldBeDefault ? { ...a, isDefault: false } : a;
        })
      : [
          ...(shouldBeDefault
            ? profile.savedAddresses.map((a) => ({ ...a, isDefault: false }))
            : profile.savedAddresses),
          { ...saved, isDefault: shouldBeDefault },
        ];

    await saveAddresses(updatedList);
    setEditingAddress(null);
    setModal(null);
  };

  const handleSetDefaultAddress = async (addressId: string) => {
    playTap();
    await saveAddresses(
      profile.savedAddresses.map((a) => ({
        ...a,
        isDefault: a.id === addressId,
      }))
    );
  };

  const handleDeleteAddress = async (addressId: string) => {
    playTap();
    const remaining = profile.savedAddresses.filter((a) => a.id !== addressId);
    if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
      remaining[0] = { ...remaining[0], isDefault: true };
    }
    await saveAddresses(remaining);
  };

  const handleTicketSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ticketSubject.trim().length < 3 || ticketBody.trim().length < 5) {
      showToast('Please enter a subject and detailed description.');
      return;
    }
    setSendingTicket(true);
    try {
      await submitSupportTicket(
        supportMode === 'problem' ? `[Problem Report] ${ticketSubject}` : ticketSubject,
        ticketBody
      );
      setTicketSubject('');
      setTicketBody('');
      setModal(null);
    } catch {
      // Handled via context toast / sign-in prompt
    } finally {
      setSendingTicket(false);
    }
  };

  const MenuRow: React.FC<{
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    value?: string;
    onClick: () => void;
    danger?: boolean;
  }> = ({ icon: Icon, label, value, onClick, danger }) => (
    <button
      type="button"
      onClick={() => {
        playTap();
        onClick();
      }}
      className="w-full min-h-[52px] px-3.5 py-2.5 flex items-center justify-between gap-3 rounded-2xl hover:bg-white/50 dark:hover:bg-white/10 transition-colors text-left"
    >
      <span className={`flex items-center gap-3 text-sm font-medium ${danger ? 'text-rose-600 dark:text-rose-400' : ''}`}>
        <span
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            danger
              ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
              : 'bg-sky-500/12 text-sky-600 dark:text-sky-400'
          }`}
        >
          <Icon className="w-4.5 h-4.5" />
        </span>
        {label}
      </span>
      <span className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 shrink-0">
        {value && <span className="max-w-[140px] truncate">{value}</span>}
        <ChevronRight className="w-4 h-4 opacity-60" />
      </span>
    </button>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6 pb-8 max-w-4xl mx-auto"
    >
      {/* Top Profile Glass Card */}
      <section className="liquid-glass-strong liquid-specular-card rounded-3xl p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-white/80 dark:border-white/25 bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center text-white shrink-0 shadow-lg">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserRound className="w-9 h-9" />
              )}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display font-bold text-xl sm:text-2xl truncate">
                  {profile.fullName}
                </h1>
                {membership.tier !== 'free' && membership.status === 'active' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-xl bg-gradient-to-r from-indigo-600 to-sky-600 text-white text-[11px] font-bold">
                    <Crown className="w-3 h-3" />
                    PLUS
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 flex items-center gap-1.5 truncate">
                <Mail className="w-3.5 h-3.5 opacity-70 shrink-0" />
                {user ? user.email : 'Guest Mode — Sign in to sync'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 opacity-70 shrink-0" />
                {profile.phone || 'Add phone number'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={openEditProfile}
              className="min-h-[44px] px-4 rounded-2xl bg-white/75 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs sm:text-sm font-semibold flex items-center gap-2 hover:bg-white dark:hover:bg-white/20 transition-colors"
            >
              <Edit3 className="w-4 h-4" />
              Edit Profile
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenSettings();
              }}
              className="min-h-[44px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors"
            >
              <Settings className="w-4 h-4" />
              Settings
            </button>
          </div>
        </div>
      </section>

      {/* Dedicated Settings & Admin Quick Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => {
            playTap();
            onOpenSettings();
          }}
          className="liquid-glass rounded-3xl p-4 sm:p-5 text-left flex items-center justify-between gap-3 hover:bg-white/80 dark:hover:bg-white/10 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display font-semibold text-base">App Settings &amp; Themes</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Light Glass, Dark Glass, Aurora Glass · {profile.language}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 opacity-50" />
        </button>

        <button
          type="button"
          onClick={() => {
            playTap();
            onOpenAdmin();
          }}
          className="liquid-glass rounded-3xl p-4 sm:p-5 text-left flex items-center justify-between gap-3 hover:bg-white/80 dark:hover:bg-white/10 transition-colors"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display font-semibold text-base">Admin Dashboard</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAdmin
                  ? 'Manage prices, areas, PLUS plans & refunds'
                  : 'Business owner console & pricing controls'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 opacity-50" />
        </button>
      </div>

      {/* Prominent SERVEON PLUS Membership & Healthcare Dashboard */}
      <PremiumMembershipDashboard
        onNavigateToDoctors={onOpenDoctors}
        onNavigateToServices={onOpenServices}
      />

      {/* Categorized Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Personal Information */}
        <section className="liquid-glass rounded-3xl p-4 sm:p-5 space-y-2">
          <h2 className="font-display font-bold text-base px-2 pt-1">
            Personal Information
          </h2>
          <div className="divide-y divide-black/5 dark:divide-white/10">
            <MenuRow
              icon={UserRound}
              label="Full name"
              value={profile.fullName}
              onClick={openEditProfile}
            />
            <MenuRow
              icon={Mail}
              label="Email"
              value={user?.email || 'Sign in required'}
              onClick={() => (user ? openEditProfile() : void signInWithGoogle())}
            />
            <MenuRow
              icon={Phone}
              label="Phone number"
              value={profile.phone}
              onClick={openEditProfile}
            />
            <MenuRow
              icon={MapPin}
              label="Saved addresses"
              value={`${profile.savedAddresses.length} saved`}
              onClick={openAddAddressModal}
            />
          </div>
        </section>

        {/* My Activity */}
        <section className="liquid-glass rounded-3xl p-4 sm:p-5 space-y-2">
          <h2 className="font-display font-bold text-base px-2 pt-1">My Activity</h2>
          <div className="divide-y divide-black/5 dark:divide-white/10">
            <MenuRow
              icon={CalendarCheck2}
              label="My bookings & history"
              value={`${bookings.length}`}
              onClick={onOpenBookings}
            />
            {onOpenHomeCare && (
              <MenuRow
                icon={Sparkles}
                label="SERVEON Home Care appliances"
                value={`${userAppliancesCount} registered`}
                onClick={onOpenHomeCare}
              />
            )}
            <MenuRow
              icon={CheckCircle2}
              label="Completed services"
              value={`${completedBookings.length}`}
              onClick={onOpenBookings}
            />
            <MenuRow
              icon={XCircle}
              label="Cancelled bookings"
              value={`${cancelledBookings.length}`}
              onClick={onOpenBookings}
            />
            <MenuRow
              icon={Heart}
              label="Favourite services"
              value={`${favouriteServices.length}`}
              onClick={() => setModal('favourites')}
            />
            <MenuRow
              icon={CreditCard}
              label="Payment history & receipts"
              value={`${paymentTransactions.length} verified`}
              onClick={() => setModal('payments')}
            />
          </div>
        </section>

        {/* Support */}
        <section className="liquid-glass rounded-3xl p-4 sm:p-5 space-y-2">
          <h2 className="font-display font-bold text-base px-2 pt-1">Support</h2>
          <div className="divide-y divide-black/5 dark:divide-white/10">
            <MenuRow
              icon={LifeBuoy}
              label="Contact support"
              value={supportTickets.length ? `${supportTickets.length} tickets` : undefined}
              onClick={() => {
                setSupportMode('support');
                setModal('support');
              }}
            />
            <MenuRow
              icon={BookOpen}
              label="Help centre"
              onClick={() => setModal('help')}
            />
            <MenuRow
              icon={HelpCircle}
              label="Frequently asked questions"
              onClick={() => setModal('faq')}
            />
            <MenuRow
              icon={MessageSquareWarning}
              label="Report a problem"
              onClick={() => {
                setSupportMode('problem');
                setModal('support');
              }}
            />
          </div>
        </section>

        {/* Account */}
        <section className="liquid-glass rounded-3xl p-4 sm:p-5 space-y-2">
          <h2 className="font-display font-bold text-base px-2 pt-1">Account</h2>
          <div className="divide-y divide-black/5 dark:divide-white/10">
            <MenuRow
              icon={Shield}
              label="Privacy policy"
              onClick={() => setModal('privacyPolicy')}
            />
            <MenuRow
              icon={FileText}
              label="Terms and conditions"
              onClick={() => setModal('terms')}
            />
            {user ? (
              <MenuRow
                icon={LogOut}
                label="Log out"
                danger
                onClick={() => void signOutUser()}
              />
            ) : (
              <MenuRow
                icon={LogIn}
                label="Sign in with Google"
                value="Sync account"
                onClick={() => void signInWithGoogle()}
              />
            )}
          </div>
        </section>
      </div>

      {/* Dedicated My Addresses Liquid Glass Section */}
      <section className="liquid-glass rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg sm:text-xl flex items-center gap-2">
              <MapPin className="w-5 h-5 text-sky-600 dark:text-sky-400" />
              My Addresses
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              All 36 Indian States &amp; Union Territories supported with district-level precision
            </p>
          </div>
          <button
            type="button"
            onClick={openAddAddressModal}
            className="min-h-[44px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 shadow-md shadow-sky-600/20 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add New Address
          </button>
        </div>

        {profile.savedAddresses.length === 0 ? (
          <div className="rounded-2xl bg-white/45 dark:bg-white/5 border border-black/5 dark:border-white/10 p-6 text-center space-y-3">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              No saved addresses yet. Add your Home, Work, or Other address for faster doorstep bookings.
            </p>
            <button
              type="button"
              onClick={openAddAddressModal}
              className="min-h-[44px] px-4 rounded-2xl bg-sky-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Add First Address
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {profile.savedAddresses.map((addr) => {
              const TypeIcon =
                addr.addressType === 'Work'
                  ? Briefcase
                  : addr.addressType === 'Other'
                  ? MapPin
                  : Home;
              return (
                <div
                  key={addr.id}
                  className={`liquid-glass-strong rounded-3xl p-4 sm:p-5 flex flex-col justify-between gap-4 border transition-all ${
                    addr.isDefault
                      ? 'border-sky-500/45 ring-1 ring-sky-500/30'
                      : 'border-black/5 dark:border-white/15'
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                          <TypeIcon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-display font-semibold text-sm sm:text-base truncate">
                            {addr.fullName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {addr.addressType || addr.label}
                            </span>
                            {addr.isDefault && (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                                <Star className="w-3 h-3 fill-current" />
                                Default Address
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {formatCompleteAddress(addr)}
                    </p>

                    <div className="grid grid-cols-2 gap-2 pt-1 text-xs text-slate-600 dark:text-slate-300">
                      <div className="rounded-xl bg-white/50 dark:bg-white/5 px-3 py-2 border border-black/5 dark:border-white/10">
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                          District &amp; State
                        </span>
                        <span className="font-medium truncate block">
                          {addr.district}, {addr.state}
                        </span>
                      </div>
                      <div className="rounded-xl bg-white/50 dark:bg-white/5 px-3 py-2 border border-black/5 dark:border-white/10">
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                          Mobile &amp; PIN
                        </span>
                        <span className="font-mono-num font-medium truncate block">
                          {addr.mobileNumber} · {addr.pincode}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-black/5 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => openEditAddressModal(addr)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white/70 dark:bg-white/10 border border-black/5 dark:border-white/15 text-xs font-semibold flex items-center gap-1.5 hover:bg-white dark:hover:bg-white/15 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => void handleSetDefaultAddress(addr.id)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-500/20 text-xs font-semibold hover:bg-sky-500/20 transition-colors"
                      >
                        Set as Default
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDeleteAddress(addr.id)}
                      className="min-h-[40px] px-3 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold flex items-center gap-1 ml-auto transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Account Modals */}
      <AnimatePresence>
        {modal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => {
              setModal(null);
              setEditingAddress(null);
            }}
          >
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className={`liquid-glass-strong rounded-t-3xl sm:rounded-3xl w-full p-5 sm:p-6 space-y-4 max-h-[88vh] overflow-y-auto ${
                modal === 'addresses' || modal === 'payments' ? 'max-w-2xl' : 'max-w-lg'
              }`}
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg">
                  {modal === 'editProfile' && 'Edit Profile'}
                  {modal === 'addresses' &&
                    (editingAddress ? 'Edit Service Address' : 'Add New Service Address')}
                  {modal === 'favourites' && 'Favourite Services'}
                  {modal === 'payments' && 'Payment History & Receipts'}
                  {modal === 'support' &&
                    (supportMode === 'problem' ? 'Report a Problem' : 'Contact Support')}
                  {modal === 'faq' && 'Frequently Asked Questions'}
                  {modal === 'help' && 'SERVEON Help Centre'}
                  {modal === 'privacyPolicy' && 'Privacy Policy'}
                  {modal === 'terms' && 'Terms and Conditions'}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setModal(null);
                    setEditingAddress(null);
                  }}
                  className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {modal === 'editProfile' && (
                <form onSubmit={handleSaveProfile} className="space-y-3.5">
                  <div>
                    <label className="text-xs font-medium block mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium block mb-1">Phone Number</label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none font-mono-num"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium block mb-1">
                      Avatar Photo URL (optional)
                    </label>
                    <input
                      type="url"
                      value={editPhoto}
                      onChange={(e) => setEditPhoto(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[48px] rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm"
                  >
                    Save Profile Changes
                  </button>
                </form>
              )}

              {modal === 'addresses' && (
                <AddressForm
                  key={editingAddress?.id || 'new-address'}
                  initialAddress={editingAddress}
                  defaultFullName={profile.fullName}
                  defaultPhone={profile.phone}
                  submitLabel={editingAddress ? 'Update Address' : 'Save Address'}
                  onSubmit={handleAddressFormSubmit}
                  onCancel={() => {
                    setModal(null);
                    setEditingAddress(null);
                  }}
                />
              )}

              {modal === 'favourites' && (
                <div className="space-y-2.5">
                  {favouriteServices.length > 0 ? (
                    favouriteServices.map((srv) => (
                      <div
                        key={srv.id}
                        className="rounded-2xl p-3 bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setModal(null);
                            onSelectService(srv);
                          }}
                          className="text-left min-w-0 flex-1"
                        >
                          <p className="text-sm font-semibold truncate">{srv.name}</p>
                          <p className="text-xs text-slate-500 font-mono-num">
                            Starting from {formatINR(srv.startingPrice)}
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleFavouriteService(srv.id)}
                          className="min-h-[40px] px-3 rounded-xl text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">No favourite services saved yet.</p>
                  )}
                </div>
              )}

              {modal === 'payments' && (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { id: 'all', label: `All (${paymentTransactions.length})` },
                        { id: 'successful', label: 'Successful' },
                        { id: 'failed', label: 'Failed' },
                        { id: 'pending', label: 'Pending' },
                        { id: 'refunded', label: 'Refunded' },
                      ] as { id: PaymentHistoryFilter; label: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          playTap();
                          setPaymentFilter(f.id);
                        }}
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                          paymentFilter === f.id
                            ? 'bg-sky-600 text-white border-sky-500'
                            : 'bg-white/60 dark:bg-white/5 border-black/10 dark:border-white/15'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredTransactions.length > 0 ? (
                    filteredTransactions.map((tx) => {
                      const isDemoTx = tx.id.startsWith('TXN-DEMO-');
                      const matchedBooking =
                        tx.purpose === 'booking'
                          ? bookings.find((b) => b.id === tx.bookingId)
                          : undefined;
                      const matchedApt =
                        tx.purpose === 'doctor_appointment'
                          ? doctorAppointments.find((a) => a.id === tx.bookingId)
                          : undefined;
                      const matchedPlan =
                        tx.purpose === 'membership'
                          ? appConfig.membershipPlans.find((p) => p.id === tx.membershipPlanId)
                          : undefined;
                      const canRetry =
                        tx.status === 'failed' &&
                        Boolean(matchedBooking || matchedApt || matchedPlan);
                      const purposeLabel =
                        tx.purpose === 'membership'
                          ? `SERVEON PLUS (${tx.membershipPlanId || 'plan'})`
                          : tx.purpose === 'doctor_appointment'
                            ? `Doctor Consultation (${tx.bookingId})`
                            : `Home Service Booking (${tx.bookingId})`;

                      return (
                        <div
                          key={tx.id}
                          className="rounded-2xl p-3.5 bg-white/60 dark:bg-white/5 border border-black/5 dark:border-white/10 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="text-sm font-semibold">{purposeLabel}</p>
                                {isDemoTx && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
                                    <FlaskConical className="w-3 h-3" />
                                    Digi Fest Demo
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 font-mono-num">
                                {tx.receiptNumber} · {tx.method.replace(/_/g, ' ').toUpperCase()}
                              </p>
                              {tx.failureReason && (
                                <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                                  Failure note: {tx.failureReason}
                                </p>
                              )}
                              {tx.refundAmount > 0 && (
                                <p className="text-[11px] text-indigo-600 dark:text-indigo-400 mt-0.5">
                                  Refunded {formatINR(tx.refundAmount)} ({tx.refundReason})
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-2.5">
                              <div className="text-right">
                                <p className="font-mono-num font-bold text-sm">
                                  {formatINR(tx.finalAmount)}
                                </p>
                                <p
                                  className={`text-[11px] capitalize font-semibold ${
                                    tx.status === 'successful'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : tx.status === 'failed'
                                        ? 'text-rose-600 dark:text-rose-400'
                                        : tx.status === 'refunded'
                                          ? 'text-indigo-600 dark:text-indigo-400'
                                          : 'text-amber-600 dark:text-amber-400'
                                  }`}
                                >
                                  {tx.status}
                                </p>
                              </div>
                              {canRetry && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    playTap();
                                    setRetryCheckoutTarget({
                                      booking: matchedBooking,
                                      doctorAppointment: matchedApt,
                                      membershipPlan: matchedPlan,
                                    });
                                  }}
                                  className="min-h-[36px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  Retry
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => downloadPaymentReceipt(tx, purposeLabel)}
                                className="min-h-[36px] px-3 rounded-xl bg-white/80 dark:bg-white/10 border border-black/10 dark:border-white/15 text-xs font-semibold flex items-center gap-1"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Receipt
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : paymentFilter === 'all' && bookings.length > 0 ? (
                    bookings.map((b) => (
                      <div
                        key={b.id}
                        className="rounded-2xl p-3.5 bg-white/55 dark:bg-white/5 border border-black/5 dark:border-white/10 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-semibold">{b.subServiceName}</p>
                          <p className="text-xs text-slate-500 font-mono-num">
                            {b.id} · {b.preferredDate}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono-num font-bold text-sm">
                            {formatINR(b.estimatedTotal)}
                          </p>
                          <p className="text-[11px] capitalize text-slate-500">
                            {b.paymentStatus}
                          </p>
                        </div>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-slate-500">
                      No {paymentFilter === 'all' ? '' : `${paymentFilter} `}payment records found.
                    </p>
                  )}
                </div>
              )}

              {modal === 'support' && (
                <form onSubmit={handleTicketSubmit} className="space-y-3.5">
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Submit a direct request to SERVEON Care. Our team responds within 30 minutes.
                  </p>
                  <input
                    type="text"
                    required
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="Subject (e.g., Reschedule booking or billing query)"
                    className="w-full min-h-[44px] px-3.5 rounded-2xl text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                  />
                  <textarea
                    rows={4}
                    required
                    value={ticketBody}
                    onChange={(e) => setTicketBody(e.target.value)}
                    placeholder="Describe your issue or booking ID..."
                    className="w-full rounded-2xl p-3.5 text-sm bg-white/60 dark:bg-white/5 border border-black/10 dark:border-white/15 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingTicket}
                    className="w-full min-h-[48px] rounded-2xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm"
                  >
                    {sendingTicket ? 'Sending...' : 'Send to SERVEON Support'}
                  </button>
                </form>
              )}

              {modal === 'faq' && (
                <div className="space-y-2.5">
                  {FAQ_ITEMS.map((item, idx) => {
                    const isOpen = openFaq === idx;
                    return (
                      <div
                        key={idx}
                        className="rounded-2xl bg-white/50 dark:bg-white/5 border border-black/5 dark:border-white/10 overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaq(isOpen ? null : idx)}
                          className="w-full p-3.5 text-left flex items-center justify-between gap-3 text-sm font-semibold"
                        >
                          <span>{item.q}</span>
                          <ChevronDown
                            className={`w-4 h-4 shrink-0 transition-transform ${
                              isOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>
                        {isOpen && (
                          <p className="px-3.5 pb-3.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                            {item.a}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {modal === 'help' && (
                <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <p>
                    <strong>24/7 Emergency Home Support:</strong> Call our care desk or submit a ticket directly from Contact Support.
                  </p>
                  <p>
                    <strong>30-Day Workmanship Warranty:</strong> Every appliance repair and installation includes a 30-day service warranty on labor.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSupportMode('support');
                      setModal('support');
                    }}
                    className="w-full min-h-[44px] rounded-2xl bg-sky-600 text-white font-semibold text-sm"
                  >
                    Message Support Team
                  </button>
                </div>
              )}

              {modal === 'privacyPolicy' && (
                <div className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <p>
                    SERVEON collects only the contact details, addresses, and service notes needed to dispatch certified technicians to your doorstep.
                  </p>
                  <p>
                    Live GPS tracking is strictly opt-in, active only during assigned live bookings, and stops automatically upon service completion. Interactive maps and routing are powered by Google Maps Platform and are subject to Google Maps End User Additional Terms of Service.
                  </p>
                </div>
              )}

              {modal === 'terms' && (
                <div className="space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  <p>
                    Displayed prices (&ldquo;Starting from ₹&rdquo;) cover baseline inspection or standard service labor. Any required spare parts or additional scope are quoted transparently and require your confirmation prior to execution.
                  </p>
                  <p>
                    Paid SERVEON PLUS plans activate only after confirmed gateway payment verification. Bookings may be cancelled free of charge before technician work begins.
                  </p>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {retryCheckoutTarget && (
          <PaymentCheckoutModal
            booking={retryCheckoutTarget.booking}
            doctorAppointment={retryCheckoutTarget.doctorAppointment}
            membershipPlan={retryCheckoutTarget.membershipPlan}
            onClose={() => setRetryCheckoutTarget(null)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
};
