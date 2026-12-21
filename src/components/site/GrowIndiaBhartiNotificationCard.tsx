import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  IndianRupee,
  MapPin,
  Phone,
  Users,
} from 'lucide-react';

export const GROW_INDIA_BHARTI_PDF_URL = '/assets/GROW_INDIA_Bharti_Notification_2026.pdf';

interface GrowIndiaBhartiNotificationCardProps {
  onApply?: () => void;
  defaultExpanded?: boolean;
}

export const GrowIndiaBhartiNotificationCard: React.FC<GrowIndiaBhartiNotificationCardProps> = ({
  onApply,
  defaultExpanded = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  return (
    <section
      id="bharti-notification-2026"
      className="overflow-hidden rounded-3xl border-2 border-emerald-200 bg-white shadow-md"
    >
      {/* Top Official Header Ribbon */}
      <div className="bg-gradient-to-r from-[#0B2545] via-[#134E4A] to-[#087A35] px-5 py-4 text-white sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-xs">
              NEW · OFFICIAL NOTICE
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
              विज्ञापन क्रमांक: GROW/MP/2026/01
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-200">
              दिनांक: 05/12/2026
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-0.5 text-[11px] font-black text-[#0B2545]">
            <Users className="h-3.5 w-3.5" /> कुल पद: 450
          </span>
        </div>

        <h2 className="mt-2.5 text-lg font-black leading-snug sm:text-xl">
          भर्ती विज्ञापन – 2026 (परियोजना आधारित) · ब्लॉक एवं जिला कोऑर्डिनेटर
        </h2>
        <p className="mt-1 text-xs font-medium text-emerald-100 sm:text-sm">
          GROW INDIA Education and Social Welfare Foundation · कार्यक्षेत्र: मध्य प्रदेश – चंबल एवं ग्वालियर संभाग
        </p>
      </div>

      {/* Key Highlights Strip */}
      <div className="grid gap-3 border-b border-slate-100 bg-emerald-50/40 p-4 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
        <div className="rounded-2xl border border-emerald-200 bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <MapPin className="h-3.5 w-3.5 text-[#087A35]" /> ब्लॉक कोऑर्डिनेटर
          </p>
          <p className="mt-1 text-sm font-black text-[#0B2545]">10 पद / ब्लॉक · ₹12,000–15,000</p>
          <p className="text-[11px] font-medium text-slate-600">योग्यता: 12वीं उत्तीर्ण + कंप्यूटर ज्ञान</p>
        </div>

        <div className="rounded-2xl border border-blue-200 bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <MapPin className="h-3.5 w-3.5 text-[#1D4ED8]" /> जिला कोऑर्डिनेटर
          </p>
          <p className="mt-1 text-sm font-black text-[#0B2545]">5 पद / जिला · ₹15,000–20,000</p>
          <p className="text-[11px] font-medium text-slate-600">योग्यता: स्नातक (किसी भी विषय में) + कंप्यूटर</p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <Calendar className="h-3.5 w-3.5 text-[#EA580C]" /> महत्वपूर्ण तिथियाँ
          </p>
          <p className="mt-1 text-sm font-black text-[#0B2545]">15/12/2026 – 15/01/2027</p>
          <p className="text-[11px] font-medium text-slate-600">आयु सीमा: 18 – 40 वर्ष (01/01/2026)</p>
        </div>

        <div className="rounded-2xl border border-purple-200 bg-white p-3">
          <p className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
            <IndianRupee className="h-3.5 w-3.5 text-[#7C3AED]" /> आवेदन शुल्क (ऑनलाइन)
          </p>
          <p className="mt-1 text-sm font-black text-[#0B2545]">UR / OBC: ₹400 · SC / ST: ₹350</p>
          <p className="text-[11px] font-medium text-slate-600">केवल ऑनलाइन आवेदन · एक व्यक्ति एक पद</p>
        </div>
      </div>

      {/* Action Buttons Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={GROW_INDIA_BHARTI_PDF_URL}
            target="_blank"
            rel="noopener noreferrer"
            download="GROW_INDIA_Bharti_Notification_2026.pdf"
            className="inline-flex items-center gap-2 rounded-full bg-[#B91C1C] px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-[#991B1B]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Official Notification PDF (6 Pages)</span>
          </a>

          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#0B2545]/25 bg-slate-50 px-4 py-2 text-xs font-extrabold text-[#0B2545] transition hover:bg-slate-100"
          >
            <FileText className="h-3.5 w-3.5 text-[#1D4ED8]" />
            <span>{expanded ? 'अधिसूचना संक्षिप्त करें' : 'पूरी अधिसूचना पढ़ें (Full Circular)'}</span>
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {onApply && (
            <button
              type="button"
              onClick={onApply}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A] px-5 py-2 text-xs font-black text-white shadow-sm transition hover:brightness-105"
            >
              <span>Apply Online Now</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <a
          href="tel:9424487905"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-[#087A35]"
        >
          <Phone className="h-3.5 w-3.5 text-[#087A35]" />
          <span>हेल्पलाइन / WhatsApp: 9424487905</span>
        </a>
      </div>

      {/* Expandable Full 6-Page Official Hindi Circular */}
      {expanded && (
        <div className="space-y-5 border-t border-slate-200 bg-slate-50/70 px-5 py-5 text-xs leading-relaxed text-slate-700 sm:px-6">
          {/* प्रस्तावना */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-black text-[#0B2545]">प्रस्तावना</h3>
            <p className="mt-1.5">
              ग्रो इंडिया एजुकेशन एंड सोशल वेलफेयर फाउंडेशन (GROW INDIA Education and Social Welfare Foundation) द्वारा
              मध्य प्रदेश के चंबल एवं ग्वालियर संभाग में संचालित कार्यों के सुचारु संचालन हेतु निम्नलिखित पदों पर योग्य,
              उत्साही एवं समाजसेवा की भावना रखने वाले भारतीय नागरिकों से <strong>केवल ऑनलाइन आवेदन</strong> आमंत्रित किए जाते हैं।
              यह भर्ती <strong>परियोजना आधारित</strong> है। संस्था का उद्देश्य शिक्षा, सशक्तिकरण और समाज सेवा के माध्यम से
              ग्रामीण क्षेत्रों में सकारात्मक बदलाव लाना है।
            </p>
          </div>

          {/* 1. पदों का विवरण */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <h3 className="text-sm font-black text-[#0B2545]">1. पदों का विवरण एवं शैक्षणिक योग्यता</h3>
            <div className="mt-2.5 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="bg-[#0B2545] text-white">
                    <th className="border border-slate-200 px-3 py-2">क्र.सं.</th>
                    <th className="border border-slate-200 px-3 py-2">पद का नाम</th>
                    <th className="border border-slate-200 px-3 py-2">पद संख्या</th>
                    <th className="border border-slate-200 px-3 py-2">मानदेय (प्रति माह)</th>
                    <th className="border border-slate-200 px-3 py-2">आवश्यक योग्यता</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-white">
                    <td className="border border-slate-200 px-3 py-2 font-bold">1</td>
                    <td className="border border-slate-200 px-3 py-2 font-bold text-[#0B2545]">ब्लॉक कोऑर्डिनेटर (Block Co-ordinator)</td>
                    <td className="border border-slate-200 px-3 py-2">10 पद (प्रत्येक ब्लॉक में)</td>
                    <td className="border border-slate-200 px-3 py-2 font-bold text-emerald-700">₹ 12,000 – 15,000</td>
                    <td className="border border-slate-200 px-3 py-2">12वीं उत्तीर्ण, कंप्यूटर का ज्ञान, स्थानीय क्षेत्र की जानकारी तथा समाजसेवा की भावना</td>
                  </tr>
                  <tr className="bg-slate-50/70">
                    <td className="border border-slate-200 px-3 py-2 font-bold">2</td>
                    <td className="border border-slate-200 px-3 py-2 font-bold text-[#0B2545]">जिला कोऑर्डिनेटर (District Co-ordinator)</td>
                    <td className="border border-slate-200 px-3 py-2">5 पद (प्रत्येक जिले में)</td>
                    <td className="border border-slate-200 px-3 py-2 font-bold text-emerald-700">₹ 15,000 – 20,000</td>
                    <td className="border border-slate-200 px-3 py-2">स्नातक (किसी भी विषय में), कंप्यूटर का ज्ञान, सामाजिक कार्यों में रुचि, नेतृत्व एवं संचार कौशल</td>
                  </tr>
                  <tr className="bg-emerald-50 font-black text-[#0B2545]">
                    <td colSpan={2} className="border border-slate-200 px-3 py-2 text-right">कुल पद</td>
                    <td colSpan={3} className="border border-slate-200 px-3 py-2">450 (संबंधित ब्लॉक / जिला)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* 2 & 3. आयु सीमा, चयन प्रक्रिया, आवेदन शुल्क */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-black text-[#0B2545]">2. आयु सीमा (01 जनवरी 2026 की स्थिति में)</h3>
              <ul className="mt-2 space-y-1">
                <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087A35]" /> <span><strong>न्यूनतम आयु:</strong> 18 वर्ष | <strong>अधिकतम आयु:</strong> 40 वर्ष</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087A35]" /> <span>आरक्षित वर्गों को संगठन के नियमानुसार आयु सीमा में छूट प्रदान की जाएगी।</span></li>
                <li className="flex items-start gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#087A35]" /> <span>आवेदक भारत का नागरिक होना चाहिए एवं केवल एक पद के लिए आवेदन कर सकता है।</span></li>
              </ul>

              <h3 className="mt-4 text-sm font-black text-[#0B2545]">3. चयन प्रक्रिया</h3>
              <ol className="mt-1.5 list-decimal space-y-1 pl-5">
                <li>आवेदन की स्क्रीनिंग</li>
                <li>लिखित / प्रायोगिक परीक्षा</li>
                <li>साक्षात्कार (दो चरणों में Interview प्रक्रिया)</li>
                <li>दस्तावेज सत्यापन</li>
                <li>अंतिम चयन एवं नियुक्ति</li>
              </ol>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-black text-[#0B2545]">4. आवेदन शुल्क एवं महत्वपूर्ण तिथियाँ</h3>
              <ul className="mt-2 space-y-1">
                <li><strong>सामान्य (UR) / अन्य पिछड़ा वर्ग (OBC):</strong> ₹ 400/- (केवल ऑनलाइन)</li>
                <li><strong>अनुसूचित जाति (SC) / अनुसूचित जनजाति (ST):</strong> ₹ 350/- (केवल ऑनलाइन)</li>
                <li><strong>आवेदन प्रारंभ:</strong> 15/12/2026 | <strong>अंतिम तिथि:</strong> 15/01/2027</li>
                <li><strong>साक्षात्कार एवं परिणाम:</strong> www.growindiango.org पर बाद में सूचित किया जाएगा</li>
              </ul>

              <h3 className="mt-4 text-sm font-black text-[#0B2545]">5. आवश्यक दस्तावेज (स्कैन / फोटो)</h3>
              <ul className="mt-1.5 grid grid-cols-1 gap-1 sm:grid-cols-2">
                <li>• शैक्षणिक योग्यता प्रमाण पत्र (अनिवार्य)</li>
                <li>• आयु प्रमाण पत्र (अनिवार्य)</li>
                <li>• जाति प्रमाण पत्र (आरक्षण हेतु)</li>
                <li>• निवास प्रमाण पत्र (अनिवार्य)</li>
                <li>• पासपोर्ट साइज फोटो (अनिवार्य)</li>
                <li>• अनुभव प्रमाण पत्र (यदि हो)</li>
              </ul>
            </div>
          </div>

          {/* 6. संपर्क एवं आवश्यक निर्देश */}
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <h3 className="text-sm font-black text-[#0B2545]">आवश्यक निर्देश एवं आधिकारिक संपर्क</h3>
            <p className="mt-1">
              केवल ऑनलाइन आवेदन (<strong>www.growindiango.org</strong>) स्वीकार किए जाएँगे। डाक / ईमेल / हस्तलिखित आवेदन
              मान्य नहीं होंगे। फॉर्म जमा करने के बाद प्रिंटआउट सुरक्षित रखें। किसी भी जानकारी हेतु संपर्क करें:{' '}
              <strong>growindia.ngo@gmail.com</strong> · WhatsApp: <strong>9424487905</strong>.
            </p>
          </div>
        </div>
      )}
    </section>
  );
};
