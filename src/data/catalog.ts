import type {
  AppConfigData,
  AppNotification,
  HealthCheckupPackageConfig,
  MembershipPlanConfig,
  PaymentMethodId,
  PromoOffer,
} from '../types';

export const CITIES = [
  'Kochi (Ernakulam)',
  'Thiruvananthapuram',
  'Kozhikode',
  'Thrissur',
  'Kottayam',
  'Kannur',
];

export const DEFAULT_OFFERS: PromoOffer[] = [
  {
    id: 'offer-health50',
    code: 'HEALTH50',
    title: 'Flat ₹50 Off',
    description: 'Save ₹50 on genuine medicine orders of ₹399 or above.',
    discountType: 'flat',
    discountValue: 50,
    minOrderAmount: 399,
    isActive: true,
  },
  {
    id: 'offer-pharma10',
    code: 'PHARMA10',
    title: '10% Off Wellness & OTC',
    description: 'Additional 10% savings on orders ₹249+ (capped at genuine partner margins).',
    discountType: 'percent',
    discountValue: 10,
    minOrderAmount: 249,
    isActive: true,
  },
  {
    id: 'offer-care25',
    code: 'CARE25',
    title: '₹25 First-Aid Credit',
    description: 'Instant ₹25 off on any medicine or emergency kit order ₹199+.',
    discountType: 'flat',
    discountValue: 25,
    minOrderAmount: 199,
    isActive: true,
  },
];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-mrp',
    title: '100% Genuine & Legal MRP Promise',
    body: 'Every medicine on MEDICARE PLUS is dispensed solely by verified, licensed pharmacies and never billed above printed MRP.',
    timeLabel: 'Just now',
    unread: true,
    type: 'pharmacy',
  },
  {
    id: 'notif-rx',
    title: 'Licensed Pharmacist Verification',
    body: 'Uploaded prescriptions are checked and signed off by registered pharmacists before packing or dispatch.',
    timeLabel: '2h ago',
    unread: true,
    type: 'order',
  },
  {
    id: 'notif-health50',
    title: 'Save ₹50 with HEALTH50',
    body: 'Apply HEALTH50 at checkout on pharmacy orders ₹399 and above.',
    timeLabel: 'Today',
    unread: false,
    type: 'offer',
  },
];

export const FAQ_ITEMS = [
  {
    q: 'Are all medicines sourced from verified pharmacies?',
    a: 'Yes. MEDICARE PLUS partners exclusively with state-licensed community, hospital, and chain pharmacies carrying valid Drug License (20B/21B) numbers and authentic batch tracking.',
  },
  {
    q: 'How are prescription medicines checked before delivery?',
    a: 'If your cart includes any Schedule H or H1 prescription medicine, you must upload a clear doctor prescription. A registered pharmacist reviews and approves the prescription before the order moves to packing and dispatch.',
  },
  {
    q: 'Can MEDICARE PLUS charge more than the printed MRP?',
    a: 'Never. MEDICARE PLUS enforces strict MRP compliance — selling prices can never exceed legal MRP, and delivery charges are always listed separately upfront before payment.',
  },
  {
    q: 'Does Emergency Help replace calling 112 or 108?',
    a: 'No. For any immediate medical emergency, always dial 112 (National Emergency) or 108 (Ambulance) directly. MEDICARE PLUS helps you locate nearby hospital casualty departments and call verified emergency helplines quickly.',
  },
];

