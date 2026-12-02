import type { LanguageCode, MedicineOrder, PaymentTransaction } from '../types';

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

export function downloadMedicineOrderInvoice(order: MedicineOrder): void {
  const invoiceNo = order.receiptNumber || `PHM-${order.id}`;
  const itemRows = order.items
    .map(
      (item) =>
        `<tr>
          <td>
            <strong>${escapeHtml(item.name)}</strong> (${escapeHtml(item.packSize)})<br/>
            <span style="font-size:12px;color:#64748b;">${escapeHtml(item.manufacturer)} · MRP ${escapeHtml(formatINR(item.mrp))} ${item.prescriptionRequired ? '· Rx Verified' : '· OTC'}</span>
          </td>
          <td>${item.quantity} × ${escapeHtml(formatINR(item.unitPrice))}</td>
          <td>${escapeHtml(formatINR(item.lineTotal))}</td>
        </tr>`
    )
    .join('');

  const mrpSavings = Math.max(0, order.mrpTotalINR - order.subtotalINR);

  const body = `
    <div class="header">
      <div>
        <div class="brand">MEDICARE PLUS PHARMACY</div>
        <div style="font-size:13px;color:#475569;margin-top:4px;">Licensed Pharmacy Medicine Dispense Invoice</div>
      </div>
      <div class="meta">
        <div><strong>Invoice #:</strong> ${escapeHtml(invoiceNo)}</div>
        <div><strong>Order ID:</strong> ${escapeHtml(order.id)}</div>
        <div><strong>Status:</strong> ${escapeHtml(order.status.replace(/_/g, ' '))}</div>
      </div>
    </div>
    <div class="section">
      <div class="label">Dispensing Licensed Pharmacy</div>
      <div><strong>${escapeHtml(order.pharmacyName)}</strong></div>
      <div style="font-size:13px;color:#475569;">Drug License #: ${escapeHtml(order.pharmacyLicenseNo)}</div>
      ${
        order.prescriptionRequired
          ? `<div style="font-size:13px;color:#0f766e;margin-top:4px;">
              <strong>Pharmacist Verification:</strong> ${escapeHtml(order.pharmacistReviewStatus.replace(/_/g, ' '))}
              ${order.pharmacistName ? ` · ${escapeHtml(order.pharmacistName)} (Reg: ${escapeHtml(order.pharmacistLicenseNo)})` : ''}
            </div>`
          : ''
      }
    </div>
    <div class="section">
      <div class="label">Delivered To</div>
      <div><strong>${escapeHtml(order.customerName)}</strong> (${escapeHtml(order.customerPhone)})</div>
      <div style="font-size:13px;color:#475569;">${escapeHtml(order.addressLine)}, ${escapeHtml(order.city)}, ${escapeHtml(order.district)}, ${escapeHtml(order.state)} — ${escapeHtml(order.pincode)}</div>
    </div>
    <table>
      <thead><tr><th>Medicine</th><th>Qty × Price</th><th>Amount</th></tr></thead>
      <tbody>
        ${itemRows}
        ${mrpSavings > 0 ? `<tr><td colspan="2">Pharmacy Discount vs Legal MRP (${escapeHtml(formatINR(order.mrpTotalINR))})</td><td>-${escapeHtml(formatINR(mrpSavings))}</td></tr>` : ''}
        <tr><td colspan="2">Delivery (${escapeHtml(order.deliveryTier)} · ${escapeHtml(order.estimatedDeliveryLabel)})</td><td>${order.plusDeliveryWaived ? 'FREE (PLUS)' : escapeHtml(formatINR(order.deliveryChargeINR))}</td></tr>
        ${order.discountAmount > 0 ? `<tr><td colspan="2">Promo / Member Savings (${escapeHtml(order.promoCode || 'HEALTH')})</td><td>-${escapeHtml(formatINR(order.discountAmount))}</td></tr>` : ''}
        <tr class="total-row"><td colspan="2">Total Payable / Paid (${escapeHtml(order.paymentStatus.toUpperCase())})</td><td>${escapeHtml(formatINR(order.finalAmountINR))}</td></tr>
      </tbody>
    </table>
    <div class="footer">MEDICARE PLUS Verified Pharmacy Network · Prices strictly at or below legal MRP · Computer-generated pharmacy bill</div>
  `;
  triggerHtmlDownload(`${invoiceNo}.html`, `MEDICARE PLUS Pharmacy Invoice ${invoiceNo}`, body);
}

