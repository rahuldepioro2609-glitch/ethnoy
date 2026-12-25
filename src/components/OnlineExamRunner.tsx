import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock3, Globe2, Loader2, X } from 'lucide-react';
import { onlineExamTransport } from '../api';
import { useLanguage } from '../utils/languageContext';
import { type ExamSessionState, OnlineExamSession } from '../utils/onlineExamSession';
import { formatCountdown } from '../utils/onlineExamTimer';
import {
  formatPaperLanguageLabel,
  getOnlineExamUi,
  localizeExamText,
  mapPaperLanguageToAppLanguage,
  type OnlineExamUiStrings,
} from '../utils/onlineExamTranslations';

// The exam logic (server-synchronized countdown, answer locking, autosave, single final
// submission with bounded retries, status check) lives in OnlineExamSession and is unit-tested
// there. This component only renders its state and forwards user actions.

interface OnlineExamRunnerProps {
  examCode: string;
  examName: string;
  languageMedium?: string;
  onClose: () => void;
  onSubmitted: () => void;
}

function formatServerTime(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleTimeString();
}

function saveStatusText(state: ExamSessionState, ui: OnlineExamUiStrings): string | null {
  if (state.locked || state.loadState !== 'ready') return null;
  switch (state.saveStatus) {
    case 'unsaved':
    case 'saving':
      return ui.saving;
    case 'saved': {
      const at = formatServerTime(state.lastSavedAt);
      return at ? ui.allSavedAt(at) : ui.allSaved;
    }
    case 'save_failed':
      return state.saveMessage ?? ui.notSavedYet;
    default:
      return null;
  }
}

