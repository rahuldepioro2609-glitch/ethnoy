// Automatic language mapping and UI localization for ELTNOY Online Exam Runner.
// When a candidate selects a paper language in their application form, the online exam
// automatically converts its interface (and bilingual `English || Translated` question text
// when present) into that language.
import type { Language } from './languageLogic';

export function mapPaperLanguageToAppLanguage(languageMedium?: string | null): Language {
  const normalized = String(languageMedium || '').trim().toLowerCase();
  if (!normalized) return 'English';
  if (normalized.includes('hindi') || normalized.includes('हिन्दी') || normalized.includes('हिंदी')) return 'Hindi';
  if (normalized.includes('kannada') || normalized.includes('ಕನ್ನಡ')) return 'Kannada';
  if (normalized.includes('bengali') || normalized.includes('বাংলা')) return 'Bengali';
  if (normalized.includes('marathi') || normalized.includes('मराठी')) return 'Marathi';
  return 'English';
}

export function formatPaperLanguageLabel(languageMedium?: string | null): string {
  const raw = String(languageMedium || '').trim();
  if (!raw) return 'English';
  const mapped = mapPaperLanguageToAppLanguage(raw);
  if (raw.toLowerCase().includes('bilingual')) return 'Bilingual (English + Hindi)';
  switch (mapped) {
    case 'Hindi':
      return 'हिन्दी (Hindi)';
    case 'Kannada':
      return 'ಕನ್ನಡ (Kannada)';
    case 'Bengali':
      return 'বাংলা (Bengali)';
    case 'Marathi':
      return 'मराठी (Marathi)';
    default:
      return raw;
  }
}

/**
 * Supports bilingual question/option strings authored as `English text || Local language text`.
 * If a non-English language is active and a `||` separator is present, shows the localized part
 * (or both when Regional Bilingual is selected). Plain single-language text is returned as-is.
 */
export function localizeExamText(text: string, languageMedium?: string | null): string {
  if (!text || !text.includes('||')) return text;
  const parts = text.split('||').map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return text;
  const normalized = String(languageMedium || '').trim().toLowerCase();
  if (normalized.includes('bilingual')) return `${parts[0]} / ${parts[1]}`;
  const lang = mapPaperLanguageToAppLanguage(languageMedium);
  return lang === 'English' ? parts[0] : parts[1];
}

export interface OnlineExamUiStrings {
  paperLanguage: string;
  preparingExam: string;
  question: string;
  marks: string;
  saving: string;
  allSaved: string;
  allSavedAt: (time: string) => string;
  notSavedYet: string;
  lowTimeWarning: string;
  criticalTimeWarning: string;
  clockUnsyncedWarning: string;
  examSubmitted: string;
  examAlreadySubmitted: string;
  scoreLabel: string;
  correctLabel: string;
  checkStatus: string;
  checking: string;
  retrySubmission: string;
  submitExam: string;
  submitting: string;
  retrying: (attempt: number, max: number) => string;
  close: string;
  closeConfirm: string;
}

