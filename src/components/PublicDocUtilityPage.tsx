import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Lock,
  ShieldCheck,
  Sliders,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  DOC_UTILITY_PLANS,
  DOC_UTILITY_TOOL_META,
  isValidDocUtilityKind,
  type DocUtilityConversionKind,
  type DocUtilityPlanId,
} from '../utils/docUtility';
import { DocUtilitySection } from './workspace/DocUtilitySection';

interface PublicDocUtilityPageProps {
  initialTool?: string;
  isInstituteSignedIn: boolean;
  onHome: () => void;
  onActivateLogin: () => void;
  onOpenDashboard: () => void;
}

const TOOL_ICONS: Record<DocUtilityConversionKind, React.ComponentType<{ className?: string }>> = {
  images_to_pdf: ImageIcon,
  pdf_to_jpg: FileImage,
  docx_to_pdf: FileText,
  pdf_to_docx: FileSpreadsheet,
  merge_pdf: Layers,
  image_convert: Sliders,
  text_to_pdf: FileText,
  text_to_docx: FileText,
};

export const PublicDocUtilityPage: React.FC<PublicDocUtilityPageProps> = ({
  initialTool,
  isInstituteSignedIn,
  onHome,
  onActivateLogin,
  onOpenDashboard,
}) => {
  const [selectedTool, setSelectedTool] = useState<DocUtilityConversionKind>(
    isValidDocUtilityKind(initialTool) ? initialTool : 'images_to_pdf',
  );
  const [selectedPlan, setSelectedPlan] = useState<DocUtilityPlanId>('1_year');

  useEffect(() => {
    if (isValidDocUtilityKind(initialTool)) {
      setSelectedTool(initialTool);
    }
  }, [initialTool]);

  const currentMeta = DOC_UTILITY_TOOL_META.find((m) => m.kind === selectedTool) ?? DOC_UTILITY_TOOL_META[0];
  const planSpec = DOC_UTILITY_PLANS[selectedPlan];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-gradient-to-r from-[#071B3D] via-[#0B2A6B] to-[#13429A] text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Home
            </button>
            <div className="flex items-center gap-2">
              <Wrench className="h-4 w-4 text-amber-300" />
              <span className="text-sm font-black tracking-tight sm:text-base">ELTNOY Document Utility Suite</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isInstituteSignedIn ? (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-600"
              >
                <LayoutDashboard className="h-3.5 w-3.5" /> Open Dashboard
              </button>
            ) : (
              <button
                type="button"
                onClick={onActivateLogin}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-2 text-xs font-black text-[#0B224B] shadow-xs hover:bg-amber-300"
              >
                <Sparkles className="h-3.5 w-3.5" /> Activate Now (₹{planSpec.feeInr})
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {isInstituteSignedIn ? (
          <DocUtilitySection initialTool={selectedTool} />
        ) : (
          <div className="space-y-6">
            {/* Hero Banner */}
            <section className="rounded-2xl bg-gradient-to-br from-[#0B2A6B] via-[#13429A] to-[#0E3A78] p-6 text-white shadow-lg sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-6">
                <div className="max-w-2xl">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-extrabold text-amber-200">
                    <Sparkles className="h-3.5 w-3.5" /> All-in-One Office &amp; Application Converter Pack
                  </span>
                  <h1 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">
                    JPG ↔ PDF, Word ↔ PDF, Merge PDF &amp; Image Compressor
                  </h1>
                  <p className="mt-2 text-sm leading-6 text-blue-100">
                    Built for NGOs, Schools, Colleges, Coaching Organisations, and Office Teams. Activate once for unlimited secure conversions with zero third-party watermarks.
                  </p>
                </div>
                <div className="rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-xs">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200">One-Time Activation Fee</p>
                  <p className="mt-1 text-3xl font-black">₹{planSpec.feeInr}</p>
                  <p className="text-xs text-blue-100">{planSpec.label} · {planSpec.validityDays} Days Unlimited</p>
                  <button
                    type="button"
                    onClick={onActivateLogin}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-black text-[#0B224B] shadow-sm hover:bg-amber-300"
                  >
                    Activate Now <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </section>

            {/* 8 Converter Tabs */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-black text-[#0B224B]">Choose a Converter Tool</h2>
                <span className="text-xs font-semibold text-slate-500">8 Tools Included in 1 Utility Pack</span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {DOC_UTILITY_TOOL_META.map((meta) => {
                  const Icon = TOOL_ICONS[meta.kind];
                  const active = selectedTool === meta.kind;
                  return (
                    <button
                      key={meta.kind}
                      type="button"
                      onClick={() => setSelectedTool(meta.kind)}
                      className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                        active
                          ? 'border-[#13429A] bg-blue-50/80 ring-1 ring-[#13429A]'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className={`rounded-lg p-2 ${active ? 'bg-[#13429A] text-white' : 'bg-slate-100 text-slate-700'}`}>
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#0B224B]">{meta.label}</p>
                        <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">{meta.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Tool Showcase + Activate Now Gate */}
              <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-[11px] font-extrabold text-[#0B2A6B]">
                      Selected Tool: {currentMeta.shortLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                      <Lock className="h-3 w-3" /> Activation Required
                    </span>
                  </div>
                  <h3 className="mt-3 text-lg font-black text-[#0B224B]">{currentMeta.label}</h3>
                  <p className="mt-1 text-sm text-slate-600">{currentMeta.description}</p>

                  <div className="mt-5 rounded-xl border-2 border-dashed border-slate-300 bg-white p-6 text-center">
                    <Lock className="mx-auto h-7 w-7 text-amber-500" />
                    <p className="mt-2 text-sm font-extrabold text-slate-800">
                      Activate Utility Service to Convert Files
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Sign in with your Organisation / NGO account and pay the one-time fee via UPI to unlock instant unlimited conversions.
                    </p>
                    <button
                      type="button"
                      onClick={onActivateLogin}
                      className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#12429E] to-[#1D63D8] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:brightness-110"
                    >
                      <Sparkles className="h-4 w-4" /> Activate Now — ₹{planSpec.feeInr} ({planSpec.shortLabel})
                    </button>
                  </div>
                </div>

                {/* Plan Selector Card */}
                <div className="rounded-2xl border border-blue-200 bg-white p-5 shadow-xs">
                  <h3 className="text-base font-black text-[#0B224B]">Choose Your Activation Plan</h3>
                  <p className="mt-1 text-xs text-slate-500">One-time UPI fee · Instant Super Admin verification · Zero auto-renewal</p>

                  <div className="mt-4 space-y-2.5">
                    {(['6_months', '1_year'] as const).map((pid) => {
                      const spec = DOC_UTILITY_PLANS[pid];
                      const active = selectedPlan === pid;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => setSelectedPlan(pid)}
                          className={`flex w-full items-center justify-between rounded-xl border p-3.5 text-left transition ${
                            active
                              ? 'border-[#13429A] bg-blue-50/70 ring-2 ring-[#13429A]/25'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-black text-[#0B224B]">{spec.label}</span>
                              {spec.badge && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                                  {spec.badge}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500">{spec.validityDays} days · All 8 converters unlimited</p>
                          </div>
                          <span className="text-xl font-black text-[#13429A]">₹{spec.feeInr}</span>
                        </button>
                      );
                    })}
                  </div>

                  <ul className="mt-4 space-y-2 text-xs text-slate-600">
                    {[
                      'JPG / PNG to PDF & PDF to JPG (High-Res)',
                      'Word (.docx) to PDF & PDF to Editable Word',
                      'Merge multiple PDFs + Image Compressor (JPG ↔ PNG)',
                      '100% private inside your ELTNOY Dashboard',
                    ].map((point) => (
                      <li key={point} className="flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>

                  <button
                    type="button"
                    onClick={onActivateLogin}
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B2A6B] px-4 py-3 text-sm font-extrabold text-white hover:bg-[#13429A]"
                  >
                    <ShieldCheck className="h-4 w-4 text-amber-300" />
                    Activate Now (₹{planSpec.feeInr})
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
