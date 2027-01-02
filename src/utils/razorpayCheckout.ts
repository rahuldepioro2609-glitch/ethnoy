// Shared Razorpay Standard Web Checkout helper for Grow India NGO paid flows
// (Donations, Membership & Renewal, Volunteer Registration, Partnership, Institutional Collaboration).
// Never contains KEY_SECRET; orders are created and HMAC-SHA256 signatures verified strictly on the backend.

export interface NgoRazorpayConfig {
  enabled: boolean;
  keyId: string | null;
}

interface RazorpaySuccessResponse {
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
}

interface RazorpayFailureResponse {
  error?: {
    description?: string;
    reason?: string;
    code?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on?: (event: string, handler: (response: RazorpayFailureResponse) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface OpenNgoRazorpayParams {
  siteSlug: string;
  orgName: string;
  amountInr: number;
  purpose: string;
  donorName: string;
  email?: string;
  mobile?: string;
  donorPan?: string;
  donorAddress?: string;
  donorType?: 'Individual' | 'Organization / CSR' | 'Anonymous Donation';
  want80G?: boolean;
  campaignId?: string;
  themeColor?: string;
}

export interface VerifiedNgoRazorpayResult {
  orderId: string;
  paymentId: string;
  referenceNumber: string;
  donation: Record<string, unknown>;
  message: string;
}

const REGISTERED_RAZORPAY_DOMAINS: Record<string, string> = {
  growindiango: 'growindiango.org',
  growindia: 'growindiango.org',
};

export function isGrowIndiaSlug(siteSlug?: string | null): boolean {
  return /^grow-?india/i.test((siteSlug || '').trim());
}

export function getRegisteredRazorpayHost(siteSlug: string): string | null {
  const slug = siteSlug.trim().toLowerCase();
  return REGISTERED_RAZORPAY_DOMAINS[slug] ?? null;
}

export function ensureRegisteredRazorpayDomain(siteSlug: string): void {
  if (typeof window === 'undefined') return;
  const requiredHost = getRegisteredRazorpayHost(siteSlug);
  if (!requiredHost) return;
  const currentHost = window.location.hostname.toLowerCase();
  if (currentHost === 'eltnoy.com' || currentHost === 'www.eltnoy.com') {
    throw new Error(
      `Online Razorpay payments are enabled only on the official registered domain (${requiredHost}). Please open https://${requiredHost} to complete payment.`,
    );
  }
}

export async function openNgoRazorpayCheckout(
  params: OpenNgoRazorpayParams,
): Promise<VerifiedNgoRazorpayResult> {
  const { siteSlug, orgName, amountInr, purpose, donorName } = params;
  if (!siteSlug) {
    throw new Error('Online Razorpay checkout is only available on the live organization website.');
  }
  ensureRegisteredRazorpayDomain(siteSlug);
  if (!Number.isFinite(amountInr) || amountInr < 1) {
    throw new Error('Minimum payable amount is ₹1 (100 paise).');
  }

  const loaded = await loadRazorpayCheckoutScript();
  if (!loaded || !window.Razorpay) {
    throw new Error('Could not load Razorpay Checkout SDK. Please check your internet connection and try again.');
  }

  const orderRes = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/donations/razorpay/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      donorName: donorName.trim().slice(0, 160),
      mobile: (params.mobile || '').trim(),
      email: (params.email || '').trim(),
      amountInr,
      purpose: purpose.trim().slice(0, 120),
      donorPan: (params.donorPan || '').trim().toUpperCase(),
      donorAddress: (params.donorAddress || '').trim().slice(0, 320),
      donorType: params.donorType || 'Individual',
      want80G: params.want80G ?? true,
      campaignId: params.campaignId || '',
    }),
  });

  const orderBody = (await orderRes.json().catch(() => ({}))) as {
    keyId?: string;
    orderId?: string;
    order_id?: string;
    amountPaise?: number;
    currency?: string;
    donationCode?: string;
    instituteName?: string;
    error?: string;
  };
  const resolvedOrderId = orderBody.orderId || orderBody.order_id;
  if (!orderRes.ok || !resolvedOrderId || !orderBody.keyId) {
    throw new Error(orderBody.error || 'Could not initialize Razorpay payment order.');
  }

  return new Promise<VerifiedNgoRazorpayResult>((resolve, reject) => {
    let settled = false;
    const finishResolve = (val: VerifiedNgoRazorpayResult) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const finishReject = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const rzp = new window.Razorpay!({
      key: orderBody.keyId,
      amount: orderBody.amountPaise,
      currency: orderBody.currency || 'INR',
      name: orderBody.instituteName || orgName,
      description: `${purpose} (${orderBody.donationCode || 'Payment'})`,
      order_id: resolvedOrderId,
      prefill: {
        name: donorName.trim(),
        email: (params.email || '').trim(),
        contact: (params.mobile || '').trim(),
      },
      theme: { color: params.themeColor || '#087A35' },
      handler: async (rzpResponse: RazorpaySuccessResponse) => {
        try {
          const verifyRes = await fetch(`/api/ngo/${encodeURIComponent(siteSlug)}/donations/razorpay/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              orderId: rzpResponse.razorpay_order_id || resolvedOrderId,
              paymentId: rzpResponse.razorpay_payment_id || '',
              signature: rzpResponse.razorpay_signature || '',
            }),
          });
          const verifyBody = (await verifyRes.json().catch(() => ({}))) as {
            verified?: boolean;
            donation?: Record<string, unknown>;
            message?: string;
            error?: string;
          };
          if (!verifyRes.ok || !verifyBody.verified || !verifyBody.donation) {
            throw new Error(verifyBody.error || 'Razorpay payment signature verification failed.');
          }
          finishResolve({
            orderId: rzpResponse.razorpay_order_id || resolvedOrderId,
            paymentId: rzpResponse.razorpay_payment_id || String(verifyBody.donation.razorpayPaymentId || ''),
            referenceNumber: String(verifyBody.donation.referenceNumber || orderBody.donationCode || ''),
            donation: verifyBody.donation,
            message: verifyBody.message || 'Payment verified successfully!',
          });
        } catch (caught) {
          finishReject(caught instanceof Error ? caught : new Error('Payment verification failed.'));
        }
      },
      modal: {
        ondismiss: () => {
          finishReject(new Error('Payment cancelled by user.'));
        },
      },
    });

    if (typeof rzp.on === 'function') {
      rzp.on('payment.failed', (failure: RazorpayFailureResponse) => {
        const msg = failure?.error?.description || failure?.error?.reason || 'Razorpay payment failed. Please try again.';
        finishReject(new Error(msg));
      });
    }

    rzp.open();
  });
}
