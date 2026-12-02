export type ThemeMode = 'light' | 'dark' | 'aurora';
export type TabId = 'home' | 'pharmacy' | 'emergency' | 'orders' | 'account';
export type LanguageCode = 'English' | 'हिन्दी' | 'ಕನ್ನಡ' | 'தமிழ்' | 'മലയാളം';
export type AddressType = 'Home' | 'Work' | 'Other';

export type PaymentStatus = 'pending' | 'paid' | 'successful' | 'failed' | 'refunded';

export type PaymentMethodId =
  | 'upi'
  | 'upi_qr'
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

export type MedicineCategory =
  | 'Fever & Pain Relief'
  | 'Cold & Cough'
  | 'Allergy Care'
  | 'Digestive Health'
  | 'Acidity & Stomach Care'
  | 'Diabetes & Cardiac Care'
  | 'Antibiotics & Infection'
  | 'Skin Care'
  | 'Eye & Ear Care'
  | 'Vitamins & Supplements'
  | 'First-Aid Products'
  | 'Personal Care'
  | 'Medical Devices & Health Monitoring';

export type MedicineOrderStage =
  | 'order_received'
  | 'pharmacy_reviewing'
  | 'approved_and_packed'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'rejected';

export type PharmacistReviewStatus =
  | 'not_required'
  | 'pending_review'
  | 'approved'
  | 'rejected';

export type DeliveryTierId = 'economy' | 'standard' | 'express';

export interface VerifiedPharmacy {
  id: string;
  name: string;
  drugLicenseNo: string;
  district: string;
  city: string;
  address: string;
  pincode: string;
  phone: string;
  operatingHours: string;
  isVerified: boolean;
  verifiedBySource: string;
  supportsCod: boolean;
  supportsExpressDelivery: boolean;
  updatedAt?: unknown;
}

export interface MedicineItem {
  id: string;
  pharmacyId: string;
  pharmacyName: string;
  pharmacyLicenseNo: string;
  name: string;
  genericComposition: string;
  manufacturer: string;
  packSize: string;
  category: MedicineCategory;
  productType?: string;
  strength?: string;
  usedFor?: string;
  description: string;
  usageNote: string;
  warnings?: string;
  imageUrl: string;
  imageSource?: string;
  mrp: number;
  sellingPrice: number;
  stockQty: number;
  inStock: boolean;
  prescriptionRequired: boolean;
  isActive: boolean;
  updatedAt?: unknown;
}

export interface CartItem {
  medicineId: string;
  quantity: number;
}

export interface MedicineOrderItem {
  medicineId: string;
  name: string;
  genericComposition: string;
  manufacturer: string;
  packSize: string;
  pharmacyId: string;
  pharmacyName: string;
  quantity: number;
  mrp: number;
  unitPrice: number;
  lineTotal: number;
  prescriptionRequired: boolean;
}

export interface RxVerificationRecord {
  medicineName: string;
  strength: string;
  dosage: string;
  frequency: string;
  duration: string;
  checkedMedicineName: boolean;
  checkedStrength: boolean;
  checkedDosage: boolean;
  checkedFrequency: boolean;
  checkedDuration: boolean;
  ocrDraftText: string;
  ocrFlaggedWordsCount: number;
  reviewedAgainstOriginal: boolean;
  pharmacistOrPrescriberCheckStatus: PharmacistReviewStatus;
  verifiedAtIso: string;
}

