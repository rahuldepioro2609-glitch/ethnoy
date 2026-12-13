import React, { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Globe,
  Loader2,
  LocateFixed,
  Mail,
  MapPin,
  Phone,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface VisitorEnquiryPageProps {
  onHome: () => void;
}

const ORG_TYPES = [
  'School',
  'NGO / Social Welfare Foundation',
  'Coaching Institute',
  'College / University',
  'Training / Skill Center',
  'Exam Board / Trust',
  'Corporate / Enterprise',
  'Other Organization',
] as const;

const PLAN_OPTIONS = [
  {
    value: 'Monthly Plan (₹1,500/mo + ₹5,000 One-Time Setup)',
    title: 'Monthly Plan',
    subtitle: '₹1,500 / month + ₹5,000 one-time setup · Domain self-purchased',
    badge: 'Flexible',
  },
  {
    value: 'Yearly Plan (₹10,000/year)',
    title: 'Yearly Plan',
    subtitle: '₹10,000 / year · Complete Portal · Domain self-purchased',
    badge: 'Popular',
  },
  {
    value: '3-Year Plan (₹25,000 / 3 yrs)',
    title: '3-Year Plan',
    subtitle: '₹25,000 for 3 years · Save ₹5,000 · Domain self-purchased',
    badge: 'Best Value',
  },
  {
    value: '10-Year Plan (₹50,000 / 10 yrs)',
    title: '10-Year Plan',
    subtitle: '₹50,000 for 10 years · Long-term savings · Domain self-purchased',
    badge: null,
  },
  {
    value: 'One-Time Setup (₹1,00,000 Lifetime)',
    title: 'One-Time Setup (Lifetime)',
    subtitle: '₹1,00,000 one-time · Zero annual renewal · Domain self-purchased',
    badge: 'Lifetime',
  },
  {
    value: 'Institute Standard Plan (2 / 5 / 15 Years)',
    title: 'Institute Exam Portal Plan',
    subtitle: '2-Year / 5-Year / 15-Year Institute Plans',
    badge: null,
  },
] as const;

const START_TIMELINES = [
  { id: 'within_3_days', label: 'Within 3 Days' },
  { id: 'in_a_week', label: 'In a Week' },
  { id: 'in_15_days', label: 'In 15 Days' },
  { id: 'in_a_month', label: 'In a Month' },
] as const;

const DEMO_TIME_SLOTS = [
  '10:00 AM',
  '11:00 AM',
  '12:00 PM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM',
  '05:00 PM',
  '06:00 PM',
  '07:00 PM',
] as const;

export const VisitorEnquiryPage: React.FC<VisitorEnquiryPageProps> = ({ onHome }) => {
  const [visitorName, setVisitorName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [organizationType, setOrganizationType] = useState<string>('NGO / Social Welfare Foundation');
  const [planInterest, setPlanInterest] = useState<string>(PLAN_OPTIONS[0].value);
  const [startTimeline, setStartTimeline] = useState<string[]>(['within_3_days']);
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [demoDate, setDemoDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [demoTime, setDemoTime] = useState<string>('11:00 AM');
  const [visitorNotes, setVisitorNotes] = useState('');

  const [locating, setLocating] = useState(false);
  const [locationMsg, setLocationMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    enquiryCode: string;
    visitorName: string;
    demoDate: string | null;
    demoTime: string;
  } | null>(null);

  const toggleTimeline = (id: string) => {
    setStartTimeline((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleAutoFillLocation = () => {
    if (!navigator.geolocation) {
      setLocationMsg('Location auto-fill is not supported by this browser. Please enter your address manually.');
      return;
    }
    setLocating(true);
    setLocationMsg('Detecting your current location…');
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lon = Number(position.coords.longitude.toFixed(6));
        setLatitude(lat);
        setLongitude(lon);
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`,
            { headers: { Accept: 'application/json' } },
          );
          if (!res.ok) throw new Error('Reverse geocode failed');
          const data = await res.json().catch(() => ({}));
          const addr = data.address ?? {};
          const detectedCity = addr.city || addr.town || addr.village || addr.county || addr.state_district || '';
          const detectedState = addr.state || '';
          const detectedPin = addr.postcode || '';
          const displayAddress = typeof data.display_name === 'string' ? data.display_name : `${lat}, ${lon}`;
          setAddress(displayAddress);
          if (detectedCity) setCity(String(detectedCity));
          if (detectedState) setStateName(String(detectedState));
          if (detectedPin) setPinCode(String(detectedPin));
          setLocationMsg('Location detected and address auto-filled!');
        } catch {
          setAddress(`Lat ${lat}, Lng ${lon}`);
          setLocationMsg('GPS coordinates captured. You can refine the full address below.');
        } finally {
          setLocating(false);
        }
      },
      (geoErr) => {
        setLocating(false);
        setLocationMsg(
          geoErr.code === 1
            ? 'Location permission denied. Please allow location access or type your address manually.'
            : 'Could not detect location right now. Please enter your address manually.',
        );
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    if (visitorName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    const cleanDigits = phone.replace(/\D/g, '');
    if (cleanDigits.length < 10) {
      setError('Please enter a valid 10-digit phone / WhatsApp number.');
      return;
    }
    if (startTimeline.length === 0) {
      setError('Please select at least one option for when you want to start the project.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/marketing/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorName: visitorName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          organizationType,
          planInterest,
          startTimeline,
          address: address.trim(),
          city: city.trim(),
          state: stateName.trim(),
          pinCode: pinCode.trim(),
          latitude,
          longitude,
          demoDate,
          demoTime,
          visitorNotes: visitorNotes.trim(),
          source: new URLSearchParams(window.location.search).get('src') || 'whatsapp_link',
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body.error || 'Could not submit your enquiry. Please try again.');
      }
      setSubmitted({
        enquiryCode: String(body.enquiry?.enquiryCode ?? ''),
        visitorName: String(body.enquiry?.visitorName ?? visitorName.trim()),
        demoDate: body.enquiry?.demoDate ?? demoDate,
        demoTime: String(body.enquiry?.demoTime ?? demoTime),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F6F4FF] via-white to-[#EEF2FF] text-slate-900">
      <header className="border-b border-purple-100 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <button type="button" onClick={onHome} className="flex items-center gap-2 text-left">
            <BrandLogo />
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-emerald-800">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
            100% Free Live Demo
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-10">
        {submitted ? (
          <div className="rounded-3xl border border-emerald-200 bg-white p-6 text-center shadow-lg sm:p-10">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-9 w-9" />
            </div>
            <h1 className="mt-4 text-2xl font-black text-eltnoy-navy-800 sm:text-3xl">
              Thank You, {submitted.visitorName}!
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Your <strong>Free Demo Enquiry</strong> has been received by the ELTNOY Super Admin team.
            </p>
            <div className="mx-auto mt-6 max-w-md rounded-2xl border border-purple-100 bg-purple-50/60 p-4 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Enquiry Reference ID</span>
                <span className="font-mono font-black text-purple-800">{submitted.enquiryCode}</span>
              </div>
              {submitted.demoDate && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Preferred Demo Slot</span>
                  <span className="font-bold text-slate-800">
                    {submitted.demoDate} {submitted.demoTime ? `· ${submitted.demoTime}` : ''}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Demo Fee</span>
                <span className="font-extrabold text-emerald-700">FREE (₹0)</span>
              </div>
            </div>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setSubmitted(null);
                  setVisitorName('');
                  setPhone('');
                  setEmail('');
                  setVisitorNotes('');
                }}
                className="rounded-xl border border-purple-200 bg-white px-5 py-2.5 text-sm font-bold text-purple-800 hover:bg-purple-50"
              >
                Submit Another Enquiry
              </button>
              <button
                type="button"
                onClick={onHome}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-brand-600"
              >
                <ArrowLeft className="h-4 w-4" /> Visit ELTNOY Home
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-3xl border border-purple-100 bg-white shadow-xl">
            <div className="bg-gradient-to-r from-[#1E1450] via-[#4C1D95] to-[#2A1B6B] px-6 py-7 text-white sm:px-8">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-purple-100">
                <Sparkles className="h-3.5 w-3.5" /> Free Demo &amp; Project Enquiry Form
              </div>
              <h1 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">
                Book Your Free ELTNOY Live Demo
              </h1>
              <p className="mt-1.5 text-sm text-purple-100/90">
                NGO Portal, School / Institute Website, Online Exam &amp; Management System — fill this quick form and our team will connect with you at your chosen demo time.
              </p>
              <div className="mt-4 inline-flex items-center gap-2 rounded-xl bg-amber-400/20 border border-amber-300/40 px-3.5 py-2 text-xs font-bold text-amber-100">
                <Globe className="h-4 w-4 shrink-0 text-amber-300" />
                <span>Note: Every package mein custom domain client khud kharid kar dega (Self-Purchased Domain).</span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 p-6 sm:p-8">
              {error && (
                <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
                  {error}
                </div>
              )}

              {/* 1. Client Information */}
              <div>
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-purple-800">1. Client Information</h2>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold text-slate-700">
                    Full Name <span className="text-rose-600">*</span>
                    <div className="relative mt-1.5">
                      <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={visitorName}
                        onChange={(e) => setVisitorName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-3.5 text-sm outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/10"
                      />
                    </div>
                  </label>

                  <label className="block text-sm font-semibold text-slate-700">
                    Phone / WhatsApp Number <span className="text-rose-600">*</span>
                    <div className="relative mt-1.5">
                      <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="e.g. 9876543210"
                        maxLength={16}
                        className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-3.5 text-sm outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/10"
                      />
                    </div>
                  </label>

                  <label className="block text-sm font-semibold text-slate-700">
                    Email Address
                    <div className="relative mt-1.5">
                      <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-3.5 text-sm outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/10"
                      />
                    </div>
                  </label>

                  <label className="block text-sm font-semibold text-slate-700">
                    Organisation Type <span className="text-rose-600">*</span>
                    <div className="relative mt-1.5">
                      <Building2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <select
                        value={organizationType}
                        onChange={(e) => setOrganizationType(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3.5 text-sm outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/10"
                      >
                        {ORG_TYPES.map((org) => (
                          <option key={org} value={org}>{org}</option>
                        ))}
                      </select>
                    </div>
                  </label>
                </div>
              </div>

              {/* 2. Plan Interest */}
              <div className="border-t border-slate-100 pt-5">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-purple-800">
                  2. Plan Interest (Monthly / Yearly / Long-Term) <span className="text-rose-600">*</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500">Select the plan you are interested in (Domain self-purchased by client in all plans).</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {PLAN_OPTIONS.map((plan) => {
                    const active = planInterest === plan.value;
                    return (
                      <button
                        key={plan.value}
                        type="button"
                        onClick={() => setPlanInterest(plan.value)}
                        className={`relative rounded-2xl border-2 p-3.5 text-left transition ${
                          active
                            ? 'border-brand-600 bg-brand-50/70 shadow-sm'
                            : 'border-slate-200 bg-white hover:border-purple-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-eltnoy-navy-800">{plan.title}</span>
                          {plan.badge && (
                            <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-extrabold text-purple-800">
                              {plan.badge}
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{plan.subtitle}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Start the Project Timeline */}
              <div className="border-t border-slate-100 pt-5">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-purple-800">
                  3. Start the Project <span className="text-rose-600">*</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500">When are you planning to start the project?</p>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {START_TIMELINES.map((item) => {
                    const checked = startTimeline.includes(item.id);
                    return (
                      <label
                        key={item.id}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border-2 px-3.5 py-3 text-xs font-bold transition ${
                          checked
                            ? 'border-brand-600 bg-brand-50 text-brand-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-purple-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleTimeline(item.id)}
                          className="h-4 w-4 accent-brand-700"
                        />
                        <span>{item.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* 4. Address with Auto-Fill Current Location */}
              <div className="border-t border-slate-100 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-extrabold uppercase tracking-wider text-purple-800">4. Address &amp; Location</h2>
                    <p className="mt-0.5 text-xs text-slate-500">Tap the button to auto-fill address from your current GPS location.</p>
                  </div>
                  <button
                    type="button"
                    disabled={locating}
                    onClick={handleAutoFillLocation}
                    className="inline-flex items-center gap-2 rounded-xl bg-purple-100 px-3.5 py-2 text-xs font-extrabold text-purple-900 transition hover:bg-purple-200 disabled:opacity-60"
                  >
                    {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <LocateFixed className="h-4 w-4" />}
                    {locating ? 'Detecting Location…' : 'Auto-Fill Current Location'}
                  </button>
                </div>
                {locationMsg && (
                  <p className="mt-2 rounded-lg bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-800">{locationMsg}</p>
                )}
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <label className="block text-xs font-semibold text-slate-700 sm:col-span-3">
                    Full Address
                    <div className="relative mt-1">
                      <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                      <textarea
                        rows={2}
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Street, area, landmark (or click Auto-Fill Current Location)"
                        className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-brand-600 focus:ring-4 focus:ring-brand-600/10"
                      />
                    </div>
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    City / District
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-600"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    State
                    <input
                      type="text"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="State"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-600"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-slate-700">
                    PIN Code
                    <input
                      type="text"
                      value={pinCode}
                      onChange={(e) => setPinCode(e.target.value)}
                      placeholder="e.g. 452001"
                      maxLength={10}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-600"
                    />
                  </label>
                </div>
              </div>

              {/* 5. Free Demo Date & Time */}
              <div className="border-t border-slate-100 pt-5">
                <h2 className="text-sm font-extrabold uppercase tracking-wider text-purple-800">
                  5. Select Free Demo Date &amp; Time
                </h2>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm font-semibold text-slate-700">
                    Demo Date
                    <div className="relative mt-1.5">
                      <Calendar className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="date"
                        min={todayStr}
                        value={demoDate}
                        onChange={(e) => setDemoDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 py-3 pl-10 pr-3.5 text-sm outline-none focus:border-brand-600"
                      />
                    </div>
                  </label>
                  <label className="block text-sm font-semibold text-slate-700">
                    Preferred Demo Time
                    <div className="relative mt-1.5">
                      <Clock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <select
                        value={demoTime}
                        onChange={(e) => setDemoTime(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white py-3 pl-10 pr-3.5 text-sm outline-none focus:border-brand-600"
                      >
                        {DEMO_TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>{slot}</option>
                        ))}
                      </select>
                    </div>
                  </label>
                </div>
              </div>

              {/* 6. Notes */}
              <div className="border-t border-slate-100 pt-5">
                <label className="block text-sm font-semibold text-slate-700">
                  Requirements / Message (Optional)
                  <textarea
                    rows={2}
                    value={visitorNotes}
                    onChange={(e) => setVisitorNotes(e.target.value)}
                    placeholder="Any specific requirement for your NGO / School / Institute website or portal?"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-brand-600"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                <p className="text-xs font-semibold text-emerald-700">
                  ✓ 100% Free Demo — No advance payment required.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-6 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-brand-600 disabled:opacity-60 sm:w-auto"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {submitting ? 'Submitting Free Demo Request…' : 'Book Free Demo Now'}
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};