export const DEFAULT_MEMBERSHIP_PLANS: MembershipPlanConfig[] = [
  {
    id: 'free',
    name: 'MEDICARE PLUS Free',
    priceINR: 0,
    durationDays: 3650,
    discountPercent: 0,
    priorityBooking: false,
    freeMedicineDelivery: false,
    pharmacyDiscountPercent: 0,
    doctorDiscountPercent: 0,
    includedDoctorConsultations: 0,
    priorityDoctorAccess: false,
    providerCoveredFreeConsultation: false,
    renewalTerms: 'Free standard account with transparent MRP pharmacy pricing. Upgrade anytime.',
    benefits: [
      'Order genuine medicines at transparent MRP or discounted partner prices',
      'Instant access to 112 / 108 Emergency Help & Casualty Hospital Finder',
      'Verified 14-District Kerala Hospital Directory & Doctor Finder',
      'Digital prescriptions & verified GST/pharmacy receipts',
    ],
    isActive: true,
  },
  {
    id: 'monthly',
    name: 'MEDICARE PLUS Monthly',
    priceINR: 199,
    durationDays: 30,
    discountPercent: 10,
    priorityBooking: true,
    freeMedicineDelivery: true,
    pharmacyDiscountPercent: 8,
    doctorDiscountPercent: 20,
    includedDoctorConsultations: 3,
    priorityDoctorAccess: true,
    providerCoveredFreeConsultation: false,
    renewalTerms: '₹199 for 30 days. Manual renewal on expiry — zero surprise auto-debits.',
    benefits: [
      '₹0 Standard Delivery fee on all medicine orders (Save ₹25 per order)',
      '20% OFF on up to 3 consultations/month with participating doctors',
      'Priority doctor consultation slots & online video consultation access',
      'Family member profile management & appointment reminders',
      'Exclusive health check-up packages at participating Kerala hospitals',
    ],
    isActive: true,
  },
  {
    id: 'yearly',
    name: 'MEDICARE PLUS Yearly',
    priceINR: 1499,
    durationDays: 365,
    discountPercent: 15,
    priorityBooking: true,
    freeMedicineDelivery: true,
    pharmacyDiscountPercent: 12,
    doctorDiscountPercent: 30,
    includedDoctorConsultations: 12,
    priorityDoctorAccess: true,
    providerCoveredFreeConsultation: false,
    renewalTerms: '₹1,499 for 365 days. Full-year family doctor & medicine delivery savings.',
    benefits: [
      '₹0 Standard & Economy medicine delivery year-round + discounted Express',
      '30% OFF on up to 12 consultations/year with participating doctors',
      'Priority doctor queues, family appointment hub & smart reminders',
      'Exclusive hospital health check-up packages across Kerala',
      'Priority pharmacist prescription review queue',
    ],
    isActive: true,
  },
];

export const DEFAULT_HEALTH_CHECKUP_PACKAGES: HealthCheckupPackageConfig[] = [
  {
    id: 'pkg-aster-heart',
    hospitalId: 'hosp-aster-medcity-kochi',
    hospitalName: 'Aster Medcity, Kochi',
    district: 'Ernakulam',
    title: 'Preventive Cardiac & Diabetes Wellness Panel',
    description:
      'Complete fasting lipid profile, HbA1c, resting ECG, kidney panel & physician review.',
    regularPriceINR: 3400,
    memberPriceINR: 2380,
    discountPercent: 30,
    testsIncluded: ['Fasting Blood Sugar & HbA1c', 'Lipid Profile', 'Resting ECG', 'Serum Creatinine', 'Physician Consultation'],
    isActive: true,
  },
  {
    id: 'pkg-kims-tvm-exec',
    hospitalId: 'hosp-kimshealth-tvm',
    hospitalName: 'KIMSHealth Hospital, Thiruvananthapuram',
    district: 'Thiruvananthapuram',
    title: 'Comprehensive Executive Health Checkup',
    description:
      'Full blood count, liver & thyroid profile, chest X-ray, ultrasound abdomen & doctor review.',
    regularPriceINR: 4200,
    memberPriceINR: 3150,
    discountPercent: 25,
    testsIncluded: ['CBC & ESR', 'LFT & Thyroid TSH', 'Urine Routine', 'Chest X-Ray & USG Abdomen', 'Internal Medicine Review'],
    isActive: true,
  },
  {
    id: 'pkg-baby-kozhikode-women',
    hospitalId: 'hosp-baby-memorial-kozhikode',
    hospitalName: 'Baby Memorial Hospital, Kozhikode',
    district: 'Kozhikode',
    title: 'Women Wellness & Thyroid Screening',
    description:
      'Hemoglobin, Vitamin D/B12, TSH, calcium, pelvic check & gynecology review.',
    regularPriceINR: 2800,
    memberPriceINR: 2100,
    discountPercent: 25,
    testsIncluded: ['CBC & Iron Profile', 'Thyroid Panel', 'Vitamin D & Calcium', 'Gynecologist Consultation'],
    isActive: true,
  },
  {
    id: 'pkg-jubilee-thrissur-senior',
    hospitalId: 'hosp-jubilee-mission-thrissur',
    hospitalName: 'Jubilee Mission Medical College & Research Institute, Thrissur',
    district: 'Thrissur',
    title: 'Senior Citizen Mobility & Bone Health Package',
    description:
      'Bone density check, uric acid, blood sugar, renal function & orthopedic review.',
    regularPriceINR: 2600,
    memberPriceINR: 1950,
    discountPercent: 25,
    testsIncluded: ['Calcium & Vitamin D3', 'Uric Acid & RFT', 'Fasting Glucose', 'Orthopedic Consultation'],
    isActive: true,
  },
];

