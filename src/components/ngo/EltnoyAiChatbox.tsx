import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, X, Sparkles, Trash2, Loader2, MessageSquareText, Minimize2 } from 'lucide-react';
import { apiRequest } from '../../api';

interface EltnoyAiChatboxProps {
  mode?: 'ngo-dashboard' | 'public-website';
  instituteCode?: string;
  instituteName?: string;
  onNavigateSection?: (sectionId: string) => void;
  onNavigatePath?: (path: string) => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  source?: string;
}

const NGO_QUICK_PROMPTS = [
  'CSR proposal draft banao',
  '80G & 12A compliance checklist',
  'Blood camp budget & plan',
  'Donor thank-you message in Hindi',
  'Cloud Storage & Marketing plans',
];

const PUBLIC_QUICK_PROMPTS = [
  'ELTNOY ERP features & pricing',
  'NGO Dashboard & AI Mentor',
  'Free Demo kaise book karein?',
  'Live Meet & e-Class details',
  'Utility Tools (PDF / JPG)',
];

export const EltnoyAiChatbox: React.FC<EltnoyAiChatboxProps> = ({
  mode = 'ngo-dashboard',
  instituteCode = 'default',
  instituteName = 'ELTNOY Technology',
  onNavigateSection,
  onNavigatePath,
}) => {
  const isPublic = mode === 'public-website';
  const storageKey = isPublic
    ? 'eltnoy_ai_chatbox_public_site'
    : `eltnoy_ai_chatbox_${instituteCode || 'default'}`;
  const quickPrompts = isPublic ? PUBLIC_QUICK_PROMPTS : NGO_QUICK_PROMPTS;

  const [isOpen, setIsOpen] = useState(false);
  const [language, setLanguage] = useState<'Hinglish' | 'Hindi' | 'English'>('Hinglish');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [
      {
        id: 'welcome-1',
        role: 'assistant',
        text: isPublic
          ? 'Namaste! Main hoon ELTNOY AI Assistant (eltnoy.com). Aap mujhse NGO/School/College ERP, Online Exam Portal, Live Meet, AI Mentor, Utility Tools, ya Free Demo & Pricing ke baare mein kuch bhi pooch sakte hain.'
          : `Namaste! Main hoon ELTNOY AI Mentor (${instituteName || 'NGO Workspace'} ke liye). Aap mujhse CSR proposal, 80G/12A compliance, Blood Camp planning, donor messages, P&L reports, ya ELTNOY services ke baare mein kuch bhi pooch sakte hain.`,
        timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
        source: 'welcome',
      },
    ];
  });

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, sending]);

  useEffect(() => {
    const handleOpenChat = () => setIsOpen(true);
    window.addEventListener('eltnoy:open-ai-chat', handleOpenChat);
    return () => window.removeEventListener('eltnoy:open-ai-chat', handleOpenChat);
  }, []);

  const sendMessage = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || sending) return;

    const nowTime = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: nowTime,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!textOverride) setInput('');
    setSending(true);

    try {
      const endpoint = isPublic ? '/api/public/eltnoy-ai/chat' : '/api/ngo/admin/ai-mentor/chat';
      const res = await apiRequest<{ reply?: string; source?: string; model?: string }>(
        endpoint,
        {
          method: 'POST',
          body: JSON.stringify({
            message: trimmed,
            language,
            instituteName: instituteName || (isPublic ? 'ELTNOY Technology' : 'NGO Organisation'),
            instituteCode: instituteCode || (isPublic ? 'PUBLIC' : 'NGO'),
            history: nextHistory.slice(-10).map((m) => ({ role: m.role, text: m.text })),
          }),
        },
      );

      const replyText =
        res?.reply?.trim() ||
        'Main aapki madad ke liye ready hoon. Kripya apna sawaal thoda detail mein likhein.';
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: replyText,
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          source: res?.source || 'assistant',
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: isPublic
            ? 'Network issue aa gaya hai. Kripya dobara try karein ya ELTNOY Support (+91 08062180615) par sampark karein.'
            : 'Network issue aa gaya hai. Kripya dobara try karein ya official report ke liye AI Mentor (Paid Reports) tab kholein.',
          timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
          source: 'fallback',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleClearChat = () => {
    const resetMsg: ChatMessage = {
      id: `welcome-${Date.now()}`,
      role: 'assistant',
      text: isPublic
        ? 'Chat clear ho gaya hai. Batayein, ELTNOY ERP, Exam Portal, Live Meet ya Free Demo ke baare mein main aapki kya madad karun?'
        : `Chat clear ho gaya hai. Batayein, ${instituteName || 'aapke NGO'} ke liye main aaj kya madad karun?`,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      source: 'welcome',
    };
    setMessages([resetMsg]);
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end">
      {/* Expanded Chat Window */}
      {isOpen && (
        <div className="mb-3 flex h-[520px] w-[min(92vw,390px)] flex-col overflow-hidden rounded-3xl border border-indigo-200 bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-[#1e1252] via-indigo-700 to-purple-700 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-2xl bg-white/15 text-amber-300">
                <Bot className="h-5 w-5" />
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-indigo-800 bg-emerald-400" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-black tracking-tight">ELTNOY AI Chatbox</p>
                <p className="truncate text-[10px] text-indigo-100">{isPublic ? 'ELTNOY Assistant · 24×7 Help' : 'AI Mentor · NGO Assistant'}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'Hinglish' | 'Hindi' | 'English')}
                aria-label="Chat language"
                className="rounded-lg bg-white/15 px-2 py-1 text-[10px] font-bold text-white focus:outline-none"
              >
                <option value="Hinglish" className="text-slate-900">Hinglish</option>
                <option value="Hindi" className="text-slate-900">Hindi</option>
                <option value="English" className="text-slate-900">English</option>
              </select>
              <button
                type="button"
                onClick={handleClearChat}
                title="Clear chat"
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Minimize"
                className="grid h-7 w-7 cursor-pointer place-items-center rounded-lg text-white/80 hover:bg-white/15 hover:text-white"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50/80 p-3.5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap shadow-sm ${
                    msg.role === 'user'
                      ? 'rounded-br-sm bg-indigo-600 text-white'
                      : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {msg.text}
                </div>
                <span className="mt-1 px-1 text-[10px] text-slate-400">
                  {msg.role === 'user' ? 'You' : msg.source === 'gemini' ? 'ELTNOY AI · Gemini' : 'ELTNOY AI'} · {msg.timestamp}
                </span>
              </div>
            ))}
            {sending && (
              <div className="flex items-center gap-2 rounded-2xl border border-indigo-100 bg-white px-3.5 py-2.5 text-xs text-indigo-700 shadow-sm w-fit">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>ELTNOY AI soch raha hai…</span>
              </div>
            )}
          </div>

          {/* Quick Prompt Chips */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-white px-3 py-2">
            {quickPrompts.map((q) => (
              <button
                key={q}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(q)}
                className="shrink-0 cursor-pointer rounded-full border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-[10px] font-bold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Quick Shortcut Bar */}
          {onNavigateSection && !isPublic && (
            <div className="flex items-center justify-between gap-1 border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px]">
              <span className="font-semibold text-slate-500">Quick Open:</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => { onNavigateSection('institute-ai-mentor'); setIsOpen(false); }}
                  className="cursor-pointer font-bold text-purple-700 hover:underline"
                >
                  AI Reports
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => { onNavigateSection('institute-cloud-storage'); setIsOpen(false); }}
                  className="cursor-pointer font-bold text-sky-700 hover:underline"
                >
                  Cloud Vault
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => { onNavigateSection('institute-eltnoy-services'); setIsOpen(false); }}
                  className="cursor-pointer font-bold text-amber-700 hover:underline"
                >
                  Services Store
                </button>
              </div>
            </div>
          )}
          {isPublic && onNavigatePath && (
            <div className="flex items-center justify-between gap-1 border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-[10px]">
              <span className="font-semibold text-slate-500">Quick Links:</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => { onNavigatePath('/visitor-enquiry'); setIsOpen(false); }}
                  className="cursor-pointer font-bold text-indigo-700 hover:underline"
                >
                  Book Free Demo
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => { onNavigatePath('/utility'); setIsOpen(false); }}
                  className="cursor-pointer font-bold text-sky-700 hover:underline"
                >
                  Utility Tools
                </button>
                <span className="text-slate-300">·</span>
                <button
                  type="button"
                  onClick={() => { onNavigatePath('/live-meet'); setIsOpen(false); }}
                  className="cursor-pointer font-bold text-emerald-700 hover:underline"
                >
                  Live Meet
                </button>
              </div>
            </div>
          )}

          {/* Input Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="ELTNOY AI se kuch bhi poochein…"
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || sending}
              aria-label="Send message"
              className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-sm hover:brightness-110 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Toggle Pill Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="group flex cursor-pointer items-center gap-2.5 rounded-full bg-gradient-to-r from-[#1e1252] via-indigo-600 to-purple-600 px-4 py-3 text-white shadow-xl ring-2 ring-white/80 transition hover:scale-105 hover:brightness-110"
      >
        <span className="relative grid h-7 w-7 place-items-center rounded-full bg-white/15">
          {isOpen ? <X className="h-4 w-4" /> : <MessageSquareText className="h-4 w-4 text-amber-300" />}
          {!isOpen && (
            <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-indigo-700" />
          )}
        </span>
        <div className="text-left leading-tight pr-1">
          <p className="flex items-center gap-1 text-xs font-black">
            <Sparkles className="h-3 w-3 text-amber-300" />
            ELTNOY AI
          </p>
          <p className="text-[10px] text-indigo-100">{isOpen ? 'Close Chat' : 'AI Chatbox'}</p>
        </div>
      </button>
    </div>
  );
};

export default EltnoyAiChatbox;