export function downloadPaymentReceipt(tx: PaymentTransaction, descriptionLabel?: string): void {
  const title = `MEDICARE PLUS Receipt ${tx.receiptNumber || tx.id}`;
  const defaultPurposeLabel =
    tx.purpose === 'membership'
      ? `MEDICARE PLUS Healthcare Membership (${tx.membershipPlanId || 'Plan'})`
      : tx.purpose === 'doctor_appointment'
        ? `Doctor Consultation (${tx.bookingId})`
        : `Pharmacy Medicine Order (${tx.bookingId})`;
  const body = `
    <div class="header">
      <div>
        <div class="brand">MEDICARE PLUS</div>
        <div style="font-size:13px;color:#475569;margin-top:4px;">Official Healthcare &amp; Pharmacy Payment Receipt</div>
      </div>
      <div class="meta">
        <div><strong>Receipt #:</strong> ${escapeHtml(tx.receiptNumber || tx.id)}</div>
        <div><strong>Transaction ID:</strong> ${escapeHtml(tx.id)}</div>
        <div><strong>Status:</strong> ${escapeHtml(tx.status.toUpperCase())}</div>
      </div>
    </div>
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
        <tr><td>${
          tx.purpose === 'doctor_appointment'
            ? 'Consultation Fee'
            : tx.purpose === 'membership'
              ? 'MEDICARE PLUS Plan Charge'
              : 'Medicines Subtotal (MRP Verified)'
        }</td><td>${escapeHtml(formatINR(tx.serviceCharge))}</td></tr>
        ${tx.additionalCharges > 0 ? `<tr><td>Delivery Charge</td><td>${escapeHtml(formatINR(tx.additionalCharges))}</td></tr>` : ''}
        ${tx.discountAmount > 0 ? `<tr><td>Discounts / Care Plan Savings Applied</td><td>-${escapeHtml(formatINR(tx.discountAmount))}</td></tr>` : ''}
        <tr class="total-row"><td>${tx.status === 'failed' ? 'Attempted Amount (Not Paid)' : 'Total Amount'}</td><td>${escapeHtml(formatINR(tx.finalAmount))}</td></tr>
        ${tx.refundAmount > 0 ? `<tr><td>Refunded Amount (${escapeHtml(tx.refundReason || 'Processed')})</td><td>${escapeHtml(formatINR(tx.refundAmount))}</td></tr>` : ''}
      </tbody>
    </table>
    <div class="footer">MEDICARE PLUS Payments · Card numbers, CVV, and UPI PINs are never stored by MEDICARE PLUS.</div>
  `;
  triggerHtmlDownload(`${tx.receiptNumber || tx.id}.html`, title, body);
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

export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function formatStraightLineKm(km: number | null | undefined): string {
  if (typeof km !== 'number' || !Number.isFinite(km)) return '';
  if (km < 1) return `~${Math.max(100, Math.round(km * 1000))} m`;
  return `~${km.toFixed(1)} km`;
}

export function parseHospitalCoordinates(
  coords?: string
): { lat: number; lng: number } | null {
  if (!coords || typeof coords !== 'string') return null;
  const parts = coords.split(',').map((s) => Number(s.trim()));
  if (parts.length !== 2) return null;
  const [lat, lng] = parts;
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }
  return { lat, lng };
}

export function getHospitalOpenStatus(
  visitingHours?: string
): { label: string; isOpenNow: boolean | null } {
  const clean = (visitingHours || '').trim();
  if (!clean) {
    return { label: 'Check hospital hours', isOpenNow: null };
  }
  if (/24\s*[×x*]\s*7|24\s*hours/i.test(clean)) {
    return { label: '24×7 Open', isOpenNow: true };
  }

  const timeRangeMatch = clean.match(
    /(\d{1,2}):(\d{2})\s*(AM|PM)\s*[–\-to]+\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i
  );
  if (!timeRangeMatch) {
    return { label: 'Confirm OPD hours', isOpenNow: null };
  }

  const toMinutes = (hhStr: string, mmStr: string, mer: string): number => {
    let h = Number(hhStr) % 12;
    if (mer.toUpperCase() === 'PM') h += 12;
    return h * 60 + Number(mmStr);
  };

  const now = new Date();
  const isMonSat = /mon\s*[–\-]\s*sat/i.test(clean);
  if (isMonSat && now.getDay() === 0) {
    return { label: 'OPD closed today (Sun)', isOpenNow: false };
  }

  const startMins = toMinutes(timeRangeMatch[1], timeRangeMatch[2], timeRangeMatch[3]);
  const endMins = toMinutes(timeRangeMatch[4], timeRangeMatch[5], timeRangeMatch[6]);
  const currentMins = now.getHours() * 60 + now.getMinutes();

  if (currentMins >= startMins && currentMins <= endMins) {
    return { label: 'OPD Open Now', isOpenNow: true };
  }
  return { label: 'OPD Closed Now', isOpenNow: false };
}

