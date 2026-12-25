// Bilingual English / Hindi (EN/HI) translation architecture for Grow India NGO portal (BUG-002).
// Persists user selection across page navigation and browser refresh via localStorage.
import React, { createContext, useContext } from 'react';

export type NgoLang = 'en' | 'hi';

export const NGO_LANG_STORAGE_KEY = 'growindia_ngo_lang';

export function getStoredNgoLang(): NgoLang {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(NGO_LANG_STORAGE_KEY);
    if (saved === 'hi' || saved === 'en') return saved;
  } catch {
    // Ignore storage access errors in private browsing
  }
  return 'en';
}

export function setStoredNgoLang(lang: NgoLang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NGO_LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = lang === 'hi' ? 'hi' : 'en';
  }
}

export const NgoLangContext = createContext<NgoLang>('en');

export function useNgoLang(): NgoLang {
  return useContext(NgoLangContext);
}

const DICT: Record<string, { en: string; hi: string }> = {
  // Top bar & Header
  'top.registered': { en: 'A Registered Non-Profit Organization', hi: 'एक पंजीकृत गैर-लाभकारी संगठन' },
  'top.poweredBy': { en: 'Powered by', hi: 'द्वारा संचालित' },
  'header.latestUpdates': { en: 'Latest Updates', hi: 'ताज़ा अपडेट' },
  'header.liveMeet': { en: 'Live Meet', hi: 'लाइव मीट' },
  'header.memberLogin': { en: 'Member Login', hi: 'सदस्य लॉगिन' },
  'header.applyHub': { en: 'Apply Hub', hi: 'अप्लाई हब' },
  'header.donateNow': { en: 'Donate Now', hi: 'अभी दान करें' },
  'header.projects': { en: 'Projects', hi: 'प्रोजेक्ट्स' },
  'header.collaborate': { en: 'Collaborate With Us', hi: 'हमारे साथ जुड़ें' },
  'header.utilityTools': { en: 'Utility Tools', hi: 'यूटिलिटी टूल्स' },
  'header.studentLogin': { en: 'Student Login', hi: 'छात्र लॉगिन' },
  'header.volunteerLogin': { en: 'Volunteer Login', hi: 'स्वयंसेवक लॉगिन' },
  'header.searchPlaceholder': { en: 'Search scholarship, jobs, tools, 80G…', hi: 'छात्रवृत्ति, नौकरी, टूल्स, 80G खोजें…' },
  'header.searchGo': { en: 'Go', hi: 'खोजें' },
  'header.noSearchResults': {
    en: 'No matching page found. Try "scholarship", "apply hub", "utility tools", "internship", "donate", or "80G".',
    hi: 'कोई मिलान पृष्ठ नहीं मिला। "छात्रवृत्ति", "apply hub", "utility tools", "internship", "donate", या "80G" खोजें।',
  },

  // Login & Apply Dropdowns
  'menu.ngoMemberLogin': { en: 'NGO Member Login', hi: 'एनजीओ सदस्य लॉगिन' },
  'menu.ngoMemberLoginDesc': { en: 'Certificate, ID card, profile & password', hi: 'प्रमाणपत्र, आईडी कार्ड, प्रोफ़ाइल व पासवर्ड' },
  'menu.studentLogin': { en: 'Student / Candidate Login', hi: 'छात्र / अभ्यर्थी लॉगिन' },
  'menu.studentLoginDesc': { en: 'Dashboard, admit cards & results', hi: 'डैशबोर्ड, प्रवेश पत्र व परिणाम' },
  'menu.newOtr': { en: 'New Registration (OTR)', hi: 'नया पंजीकरण (OTR)' },
  'menu.newOtrDesc': { en: 'One-time registration for all forms', hi: 'सभी फ़ॉर्म के लिए एक बार पंजीकरण' },
  'menu.volunteerPortal': { en: 'Volunteer Login & Dashboard', hi: 'स्वयंसेवक लॉगिन व डैशबोर्ड' },
  'menu.volunteerPortalDesc': { en: 'ID card, tasks, hours & certificates', hi: 'आईडी कार्ड, कार्य, घंटे व प्रमाणपत्र' },
  'menu.allFormsHub': { en: 'All Forms & Live Charts Hub', hi: 'सभी फ़ॉर्म व लाइव चार्ट्स हब' },
  'menu.allFormsHubDesc': { en: 'All NGO forms & live stats in one place', hi: 'सभी एनजीओ फ़ॉर्म और लाइव आंकड़े एक जगह' },
  'menu.scholarshipExams': { en: 'Scholarship & Live Exams', hi: 'छात्रवृत्ति व लाइव परीक्षाएं' },
  'menu.scholarshipExamsDesc': { en: 'SHORYA2026 & scholarship applications', hi: 'SHORYA2026 व छात्रवृत्ति आवेदन' },
  'menu.freeEduSkill': { en: 'Free Education & Skill Form', hi: 'निःशुल्क शिक्षा व कौशल फ़ॉर्म' },
  'menu.freeEduSkillDesc': { en: 'Free coaching & skill development', hi: 'निःशुल्क कोचिंग व कौशल विकास' },
  'menu.jobForm': { en: 'Job & Recruitment Form', hi: 'नौकरी व भर्ती फ़ॉर्म' },
  'menu.jobFormDesc': { en: 'Active vacancies & career portal', hi: 'सक्रिय रिक्तियां व करियर पोर्टल' },
  'menu.volunteerMemberReg': { en: 'Volunteer & Member Registration', hi: 'स्वयंसेवक व सदस्य पंजीकरण' },
  'menu.volunteerMemberRegDesc': { en: 'Join as volunteer or official member', hi: 'स्वयंसेवक या आधिकारिक सदस्य बनें' },
  'menu.freeUtilityTools': { en: 'Free Form Utility Tools', hi: 'निःशुल्क फ़ॉर्म यूटिलिटी टूल्स' },
  'menu.freeUtilityToolsDesc': { en: 'Photo/Signature resizer, PDF, Age & CGPA', hi: 'फ़ोटो/हस्ताक्षर रिसाइज़र, PDF, आयु व CGPA' },

  // Hero & Impact
  'hero.eduForAll': { en: 'Education for All', hi: 'सबके लिए शिक्षा' },
  'hero.skillDev': { en: 'Skill Development', hi: 'कौशल विकास' },
  'hero.womenEmp': { en: 'Women Empowerment', hi: 'महिला सशक्तिकरण' },
  'hero.socialWelfare': { en: 'Social Welfare', hi: 'समाज कल्याण' },
  'hero.pauseSlider': { en: 'Pause slideshow', hi: 'स्लाइडशो रोकें' },
  'hero.playSlider': { en: 'Play slideshow', hi: 'स्लाइडशो चलाएं' },

  'impact.title1': { en: 'Our Impact', hi: 'हमारा प्रभाव' },
  'impact.title2': { en: 'Milestones', hi: 'प्रमुख उपलब्धियां' },
  'impact.liveCounter': { en: 'Live Portal Counter', hi: 'लाइव पोर्टल काउंटर' },
  'impact.activeForms': { en: 'Active Forms', hi: 'सक्रिय फ़ॉर्म' },
  'impact.verifiedVolunteers': { en: 'Verified Volunteers', hi: 'सत्यापित स्वयंसेवक' },
  'impact.projects': { en: 'Projects', hi: 'प्रोजेक्ट्स' },
  'impact.publishedNotices': { en: 'Published Notices', hi: 'प्रकाशित सूचनाएं' },

  // Promo cards
  'card.scholarshipTitle': { en: 'Apply for Scholarship Test', hi: 'छात्रवृत्ति परीक्षा के लिए आवेदन करें' },
  'card.scholarshipDesc': { en: 'Merit-based support for deserving students across India.', hi: 'भारत भर के मेधावी छात्रों के लिए योग्यता-आधारित सहायता।' },
  'card.applyNow': { en: 'Apply Now', hi: 'अभी आवेदन करें' },
  'card.recruitmentTitle': { en: 'Recruitment & Job Opportunities', hi: 'भर्ती और नौकरी के अवसर' },
  'card.recruitmentDesc': { en: 'Explore career, coordinator, and educator openings with us.', hi: 'हमारे साथ करियर, समन्वयक और शिक्षक रिक्तियों को देखें।' },
  'card.viewOpenings': { en: 'View Openings', hi: 'रिक्तियां देखें' },
  'card.volunteerTitle': { en: 'Become a Volunteer', hi: 'स्वयंसेवक बनें' },
  'card.volunteerDesc': { en: 'Join our mission and make a real difference on the ground.', hi: 'हमारे मिशन से जुड़ें और समाज में वास्तविक बदलाव लाएं।' },
  'card.joinNow': { en: 'Join Now', hi: 'अभी जुड़ें' },

  // Focus Areas & Homepage Sections
  'section.focusAreas': { en: 'Our Focus Areas', hi: 'हमारे प्रमुख कार्यक्षेत्र' },
  'section.focusSubtitle': { en: 'Comprehensive initiatives for inclusive and sustainable development.', hi: 'समावेशी और सतत विकास के लिए व्यापक पहल।' },
  'section.successStories': { en: 'Success Stories', hi: 'सफलता की कहानियां' },
  'section.presence': { en: 'Our Presence Across India', hi: 'भारत भर में हमारी उपस्थिति' },
  'section.viewCoverage': { en: 'View Coverage', hi: 'विस्तार देखें' },
  'section.viewAll': { en: 'View All', hi: 'सभी देखें' },
  'section.ourTeam': { en: 'Our Team', hi: 'हमारी टीम' },
  'section.teamSubtitle': { en: 'Dedicated leadership and executive members driving our mission.', hi: 'हमारे मिशन को आगे बढ़ाने वाला समर्पित नेतृत्व और कार्यकारिणी सदस्य।' },
  'section.aboutOrg': { en: 'About', hi: 'हमारे बारे में —' },
  'section.majorProjects': { en: 'Our Major Projects', hi: 'हमारे प्रमुख प्रोजेक्ट्स' },
  'section.photoGallery': { en: 'Photo Gallery', hi: 'फ़ोटो गैलरी' },
  'section.donateHeadline': { en: "Support a Child's Education Today!", hi: 'आज ही एक बच्चे की शिक्षा में सहयोग करें!' },
  'section.donateSubtitle': { en: "Your small contribution can create a big change in someone's life.", hi: 'आपका छोटा सा योगदान किसी के जीवन में बड़ा बदलाव ला सकता है।' },
  'section.sponsorStudent': { en: 'Sponsor a Student', hi: 'छात्र को प्रायोजित करें' },
  'section.partnerWithUs': { en: 'Partner With Us', hi: 'हमारे साथ भागीदार बनें' },

  // Footer
  'footer.tagline': { en: 'Building an Educated, Skilled and Compassionate India', hi: 'एक शिक्षित, कुशल और संवेदनशील भारत का निर्माण' },
  'footer.quickLinks': { en: 'Quick Links', hi: 'त्वरित लिंक' },
  'footer.forBeneficiaries': { en: 'For Beneficiaries', hi: 'लाभार्थियों के लिए' },
  'footer.connectWithUs': { en: 'Connect With Us', hi: 'हमसे जुड़ें' },
  'footer.followUs': { en: 'Follow Us', hi: 'हमें फ़ॉलो करें' },
  'footer.allRights': { en: 'All Rights Reserved.', hi: 'सर्वाधिकार सुरक्षित।' },
  'footer.home': { en: 'Home', hi: 'मुख्य पृष्ठ' },
  'footer.about': { en: 'About Us', hi: 'हमारे बारे में' },
  'footer.programs': { en: 'Programs', hi: 'कार्यक्रम' },
  'footer.scholarships': { en: 'Scholarships', hi: 'छात्रवृत्ति' },
  'footer.privacy': { en: 'Privacy Policy', hi: 'गोपनीयता नीति' },
  'footer.applyScholarship': { en: 'Apply for Scholarship', hi: 'छात्रवृत्ति आवेदन' },
  'footer.jobOpportunities': { en: 'Job Opportunities', hi: 'नौकरी के अवसर' },
  'footer.volunteerReg': { en: 'Volunteer Registration', hi: 'स्वयंसेवक पंजीकरण' },
  'footer.studentLoginForms': { en: 'Student Login & Download Forms', hi: 'छात्र लॉगिन व फ़ॉर्म डाउनलोड' },
  'footer.verifyCert': { en: 'Verify Certificate', hi: 'प्रमाणपत्र सत्यापित करें' },

  // Common Subpage / Form / Modal labels
  'common.backHome': { en: 'Back to Home', hi: 'मुख्य पृष्ठ पर लौटें' },
  'common.loading': { en: 'Loading section…', hi: 'लोड हो रहा है…' },
  'common.close': { en: 'Close', hi: 'बंद करें' },
  'common.submit': { en: 'Submit', hi: 'जमा करें' },
  'common.submitting': { en: 'Submitting…', hi: 'जमा हो रहा है…' },
  'common.teamProfile': { en: 'Team Member Profile', hi: 'टीम सदस्य प्रोफ़ाइल' },
  'common.watchVideo': { en: 'Watch Full Video', hi: 'पूरा वीडियो देखें' },
  'common.whatsapp': { en: 'WhatsApp', hi: 'व्हाट्सएप' },
  'common.routeNotFound': {
    en: 'The requested page was not found. Showing the Home page instead.',
    hi: 'अनुरोधित पृष्ठ नहीं मिला। आपको मुख्य पृष्ठ दिखाया जा रहा है।',
  },
};

export function tNgo(lang: NgoLang, key: string, fallback?: string): string {
  const entry = DICT[key];
  if (entry) return entry[lang] || entry.en;
  return fallback ?? key;
}
