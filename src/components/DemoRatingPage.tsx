import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Sparkles, Star, AlertCircle } from 'lucide-react';
import { apiRequest } from '../api';
import { BrandLogo } from './BrandLogo';

interface DemoRatingPageProps {
  onHome?: () => void;
}

interface RatingTicketInfo {
  ticketNumber: string;
  fullName: string;
  orgName: string;
  orgType: string;
  slotLabel: string;
  alreadyRated: boolean;
  ratingStars: number | null;
  ratingFeedback: string;
}

const QUICK_TAGS = [
  'Easy to Use ERP',
  'Great Live Demo',
  'Clear Pricing & Plans',
  'Helpful Presenter',
  'Fast & Modern Platform',
];

export const DemoRatingPage: React.FC<DemoRatingPageProps> = ({ onHome }) => {
  const params = new URLSearchParams(window.location.search);
  const ticketNumber = params.get('ticket')?.trim() || '';
  const token = params.get('token')?.trim() || '';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<RatingTicketInfo | null>(null);
  const [stars, setStars] = useState(5);
  const [hoverStars, setHoverStars] = useState<number | null>(null);
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!ticketNumber || !token) {
      setError('Invalid rating link. Please open the link sent in your demo completion email.');
      setLoading(false);
      return;
    }
    apiRequest<RatingTicketInfo>(`/api/public/demo-trials/rating/${encodeURIComponent(ticketNumber)}?token=${encodeURIComponent(token)}`)
      .then((data) => {
        setInfo(data);
        if (data.ratingStars) setStars(data.ratingStars);
        if (data.ratingFeedback) setFeedback(data.ratingFeedback);
        if (data.alreadyRated) setSubmitted(true);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Could not load demo rating details.');
      })
      .finally(() => setLoading(false));
  }, [ticketNumber, token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiRequest('/api/public/demo-trials/rating', {
        method: 'POST',
        body: JSON.stringify({ ticketNumber, token, stars, feedback: feedback.trim() }),
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit rating.');
    } finally {
      setSubmitting(false);
    }
  };

  const activeStars = hoverStars ?? stars;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#2e1065] via-[#4c1d95] to-[#1e1b4b] px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-between">
          <div className="rounded-xl bg-white px-3 py-1.5 shadow-sm">
            <BrandLogo compact />
          </div>
          {onHome && (
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-white/25"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Home
            </button>
          )}
        </div>

        <div className="overflow-hidden rounded-3xl bg-white shadow-2xl">
          <div className="bg-gradient-to-r from-[#4c1d95] to-[#7c3aed] px-6 py-6 text-center text-white">
            <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-amber-300">
              <Sparkles className="h-3.5 w-3.5" /> ELTNOY Technology Pvt. Ltd.
            </div>
            <h1 className="text-2xl font-black">Rate Your ELTNOY ERP Demo</h1>
            <p className="mt-1 text-xs text-purple-100">
              Your feedback helps us serve NGOs, Schools &amp; Academies even better.
            </p>
          </div>

          <div className="p-6">
            {loading ? (
              <div className="py-10 text-center text-sm font-semibold text-slate-500">Loading your demo details…</div>
            ) : error && !info ? (
              <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-center text-sm font-semibold text-rose-800">
                <AlertCircle className="mx-auto mb-2 h-8 w-8 text-rose-500" />
                {error}
              </div>
            ) : submitted ? (
              <div className="py-6 text-center">
                <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-8 w-8" />
                </span>
                <h2 className="mt-4 text-xl font-black text-slate-900">Thank You for Your Rating!</h2>
                <p className="mt-1 text-sm text-slate-600">
                  You rated ELTNOY Technology <strong>{stars} / 5 Stars</strong> for Ticket{' '}
                  <span className="font-mono font-bold text-purple-800">{info?.ticketNumber}</span>.
                </p>
                {feedback && (
                  <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs italic text-slate-600">&ldquo;{feedback}&rdquo;</p>
                )}
                {onHome && (
                  <button
                    type="button"
                    onClick={onHome}
                    className="mt-6 rounded-full bg-purple-700 px-6 py-2.5 text-xs font-black text-white hover:bg-purple-800"
                  >
                    Visit ELTNOY Website →
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                {info && (
                  <div className="rounded-2xl border border-purple-100 bg-purple-50/70 p-3.5 text-xs">
                    <div className="font-black text-purple-950">{info.fullName} · {info.orgName} ({info.orgType})</div>
                    <div className="mt-0.5 font-mono text-[11px] text-purple-700">Ticket: {info.ticketNumber} · {info.slotLabel}</div>
                  </div>
                )}

                {error && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">{error}</div>
                )}

                <div className="text-center">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">Tap a Star to Rate</p>
                  <div className="mt-3 flex items-center justify-center gap-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onMouseEnter={() => setHoverStars(n)}
                        onMouseLeave={() => setHoverStars(null)}
                        onClick={() => setStars(n)}
                        className="transition hover:scale-110"
                      >
                        <Star
                          className={`h-10 w-10 ${n <= activeStars ? 'fill-amber-400 text-amber-500' : 'text-slate-300'}`}
                        />
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs font-black text-purple-900">
                    {activeStars === 5 ? 'Excellent!' : activeStars === 4 ? 'Very Good' : activeStars === 3 ? 'Good' : activeStars === 2 ? 'Needs Improvement' : 'Poor'}
                  </p>
                </div>

                <div>
                  <p className="mb-2 text-xs font-bold text-slate-600">Quick Highlights (optional)</p>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_TAGS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setFeedback((prev) => (prev.includes(tag) ? prev : prev ? `${prev}, ${tag}` : tag))}
                        className="rounded-full border border-purple-200 bg-purple-50 px-3 py-1 text-[11px] font-bold text-purple-800 hover:bg-purple-100"
                      >
                        + {tag}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">Your Feedback / Suggestions</label>
                  <textarea
                    rows={3}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Share how your ELTNOY ERP live demo went…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-900 focus:border-purple-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-full bg-gradient-to-r from-[#4c1d95] to-[#7c3aed] py-3 text-sm font-black text-white shadow-lg hover:opacity-95 disabled:opacity-60"
                >
                  {submitting ? 'Submitting Rating…' : 'Submit Company Rating'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