export interface MedicineOrder {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLabel: string;
  addressLine: string;
  city: string;
  district: string;
  state: string;
  pincode: string;
  landmark: string;
  items: MedicineOrderItem[];
  pharmacyId: string;
  pharmacyName: string;
  pharmacyLicenseNo: string;
  prescriptionRequired: boolean;
  prescriptionImageUrl: string;
  prescriptionDoctorNote: string;
  rxVerification?: RxVerificationRecord;
  pharmacistReviewStatus: PharmacistReviewStatus;
  pharmacistName: string;
  pharmacistLicenseNo: string;
  pharmacistReviewNote: string;
  deliveryTier: DeliveryTierId;
  deliveryChargeINR: number;
  mrpTotalINR: number;
  subtotalINR: number;
  discountAmount: number;
  promoCode: string;
  plusDeliveryWaived: boolean;
  finalAmountINR: number;
  estimatedDeliveryLabel: string;
  status: MedicineOrderStage;
  paymentStatus: PaymentStatus;
  paymentMethod?: PaymentMethodId | '';
  transactionId?: string;
  receiptNumber?: string;
  refundStatus?: 'none' | 'refunded';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AmbulanceServiceType =
  | '108 Emergency'
  | 'Hospital Casualty'
  | 'ALS Cardiac Ambulance'
  | 'BLS Ambulance'
  | 'Private ICU Ambulance';

export interface AmbulanceService {
  id: string;
  name: string;
  district: string;
  city: string;
  address: string;
  phone: string;
  alternatePhone?: string;
  serviceType: AmbulanceServiceType;
  is24x7: boolean;
  verified: boolean;
  verificationSource: string;
  notes?: string;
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
  favouriteMedicineIds: string[];
  theme: ThemeMode;
  language: LanguageCode;
  notificationsEnabled: boolean;
  bookingUpdatesEnabled: boolean;
  promoNotificationsEnabled: boolean;
  soundEffectsEnabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PaymentTransaction {
  id: string;
  userId: string;
  bookingId: string;
  purpose: 'medicine_order' | 'membership' | 'doctor_appointment' | 'booking';
  membershipPlanId: string;
  method: PaymentMethodId;
  serviceCharge: number;
  additionalCharges: number;
  discountAmount: number;
  finalAmount: number;
  currency: 'INR';
  status: PaymentTxStatus;
  gateway: 'razorpay' | 'cash_on_delivery' | 'cash_after_service' | 'pay_at_hospital';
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
  freeMedicineDelivery: boolean;
  pharmacyDiscountPercent: number;
  doctorDiscountPercent: number;
  includedDoctorConsultations: number;
  priorityDoctorAccess: boolean;
  providerCoveredFreeConsultation: boolean;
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

export interface DeliveryFeeConfig {
  economy: number;
  standard: number;
  express: number;
}

export interface AppConfigData {
  id: string;
  membershipPlans: MembershipPlanConfig[];
  enabledPaymentMethods: PaymentMethodId[];
  cashOnDeliveryEnabled: boolean;
  freeDeliveryThresholdINR: number;
  deliveryFees: DeliveryFeeConfig;
  healthCheckupPackages?: HealthCheckupPackageConfig[];
  updatedAt?: unknown;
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
  type: 'order' | 'offer' | 'pharmacy' | 'booking';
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

export type HospitalCategory =
  | 'Government Hospital'
  | 'Private Hospital'
  | 'Multispeciality Hospital'
  | 'Super Speciality Hospital'
  | 'General Hospital'
  | 'District Hospital'
  | 'Taluk Hospital'
  | 'Community Health Centre'
  | 'Primary Health Centre'
  | 'Family Health Centre'
  | 'Medical College Hospital'
  | 'Dental Hospital'
  | "Children's Hospital"
  | 'Maternity Hospital'
  | 'Specialty Hospital'
  | 'Charitable & Trust Hospital'
  | 'Cooperative Hospital';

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
  primaryCategory?: HospitalCategory;
  categories?: HospitalCategory[];
  imageUrl?: string;
  photoVerified: boolean;
  photoSource?: string;
  accreditation: string;
  visitingHours: string;
  bedsCount?: number | null;
  detailsVerified?: boolean;
  verificationSource?: string;
  verificationDate?: string;
  registrationNumber?: string;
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
  paymentStatus?: PaymentStatus;
  paymentMethod?: PaymentMethodId | '';
  transactionId?: string;
  receiptNumber?: string;
  refundStatus?: 'none' | 'refunded';
  status: DoctorAppointmentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}