export function triggerBrowserNotification(title: string, body: string, tag?: string): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    new Notification(title, {
      body,
      tag: tag || 'medicare-plus-appointment-reminder',
    });
    return true;
  } catch {
    return false;
  }
}

export interface ServeonUiCopy {
  greeting: string;
  homeSubtitle: string;
  searchPlaceholder: string;
  navHome: string;
  navPharmacy: string;
  navEmergency: string;
  navOrders: string;
  navAccount: string;
  upcomingAppointments: string;
  noUpcomingAppointments: string;
  bookAppointmentCta: string;
  nearbyHospitals: string;
  sortNearest: string;
  allHospitalsCta: string;
  viewDetails: string;
  getDirections: string;
  medicalSpecialities: string;
  savedAndRecentHospitals: string;
  pharmacyCardTitle: string;
  pharmacyCardSubtitle: string;
  openPharmacyCta: string;
  scanRxCta: string;
  emergencyAssistanceTitle: string;
  labsAndPackagesTitle: string;
  call112: string;
  reminderActiveLabel: string;
}

export function getGreetingCopy(lang: LanguageCode): ServeonUiCopy {
  switch (lang) {
    case 'हिन्दी':
      return {
        greeting: 'केरल क्लिनिकल स्वास्थ्य और फ़ार्मेसी',
        homeSubtitle: 'अस्पताल खोजें, अपॉइंटमेंट प्रबंधित करें, और सत्यापित दवाइयाँ मँगवाएँ',
        searchPlaceholder: 'अस्पताल, डॉक्टर, विशेषज्ञता या लैब खोजें...',
        navHome: 'होम',
        navPharmacy: 'फ़ार्मेसी',
        navEmergency: 'इमरजेंसी',
        navOrders: 'ऑर्डर',
        navAccount: 'खाता',
        upcomingAppointments: 'आगामी अपॉइंटमेंट',
        noUpcomingAppointments: 'अभी कोई आगामी अपॉइंटमेंट बुक नहीं है।',
        bookAppointmentCta: 'डॉक्टर अपॉइंटमेंट बुक करें',
        nearbyHospitals: 'नज़दीकी और सत्यापित अस्पताल',
        sortNearest: 'नज़दीकी क्रम',
        allHospitalsCta: 'सभी अस्पताल देखें',
        viewDetails: 'विवरण देखें',
        getDirections: 'दिशा-निर्देश',
        medicalSpecialities: 'चिकित्सा विशेषज्ञताएँ',
        savedAndRecentHospitals: 'सहेजे और हाल में देखे गए अस्पताल',
        pharmacyCardTitle: 'MEDICARE PLUS फ़ार्मेसी',
        pharmacyCardSubtitle: 'लाइसेंस प्राप्त फ़ार्मेसी से दवा होम डिलीवरी और प्रिस्क्रिप्शन जाँच',
        openPharmacyCta: 'फ़ार्मेसी खोलें',
        scanRxCta: 'प्रिस्क्रिप्शन जाँचें',
        emergencyAssistanceTitle: 'आपातकालीन और एम्बुलेंस सहायता',
        labsAndPackagesTitle: 'लैब, स्कैन और स्वास्थ्य पैकेज',
        call112: '112 कॉल करें',
        reminderActiveLabel: 'रिमाइंडर सक्रिय',
      };
    case 'ಕನ್ನಡ':
      return {
        greeting: 'ಔಷಧಿಗಳು ಮತ್ತು ತುರ್ತು ಆರೋಗ್ಯ ನೆರವು',
        homeSubtitle: 'ಆಸ್ಪತ್ರೆಗಳು, ವೈದ್ಯರ ಭೇಟಿ ಮತ್ತು ಪರಿಶೀಲಿಸಿದ ಫಾರ್ಮಸಿ ಸೇವೆಗಳು',
        searchPlaceholder: 'ಆಸ್ಪತ್ರೆ, ವೈದ್ಯರು, ವಿಭಾಗ ಅಥವಾ ಲ್ಯಾಬ್ ಹುಡುಕಿ...',
        navHome: 'ಹೋಮ್',
        navPharmacy: 'ಫಾರ್ಮಸಿ',
        navEmergency: 'ತುರ್ತು',
        navOrders: 'ಆರ್ಡರ್‌ಗಳು',
        navAccount: 'ಖಾತೆ',
        upcomingAppointments: 'ಮುಂಬರುವ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್‌ಗಳು',
        noUpcomingAppointments: 'ಯಾವುದೇ ಮುಂಬರುವ ಅಪಾಯಿಂಟ್‌ಮೆಂಟ್ ಇಲ್ಲ.',
        bookAppointmentCta: 'ವೈದ್ಯರನ್ನು ಬುಕ್ ಮಾಡಿ',
        nearbyHospitals: 'ಹತ್ತಿರದ ಮತ್ತು ಪರಿಶೀಲಿಸಿದ ಆಸ್ಪತ್ರೆಗಳು',
        sortNearest: 'ಹತ್ತಿರದ ಕ್ರಮ',
        allHospitalsCta: 'ಎಲ್ಲಾ ಆಸ್ಪತ್ರೆಗಳು',
        viewDetails: 'ವಿವರಗಳು',
        getDirections: 'ದಿಕ್ಕುಗಳು',
        medicalSpecialities: 'ವೈದ್ಯಕೀಯ ವಿಭಾಗಗಳು',
        savedAndRecentHospitals: 'ಉಳಿಸಿದ ಮತ್ತು ಇತ್ತೀಚಿನ ಆಸ್ಪತ್ರೆಗಳು',
        pharmacyCardTitle: 'MEDICARE PLUS ಫಾರ್ಮಸಿ',
        pharmacyCardSubtitle: 'ಪರವಾನಗಿ ಪಡೆದ ಔಷಧಿ ವಿತರಣೆ ಮತ್ತು ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ಪರಿಶೀಲನೆ',
        openPharmacyCta: 'ಫಾರ್ಮಸಿ ತೆರೆಯಿರಿ',
        scanRxCta: 'ಪ್ರಿಸ್ಕ್ರಿಪ್ಷನ್ ಪರಿಶೀಲಿಸಿ',
        emergencyAssistanceTitle: 'ತುರ್ತು ಮತ್ತು ಆಂಬ್ಯುಲೆನ್ಸ್ ನೆರವು',
        labsAndPackagesTitle: 'ಲ್ಯಾಬ್‌ಗಳು ಮತ್ತು ಆರೋಗ್ಯ ಪ್ಯಾಕೇಜ್‌ಗಳು',
        call112: '112 ಕರೆ ಮಾಡಿ',
        reminderActiveLabel: 'ಜ್ಞಾಪನೆ ಸಕ್ರಿಯ',
      };
    case 'தமிழ்':
      return {
        greeting: 'மருந்துகள் மற்றும் அவசர மருத்துவ உதவி',
        homeSubtitle: 'மருத்துவமனைகள், மருத்துவர் நேரம் மற்றும் சரிபார்க்கப்பட்ட மருந்தகம்',
        searchPlaceholder: 'மருத்துவமனை, மருத்துவர், பிரிவு அல்லது ஆய்வகம் தேடுங்கள்...',
        navHome: 'முகப்பு',
        navPharmacy: 'மருந்தகம்',
        navEmergency: 'அவசரம்',
        navOrders: 'ஆர்டர்கள்',
        navAccount: 'கணக்கு',
        upcomingAppointments: 'வரவிருக்கும் சந்திப்புகள்',
        noUpcomingAppointments: 'வரவிருக்கும் மருத்துவர் சந்திப்புகள் இல்லை.',
        bookAppointmentCta: 'மருத்துவர் நேரம் பதிவு செய்க',
        nearbyHospitals: 'அருகிலுள்ள & சரிபார்க்கப்பட்ட மருத்துவமனைகள்',
        sortNearest: 'அருகிலுள்ளவை',
        allHospitalsCta: 'அனைத்து மருத்துவமனைகள்',
        viewDetails: 'விவரங்கள்',
        getDirections: 'வழிகாட்டுதல்',
        medicalSpecialities: 'மருத்துவப் பிரிவுகள்',
        savedAndRecentHospitals: 'சேமித்த & சமீபத்திய மருத்துவமனைகள்',
        pharmacyCardTitle: 'MEDICARE PLUS மருந்தகம்',
        pharmacyCardSubtitle: 'உரிமம் பெற்ற மருந்தக வீட்டு விநியோகம் & மருந்துச்சீட்டு சரிபார்ப்பு',
        openPharmacyCta: 'மருந்தகம் திற',
        scanRxCta: 'மருந்துச்சீட்டு சரிபார்',
        emergencyAssistanceTitle: 'அவசர & ஆம்புலன்ஸ் உதவி',
        labsAndPackagesTitle: 'ஆய்வகங்கள் & சுகாதார தொகுப்புகள்',
        call112: '112 அழைக்கவும்',
        reminderActiveLabel: 'நினைவூட்டல் இயக்கம்',
      };
    case 'മലയാളം':
      return {
        greeting: 'കേരള ക്ലിനിക്കൽ ആരോഗ്യസേവനവും ഫാർമസിയും',
        homeSubtitle: 'ആശുപത്രികൾ കണ്ടെത്തുക, അപ്പോയിന്റ്മെന്റുകൾ കാണുക, മരുന്നുകൾ ഓർഡർ ചെയ്യുക',
        searchPlaceholder: 'ആശുപത്രി, ഡോക്ടർ, വിഭാഗം അല്ലെങ്കിൽ ലാബ് തിരയുക...',
        navHome: 'ഹോം',
        navPharmacy: 'ഫാർമസി',
        navEmergency: 'അടിയന്തരം',
        navOrders: 'ഓർഡറുകൾ',
        navAccount: 'അക്കൗണ്ട്',
        upcomingAppointments: 'വരാനിരിക്കുന്ന അപ്പോയിന്റ്മെന്റുകൾ',
        noUpcomingAppointments: 'വരാനിരിക്കുന്ന അപ്പോയിന്റ്മെന്റുകൾ ഒന്നുമില്ല.',
        bookAppointmentCta: 'ഡോക്ടറെ ബുക്ക് ചെയ്യുക',
        nearbyHospitals: 'അടുത്തുള്ളതും സ്ഥിരീകരിച്ചതുമായ ആശുപത്രികൾ',
        sortNearest: 'അടുത്തുള്ള ക്രമം',
        allHospitalsCta: 'എല്ലാ ആശുപത്രികളും',
        viewDetails: 'വിവരങ്ങൾ',
        getDirections: 'വഴി കാണുക',
        medicalSpecialities: 'ചികിത്സാ വിഭാഗങ്ങൾ',
        savedAndRecentHospitals: 'സേവ് ചെയ്തതും അടുത്തിടെ കണ്ടതുമായ ആശുപത്രികൾ',
        pharmacyCardTitle: 'MEDICARE PLUS ഫാർമസി',
        pharmacyCardSubtitle: 'അംഗീകൃത ഫാർമസിയിൽ നിന്നുള്ള മരുന്ന് വിതരണവും പ്രിസ്ക്രിപ്ഷൻ പരിശോധനയും',
        openPharmacyCta: 'ഫാർമസി തുറക്കുക',
        scanRxCta: 'പ്രിസ്ക്രിപ്ഷൻ പരിശോധിക്കുക',
        emergencyAssistanceTitle: 'അടിയന്തര സഹായവും ആംബുലൻസും',
        labsAndPackagesTitle: 'ലാബുകൾ, സ്കാൻ, ആരോഗ്യ പാക്കേജുകൾ',
        call112: '112 വിളിക്കുക',
        reminderActiveLabel: 'റിമൈൻഡർ സജീവം',
      };
    default:
      return {
        greeting: 'Clinical care, hospitals & verified pharmacy',
        homeSubtitle: 'Find verified Kerala hospitals, manage doctor visits, and access licensed pharmacy care',
        searchPlaceholder: 'Search hospitals, doctors, specialities, or labs...',
        navHome: 'Home',
        navPharmacy: 'Pharmacy',
        navEmergency: 'Emergency',
        navOrders: 'Orders',
        navAccount: 'Account',
        upcomingAppointments: 'Upcoming Appointments',
        noUpcomingAppointments: 'No upcoming doctor appointments scheduled.',
        bookAppointmentCta: 'Book Doctor Visit',
        nearbyHospitals: 'Nearby & Verified Hospitals',
        sortNearest: 'Sort Nearest',
        allHospitalsCta: 'View All Hospitals',
        viewDetails: 'View Details',
        getDirections: 'Get Directions',
        medicalSpecialities: 'Medical Specialities',
        savedAndRecentHospitals: 'Saved & Recently Viewed Hospitals',
        pharmacyCardTitle: 'MEDICARE PLUS Pharmacy',
        pharmacyCardSubtitle: 'Home medicine delivery with licensed pharmacist & Rx check verification',
        openPharmacyCta: 'Open Pharmacy',
        scanRxCta: 'Verify Rx Photo',
        emergencyAssistanceTitle: 'Emergency & Ambulance Support',
        labsAndPackagesTitle: 'Diagnostic Labs & Preventive Packages',
        call112: 'Call 112',
        reminderActiveLabel: 'Reminder On',
      };
  }
}