export const OnlineExamRunner: React.FC<OnlineExamRunnerProps> = ({
  examCode,
  examName,
  languageMedium,
  onClose,
  onSubmitted,
}) => {
  const { setLanguage } = useLanguage();
  const sessionRef = useRef<OnlineExamSession | null>(null);
  const [state, setState] = useState<ExamSessionState | null>(null);
  const notifiedSubmitted = useRef(false);

  const activeLanguageMedium = state?.languageMedium || languageMedium || 'English';
  const ui = getOnlineExamUi(activeLanguageMedium);

  // Automatically convert the portal & online exam language to the language selected in the candidate's form.
  useEffect(() => {
    const mapped = mapPaperLanguageToAppLanguage(activeLanguageMedium);
    setLanguage(mapped);
  }, [activeLanguageMedium, setLanguage]);

  useEffect(() => {
    const session = new OnlineExamSession({ examCode, transport: onlineExamTransport, onChange: setState });
    sessionRef.current = session;
    setState(session.getState());
    void session.load();
    // After the page was hidden (tab switch, sleep) or the network returned, re-read server time.
    const resync = () => {
      if (document.visibilityState === 'visible') void session.resync();
    };
    document.addEventListener('visibilitychange', resync);
    window.addEventListener('online', resync);
    window.addEventListener('pageshow', resync);
    return () => {
      document.removeEventListener('visibilitychange', resync);
      window.removeEventListener('online', resync);
      window.removeEventListener('pageshow', resync);
      session.dispose();
      sessionRef.current = null;
    };
  }, [examCode]);

  useEffect(() => {
    if (state?.phase === 'submitted' && !notifiedSubmitted.current) {
      notifiedSubmitted.current = true;
      onSubmitted();
    }
  }, [state?.phase, onSubmitted]);

  // Warn before leaving while answers are unsaved or the final submission is still in flight.
  const leavingIsRisky = Boolean(state && state.loadState === 'ready' && state.phase !== 'submitted'
    && (state.saveStatus === 'unsaved' || state.saveStatus === 'saving' || state.saveStatus === 'save_failed'
      || state.phase === 'submitting' || state.phase === 'retrying'));
  useEffect(() => {
    if (!leavingIsRisky) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [leavingIsRisky]);

  const session = sessionRef.current;
  const ready = state?.loadState === 'ready';
  const submissionStarted = Boolean(state && (state.phase !== 'in_progress' || session?.getSubmittedAnswers()));
  const inFlight = state?.phase === 'submitting' || state?.phase === 'retrying';
  const showQuestions = Boolean(ready && state && !state.score && state.phase !== 'awaiting_recovery' && state.phase !== 'expired_unscored');
  const canCheckStatus = Boolean(state && ['submit_unconfirmed', 'submit_rejected', 'awaiting_recovery'].includes(state.phase));

  const close = () => {
    if (inFlight && !window.confirm(ui.closeConfirm)) return;
    onClose();
  };

  const timerClass = state?.warning === 'critical' || state?.warning === 'expired'
    ? 'bg-rose-600 text-white'
    : state?.warning === 'low' ? 'bg-amber-400 text-slate-950' : 'bg-white/10';
  const saveText = state ? saveStatusText(state, ui) : null;

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-slate-950/70 p-3 sm:p-8">
      <main className="mx-auto my-4 max-w-4xl rounded-2xl bg-white shadow-2xl">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl bg-eltnoy-navy-800 px-5 py-4 text-white">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-sky-200">{examCode}</p>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200 border border-emerald-400/30">
                <Globe2 className="h-3 w-3" /> {ui.paperLanguage}: {formatPaperLanguageLabel(activeLanguageMedium)}
              </span>
            </div>
            <h1 className="mt-0.5 text-lg font-black sm:text-xl">{localizeExamText(examName, activeLanguageMedium)}</h1>
          </div>
          <div className="flex items-center gap-3">
            {ready && state && !state.score && (
              <span role="timer" aria-live="off" className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 font-mono font-bold ${timerClass}`}>
                <Clock3 className="h-4 w-4" />{state.timeExpired ? '00:00' : formatCountdown(state.remainingSeconds)}
              </span>
            )}
            <button type="button" onClick={close} aria-label={ui.close} className="rounded-lg p-2 hover:bg-white/10"><X className="h-5 w-5" /></button>
          </div>
        </header>
        <div className="space-y-4 p-5 sm:p-7">
          {state?.loadState === 'loading' && <p className="py-12 text-center text-slate-500">{ui.preparingExam}</p>}
          {state?.loadState === 'failed' && <div role="alert" className="flex gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle className="h-5 w-5 shrink-0" />{state.loadError}</div>}

          {ready && state && !state.timeExpired && state.warning === 'low' && !submissionStarted && <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm font-semibold text-amber-900">{ui.lowTimeWarning}</div>}
          {ready && state && !state.timeExpired && state.warning === 'critical' && !submissionStarted && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800">{ui.criticalTimeWarning}</div>}
          {ready && state && !state.clockSynchronized && !state.timeExpired && <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{ui.clockUnsyncedWarning}</div>}

          {state?.message && (
            <div role={state.phase === 'submitted' ? 'status' : 'alert'} className={`flex gap-2 rounded-lg border p-3 text-sm ${state.phase === 'submitted' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : inFlight ? 'border-sky-200 bg-sky-50 text-sky-900' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
              {inFlight ? <Loader2 className="h-5 w-5 shrink-0 animate-spin" /> : <AlertCircle className="h-5 w-5 shrink-0" />}{state.message}
            </div>
          )}
          {saveText && <p role="status" className={`text-sm ${state?.saveStatus === 'save_failed' ? 'font-semibold text-amber-800' : 'text-slate-500'}`}>{saveText}</p>}

          {showQuestions && state && state.questions.map((question) => (
            <section key={question.questionNumber} className="rounded-xl border border-slate-200 p-4 sm:p-5">
              <div className="mb-3 flex justify-between gap-3 text-xs font-bold uppercase tracking-wide text-slate-500">
                <span>{localizeExamText(question.section, activeLanguageMedium)} · {ui.question} {question.questionNumber}</span>
                <span>{question.points} {ui.marks}</span>
              </div>
              <h2 className="font-semibold leading-6 text-slate-900">{localizeExamText(question.questionText, activeLanguageMedium)}</h2>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {(['A', 'B', 'C', 'D'] as const).map((option) => {
                  const selected = state.answers[String(question.questionNumber)] === option;
                  return (
                    <label key={option} className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${state.locked ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'} ${selected ? 'border-blue-700 bg-blue-50' : 'border-slate-200 hover:bg-slate-50'}`}>
                      <input type="radio" name={`q-${question.questionNumber}`} checked={selected} disabled={state.locked} onChange={() => session?.selectAnswer(question.questionNumber, option)} />
                      <span><strong>{option}.</strong> {localizeExamText(question.options[option], activeLanguageMedium)}</span>
                    </label>
                  );
                })}
              </div>
            </section>
          ))}

          {state?.score && (
            <section role="status" className="rounded-xl bg-emerald-50 p-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-brand-700" />
              <h2 className="mt-3 text-xl font-black text-brand-950">{state.alreadyScored ? ui.examAlreadySubmitted : ui.examSubmitted}</h2>
              <p className="mt-2 text-slate-700">{ui.scoreLabel}: <strong>{String(state.score.totalScore)} / {String(state.score.maxScore)}</strong> · {String(state.score.percentage)}% · {String(state.score.correct)} {ui.correctLabel}</p>
            </section>
          )}

          {ready && state && !state.score && (
            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-4">
              {canCheckStatus && <button type="button" onClick={() => void session?.checkStatus()} disabled={state.checkingStatus} className="rounded-lg border border-blue-900 px-5 py-3 text-sm font-bold text-blue-900 hover:bg-blue-50 disabled:opacity-60">{state.checkingStatus ? ui.checking : ui.checkStatus}</button>}
              {state.phase === 'submit_unconfirmed' && <button type="button" onClick={() => session?.retrySubmission()} className="rounded-lg bg-blue-900 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800">{ui.retrySubmission}</button>}
              {!submissionStarted && <button type="button" onClick={() => session?.submit()} className="rounded-lg bg-blue-900 px-5 py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60">{ui.submitExam}</button>}
              {inFlight && <button type="button" disabled className="rounded-lg bg-blue-900 px-5 py-3 text-sm font-bold text-white opacity-60">{state.phase === 'retrying' ? ui.retrying(state.submitAttempt, state.maxSubmitAttempts) : ui.submitting}</button>}
            </div>
          )}
          {(state?.score || state?.loadState === 'failed') && <div className="flex justify-end"><button type="button" onClick={onClose} className="rounded-lg bg-blue-900 px-5 py-2.5 text-sm font-bold text-white">{ui.close}</button></div>}
        </div>
      </main>
    </div>
  );
};
