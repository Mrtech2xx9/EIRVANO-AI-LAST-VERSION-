import React, { useMemo, useState } from 'react';
import { AlertCircle, Send, Sparkles, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { t } from '../data/translations';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export function AiAssistantDrawer() {
  const {
    user,
    signInWithGoogle,
    aiDrawerOpen,
    setAiDrawerOpen,
    language,
    selectedCurriculum,
    selectedClass,
    selectedSubjectId,
    selectedChapterId,
    subjects,
    chapters,
    materials,
    aiStatus,
    refreshAiStatus,
  } = useApp();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || null,
    [subjects, selectedSubjectId]
  );

  const activeChapter = useMemo(
    () => chapters.find((c) => c.id === selectedChapterId) || null,
    [chapters, selectedChapterId]
  );

  const chapterMaterialsSummary = useMemo(() => {
    const relevant = materials.filter(
      (m) =>
        m.status === 'published' &&
        m.curriculumId === selectedCurriculum &&
        m.classNumber === selectedClass &&
        (!activeSubject || m.subjectId === activeSubject.id) &&
        (!activeChapter || m.chapterId === activeChapter.id)
    );
    if (relevant.length === 0) return '';
    return relevant
      .slice(0, 10)
      .map((m) => `- [${m.materialType}] ${m.title}${m.description ? `: ${m.description}` : ''}`)
      .join('\n');
  }, [materials, selectedCurriculum, selectedClass, activeSubject, activeChapter]);

  if (!aiDrawerOpen) return null;

  const quickPrompts =
    language === 'ml'
      ? [
          'ഈ അധ്യായത്തിന്റെ ലളിതമായ സംഗ്രഹം നൽകുക.',
          'പ്രധാനപ്പെട്ട ആശയങ്ങളും ഫോർമുലകളും വിശദീകരിക്കുക.',
          'പരിശീലനത്തിനായി 5 ചോദ്യങ്ങളും ഉത്തരങ്ങളും തരിക.',
        ]
      : [
          'Give me a clear summary of this chapter.',
          'Explain the key concepts step by step.',
          'Create 5 practice questions with explanations.',
        ];

  const handleSend = async (textToSend?: string) => {
    const promptText = (textToSend ?? input).trim();
    if (!promptText || sending) return;

    if (!user) {
      await signInWithGoogle();
      return;
    }

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: promptText }];
    setMessages(nextMessages);
    if (!textToSend) setInput('');
    setSending(true);
    setErrorMsg(null);

    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          messages: nextMessages,
          context: {
            curriculumName: selectedCurriculum === 'kerala_scert' ? 'Kerala State (SCERT)' : 'CBSE (NCERT)',
            classNumber: selectedClass,
            subjectName: activeSubject?.name || '',
            chapterName: activeChapter ? `Chapter ${activeChapter.chapterNumber}: ${activeChapter.name}` : '',
            language,
            materialsSummary: chapterMaterialsSummary,
          },
        }),
      });
      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        setErrorMsg(data.error || 'Existing AI endpoint could not complete the request.');
        void refreshAiStatus();
      } else {
        setMessages((prev) => [...prev, { role: 'assistant', content: data.reply! }]);
        void refreshAiStatus();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error reaching AI backend.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/65 dark:bg-[#070912]/75 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-white dark:bg-[#101526]/95 backdrop-blur-xl border-l border-slate-200 dark:border-[#4F8CFF]/25 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-[#4F8CFF]/20 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-display text-base font-semibold text-slate-900 dark:text-[#F5F7FF]">
              <Sparkles className="w-4 h-4 text-sky-600 dark:text-[#A855F7] shrink-0" />
              <span>{t(language, 'aiAssistant')}</span>
            </div>
            <div className="text-xs text-slate-500 dark:text-[#A0A8BC] truncate mt-0.5">
              {selectedCurriculum === 'kerala_scert' ? 'Kerala SCERT' : 'CBSE NCERT'} · Class {selectedClass}
              {activeSubject ? ` · ${activeSubject.name}` : ''}
              {activeChapter ? ` · Ch ${activeChapter.chapterNumber}` : ''}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAiDrawerOpen(false)}
            aria-label="Close AI Assistant"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 dark:text-[#A0A8BC] hover:bg-slate-100 dark:hover:bg-[#171D30] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Truthful AI Connection Notice */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-slate-100 dark:border-[#4F8CFF]/15 bg-slate-50 dark:bg-[#070912]/80 text-xs text-slate-600 dark:text-[#A0A8BC] flex items-center justify-between gap-2">
          <span className="truncate">
            {aiStatus.verified
              ? `Connected (${aiStatus.providerMode === 'existing_ai' ? aiStatus.endpointHost : 'Server AI Connector'})`
              : aiStatus.configured
              ? 'AI endpoint configured — awaiting live verification'
              : 'Existing AI endpoint not yet configured in Secrets'}
          </span>
          {activeChapter && (
            <span className="text-slate-500 dark:text-[#45C8FF] truncate max-w-[140px] sm:max-w-[180px] shrink-0">
              {activeChapter.name}
            </span>
          )}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {messages.length === 0 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-[#A0A8BC] leading-relaxed">
                {language === 'ml'
                  ? 'നിങ്ങളുടെ തിരഞ്ഞെടുത്ത ക്ലാസ്, വിഷയം, അധ്യായം എന്നിവയ്ക്കനുസരിച്ച് സംശയങ്ങൾ ചോദിക്കുക.'
                  : 'Ask doubts, request step-by-step Mathematics or Science explanations, chapter summaries, or practice questions in English or Malayalam.'}
              </p>
              <div className="space-y-2">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => void handleSend(qp)}
                    className="btn-3d w-full text-left px-3.5 py-2.5 min-h-[44px] text-xs font-medium rounded-xl border border-slate-200 dark:border-[#4F8CFF]/25 bg-slate-50/70 dark:bg-[#171D30]/80 hover:border-[#45C8FF]/50 text-slate-800 dark:text-[#F5F7FF] cursor-pointer"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`rounded-xl p-3.5 text-sm leading-relaxed whitespace-pre-wrap ${
                m.role === 'user'
                  ? 'btn-gradient-purple text-white ml-6 sm:ml-10'
                  : 'glass-card text-slate-900 dark:text-[#F5F7FF] mr-6 sm:mr-10'
              }`}
            >
              {m.content}
            </div>
          ))}

          {sending && (
            <div className="text-xs text-slate-500 dark:text-[#45C8FF]">
              Thinking with your syllabus context...
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleSend();
          }}
          className="p-3 sm:p-4 pb-safe border-t border-slate-200 dark:border-[#4F8CFF]/20 flex items-center gap-2 bg-white/80 dark:bg-[#070912]/80"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t(language, 'askAiPlaceholder')}
            className="flex-1 min-w-0 px-3.5 min-h-[44px] text-sm rounded-xl border border-slate-200 dark:border-[#4F8CFF]/30 bg-white dark:bg-[#171D30] text-slate-900 dark:text-[#F5F7FF] placeholder:text-slate-400 dark:placeholder:text-[#A0A8BC]/70 focus:outline-2 focus:outline-[#45C8FF]"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send message"
            className="btn-3d btn-gradient-purple min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