const EXAM_UI: Record<Language, OnlineExamUiStrings> = {
  English: {
    paperLanguage: 'Paper Language',
    preparingExam: 'Preparing your secure exam…',
    question: 'Question',
    marks: 'mark(s)',
    saving: 'Saving…',
    allSaved: 'All answers saved.',
    allSavedAt: (time) => `All answers saved at ${time}.`,
    notSavedYet: 'Your latest answers are not saved yet.',
    lowTimeWarning: 'Less than 5 minutes remaining.',
    criticalTimeWarning: 'Less than 1 minute remaining. Your answers will be submitted automatically when time runs out.',
    clockUnsyncedWarning: 'The timer could not be synchronized with the server. Answers are saved as you go; submit before your exam time ends.',
    examSubmitted: 'Exam submitted',
    examAlreadySubmitted: 'Exam already submitted',
    scoreLabel: 'Score',
    correctLabel: 'correct',
    checkStatus: 'Check status',
    checking: 'Checking…',
    retrySubmission: 'Retry submission',
    submitExam: 'Submit exam',
    submitting: 'Submitting…',
    retrying: (attempt, max) => `Retrying (${attempt}/${max})…`,
    close: 'Close',
    closeConfirm: 'Your submission is still being sent. Close anyway? If it does not arrive, your last saved answers may be scored automatically.',
  },
  Hindi: {
    paperLanguage: 'पेपर भाषा',
    preparingExam: 'आपकी सुरक्षित ऑनलाइन परीक्षा तैयार की जा रही है…',
    question: 'प्रश्न',
    marks: 'अंक',
    saving: 'सहेजा जा रहा है…',
    allSaved: 'सभी उत्तर सहेजे गए हैं।',
    allSavedAt: (time) => `सभी उत्तर ${time} पर सहेजे गए।`,
    notSavedYet: 'आपके नवीनतम उत्तर अभी सहेजे नहीं गए हैं।',
    lowTimeWarning: '5 मिनट से कम समय शेष है।',
    criticalTimeWarning: '1 मिनट से कम समय शेष है। समय समाप्त होते ही आपके उत्तर स्वतः जमा हो जाएंगे।',
    clockUnsyncedWarning: 'टाइमर सर्वर से सिंक नहीं हो सका। उत्तर सहेजे जा रहे हैं; समय समाप्त होने से पहले परीक्षा जमा करें।',
    examSubmitted: 'परीक्षा सफलतापूर्वक जमा हो गई',
    examAlreadySubmitted: 'परीक्षा पहले ही जमा की जा चुकी है',
    scoreLabel: 'अंक',
    correctLabel: 'सही उत्तर',
    checkStatus: 'स्थिति जांचें',
    checking: 'जांच हो रही है…',
    retrySubmission: 'पुनः जमा करें',
    submitExam: 'परीक्षा जमा करें',
    submitting: 'जमा हो रहा है…',
    retrying: (attempt, max) => `पुनः प्रयास (${attempt}/${max})…`,
    close: 'बंद करें',
    closeConfirm: 'आपका उत्तर अभी जमा हो रहा है। क्या आप वाकई बंद करना चाहते हैं?',
  },
  Kannada: {
    paperLanguage: 'ಪ್ರಶ್ನೆಪತ್ರಿಕೆ ಭಾಷೆ',
    preparingExam: 'ನಿಮ್ಮ ಸುರಕ್ಷಿತ ಪರೀಕ್ಷೆಯನ್ನು ಸಿದ್ಧಪಡಿಸಲಾಗುತ್ತಿದೆ…',
    question: 'ಪ್ರಶ್ನೆ',
    marks: 'ಅಂಕ(ಗಳು)',
    saving: 'ಉಳಿಸಲಾಗುತ್ತಿದೆ…',
    allSaved: 'ಎಲ್ಲಾ ಉತ್ತರಗಳನ್ನು ಉಳಿಸಲಾಗಿದೆ.',
    allSavedAt: (time) => `ಎಲ್ಲಾ ಉತ್ತರಗಳನ್ನು ${time} ಕ್ಕೆ ಉಳಿಸಲಾಗಿದೆ.`,
    notSavedYet: 'ನಿಮ್ಮ ಇತ್ತೀಚಿನ ಉತ್ತರಗಳನ್ನು ಇನ್ನೂ ಉಳಿಸಲಾಗಿಲ್ಲ.',
    lowTimeWarning: '5 ನಿಮಿಷಗಳಿಗಿಂತ ಕಡಿಮೆ ಸಮಯ ಬಾಕಿ ಇದೆ.',
    criticalTimeWarning: '1 ನಿಮಿಷಕ್ಕಿಂತ ಕಡಿಮೆ ಸಮಯ ಬಾಕಿ ಇದೆ. ಸಮಯ ಮುಗಿದಾಗ ನಿಮ್ಮ ಉತ್ತರಗಳು ಸ್ವಯಂಚಾಲಿತವಾಗಿ ಸಲ್ಲಿಸಲ್ಪಡುತ್ತವೆ.',
    clockUnsyncedWarning: 'ಟೈಮರ್ ಅನ್ನು ಸರ್ವರ್‌ನೊಂದಿಗೆ ಸಿಂಕ್ ಮಾಡಲಾಗಲಿಲ್ಲ. ಸಮಯ ಮುಗಿಯುವ ಮೊದಲು ಸಲ್ಲಿಸಿ.',
    examSubmitted: 'ಪರೀಕ್ಷೆ ಸಲ್ಲಿಸಲಾಗಿದೆ',
    examAlreadySubmitted: 'ಪರೀಕ್ಷೆಯನ್ನು ಈಗಾಗಲೇ ಸಲ್ಲಿಸಲಾಗಿದೆ',
    scoreLabel: 'ಅಂಕಗಳು',
    correctLabel: 'ಸರಿ',
    checkStatus: 'ಸ್ಥಿತಿ ಪರಿಶೀಲಿಸಿ',
    checking: 'ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…',
    retrySubmission: 'ಮತ್ತೆ ಸಲ್ಲಿಸಿ',
    submitExam: 'ಪರೀಕ್ಷೆ ಸಲ್ಲಿಸಿ',
    submitting: 'ಸಲ್ಲಿಸಲಾಗುತ್ತಿದೆ…',
    retrying: (attempt, max) => `ಮರುಪ್ರಯತ್ನ (${attempt}/${max})…`,
    close: 'ಮುಚ್ಚಿ',
    closeConfirm: 'ನಿಮ್ಮ ಸಲ್ಲಿಕೆ ಇನ್ನೂ ನಡೆಯುತ್ತಿದೆ. ಆದರೂ ಮುಚ್ಚಬೇಕೆ?',
  },
  Bengali: {
    paperLanguage: 'প্রশ্নপত্রের ভাষা',
    preparingExam: 'আপনার নিরাপদ পরীক্ষা প্রস্তুত করা হচ্ছে…',
    question: 'প্রশ্ন',
    marks: 'নম্বর',
    saving: 'সংরক্ষণ করা হচ্ছে…',
    allSaved: 'সব উত্তর সংরক্ষিত হয়েছে।',
    allSavedAt: (time) => `সব উত্তর ${time}-এ সংরক্ষিত হয়েছে।`,
    notSavedYet: 'আপনার সাম্প্রতিক উত্তর এখনো সংরক্ষিত হয়নি।',
    lowTimeWarning: '৫ মিনিটের কম সময় বাকি আছে।',
    criticalTimeWarning: '১ মিনিটের কম সময় বাকি আছে। সময় শেষ হলে উত্তর স্বয়ংক্রিয়ভাবে জমা হয়ে যাবে।',
    clockUnsyncedWarning: 'সার্ভারের সাথে টাইমার সিঙ্ক করা যায়নি। সময় শেষ হওয়ার আগে জমা দিন।',
    examSubmitted: 'পরীক্ষা জমা দেওয়া হয়েছে',
    examAlreadySubmitted: 'পরীক্ষা আগেই জমা দেওয়া হয়েছে',
    scoreLabel: 'স্কোর',
    correctLabel: 'সঠিক',
    checkStatus: 'অবস্থা দেখুন',
    checking: 'যাচাই হচ্ছে…',
    retrySubmission: 'আবার জমা দিন',
    submitExam: 'পরীক্ষা জমা দিন',
    submitting: 'জমা হচ্ছে…',
    retrying: (attempt, max) => `পুনঃচেষ্টা (${attempt}/${max})…`,
    close: 'বন্ধ করুন',
    closeConfirm: 'আপনার উত্তর এখনো জমা হচ্ছে। তবুও বন্ধ করবেন?',
  },
  Marathi: {
    paperLanguage: 'प्रश्नपत्रिका भाषा',
    preparingExam: 'तुमची सुरक्षित ऑनलाइन परीक्षा तयार केली जात आहे…',
    question: 'प्रश्न',
    marks: 'गुण',
    saving: 'जतन केले जात आहे…',
    allSaved: 'सर्व उत्तरे जतन केली आहेत.',
    allSavedAt: (time) => `सर्व उत्तरे ${time} वाजता जतन केली.`,
    notSavedYet: 'तुमची नवीन उत्तरे अद्याप जतन झालेली नाहीत.',
    lowTimeWarning: '५ मिनिटांपेक्षा कमी वेळ शिल्लक आहे.',
    criticalTimeWarning: '१ मिनिटापेक्षा कमी वेळ शिल्लक आहे. वेळ संपताच तुमची उत्तरे आपोआप सादर होतील.',
    clockUnsyncedWarning: 'टायमर सर्व्हरशी सिंक होऊ शकला नाही. वेळ संपण्यापूर्वी परीक्षा सादर करा.',
    examSubmitted: 'परीक्षा यशस्वीरित्या सादर झाली',
    examAlreadySubmitted: 'परीक्षा आधीच सादर झाली आहे',
    scoreLabel: 'गुण',
    correctLabel: 'बरोबर',
    checkStatus: 'स्थिती तपासा',
    checking: 'तपासत आहे…',
    retrySubmission: 'पुन्हा सादर करा',
    submitExam: 'परीक्षा सादर करा',
    submitting: 'सादर होत आहे…',
    retrying: (attempt, max) => `पुन्हा प्रयत्न (${attempt}/${max})…`,
    close: 'बंद करा',
    closeConfirm: 'तुमचे उत्तर अद्याप सादर होत आहे. तरीही बंद करायचे का?',
  },
};

export function getOnlineExamUi(languageMedium?: string | null): OnlineExamUiStrings {
  return EXAM_UI[mapPaperLanguageToAppLanguage(languageMedium)];
}