export const DEFAULT_PAYMENT_METHODS: PaymentMethodId[] = [
  'gpay',
  'phonepe',
  'paytm',
  'upi',
  'upi_qr',
  'debit_card',
  'credit_card',
  'net_banking',
  'wallet',
  'cash',
  'pay_at_hospital',
];

export const PAYMENT_METHOD_META: {
  id: PaymentMethodId;
  label: string;
  subtitle: string;
  badge: string;
  isOnline: boolean;
  supportedContexts: Array<'medicine_order' | 'membership' | 'doctor_appointment'>;
}[] = [
  {
    id: 'gpay',
    label: 'Google Pay',
    subtitle: 'Fast UPI checkout with Google Pay',
    badge: 'UPI',
    isOnline: true,
    supportedContexts: ['medicine_order', 'membership', 'doctor_appointment'],
  },
  {
    id: 'phonepe',
    label: 'PhonePe',
    subtitle: 'One-tap PhonePe UPI payment',
    badge: 'UPI',
    isOnline: true,
    supportedContexts: ['medicine_order', 'membership', 'doctor_appointment'],
  },
  {
    id: 'paytm',
    label: 'Paytm',
    subtitle: 'Paytm UPI & wallet fast checkout',
    badge: 'UPI',
    isOnline: true,
    supportedContexts: ['medicine_order', 'membership', 'doctor_appointment'],
  },
  {
    id: 'upi',
    label: 'UPI ID',
    subtitle: 'Pay via your VPA / UPI ID (e.g. name@okaxis)',
    badge: 'VPA',
    isOnline: true,
    supportedContexts: ['medicine_order', 'membership', 'doctor_appointment'],
  },
  {
    id: 'upi_qr',
    label: 'UPI QR Code',
    subtitle: 'Scan live QR with GPay, PhonePe, Paytm, or BHIM',
    badge: 'Scan QR',
    isOnline: true,
    supportedContexts: ['medicine_order', 'membership', 'doctor_appointment'],
  },
  {
    id: 'debit_card',
    label: 'Debit Card',
    subtitle: 'Visa, Mastercard, RuPay card checkout',
    badge: 'Secure 3DS',
    isOnline: true,
    supportedContexts: ['medicine_order', 'membership', 'doctor_appointment'],
  },
  {
    id: 'credit_card',
    label: 'Credit Card',
    subtitle: 'Visa, Mastercard, RuPay, Amex card checkout',
    badge: 'Secure 3DS',
    isOnline: true,
    supportedContexts: ['medicine_order', 'membership', 'doctor_appointment'],
  },
  {
    id: 'net_banking',
    label: 'Net Banking',
    subtitle: 'All major Indian banks (SBI, HDFC, ICICI, Federal, Axis)',
    badge: 'Bank',
    isOnline: true,
    supportedContexts: ['medicine_order', 'membership', 'doctor_appointment'],
  },
  {
    id: 'wallet',
    label: 'Digital Wallets',
    subtitle: 'Amazon Pay, PhonePe Wallet, Mobikwik & verified wallets',
    badge: 'Wallet',
    isOnline: true,
    supportedContexts: ['medicine_order', 'membership', 'doctor_appointment'],
  },
  {
    id: 'cash',
    label: 'Cash on Delivery (COD)',
    subtitle: 'Pay cash at your doorstep when your medicines arrive',
    badge: 'COD',
    isOnline: false,
    supportedContexts: ['medicine_order'],
  },
  {
    id: 'pay_at_hospital',
    label: 'Pay at Hospital',
    subtitle: 'Pay consultation fee at the hospital counter before visit',
    badge: 'Hospital Desk',
    isOnline: false,
    supportedContexts: ['doctor_appointment'],
  },
];

export const DEFAULT_APP_CONFIG: AppConfigData = {
  id: 'global',
  membershipPlans: DEFAULT_MEMBERSHIP_PLANS,
  enabledPaymentMethods: DEFAULT_PAYMENT_METHODS,
  cashOnDeliveryEnabled: true,
  freeDeliveryThresholdINR: 499,
  deliveryFees: {
    economy: 15,
    standard: 25,
    express: 39,
  },
  healthCheckupPackages: DEFAULT_HEALTH_CHECKUP_PACKAGES,
};
