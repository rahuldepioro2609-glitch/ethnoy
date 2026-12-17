/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Trophy,
  ShieldCheck,
  Users,
  Cog,
  BarChart2,
  ArrowUp,
  Compass,
  Target,
  ListChecks,
  Scale,
  Phone,
  Mail,
  Briefcase,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface FooterValuePropProps {
  onOpenGrievance: () => void;
  onOpenAdmitCard: () => void;
  onOpenMockExam: () => void;
  onOpenCenterLocator: () => void;
  onOpenResults: () => void;
  onOpenLogin?: () => void;
  onOpenCandidate?: () => void;
  onOpenExams?: () => void;
}

const scrollToId = (id: string) => {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
};

export const FooterValueProp: React.FC<FooterValuePropProps> = ({
  onOpenGrievance,
  onOpenLogin,
}) => {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <footer className="bg-white border-t border-purple-100">
      <section id="about-eltnoy" className="scroll-mt-24 border-b border-purple-100 bg-[#FAF8FF] px-4 py-12 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1440px]">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full border border-purple-200 bg-white px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-[#5B21B6]">
              <Compass className="h-4 w-4" /> About ELTNOY Technology
            </span>
            <h2 className="mt-3 text-2xl font-black tracking-tight text-[#160B3B] sm:text-3xl">
              End-to-End Digital Infrastructure for Modern Organisations
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600 sm:text-base">
              ELTNOY Technology builds secure, cloud-based ERP, LMS, Web Designing, Online
              Examination, and Live Meet platforms tailored for NGOs, schools, academies,
              and growing organizations across India.
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <article className="rounded-2xl border border-purple-100 bg-white p-5 shadow-xs">
              <div className="inline-flex rounded-xl bg-purple-50 p-2.5 text-[#5B21B6]">
                <Compass className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-extrabold text-[#160B3B]">Our Vision</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Empower every NGO, school, and academy with affordable, enterprise-grade digital
                automation and dedicated web portals.
              </p>
            </article>
            <article className="rounded-2xl border border-purple-100 bg-white p-5 shadow-xs">
              <div className="inline-flex rounded-xl bg-emerald-50 p-2.5 text-emerald-700">
                <Target className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-extrabold text-[#160B3B]">Our Mission</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Deliver reliable ERP, LMS, online assessments, and HD live meetings under one
                unified, easy-to-manage technology ecosystem.
              </p>
            </article>
            <article className="rounded-2xl border border-purple-100 bg-white p-5 shadow-xs">
              <div className="inline-flex rounded-xl bg-indigo-50 p-2.5 text-indigo-700">
                <ListChecks className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-extrabold text-[#160B3B]">Core Capabilities</h3>
              <ul className="mt-2 space-y-1.5 text-sm leading-5 text-slate-600">
                <li>• Dedicated NGO, School &amp; Academy ERP portals</li>
                <li>• Automated ID cards, certificates &amp; CSR tracking</li>
                <li>• Built-in Live Meet &amp; Online Assessment engine</li>
              </ul>
            </article>
            <article className="rounded-2xl border border-purple-100 bg-white p-5 shadow-xs">
              <div className="inline-flex rounded-xl bg-amber-50 p-2.5 text-amber-700">
                <Scale className="h-5 w-5" />
              </div>
              <h3 className="mt-4 font-extrabold text-[#160B3B]">Security &amp; Privacy</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Strict tenant isolation ensures each partner organization&apos;s data, portals, and
                members remain completely private and independent.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Why Choose ELTNOY Technology Strip */}
      <div id="why-choose-section" className="border-b border-purple-100 bg-white py-5 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-6 xl:flex-row">
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-purple-100 text-[#5B21B6]">
              <Trophy className="h-4 w-4" />
            </div>
            <h3 className="text-base font-extrabold tracking-tight text-[#160B3B] sm:text-lg">
              Why Choose ELTNOY Technology?
            </h3>
          </div>

          <div className="grid w-full flex-1 grid-cols-2 gap-4 sm:gap-6 md:grid-cols-4 xl:w-auto xl:border-l xl:border-purple-100 xl:pl-8">
            <button
              type="button"
              onClick={onOpenLogin}
              className="flex cursor-pointer items-start gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-purple-50/70"
            >
              <div className="mt-0.5 rounded-lg bg-purple-50 p-1.5 text-[#5B21B6]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold leading-tight text-slate-900">
                  Secure Cloud Infrastructure
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Isolated portals &amp; role access
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => scrollToId('eltnoy-solutions')}
              className="flex cursor-pointer items-start gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-emerald-50/60"
            >
              <div className="mt-0.5 rounded-lg bg-emerald-50 p-1.5 text-emerald-700">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold leading-tight text-slate-900">
                  User-Friendly Interface
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Built for teams &amp; admins
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => scrollToId('eltnoy-modules')}
              className="flex cursor-pointer items-start gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-indigo-50/60"
            >
              <div className="mt-0.5 rounded-lg bg-indigo-50 p-1.5 text-indigo-600">
                <Cog className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold leading-tight text-slate-900">
                  All-in-One Automation
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  ERP, LMS, Exam &amp; Live Meet
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenGrievance}
              className="flex cursor-pointer items-start gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-amber-50/60"
            >
              <div className="mt-0.5 rounded-lg bg-amber-50 p-1.5 text-amber-600">
                <BarChart2 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold leading-tight text-slate-900">
                  Dedicated 24×7 Support
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  IVR &amp; onboarding assistance
                </div>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Main Footer Directory — Deep Royal Purple/Indigo */}
      <div
        id="footer-contact"
        className="bg-gradient-to-br from-[#160A3F] via-[#231059] to-[#2F1578] py-10 px-4 text-xs text-purple-100/90 sm:px-6 lg:px-8"
      >
        <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          {/* Col 1: Brand */}
          <div className="space-y-3">
            <div className="inline-block rounded-xl bg-white px-3 py-1.5 shadow-sm">
              <BrandLogo compact />
            </div>
            <p className="text-xs leading-relaxed text-purple-200/90">
              ELTNOY Technology Pvt. Ltd. — One digital platform for NGO ERP, School ERP, LMS,
              Live Meet, and Online Examination across India.
            </p>
          </div>

          {/* Col 2: Solutions */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Platforms &amp; Solutions
            </h4>
            <ul className="space-y-1.5 text-purple-100/90">
              <li>
                <button type="button" onClick={() => scrollToId('eltnoy-solutions')} className="hover:text-white transition-colors cursor-pointer">
                  NGO ERP Management
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToId('eltnoy-solutions')} className="hover:text-white transition-colors cursor-pointer">
                  School &amp; Academy ERP
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToId('eltnoy-solutions')} className="hover:text-white transition-colors cursor-pointer">
                  LMS (Learning Management)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToId('eltnoy-solutions')} className="hover:text-white transition-colors cursor-pointer">
                  Live Meet &amp; Virtual Classroom
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToId('eltnoy-solutions')} className="hover:text-white transition-colors cursor-pointer">
                  Online Exam &amp; Assessment
                </button>
              </li>
            </ul>
          </div>

          {/* Col 3: Company & Careers */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Company &amp; Partners
            </h4>
            <ul className="space-y-1.5 text-purple-100/90">
              <li>
                <button type="button" onClick={() => scrollToId('about-eltnoy')} className="hover:text-white transition-colors cursor-pointer">
                  About ELTNOY Technology
                </button>
              </li>
              <li>
                <button type="button" onClick={() => scrollToId('eltnoy-partners')} className="hover:text-white transition-colors cursor-pointer">
                  Trusted Partner Portals
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToId('eltnoy-careers')}
                  className="inline-flex items-center gap-1.5 font-semibold text-amber-300 hover:text-amber-200 transition-colors cursor-pointer"
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>Careers (ELTNOY Team)</span>
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenLogin} className="hover:text-white transition-colors cursor-pointer">
                  Client / Organization Login
                </button>
              </li>
            </ul>
          </div>

          {/* Col 4: Contact Info */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Contact &amp; Support
            </h4>
            <div className="space-y-2 text-xs text-purple-100">
              <a
                href="tel:08062180615"
                className="flex items-center gap-2 font-bold text-white hover:text-amber-300 transition-colors"
              >
                <Phone className="h-4 w-4 text-amber-300 shrink-0" />
                <span>IVR Helpline: 08062180615</span>
              </a>
              <a
                href="mailto:support@eltnoy.com"
                className="flex items-center gap-2 font-medium text-purple-100 hover:text-white transition-colors"
              >
                <Mail className="h-4 w-4 text-purple-300 shrink-0" />
                <span>support@eltnoy.com</span>
              </a>
              <button
                type="button"
                onClick={onOpenGrievance}
                className="text-amber-300 hover:text-amber-200 transition-colors underline cursor-pointer"
              >
                Raise a Support Request
              </button>
            </div>
            <button
              type="button"
              onClick={scrollToTop}
              className="mt-3 flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/20 cursor-pointer"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              <span>Back to Top</span>
            </button>
          </div>
        </div>

        {/* Bottom copyright */}
        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-white/10 pt-4 text-[11px] text-purple-200/80 sm:flex-row">
          <span>© {new Date().getFullYear()} ELTNOY Technology Pvt. Ltd. All rights reserved.</span>
          <span>IVR: 08062180615 · support@eltnoy.com</span>
        </div>
      </div>
    </footer>
  );
};
