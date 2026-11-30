export type ThemeMode = 'light' | 'dark' | 'aurora';
export type TabId = 'home' | 'services' | 'bookings' | 'homecare' | 'account';
export type CategoryGroup = 'appliance' | 'cleaning';
export type LanguageCode = 'English' | 'हिन्दी' | 'ಕನ್ನಡ' | 'தமிழ்' | 'മലയാളം';
export type AddressType = 'Home' | 'Work' | 'Other';

export type BookingStatus =
  | 'received'
  | 'assigned'
  | 'on_the_way'
  | 'arrived'
  | 'started'
  | 'completed'
  | 'cancelled';

export type BookingPaymentStatus = 'pending' | 'paid' | 'successful' | 'failed' | 'refunded';

export type PaymentMethodId =
  | 'upi'
  | 'gpay'
  | 'phonepe'
  | 'paytm'
  | 'debit_card'
  | 'credit_card'
  | 'net_banking'
  | 'wallet'
  | 'cash'
  | 'pay_at_hospital';

export type PaymentTxStatus = 'pending' | 'successful' | 'failed' | 'refunded';

export type MembershipTier = 'free' | 'monthly' | 'yearly';

export type ApplianceCategory =
  | 'washing-machine'
  | 'air-conditioner'
  | 'refrigerator'
  | 'cctv'
  | 'fan'
  | 'air-cooler'
  | 'tv'
  | 'microwave'
  | 'dishwasher'
  | 'water-purifier';

export interface SubServiceItem {
  id: string;
  name: string;
  startingPrice: number;
  duration: string;
  description: string;
}

export interface ServiceItem {
  id: string;
  name: string;
  categoryGroup: CategoryGroup;
  tagline: string;
  description: string;
  imageUrl: string;
  startingPrice: number;
  rating: number;
  reviewCount: number;
  durationEstimate: string;
  isActive: boolean;
  subServices: SubServiceItem[];
  applianceTypes?: string[];
  updatedAt?: unknown;
}

export interface SavedAddress {
  id: string;
  label: AddressType | string;
  addressType: AddressType;
  fullName: string;
  mobileNumber: string;
  houseFlatNo: string;
  buildingName: string;
  streetRoad: string;
  locality: string;
  state: string;
  stateCode: string;
  district: string;
  city: string;
  pincode: string;
  landmark?: string;
  addressLine: string;
  isDefault: boolean;
}

