import type {
  ApplianceRecord,
  BookingRecord,
  LanguageCode,
  PaymentTransaction,
  WarrantyCertificate,
} from '../types';

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  const parsed = baseIso ? new Date(baseIso) : new Date();
  const base = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const next = new Date(base);
  next.setDate(next.getDate() + days);
  return next.toISOString().slice(0, 10);
}

export function daysUntilIso(targetIso: string): number {
  if (!targetIso) return 9999;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const target = new Date(`${targetIso.slice(0, 10)}T00:00:00`).getTime();
  if (Number.isNaN(target)) return 9999;
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export function triggerHaptic(pattern: number | number[] = 12): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported environments
    }
  }
}

let audioCtx: AudioContext | null = null;

export function playGlassSound(enabled: boolean, kind: 'tap' | 'success' = 'tap'): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';

    if (kind === 'success') {
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } else {
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
      gain.gain.setValueAtTime(0.025, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export function compressImageFile(file: File, maxDim = 900, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format.'));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function triggerHtmlDownload(filename: string, title: string, bodyHtml: string): void {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 32px; }
    .card { max-width: 720px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 32px; box-shadow: 0 12px 32px rgba(15, 23, 42, 0.06); }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 1px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 20px; }
    .brand { font-size: 22px; font-weight: 800; letter-spacing: -0.02em; color: #0284c7; }
    .meta { text-align: right; font-size: 13px; color: #475569; }
    .section { margin-bottom: 20px; }
    .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { padding: 10px 8px; border-bottom: 1px solid #f1f5f9; font-size: 14px; text-align: left; }
    th:last-child, td:last-child { text-align: right; }
    .total-row td { font-weight: 800; font-size: 16px; border-top: 2px solid #0f172a; border-bottom: none; padding-top: 14px; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: #e0f2fe; color: #0369a1; }
    .footer { margin-top: 28px; font-size: 12px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="card">${bodyHtml}</div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadBookingInvoice(booking: BookingRecord): void {
  const invoiceNo = booking.invoiceNumber || `INV-${booking.id}`;
  const memberDisc = booking.memberDiscountAmount || 0;
  const netPayable = Math.max(
    0,
    booking.minimumPrice + booking.additionalCharges - booking.discountAmount - memberDisc
  );
  const body = `
    <div class="header">
      <div>
        <div class="brand">SERVEON</div>
        <div style="font-size:13px;color:#475569;margin-top:4px;">Home Services &amp; Cleaning Invoice</div>
      </div>
      <div class="meta">
        <div><strong>Invoice #:</strong> ${escapeHtml(invoiceNo)}</div>
        <div><strong>Booking ID:</strong> ${escapeHtml(booking.id)}</div>
        <div><strong>Date:</strong> ${escapeHtml(booking.preferredDate)} (${escapeHtml(booking.timeSlot)})</div>
      </div>
    </div>
    <div class="section">
      <div class="label">Billed To</div>
      <div><strong>${escapeHtml(booking.customerName)}</strong> (${escapeHtml(booking.customerPhone)})</div>
      <div style="font-size:13px;color:#475569;">${escapeHtml(booking.addressLine)}, ${escapeHtml(booking.city)}, ${escapeHtml(booking.district)}, ${escapeHtml(booking.state)} — ${escapeHtml(booking.pincode)}</div>
    </div>
    <div class="section">
      <div class="label">Service &amp; Technician Details</div>
      <div><strong>Service:</strong> ${escapeHtml(booking.serviceName)} — ${escapeHtml(booking.subServiceName)} (${escapeHtml(booking.applianceOrCleaningType)})</div>
      <div><strong>Technician:</strong> ${escapeHtml(booking.technicianName || 'Assigned upon dispatch')} ${booking.technicianPhone ? `(${escapeHtml(booking.technicianPhone)})` : ''}</div>
      <div><strong>Status:</strong> ${escapeHtml(booking.status.replace(/_/g, ' '))} · <strong>Payment:</strong> ${escapeHtml(booking.paymentStatus)}</div>
      ${booking.partsReplaced ? `<div><strong>Parts Replaced:</strong> ${escapeHtml(booking.partsReplaced)}</div>` : ''}
      ${booking.warrantyInfo ? `<div><strong>Service Warranty:</strong> ${escapeHtml(booking.warrantyInfo)}</div>` : ''}
    </div>
    <table>
      <thead><tr><th>Description</th><th>Amount</th></tr></thead>
      <tbody>
        <tr><td>${escapeHtml(booking.subServiceName)} (Base Service Charge)</td><td>${escapeHtml(formatINR(booking.minimumPrice))}</td></tr>
        <tr><td>Approved Additional Parts / Labor</td><td>${escapeHtml(formatINR(booking.additionalCharges))}</td></tr>
        ${booking.discountAmount > 0 ? `<tr><td>Promo Discount (${escapeHtml(booking.promoCode || 'OFFER')})</td><td>-${escapeHtml(formatINR(booking.discountAmount))}</td></tr>` : ''}
        ${memberDisc > 0 ? `<tr><td>SERVEON PLUS Member Savings</td><td>-${escapeHtml(formatINR(memberDisc))}</td></tr>` : ''}
        <tr class="total-row"><td>Total Payable / Paid</td><td>${escapeHtml(formatINR(booking.estimatedTotal || netPayable))}</td></tr>
      </tbody>
    </table>
    ${booking.receiptNumber ? `<p style="font-size:13px;margin-top:16px;"><strong>Receipt #:</strong> ${escapeHtml(booking.receiptNumber)}</p>` : ''}
    <div class="footer">SERVEON Verified Doorstep Care · Computer-generated service invoice</div>
  `;
  triggerHtmlDownload(`${invoiceNo}.html`, `SERVEON Invoice ${invoiceNo}`, body);
}

export function downloadPaymentReceipt(tx: PaymentTransaction, descriptionLabel?: string): void {
  const title = `SERVEON Receipt ${tx.receiptNumber || tx.id}`;
  const isDemoReceipt =
    tx.gatewayOrderId?.startsWith('order_DIGIFEST_') ||
    tx.gatewayPaymentId?.startsWith('pay_DIGIFEST_') ||
    tx.id.startsWith('TXN-DEMO-');
  const defaultPurposeLabel =
    tx.purpose === 'membership'
      ? `SERVEON PLUS Membership (${tx.membershipPlanId || 'Plan'})`
      : tx.purpose === 'doctor_appointment'
        ? `Doctor Consultation (${tx.bookingId})`
        : `Home Service Booking (${tx.bookingId})`;
  const body = `
    <div class="header">
      <div>
        <div class="brand">SERVEON</div>
        <div style="font-size:13px;color:#475569;margin-top:4px;">${
          isDemoReceipt
            ? 'Digi Fest Demo Payment Receipt (No Real Charge)'
            : 'Official Payment Receipt'
        }</div>
      </div>
      <div class="meta">
        <div><strong>Receipt #:</strong> ${escapeHtml(tx.receiptNumber || tx.id)}</div>
        <div><strong>Transaction ID:</strong> ${escapeHtml(tx.id)}</div>
        <div><strong>Status:</strong> ${escapeHtml(tx.status.toUpperCase())}</div>
      </div>
    </div>
    ${
      isDemoReceipt
        ? `<div style="margin-bottom:16px;padding:10px 14px;border-radius:12px;background:#fef3c7;border:1px solid #f59e0b;color:#92400e;font-size:12px;font-weight:700;">
            DIGI FEST PRESENTATION DEMO RECEIPT — Simulated flow without processing real money.
          </div>`
        : ''
    }
    <div class="section">
      <div class="label">Customer</div>
      <div><strong>${escapeHtml(tx.customerName)}</strong> · ${escapeHtml(tx.customerEmail)}</div>
      <div style="font-size:13px;color:#475569;margin-top:4px;">Purpose: ${escapeHtml(descriptionLabel || defaultPurposeLabel)}</div>
      <div style="font-size:13px;color:#475569;">Method: ${escapeHtml(tx.method.replace(/_/g, ' ').toUpperCase())} (${escapeHtml(tx.gateway.replace(/_/g, ' '))})</div>
      ${tx.gatewayOrderId ? `<div style="font-size:13px;color:#475569;">Order Reference: ${escapeHtml(tx.gatewayOrderId)}</div>` : ''}
      ${tx.gatewayPaymentId ? `<div style="font-size:13px;color:#475569;">Gateway Reference: ${escapeHtml(tx.gatewayPaymentId)}</div>` : ''}
      ${tx.failureReason ? `<div style="font-size:13px;color:#b91c1c;margin-top:4px;"><strong>Failure Note:</strong> ${escapeHtml(tx.failureReason)}</div>` : ''}
    </div>
    <table>
      <thead><tr><th>Charge Component</th><th>Amount (INR)</th></tr></thead>
      <tbody>
        <tr><td>${tx.purpose === 'doctor_appointment' ? 'Consultation Fee' : 'Service / Plan Charge'}</td><td>${escapeHtml(formatINR(tx.serviceCharge))}</td></tr>
        ${tx.additionalCharges > 0 ? `<tr><td>Additional Parts / Labor</td><td>${escapeHtml(formatINR(tx.additionalCharges))}</td></tr>` : ''}
        ${tx.discountAmount > 0 ? `<tr><td>Discounts / PLUS Savings Applied</td><td>-${escapeHtml(formatINR(tx.discountAmount))}</td></tr>` : ''}
        <tr class="total-row"><td>${tx.status === 'failed' ? 'Attempted Amount (Not Paid)' : 'Total Amount'}</td><td>${escapeHtml(formatINR(tx.finalAmount))}</td></tr>
        ${tx.refundAmount > 0 ? `<tr><td>Refunded Amount (${escapeHtml(tx.refundReason || 'Processed')})</td><td>${escapeHtml(formatINR(tx.refundAmount))}</td></tr>` : ''}
      </tbody>
    </table>
    <div class="footer">SERVEON Payments · Card numbers, CVV, and UPI PINs are never stored by SERVEON.</div>
  `;
  triggerHtmlDownload(`${tx.receiptNumber || tx.id}.html`, title, body);
}

export function downloadWarrantyCertificate(cert: WarrantyCertificate): void {
  const body = `
    <div class="header">
      <div>
        <div class="brand">SERVEON DIGITAL WARRANTY</div>
        <div style="font-size:13px;color:#475569;margin-top:4px;">Verified Service &amp; Spare Parts Guarantee</div>
      </div>
      <div class="meta">
        <div class="badge">${escapeHtml(cert.certificateNumber)}</div>
        <div style="margin-top:6px;"><strong>Booking ID:</strong> ${escapeHtml(cert.bookingId)}</div>
      </div>
    </div>
    <div class="section">
      <div class="label">Protected Customer &amp; Appliance</div>
      <div><strong>${escapeHtml(cert.customerName)}</strong></div>
      <div style="font-size:14px;color:#334155;margin-top:4px;">${escapeHtml(cert.applianceDetails)}</div>
    </div>
    <table>
      <tbody>
        <tr><td><strong>Service Performed</strong></td><td>${escapeHtml(cert.servicePerformed)}</td></tr>
        <tr><td><strong>Parts Replaced</strong></td><td>${escapeHtml(cert.partsReplaced || 'Workmanship &amp; inspection only')}</td></tr>
        <tr><td><strong>Assigned Technician</strong></td><td>${escapeHtml(cert.technicianName || 'SERVEON Certified Specialist')}</td></tr>
        <tr><td><strong>Coverage Start Date</strong></td><td>${escapeHtml(cert.startDate)}</td></tr>
        <tr><td><strong>Warranty Expiry Date</strong></td><td><strong>${escapeHtml(cert.expiryDate)}</strong></td></tr>
      </tbody>
    </table>
    <div class="section" style="margin-top:18px;padding:14px;background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0;">
      <div class="label">Coverage Terms &amp; Conditions</div>
      <div style="font-size:13px;color:#334155;line-height:1.5;">${escapeHtml(cert.terms)}</div>
    </div>
    <div class="footer">Issued by SERVEON Admin (${escapeHtml(cert.issuedByEmail)}) · Present Certificate # ${escapeHtml(cert.certificateNumber)} when requesting warranty support.</div>
  `;
  triggerHtmlDownload(`${cert.certificateNumber}.html`, `SERVEON Warranty ${cert.certificateNumber}`, body);
}

export function downloadAppliancePassport(
  appliance: ApplianceRecord,
  linkedBookings: BookingRecord[],
  linkedCerts: WarrantyCertificate[]
): void {
  const rows = linkedBookings
    .map(
      (b) =>
        `<tr><td>${escapeHtml(b.preferredDate)}</td><td>${escapeHtml(b.subServiceName)}</td><td>${escapeHtml(b.partsReplaced || 'Standard servicing')}</td><td>${escapeHtml(b.technicianName || 'Assigned')}</td></tr>`
    )
    .join('');

  const certRows = linkedCerts
    .map(
      (c) =>
        `<li><strong>${escapeHtml(c.certificateNumber)}</strong> — valid until ${escapeHtml(c.expiryDate)} (${escapeHtml(c.servicePerformed)})</li>`
    )
    .join('');

  const body = `
    <div class="header">
      <div>
        <div class="brand">SERVEON APPLIANCE PASSPORT</div>
        <div style="font-size:13px;color:#475569;margin-top:4px;">Digital Lifecycle &amp; Maintenance Log</div>
      </div>
      <div class="meta">
        <div class="badge">${escapeHtml(appliance.id)}</div>
        <div style="margin-top:6px;">Next Service: <strong>${escapeHtml(appliance.nextServiceDate || 'Not set')}</strong></div>
      </div>
    </div>
    <div class="section">
      <div class="label">Registered Unit</div>
      <div><strong>${escapeHtml(appliance.name)}</strong> (${escapeHtml(appliance.brand)} ${escapeHtml(appliance.modelNumber)})</div>
      ${appliance.serialNumber ? `<div style="font-size:13px;color:#475569;">Serial Number: ${escapeHtml(appliance.serialNumber)}</div>` : ''}
      <div style="font-size:13px;color:#475569;">Purchased: ${escapeHtml(appliance.purchaseDate || 'N/A')} · Installed: ${escapeHtml(appliance.installationDate || 'N/A')} · Manufacturer Warranty Until: ${escapeHtml(appliance.warrantyExpiryDate || 'N/A')}</div>
    </div>
    <div class="section">
      <div class="label">Linked SERVEON Service History (${linkedBookings.length})</div>
      ${
        linkedBookings.length > 0
          ? `<table><thead><tr><th>Date</th><th>Service</th><th>Parts / Work</th><th>Technician</th></tr></thead><tbody>${rows}</tbody></table>`
          : `<div style="font-size:13px;color:#64748b;">No SERVEON service bookings linked to this appliance yet.</div>`
      }
    </div>
    <div class="section">
      <div class="label">Issued Digital Warranty Certificates (${linkedCerts.length})</div>
      ${
        linkedCerts.length > 0
          ? `<ul style="font-size:13px;color:#334155;padding-left:18px;">${certRows}</ul>`
          : `<div style="font-size:13px;color:#64748b;">No issued SERVEON warranty certificates linked yet.</div>`
      }
    </div>
    <div class="footer">SERVEON Home Care Digital Passport · Generated on ${new Date().toISOString().slice(0, 10)}</div>
  `;
  triggerHtmlDownload(`PASSPORT-${appliance.id}.html`, `SERVEON Passport - ${appliance.name}`, body);
}

export function exportServeonBackup(filename: string, payload: unknown): void {
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface HomeHealthResult {
  score: number;
  status: 'Excellent' | 'Good' | 'Needs Attention' | 'Maintenance Overdue';
  onScheduleCount: number;
  dueSoonCount: number;
  overdueCount: number;
  activeWarrantyCount: number;
  completedServicesCount: number;
  breakdownSummary: string;
}

export function computeHomeHealthScore(
  appliances: ApplianceRecord[],
  bookings: BookingRecord[],
  warranties: WarrantyCertificate[]
): HomeHealthResult {
  const completedBookings = bookings.filter((b) => b.status === 'completed');
  const activeCerts = warranties.filter((w) => daysUntilIso(w.expiryDate) >= 0);

  if (appliances.length === 0) {
    return {
      score: completedBookings.length > 0 ? 78 : 70,
      status: 'Good',
      onScheduleCount: 0,
      dueSoonCount: 0,
      overdueCount: 0,
      activeWarrantyCount: activeCerts.length,
      completedServicesCount: completedBookings.length,
      breakdownSummary: 'Register your home appliances to calculate unit-by-unit maintenance readiness.',
    };
  }

  let totalUnitPoints = 0;
  let onScheduleCount = 0;
  let dueSoonCount = 0;
  let overdueCount = 0;
  let validMfgWarranties = 0;

  appliances.forEach((app) => {
    const dueDays = daysUntilIso(app.customReminderDate || app.nextServiceDate);
    if (dueDays < 0) {
      overdueCount += 1;
      totalUnitPoints += 35;
    } else if (dueDays <= 14) {
      dueSoonCount += 1;
      totalUnitPoints += 74;
    } else {
      onScheduleCount += 1;
      totalUnitPoints += 94;
    }
    if (app.warrantyExpiryDate && daysUntilIso(app.warrantyExpiryDate) >= 0) {
      validMfgWarranties += 1;
    }
  });

  const baseAvg = totalUnitPoints / appliances.length;
  const warrantyBonus = Math.min(6, (activeCerts.length + validMfgWarranties) * 2);
  const historyBonus = Math.min(4, completedBookings.length * 1.5);
  const score = Math.max(15, Math.min(100, Math.round(baseAvg + warrantyBonus + historyBonus)));

  let status: HomeHealthResult['status'] = 'Excellent';
  if (overdueCount > 0 && score < 60) {
    status = 'Maintenance Overdue';
  } else if (score < 74 || overdueCount > 0) {
    status = 'Needs Attention';
  } else if (score < 88) {
    status = 'Good';
  }

  return {
    score,
    status,
    onScheduleCount,
    dueSoonCount,
    overdueCount,
    activeWarrantyCount: activeCerts.length + validMfgWarranties,
    completedServicesCount: completedBookings.length,
    breakdownSummary: `${onScheduleCount} on schedule, ${dueSoonCount} due soon, ${overdueCount} overdue across ${appliances.length} registered units.`,
  };
}

export function getGreetingCopy(lang: LanguageCode): {
  greeting: string;
  searchPlaceholder: string;
  navHome: string;
  navServices: string;
  navBookings: string;
  navHomeCare: string;
  navAccount: string;
} {
  switch (lang) {
    case 'हिन्दी':
      return {
        greeting: 'आज आपको किस सेवा की आवश्यकता है?',
        searchPlaceholder: 'AC सर्विस, सोफा क्लीनिंग, फ्रिज खोजें...',
        navHome: 'होम',
        navServices: 'सेवाएँ',
        navBookings: 'बुकिंग',
        navHomeCare: 'होम केयर',
        navAccount: 'खाता',
      };
    case 'ಕನ್ನಡ':
      return {
        greeting: 'ಇಂದು ನಿಮಗೆ ಯಾವ ಸೇವೆ ಬೇಕಾಗಿದೆ?',
        searchPlaceholder: 'AC ಸರ್ವಿಸ್, ಸೋಫಾ ಕ್ಲೀನಿಂಗ್ ಹುಡುಕಿ...',
        navHome: 'ಹೋಮ್',
        navServices: 'ಸೇವೆಗಳು',
        navBookings: 'ಬುಕಿಂಗ್',
        navHomeCare: 'ಹೋಮ್ ಕೇರ್',
        navAccount: 'ಖಾತೆ',
      };
    case 'தமிழ்':
      return {
        greeting: 'இன்று உங்களுக்கு என்ன சேவை தேவை?',
        searchPlaceholder: 'AC சர்வீஸ், சோபா கிளீனிங் தேடுங்கள்...',
        navHome: 'முகப்பு',
        navServices: 'சேவைகள்',
        navBookings: 'முன்பதிவு',
        navHomeCare: 'ஹோம் கேர்',
        navAccount: 'கணக்கு',
      };
    case 'മലയാളം':
      return {
        greeting: 'ഇന്ന് നിങ്ങൾക്ക് ഏത് സേവനമാണ് വേണ്ടത്?',
        searchPlaceholder: 'AC സർവീസ്, സോഫാ ക്ലീനിംഗ് തിരയുക...',
        navHome: 'ഹോം',
        navServices: 'സേവനങ്ങൾ',
        navBookings: 'ബുക്കിംഗ്',
        navHomeCare: 'ഹോം കെയർ',
        navAccount: 'അക്കൗണ്ട്',
      };
    default:
      return {
        greeting: 'What do you need help with today?',
        searchPlaceholder: 'Search AC repair, sofa cleaning, CCTV...',
        navHome: 'Home',
        navServices: 'Services',
        navBookings: 'Bookings',
        navHomeCare: 'Home Care',
        navAccount: 'Account',
      };
  }
}
