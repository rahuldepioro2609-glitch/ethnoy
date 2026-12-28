import React, { useState } from 'react';
import { Bug, CheckCircle2, Lightbulb, MessageSquare, X } from 'lucide-react';

export interface BalaTalentFeedbackModalProps {
  open: boolean;
  userId: string;
  onClose: () => void;
}

type FeedbackCategory = 'Bug' | 'Idea' | 'Other';

export function BalaTalentFeedbackModal({
  open,
  userId,
  onClose,
}: BalaTalentFeedbackModalProps) {
  const [category, setCategory] = useState<FeedbackCategory>('Bug');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = message.trim();
    if (!trimmed) return;
    const subject = encodeURIComponent(`[BalaTalent.ai ${category}] Learner Feedback`);
    const body = encodeURIComponent(`Category: ${category}\nAccount: ${userId}\n\n${trimmed}`);
    try {
      void navigator.clipboard?.writeText(`[${category}] ${trimmed}`);
    } catch {
      // Ignore clipboard failures
    }
    window.location.href = `mailto:support@eltnoy.com?subject=${subject}&body=${body}`;
    setSubmitted(true);
    setTimeout(() => {
      setSubmitted(false);
      setMessage('');
      onClose();
    }, 1200);
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bt-feedback-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[#D0D7DE] bg-white p-6 shadow-2xl dark:border-[#2D333B] dark:bg-[#161B22]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="bt-feedback-title" className="text-base font-black text-[#1F2328] dark:text-white">
              Share feedback
            </h2>
            <p className="mt-0.5 text-xs text-[#656D76] dark:text-[#8B949E]">
              Found a bug or have an idea? We read everything.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback modal"
            className="grid h-7 w-7 place-items-center rounded-lg text-[#656D76] hover:bg-black/5 hover:text-[#1F2328] dark:text-[#8B949E] dark:hover:bg-white/10 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="flex items-center justify-center gap-2">
            {(
              [
                ['Bug', Bug],
                ['Idea', Lightbulb],
                ['Other', MessageSquare],
              ] as Array<[FeedbackCategory, React.ComponentType<{ className?: string }>]>
            ).map(([label, Icon]) => {
              const active = category === label;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setCategory(label)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                      : 'border-[#D0D7DE] bg-white text-[#656D76] hover:text-[#1F2328] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#C9D1D9] dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          <textarea
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Tell us what is on your mind"
            aria-label="Feedback message"
            className="w-full rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] p-3 text-xs text-[#1F2328] placeholder:text-[#656D76] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-[#F0F6FC] dark:placeholder:text-[#8B949E]"
          />

          {submitted && (
            <div className="flex items-center gap-2 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" /> Opening your email client to send feedback to support@eltnoy.com…
            </div>
          )}

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={!message.trim()}
              className="rounded-lg bg-[#2EB4F0] px-4 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Send
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-3 py-2 text-xs font-semibold text-[#656D76] hover:text-[#1F2328] dark:text-[#8B949E] dark:hover:text-white"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