export interface FamilyMember {
  id: string;
  fullName: string;
  name?: string;
  relation: string;
  age: number;
  phone: string;
  bloodGroup?: string;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  photoUrl?: string;
  savedAddresses: SavedAddress[];
  familyMembers?: FamilyMember[];
  favouriteServiceIds: string[];
  theme: ThemeMode;
  language: LanguageCode;
  notificationsEnabled: boolean;
  bookingUpdatesEnabled: boolean;
  promoNotificationsEnabled: boolean;
  soundEffectsEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EstimatorBreakdown {
  serviceId: string;
  serviceName: string;
  workType: 'repair' | 'installation' | 'servicing' | 'cleaning';
  brand: string;
  problemLabel: string;
  inspectionFee: number;
  labourCharge: number;
  estimatedPartsMin: number;
  estimatedPartsMax: number;
  urgencySurcharge: number;
  memberDiscount: number;
  totalEstimateMin: number;
  totalEstimateMax: number;
}

export interface ExtraWorkQuote {
  amount: number;
  description: string;
  status: 'none' | 'pending' | 'approved' | 'rejected';
  updatedAt: string;
}

export interface BookingRecord {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  serviceId: string;
  serviceName: string;
  subServiceName: string;
  applianceOrCleaningType: string;
  applianceBrand?: string;
  problemDescription: string;
  photoUrls: string[];
  addressLabel: string;
  addressLine: string;
  city: string;
  district: string;
  state: string;
  landmark: string;
  pincode: string;
  preferredDate: string;
  timeSlot: string;
  minimumPrice: number;
  additionalCharges: number;
  discountAmount: number;
  promoCode: string;
  estimatedTotal: number;
  estimateApproved?: boolean;
  estimatorBreakdown?: EstimatorBreakdown;
  extraWorkQuote?: ExtraWorkQuote;
  status: BookingStatus;
  assignedTechnicianId?: string;
  assignedTechnicianEmail?: string;
  technicianName: string;
  technicianPhone: string;
  technicianPhotoUrl?: string;
  technicianLat?: number | null;
  technicianLng?: number | null;
  locationSharingActive?: boolean;
  locationUpdatedAt?: string;
  customerLat?: number | null;
  customerLng?: number | null;
  paymentStatus: BookingPaymentStatus;
  paymentMethod?: PaymentMethodId | '';
  transactionId?: string;
  receiptNumber?: string;
  invoiceNumber?: string;
  partsReplaced?: string;
  warrantyInfo?: string;
  warrantyCertificateId?: string;
  applianceId?: string;
  memberDiscountAmount?: number;
  rating: number;
  reviewText: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isDemoPreview?: boolean;
}

export interface ApplianceRecord {
  id: string;
  userId: string;
  name: string;
  category: ApplianceCategory;
  brand: string;
  modelNumber: string;
  serialNumber?: string;
  photoUrl?: string;
  purchaseDate: string;
  installationDate: string;
  lastServiceDate: string;
  nextServiceDate: string;
  customReminderDate: string;
  warrantyExpiryDate: string;
  warrantyDocUrl: string;
  imageUrl: string;
  notes: string;
  remindersEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  isDemoSample?: boolean;
}

export interface TechnicianProfile {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  photoUrl: string;
  specialisation: string;
  serviceIds: string[];
  yearsExperience: number;
  verifiedByAdmin: boolean;
  qualifications: string;
  rating: number;
  completedCount: number;
  serviceAreaPincodes: string[];
  state?: string;
  district?: string;
  city?: string;
  pincode?: string;
  address?: string;
  lat?: number | null;
  lng?: number | null;
  baseChargeINR?: number;
  workingHours?: string;
  availableSlots?: string[];
  allowsMemberDiscount?: boolean;
  addedByUid?: string;
  availabilityStatus: 'available' | 'on_job' | 'offline';
  updatedAt?: unknown;
  isDemoSample?: boolean;
}

export interface WarrantyCertificate {
  id: string;
  certificateNumber: string;
  bookingId: string;
  userId: string;
  customerName: string;
  applianceDetails: string;
  servicePerformed: string;
  partsReplaced: string;
  technicianName: string;
  startDate: string;
  expiryDate: string;
  terms: string;
  issuedByEmail: string;
  createdAt?: unknown;
  isDemoSample?: boolean;
}

export interface PricingRuleItem {
  serviceId: string;
  serviceName: string;
  inspectionFeeINR: number;
  installationBaseINR: number;
  servicingBaseINR: number;
  repairLabourINR: number;
  partsEstimateMinINR: number;
  partsEstimateMaxINR: number;
  urgentSurchargeINR: number;
  defaultWarrantyDays: number;
}

export interface DiagnosisCause {
  title: string;
  likelihood: 'High' | 'Medium' | 'Low';
  explanation: string;
}

export interface DiagnosisResult {
  summary: string;
  severity: 'low' | 'moderate' | 'urgent';
  likelyCauses: DiagnosisCause[];
  safetyAdvice: string[];
  quickChecks: string[];
  recommendedServiceId: string;
  recommendedSubService: string;
  estimatedCostRangeINR: string;
  shouldAvoidOperating: boolean;
}

export interface PaymentTransaction {
  id: string;
  userId: string;
  bookingId: string;
  purpose: 'booking' | 'membership' | 'doctor_appointment';
  membershipPlanId: string;
  method: PaymentMethodId;
  serviceCharge: number;
  additionalCharges: number;
  discountAmount: number;
  finalAmount: number;
  currency: 'INR';
  status: PaymentTxStatus;
  gateway: 'razorpay' | 'cash_after_service' | 'pay_at_hospital';
  gatewayOrderId: string;
  gatewayPaymentId: string;
  receiptNumber: string;
  customerName: string;
  customerEmail: string;
  refundAmount: number;
  refundReason: string;
  failureReason?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MembershipPlanConfig {
  id: MembershipTier;
  name: string;
  priceINR: number;
  durationDays: number;
  discountPercent: number;
  priorityBooking: boolean;
  reducedInspectionFeeINR: number;
  doctorDiscountPercent: number;
  includedDoctorConsultations: number;
  priorityDoctorAccess: boolean;
  providerCoveredFreeConsultation: boolean;
  acDiscountPercent: number;
  fridgeWasherDiscountPercent: number;
  installationDiscountPercent: number;
  renewalTerms: string;
  benefits: string[];
  isActive: boolean;
}

export interface HealthCheckupPackageConfig {
  id: string;
  hospitalId: string;
  hospitalName: string;
  district: string;
  title: string;
  description: string;
  regularPriceINR: number;
  memberPriceINR: number;
  discountPercent: number;
  testsIncluded: string[];
  isActive: boolean;
}

export interface CustomerMembership {
  userId: string;
  customerName: string;
  customerEmail: string;
  tier: MembershipTier;
  status: 'active' | 'expired' | 'cancelled';
  validFrom: string;
  validUntil: string;
  renewalDate: string;
  discountPercent: number;
  priorityBooking: boolean;
  lastTransactionId: string;
  updatedAt?: unknown;
}

export interface AppConfigData {
  id: string;
  membershipPlans: MembershipPlanConfig[];
  enabledPaymentMethods: PaymentMethodId[];
  cashAfterServiceEnabled: boolean;
  reminderIntervalsDays: Record<string, number>;
  pricingRules?: PricingRuleItem[];
  healthCheckupPackages?: HealthCheckupPackageConfig[];
  updatedAt?: unknown;
}

export interface ServiceReview {
  id: string;
  bookingId: string;
  userId: string;
  customerName: string;
  serviceId: string;
  serviceName: string;
  rating: number;
  comment: string;
  createdAt?: unknown;
}

export interface PromoOffer {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: 'flat' | 'percent';
  discountValue: number;
  minOrderAmount: number;
  isActive: boolean;
}

export interface SupportTicket {
  id: string;
  userId: string;
  customerName: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt?: unknown;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  timeLabel: string;
  unread: boolean;
  type: 'booking' | 'offer' | 'reminder';
}

export interface MinimumPriceEntry {
  serviceLabel: string;
  startingPrice: number;
  serviceId: string;
  subServiceId: string;
}

export type TechnicianAvailabilityStatus = 'available' | 'limited' | 'unavailable';
export type AreaRequestStatus = 'waiting' | 'notified' | 'launched';

export interface ServiceArea {
  pincode: string;
  state: string;
  stateCode: string;
  district: string;
  city: string;
  locality: string;
  supportedServiceIds: string[];
  isActive: boolean;
  technicianStatus: TechnicianAvailabilityStatus;
  technicianCount: number;
  updatedAt?: unknown;
}

export interface AreaRequest {
  id: string;
  userId: string;
  pincode: string;
  state: string;
  district: string;
  city: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  requestedServiceId: string;
  requestedServiceName: string;
  notes: string;
  status: AreaRequestStatus;
  createdAt?: unknown;
}

export type MedicalSpeciality =
  | 'General Medicine'
  | 'Cardiology'
  | 'Dermatology'
  | 'Dentistry'
  | 'Ophthalmology'
  | 'Gastroenterology'
  | 'Orthopedics'
  | 'Pediatrics'
  | 'ENT'
  | 'Neurology'
  | 'Nephrology'
  | 'Urology'
  | 'Gynecology'
  | 'Endocrinology'
  | 'Pulmonology'
  | 'Psychiatry'
  | 'Oncology'
  | 'Rheumatology'
  | 'Hematology'
  | 'Infectious Disease';

export type ConsultationMode =
  | 'In-Person Hospital Visit'
  | 'Online Video Consultation';

export type HospitalOwnershipType = 'Public / Government' | 'Private' | 'Not Verified';

export interface KeralaHospital {
  id: string;
  name: string;
  district: string;
  city: string;
  address: string;
  pincode: string;
  phone: string;
  emergencyPhone: string;
  websiteUrl?: string;
  email?: string;
  googleMapsUrl: string;
  coordinates?: string;
  departments: MedicalSpeciality[];
  rawSpecialties?: string;
  facilities?: string;
  systemOfMedicine?: string;
  careType?: string;
  ownershipType: HospitalOwnershipType;
  imageUrl?: string;
  photoVerified: boolean;
  photoSource?: string;
  accreditation: string;
  visitingHours: string;
  bedsCount?: number | null;
  detailsVerified?: boolean;
  sourceDataset?: string;
  isDatasetRecord?: boolean;
  addedByUid?: string;
  addedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DoctorAppointmentSlot {
  id: string;
  dayLabel: string;
  dateIso: string;
  time: string;
  consultationMode: ConsultationMode;
  isPrioritySlot?: boolean;
}

export interface VerifiedDoctor {
  id: string;
  fullName: string;
  speciality: MedicalSpeciality;
  subSpeciality: string;
  qualifications: string;
  registrationNumber: string;
  credentialsVerified: true;
  experienceYears: number;
  languages: string[];
  hospitalId: string;
  district: string;
  location: string;
  consultationFeeINR: number;
  consultationModes: ConsultationMode[];
  participatesInPlus?: boolean;
  prioritySlotsAvailable?: boolean;
  prioritySlotEligible?: boolean;
  providerCoveredFreeConsultation?: boolean;
  memberDiscountPercent?: number;
  about: string;
  slotSchedule: Array<{
    offsetDays: number;
    time: string;
    mode?: ConsultationMode;
    isPrioritySlot?: boolean;
  }>;
}

export type KeralaDoctor = VerifiedDoctor;

export type DoctorFinderIntentMode =
  | 'recommend'
  | 'clarify'
  | 'emergency'
  | 'out_of_scope';

export interface DoctorFinderRecommendation {
  doctor: VerifiedDoctor;
  hospital: KeralaHospital;
  availableSlots: DoctorAppointmentSlot[];
  matchReason: string;
}

export interface DoctorFinderResponse {
  configured: boolean;
  intentMode: DoctorFinderIntentMode;
  detectedSpeciality: MedicalSpeciality | null;
  assistantMessage: string;
  clarificationQuestion?: string;
  clarificationOptions?: string[];
  emergencyAdvice?: string;
  safetyNotice: string;
  noLocalMatch?: boolean;
  recommendations: DoctorFinderRecommendation[];
}

export type DoctorAppointmentStatus = 'confirmed' | 'completed' | 'cancelled';

export interface DoctorAppointment {
  id: string;
  userId: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;
  patientRelation?: string;
  familyMemberId?: string;
  familyMemberRelation?: string;
  patientConcernNote: string;
  doctorId: string;
  doctorName: string;
  doctorQualifications: string;
  doctorRegistrationNo: string;
  credentialsVerified: boolean;
  speciality: MedicalSpeciality;
  consultationMode: ConsultationMode;
  hospitalId: string;
  hospitalName: string;
  hospitalPhone: string;
  hospitalAddress: string;
  district: string;
  location: string;
  appointmentDate: string;
  appointmentTime: string;
  consultationFeeINR: number;
  originalFeeINR?: number;
  memberDiscountAmount?: number;
  memberDiscountINR?: number;
  plusDiscountApplied?: boolean;
  priorityApplied?: boolean;
  paymentStatus?: BookingPaymentStatus;
  paymentMethod?: PaymentMethodId | '';
  transactionId?: string;
  receiptNumber?: string;
  refundStatus?: 'none' | 'refunded';
  status: DoctorAppointmentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}
