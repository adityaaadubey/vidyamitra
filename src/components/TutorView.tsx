import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  Languages,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  PenTool,
  Plus,
  Sliders,
  SlidersHorizontal,
  Square,
  Volume2,
  X,
  Youtube,
  Zap,
} from 'lucide-react';
import type {
  AttachmentPayload,
  Conversation,
  Language,
  LearningMode,
  NoteKind,
  SavedNote,
  StudentProfile,
  TutorMessage,
  VideoRecommendation,
} from '../types/app';
import type { SimulationKind, WhiteboardScene } from '../types/whiteboard';
import { LEARNING_MODES, TRANSLATE_LANGUAGES } from '../data/curriculum';
import {
  buildCircleRadiusScene,
  buildOhmsLawScene,
  buildPythagorasScene,
  detectSimulationTopic,
  getOfflineWhiteboardScene,
  sanitizeWhiteboardScene,
} from '../utils/whiteboardEngine';
import { safeId } from '../lib/storage';
import {
  isSpeechRecognitionSupported,
  speakText,
  startSpeechRecognition,
  stopSpeech,
} from '../utils/speech';
import { MarkdownView } from './MarkdownView';
import { WhiteboardPlayer } from './WhiteboardPlayer';
import { InteractiveSimulations } from './InteractiveSimulations';
import { VidyaMitraLogoMark } from './VidyaMitraLogo';

interface TutorViewProps {
  profile: StudentProfile;
  conversations: Conversation[];
  activeConversation: Conversation | null;
  notes: SavedNote[];
  isOnline: boolean;
  canvasOpen: boolean;
  onToggleCanvas: (open: boolean) => void;
  initialPrompt?: {
    text: string;
    mode: LearningMode;
    language?: Language;
    nonce: number;
    openWhiteboard?: boolean;
  } | null;
  onSelectConversation: (convId: string) => void;
  onNewConversation: () => void;
  onPersistTurn: (
    conv: Conversation,
    newMessages: TutorMessage[],
    isNewConv: boolean
  ) => Promise<void>;
  onSaveNote: (note: {
    title: string;
    content: string;
    subject: string;
    topic: string;
    kind: NoteKind;
    offlineSaved: boolean;
    whiteboardScene?: WhiteboardScene;
  }) => Promise<void>;
  onOpenSavedVault: () => void;
  onQuestionSolved: () => void;
}

type CanvasTab = 'whiteboard' | 'simulation' | 'sources';

const ALLOWED_CLIENT_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read attached file.'));
    reader.readAsDataURL(file);
  });
}

export const TutorView: React.FC<TutorViewProps> = ({
  profile,
  activeConversation,
  isOnline,
  canvasOpen,
  onToggleCanvas,
  initialPrompt,
  onPersistTurn,
  onSaveNote,
  onQuestionSolved,
}) => {
  const [canvasTab, setCanvasTab] = useState<CanvasTab>('whiteboard');
  const [mode, setMode] = useState<LearningMode>('doubt');
  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const modeMenuRef = useRef<HTMLDivElement>(null);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);

  const [promptLang, setPromptLang] = useState<Language>(profile.language || 'en');
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<AttachmentPayload | null>(null);
  const [uploadedSources, setUploadedSources] = useState<
    Array<{ name: string; mimeType: string; at: string }>
  >([]);
  const [videoSources, setVideoSources] = useState<VideoRecommendation[]>([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [videosNote, setVideosNote] = useState('');

  const [messages, setMessages] = useState<TutorMessage[]>(
    activeConversation?.messages || []
  );
  const messagesRef = useRef<TutorMessage[]>(messages);
  messagesRef.current = messages;

  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [streamError, setStreamError] = useState('');
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Voice & TTS
  const [listening, setListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const stopRecRef = useRef<(() => void) | null>(null);

  // Per-answer translation state
  const [openTranslateId, setOpenTranslateId] = useState<string | null>(null);
  const [translatingMap, setTranslatingMap] = useState<Record<string, boolean>>({});
  const [activeLangView, setActiveLangView] = useState<Record<string, string>>({});
  const [translateTargetMap, setTranslateTargetMap] = useState<Record<string, string>>({});
  const [translateErrMap, setTranslateErrMap] = useState<Record<string, string>>({});

  // Whiteboard & Simulation Stage state
  const [activeScene, setActiveScene] = useState<WhiteboardScene>(() =>
    buildCircleRadiusScene(5, 'diameter', profile.language || 'en')
  );
  const [simKind, setSimKind] = useState<SimulationKind>('circle_radius');
  const [wbLoading, setWbLoading] = useState(false);
  const [wbError, setWbError] = useState('');
  const [wbSavedToast, setWbSavedToast] = useState(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastNonceRef = useRef<number | null>(null);

  // Sync messages when conversation switches
  useEffect(() => {
    setMessages(activeConversation?.messages || []);
    if (activeConversation?.mode) setMode(activeConversation.mode);
    const vids: VideoRecommendation[] = [];
    (activeConversation?.messages || []).forEach((m) => {
      (m.videos || []).forEach((v) => {
        if (!vids.some((x) => x.url === v.url)) vids.push(v);
      });
    });
    if (vids.length > 0) setVideoSources(vids);
  }, [activeConversation?.id, activeConversation?.messages.length]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, streaming]);

  // Close mode & language menus on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Auto-resize composer textarea cleanly
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(180, Math.max(44, el.scrollHeight))}px`;
  }, [input]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopSpeech();
      stopRecRef.current?.();
    };
  }, []);

  // Handle initial prompt passed from Explore / Saved / Practice
  useEffect(() => {
    if (!initialPrompt || initialPrompt.nonce === lastNonceRef.current) return;
    lastNonceRef.current = initialPrompt.nonce;
    const targetMode = initialPrompt.mode || 'doubt';
    const targetLang = initialPrompt.language || promptLang;
    setMode(targetMode);
    if (initialPrompt.language) setPromptLang(initialPrompt.language);
    if (initialPrompt.openWhiteboard) {
      setCanvasTab('whiteboard');
      onToggleCanvas(true);
    }
    const text = initialPrompt.text.trim();
    if (text) {
      const detectedKind = detectSimulationTopic(text);
      if (detectedKind) {
        setActiveScene(getOfflineWhiteboardScene(detectedKind, targetLang));
        setSimKind(detectedKind);
        onToggleCanvas(true);
      }
      void sendQuestion(text, targetMode, targetLang);
    }
  }, [initialPrompt?.nonce]);

  const subjectGuess = useMemo(() => {
    const joined = messages.map((m) => m.content).join(' ').toLowerCase();
    if (/\b(circle|radius|triangle|angle|geometry|pythagoras)\b/.test(joined)) return 'Geometry';
    if (/\b(ohm|voltage|force|pendulum|physics|motion|energy)\b/.test(joined)) return 'Physics';
    if (/\b(atom|acid|base|molecule|reaction|chemistry)\b/.test(joined)) return 'Chemistry';
    if (/\b(code|algorithm|python|javascript|binary|sql)\b/.test(joined))
      return 'Computer Science';
    return profile.interests?.[0] || 'General';
  }, [messages, profile.interests]);

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerMime = (file.type || '').toLowerCase();
    if (!ALLOWED_CLIENT_MIMES.has(lowerMime)) {
      setStreamError('Only JPG, PNG, WebP images and PDF documents are supported.');
      return;
    }
    if (file.size > 7 * 1024 * 1024) {
      setStreamError('Please attach an image or PDF smaller than 7 MB.');
      return;
    }
    try {
      const base64 = await fileToBase64(file);
      const payload: AttachmentPayload = {
        name: file.name,
        mimeType: lowerMime,
        base64,
        sizeBytes: file.size,
      };
      setAttachment(payload);
      setUploadedSources((prev) => [
        { name: file.name, mimeType: payload.mimeType, at: new Date().toLocaleTimeString() },
        ...prev.slice(0, 11),
      ]);
      setStreamError('');
    } catch {
      setStreamError('Could not read that file. Please try another image or PDF.');
    }
  };

  const toggleVoice = () => {
    if (!isSpeechRecognitionSupported()) {
      setStreamError('Voice input is not supported in this browser. Try Chrome or Edge.');
      return;
    }
    if (listening) {
      stopRecRef.current?.();
      stopRecRef.current = null;
      setListening(false);
      return;
    }
    setStreamError('');
    const stopFn = startSpeechRecognition(
      promptLang,
      (transcript) => {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      },
      (err) => {
        setStreamError(err);
        setListening(false);
      },
      () => {
        setListening(false);
        stopRecRef.current = null;
      }
    );
    if (stopFn) {
      stopRecRef.current = stopFn;
      setListening(true);
    }
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleGenerateWhiteboard = async (questionText: string, explanationText?: string) => {
    const detectedKind = detectSimulationTopic(questionText);
    setCanvasTab('whiteboard');
    onToggleCanvas(true);

    if (detectedKind && !explanationText) {
      setActiveScene(getOfflineWhiteboardScene(detectedKind, promptLang));
      setSimKind(detectedKind);
      return;
    }

    if (!isOnline) {
      setActiveScene(getOfflineWhiteboardScene(questionText, promptLang));
      setWbError('Offline mode: showing built-in visual board.');
      return;
    }

    setWbLoading(true);
    setWbError('');
    try {
      const res = await fetch('/api/whiteboard/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: questionText.slice(0, 1500),
          explanation: explanationText?.slice(0, 2000),
          subject: subjectGuess,
          language: promptLang,
          grade: profile.grade,
        }),
      });
      const data = await res.json();
      const safeScene = sanitizeWhiteboardScene(data?.scene);
      if (!res.ok || !safeScene) {
        throw new Error(data?.error || 'Could not generate whiteboard scene.');
      }
      setActiveScene(safeScene);
    } catch (err) {
      setWbError(err instanceof Error ? err.message : 'Whiteboard generation failed.');
    } finally {
      setWbLoading(false);
    }
  };

  const handleFindVideos = async (topicOverride?: string) => {
    const topic =
      topicOverride ||
      input.trim() ||
      messagesRef.current.filter((m) => m.role === 'user').slice(-1)[0]?.content ||
      subjectGuess;
    if (!topic) return;
    setVideosLoading(true);
    setVideosNote('');
    setCanvasTab('sources');
    onToggleCanvas(true);

    try {
      const res = await fetch('/api/videos/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.slice(0, 180),
          subject: subjectGuess,
          language: promptLang,
          grade: profile.grade,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Video search failed.');
      const list = Array.isArray(data.videos) ? (data.videos as VideoRecommendation[]) : [];
      setVideoSources(list);
      if (list.length === 0) {
        setVideosNote(data.note || 'No verified YouTube videos returned for that query.');
      }
    } catch (err) {
      setVideosNote(err instanceof Error ? err.message : 'Unable to search videos right now.');
    } finally {
      setVideosLoading(false);
    }
  };

  const sendQuestion = async (
    textToSend?: string,
    modeOverride?: LearningMode,
    langOverride?: Language
  ) => {
    const rawText = (textToSend ?? input).trim();
    const question =
      rawText || (attachment ? 'Please analyze and explain this uploaded material step by step.' : '');
    if (!question || streaming) return;

    if (!isOnline) {
      setStreamError('You are offline. Saved Vault, STEM Lab, and Canvas simulations still work!');
      return;
    }

    const useMode = modeOverride ?? mode;
    const useLang = langOverride ?? promptLang;
    const nowIso = new Date().toISOString();
    const baseMessages = messagesRef.current;

    const userMsg: TutorMessage = {
      id: safeId('msg'),
      role: 'user',
      content: question,
      mode: useMode,
      language: useLang,
      attachmentName: attachment?.name,
      createdAt: nowIso,
    };

    const assistantId = safeId('msg');
    const placeholderMsg: TutorMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      mode: useMode,
      language: useLang,
      createdAt: nowIso,
    };

    const historyForApi = baseMessages
      .filter((m) => m.content.trim().length > 0)
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.content,
      }));

    const nextMessages = [...baseMessages, userMsg, placeholderMsg];
    setMessages(nextMessages);
    setInput('');
    setStreamError('');
    setStreaming(true);

    const detectedKind = detectSimulationTopic(question);
    if (detectedKind) {
      setActiveScene(getOfflineWhiteboardScene(detectedKind, useLang));
      setSimKind(detectedKind);
      setCanvasTab('whiteboard');
      onToggleCanvas(true);
    }

    const sentAttachment = attachment;
    setAttachment(null);

    const controller = new AbortController();
    abortRef.current = controller;
    let fullText = '';

    try {
      const res = await fetch('/api/tutor/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          question,
          mode: useMode,
          language: useLang,
          subject: subjectGuess,
          grade: profile.grade,
          board: profile.board,
          explanationStyle: profile.explanationStyle,
          history: historyForApi,
          ...(sentAttachment
            ? {
                attachment: {
                  name: sentAttachment.name,
                  mimeType: sentAttachment.mimeType,
                  base64: sentAttachment.base64,
                },
                askAboutDocumentOnly: true,
              }
            : {}),
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.error || 'AI tutor could not respond right now.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';
        for (const chunk of parts) {
          const line = chunk.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr) continue;
          const event = JSON.parse(payloadStr) as {
            type: 'delta' | 'done' | 'error';
            text?: string;
            error?: string;
          };
          if (event.type === 'error') {
            throw new Error(event.error || 'Tutor stream error.');
          }
          if (event.type === 'delta' && event.text) {
            fullText += event.text;
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: fullText } : m))
            );
          }
        }
      }

      const finalAssistant: TutorMessage = {
        ...placeholderMsg,
        content: fullText || 'I could not generate a complete answer. Please try again.',
      };
      const finalList = [...baseMessages, userMsg, finalAssistant];
      setMessages(finalList);

      const isNew = !activeConversation;
      const conv: Conversation = {
        id: activeConversation?.id || safeId('conv'),
        userId: profile.userId,
        title: activeConversation?.title || question.slice(0, 64),
        mode: useMode,
        subject: subjectGuess,
        language: useLang,
        lastMessage: finalAssistant.content.slice(0, 180),
        messageCount: finalList.length,
        messages: finalList,
        createdAt: activeConversation?.createdAt || nowIso,
        updatedAt: new Date().toISOString(),
      };
      await onPersistTurn(conv, [userMsg, finalAssistant], isNew);
      onQuestionSolved();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (!fullText) {
          setMessages((prev) => prev.filter((m) => m.id !== assistantId));
        }
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to reach AI tutor.';
      setStreamError(msg);
      setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content.length > 0));
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleCopyMessage = async (msg: TutorMessage) => {
    const shownLang = activeLangView[msg.id];
    const text = (shownLang && msg.translations?.[shownLang]) || msg.content;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(msg.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === msg.id ? null : cur)), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleTranslateMessage = async (msg: TutorMessage) => {
    const target = translateTargetMap[msg.id] || (msg.language === 'hi' ? 'en' : 'hi');
    if (target === msg.language && !activeLangView[msg.id]) return;

    if (msg.translations?.[target]) {
      setActiveLangView((prev) => ({ ...prev, [msg.id]: target }));
      return;
    }

    setTranslatingMap((prev) => ({ ...prev, [msg.id]: true }));
    setTranslateErrMap((prev) => ({ ...prev, [msg.id]: '' }));

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: msg.content,
          targetLanguage: target,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.translatedText) {
        throw new Error(data?.error || 'Translation failed.');
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? { ...m, translations: { ...(m.translations || {}), [target]: data.translatedText } }
            : m
        )
      );
      setActiveLangView((prev) => ({ ...prev, [msg.id]: target }));
    } catch (err) {
      setTranslateErrMap((prev) => ({
        ...prev,
        [msg.id]: err instanceof Error ? err.message : 'Translate error.',
      }));
    } finally {
      setTranslatingMap((prev) => ({ ...prev, [msg.id]: false }));
    }
  };

  const handleSaveMessageNote = async (msg: TutorMessage) => {
    const shownLang = activeLangView[msg.id];
    const text = (shownLang && msg.translations?.[shownLang]) || msg.content;
    await onSaveNote({
      title: text.replace(/[#*`]/g, '').trim().slice(0, 64) || 'Saved Explanation',
      content: text,
      subject: subjectGuess,
      topic: activeConversation?.title || 'AI Tutor Explanation',
      kind: 'explanation',
      offlineSaved: true,
    });
    setSavedIds((prev) => ({ ...prev, [msg.id]: true }));
  };

  const handleSaveWhiteboard = async (scene: WhiteboardScene) => {
    const summary = scene.steps
      .map(
        (s, i) =>
          `**Step ${i + 1}: ${s.title}**\n${s.caption}${s.formula ? `\n\`${s.formula}\`` : ''}`
      )
      .join('\n\n');
    await onSaveNote({
      title: scene.title,
      content: `${scene.summary}\n\n${summary}`,
      subject: scene.subject || subjectGuess,
      topic: 'Animated Whiteboard',
      kind: 'whiteboard',
      offlineSaved: true,
      whiteboardScene: scene,
    });
    setWbSavedToast(true);
    window.setTimeout(() => setWbSavedToast(false), 2400);
  };

  const handleReadMessage = (msg: TutorMessage) => {
    if (speakingMsgId === msg.id) {
      stopSpeech();
      setSpeakingMsgId(null);
      return;
    }
    const shownLang = activeLangView[msg.id];
    const text = (shownLang && msg.translations?.[shownLang]) || msg.content;
    const voiceLang = shownLang || msg.language || 'en';
    setSpeakingMsgId(msg.id);
    speakText(text, voiceLang, profile.voiceRate || 0.95, () => setSpeakingMsgId(null));
  };

  const activeModeLabel = LEARNING_MODES.find((m) => m.id === mode)?.label.en || 'Doubt Solver';
  const canSend = Boolean(input.trim() || attachment);

  const suggestionCards = [
    {
      label: 'Draw how to find the radius of a circle if diameter is 10 cm',
      prompt: 'How to find the radius of a circle if diameter is 10 cm?',
      mode: 'doubt' as LearningMode,
      icon: PenTool,
      openCanvas: true,
    },
    {
      label: 'Find the exact mistake in my linear equation steps',
      prompt: 'Check my solution:\n2x + 5 = 15\n2x = 15 + 5\n2x = 20\nx = 10',
      mode: 'mistake' as LearningMode,
      icon: CheckCircle2,
      openCanvas: false,
    },
    {
      label: "Simulate Ohm's Law circuit with 12V and 6Ω",
      prompt: 'Explain Ohm’s Law with voltage 12V and resistance 6Ω',
      mode: 'zero' as LearningMode,
      icon: Zap,
      openCanvas: true,
    },
    {
      label: 'Give me a 3-question conceptual check on Acids & Bases',
      prompt: 'Give me a 3-question check on acids, bases, and pH scale.',
      mode: 'quiz' as LearningMode,
      icon: Lightbulb,
      openCanvas: false,
    },
  ];

  return (
    <div className="relative flex-1 flex flex-row h-[calc(100vh-3.5rem)] overflow-hidden w-full">
      {/* ================= LEFT / MAIN GEMINI CHAT COLUMN ================= */}
      <section
        className={`flex-1 min-w-0 h-full flex flex-col justify-between overflow-hidden transition-all ${
          canvasOpen ? 'sm:w-[52%] lg:w-[52%] xl:w-[54%]' : 'w-full'
        }`}
      >
        {/* Scrollable Conversation Area or Centered Gemini Greeting */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6">
          <div className="max-w-[780px] mx-auto w-full py-6 sm:py-8">
            {messages.length === 0 ? (
              /* GEMINI EMPTY-STATE GREETING & SUGGESTION CARDS */
              <div className="pt-6 sm:pt-12 pb-6 space-y-8">
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2.5 mb-1">
                    <VidyaMitraLogoMark px={36} animated />
                  </div>
                  <h1 className="text-3xl sm:text-[42px] font-semibold tracking-tight leading-tight">
                    <span className="gemini-gradient-text">
                      Hello, {profile.displayName || 'Learner'}
                    </span>
                  </h1>
                  <p
                    className="text-xl sm:text-2xl font-medium"
                    style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-display)' }}
                  >
                    How can I help you learn today?
                  </p>
                </div>

                {/* 4 Gemini Suggestion Cards with Bottom-Right Circular Icon Badges */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {suggestionCards.map((card) => {
                    const CardIcon = card.icon;
                    return (
                      <button
                        key={card.label}
                        type="button"
                        onClick={() => {
                          setMode(card.mode);
                          if (card.openCanvas) {
                            setCanvasTab('whiteboard');
                            onToggleCanvas(true);
                          }
                          void sendQuestion(card.prompt, card.mode, promptLang);
                        }}
                        className="pt-card-interactive p-4 min-h-[152px] flex flex-col justify-between text-left cursor-pointer"
                      >
                        <span
                          className="text-[13.5px] leading-snug font-medium"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {card.label}
                        </span>
                        <div className="flex justify-end pt-3">
                          <span
                            className="w-9 h-9 rounded-full inline-flex items-center justify-center shrink-0"
                            style={{
                              background: 'var(--page)',
                              color: 'var(--accent)',
                              border: '1px solid var(--border)',
                            }}
                          >
                            <CardIcon className="w-4 h-4" strokeWidth={2} />
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* CONVERSATION STREAM */
              <div className="space-y-7 pb-4">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  const shownLang = activeLangView[msg.id];
                  const displayedContent =
                    shownLang && msg.translations?.[shownLang]
                      ? msg.translations[shownLang]
                      : msg.content;
                  const currentTarget =
                    translateTargetMap[msg.id] || (msg.language === 'hi' ? 'en' : 'hi');
                  const translateOpen = openTranslateId === msg.id;

                  if (isUser) {
                    return (
                      <div key={msg.id} className="flex flex-col items-end gap-1.5">
                        {msg.attachmentName && (
                          <div
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium"
                            style={{
                              background: 'var(--pill)',
                              color: 'var(--text-secondary)',
                              border: '1px solid var(--border)',
                            }}
                          >
                            <Paperclip className="w-3.5 h-3.5" />
                            <span>{msg.attachmentName}</span>
                          </div>
                        )}
                        <div
                          className="max-w-[85%] sm:max-w-[78%] rounded-[24px] rounded-tr-[6px] px-5 py-3 text-[15px] leading-relaxed whitespace-pre-wrap"
                          style={{
                            background: 'var(--user-bubble)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {msg.content}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="flex items-start gap-3.5">
                      {/* Left Gemini Sparkle Emblem Aligned cleanly with top line */}
                      <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5">
                        <VidyaMitraLogoMark px={24} animated={streaming && !msg.content} />
                      </div>

                      <div className="flex-1 min-w-0 space-y-2">
                        {/* Top subtle label + top-right Speaker icon (Gemini style) */}
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="text-[13px] font-semibold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              VidyaMitra
                            </span>
                            {shownLang && (
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveLangView((prev) => {
                                    const next = { ...prev };
                                    delete next[msg.id];
                                    return next;
                                  })
                                }
                                className="text-[11.5px] font-medium underline cursor-pointer"
                                style={{ color: 'var(--accent)' }}
                              >
                                Show original ({msg.language.toUpperCase()})
                              </button>
                            )}
                          </div>

                          {msg.content && (
                            <button
                              type="button"
                              onClick={() => handleReadMessage(msg)}
                              className="gemini-icon-btn gemini-icon-btn-sm"
                              aria-label={speakingMsgId === msg.id ? 'Stop reading' : 'Listen to response'}
                              title={speakingMsgId === msg.id ? 'Stop reading' : 'Listen'}
                            >
                              {speakingMsgId === msg.id ? (
                                <Square className="w-4 h-4" />
                              ) : (
                                <Volume2 className="w-4 h-4" />
                              )}
                            </button>
                          )}
                        </div>

                        {/* Response Markdown Body */}
                        {displayedContent ? (
                          <MarkdownView content={displayedContent} />
                        ) : (
                          <div
                            className="flex items-center gap-2.5 py-2 text-[14px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
                            <span>Thinking step by step...</span>
                          </div>
                        )}

                        {/* Bottom Gemini Action Icon Bar (Includes Audio Listen button first!) */}
                        {msg.content && (
                          <div className="pt-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-1 -ml-1.5">
                              <button
                                type="button"
                                onClick={() => handleReadMessage(msg)}
                                className="gemini-icon-btn gemini-icon-btn-sm"
                                style={
                                  speakingMsgId === msg.id
                                    ? { background: 'var(--selected)', color: 'var(--accent)' }
                                    : undefined
                                }
                                aria-label={
                                  speakingMsgId === msg.id ? 'Stop audio' : 'Listen to response'
                                }
                                title={speakingMsgId === msg.id ? 'Stop audio' : 'Listen to audio'}
                              >
                                {speakingMsgId === msg.id ? (
                                  <Square className="w-4 h-4 fill-current" />
                                ) : (
                                  <Volume2 className="w-4 h-4" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleCopyMessage(msg)}
                                className="gemini-icon-btn gemini-icon-btn-sm"
                                aria-label="Copy response"
                                title={copiedId === msg.id ? 'Copied!' : 'Copy'}
                              >
                                {copiedId === msg.id ? (
                                  <Check className="w-4 h-4" style={{ color: 'var(--success)' }} />
                                ) : (
                                  <Copy className="w-4 h-4" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleSaveMessageNote(msg)}
                                className="gemini-icon-btn gemini-icon-btn-sm"
                                aria-label="Save to Vault"
                                title={savedIds[msg.id] ? 'Saved to Vault' : 'Save to Vault'}
                              >
                                {savedIds[msg.id] ? (
                                  <BookmarkCheck className="w-4 h-4" style={{ color: 'var(--success)' }} />
                                ) : (
                                  <Bookmark className="w-4 h-4" />
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  const idx = messages.indexOf(msg);
                                  const prevUser = [...messages]
                                    .slice(0, idx)
                                    .reverse()
                                    .find((x) => x.role === 'user');
                                  void handleGenerateWhiteboard(
                                    prevUser?.content ||
                                      activeConversation?.title ||
                                      'Explain visually',
                                    msg.content
                                  );
                                }}
                                className="gemini-icon-btn gemini-icon-btn-sm"
                                aria-label="Sketch on Whiteboard Canvas"
                                title="Sketch on Canvas"
                              >
                                <PenTool className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  const idx = messages.indexOf(msg);
                                  const prevUser = [...messages]
                                    .slice(0, idx)
                                    .reverse()
                                    .find((x) => x.role === 'user');
                                  void handleFindVideos(prevUser?.content || subjectGuess);
                                }}
                                className="gemini-icon-btn gemini-icon-btn-sm"
                                aria-label="Find verified YouTube lectures"
                                title="Find YouTube lectures"
                              >
                                <Youtube className="w-4 h-4" />
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setOpenTranslateId((cur) => (cur === msg.id ? null : msg.id))
                                }
                                className={`gemini-icon-btn gemini-icon-btn-sm ${
                                  translateOpen || shownLang ? 'text-[var(--accent)]' : ''
                                }`}
                                aria-label="Translate response"
                                title="Translate response"
                              >
                                <Languages className="w-4 h-4" />
                              </button>
                            </div>

                            {/* Collapsible Per-Answer Translation Pill Bar */}
                            {translateOpen && (
                              <div
                                className="inline-flex flex-wrap items-center gap-2 px-3 py-2 rounded-2xl"
                                style={{
                                  background: 'var(--panel)',
                                  border: '1px solid var(--border)',
                                }}
                              >
                                <Languages className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                                <select
                                  aria-label="Translate answer to language"
                                  value={currentTarget}
                                  onChange={(e) =>
                                    setTranslateTargetMap((prev) => ({
                                      ...prev,
                                      [msg.id]: e.target.value,
                                    }))
                                  }
                                  className="px-2.5 py-1 rounded-full text-xs font-medium outline-none cursor-pointer"
                                  style={{
                                    background: 'var(--card-hover)',
                                    color: 'var(--text-primary)',
                                    border: '1px solid var(--border)',
                                  }}
                                >
                                  {TRANSLATE_LANGUAGES.map((l) => (
                                    <option key={l.code} value={l.code}>
                                      {l.label} ({l.native})
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  disabled={translatingMap[msg.id]}
                                  onClick={() => void handleTranslateMessage(msg)}
                                  className="pt-btn pt-btn-primary px-3 py-1 text-xs"
                                >
                                  {translatingMap[msg.id] ? 'Translating...' : 'Translate'}
                                </button>
                                {translateErrMap[msg.id] && (
                                  <span className="text-xs" style={{ color: 'var(--danger)' }}>
                                    {translateErrMap[msg.id]}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={chatEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* ================= BOTTOM GEMINI COMPOSER ================= */}
        <div
          className="shrink-0 z-20 px-3 sm:px-6 pt-2 pb-3"
          style={{ background: 'var(--page)' }}
        >
          <div className="max-w-[780px] mx-auto w-full space-y-2">
            {streamError && (
              <div
                className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-2xl text-[13px]"
                style={{
                  background: 'var(--panel)',
                  border: '1px solid var(--danger)',
                  color: 'var(--danger)',
                }}
              >
                <span>{streamError}</span>
                <button
                  type="button"
                  onClick={() => setStreamError('')}
                  className="gemini-icon-btn gemini-icon-btn-sm"
                  aria-label="Dismiss error"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendQuestion();
              }}
              className="gemini-composer px-3.5 sm:px-4 pt-3 pb-2.5"
            >
              {/* Attachment Chip inside Composer */}
              {attachment && (
                <div className="mb-2">
                  <div
                    className="inline-flex items-center gap-2 pl-3 pr-1.5 py-1 rounded-full text-xs font-medium"
                    style={{
                      background: 'var(--pill)',
                      color: 'var(--text-primary)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <FileText className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                    <span className="truncate max-w-[220px]">{attachment.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachment(null)}
                      className="w-6 h-6 rounded-full inline-flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                      aria-label="Remove attached file"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Prompt Textarea */}
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendQuestion();
                  }
                }}
                rows={1}
                placeholder="Ask VidyaMitra..."
                className="w-full bg-transparent outline-none resize-none text-[15px] leading-relaxed px-1.5 py-1"
                style={{ color: 'var(--text-primary)' }}
              />

              {/* Bottom Icon Row inside Composer (Exact Gemini Icon Placement) */}
              <div className="flex items-center justify-between gap-2 pt-1.5">
                {/* Left Icons: + Upload · Mode Selector · Canvas · Language */}
                <div className="flex items-center gap-1 flex-wrap">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    className="hidden"
                    onChange={handleAttachFile}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="gemini-icon-btn"
                    title="Upload image or PDF"
                    aria-label="Upload image or PDF"
                  >
                    <Plus className="w-5 h-5" strokeWidth={2} />
                  </button>

                  {/* Mode Popover Chip */}
                  <div className="relative" ref={modeMenuRef}>
                    <button
                      type="button"
                      onClick={() => setModeMenuOpen((v) => !v)}
                      className={`gemini-chip ${mode !== 'doubt' ? 'gemini-chip-active' : ''}`}
                      title="Choose learning mode"
                    >
                      <SlidersHorizontal className="w-4 h-4" strokeWidth={2} />
                      <span className="hidden sm:inline">{activeModeLabel}</span>
                    </button>

                    {modeMenuOpen && (
                      <div
                        className="absolute bottom-full left-0 mb-2 w-64 max-h-80 overflow-y-auto rounded-2xl p-1.5 z-50"
                        style={{
                          background: 'var(--panel)',
                          border: '1px solid var(--border)',
                          boxShadow: 'var(--shadow-lg)',
                        }}
                      >
                        {LEARNING_MODES.map((m) => {
                          const selected = mode === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => {
                                setMode(m.id);
                                setModeMenuOpen(false);
                              }}
                              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                            >
                              <div className="min-w-0">
                                <div
                                  className="text-[13px] font-medium truncate"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  {m.label.en}
                                </div>
                                <div
                                  className="text-[11px] truncate"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  {m.desc.en}
                                </div>
                              </div>
                              {selected && (
                                <Check
                                  className="w-4 h-4 shrink-0"
                                  style={{ color: 'var(--accent)' }}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Canvas Chip */}
                  <button
                    type="button"
                    onClick={() => {
                      const next = !canvasOpen;
                      onToggleCanvas(next);
                      if (next) setCanvasTab('whiteboard');
                    }}
                    className={`gemini-chip ${canvasOpen ? 'gemini-chip-active' : ''}`}
                    title="Toggle live Whiteboard Canvas"
                  >
                    <PenTool className="w-4 h-4" strokeWidth={2} />
                    <span className="hidden md:inline">Canvas</span>
                  </button>

                  {/* Reply Language Popover Chip (Perfectly Vertically Centered) */}
                  <div className="relative" ref={langMenuRef}>
                    <button
                      type="button"
                      data-testid="prompt-language-select"
                      aria-label="Language for this prompt"
                      onClick={() => setLangMenuOpen((v) => !v)}
                      className={`gemini-chip px-3 ${promptLang !== 'en' ? 'gemini-chip-active' : ''}`}
                      title="Choose reply language"
                    >
                      <Globe className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                      <span>
                        {promptLang === 'hi' ? 'हिन्दी' : promptLang === 'mr' ? 'मराठी' : 'EN'}
                      </span>
                    </button>

                    {langMenuOpen && (
                      <div
                        className="absolute bottom-full left-0 mb-2 w-44 rounded-2xl p-1.5 z-50"
                        style={{
                          background: 'var(--panel)',
                          border: '1px solid var(--border)',
                          boxShadow: 'var(--shadow-lg)',
                        }}
                      >
                        {(
                          [
                            { code: 'en', label: 'English (EN)' },
                            { code: 'hi', label: 'Hindi (हिन्दी)' },
                            { code: 'mr', label: 'Marathi (मराठी)' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.code}
                            type="button"
                            onClick={() => {
                              setPromptLang(opt.code);
                              setLangMenuOpen(false);
                            }}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left text-[13px] font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <span>{opt.label}</span>
                            {promptLang === opt.code && (
                              <Check className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Icons: Mic + Send / Stop (Exact Gemini Bottom-Right Placement) */}
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={toggleVoice}
                    title={listening ? 'Stop voice input' : 'Use microphone'}
                    aria-label={listening ? 'Stop voice input' : 'Use microphone'}
                    className="gemini-icon-btn"
                    style={
                      listening
                        ? {
                            background: 'var(--danger)',
                            color: '#ffffff',
                          }
                        : undefined
                    }
                  >
                    {listening ? (
                      <MicOff className="w-[18px] h-[18px]" strokeWidth={2} />
                    ) : (
                      <Mic className="w-[18px] h-[18px]" strokeWidth={2} />
                    )}
                  </button>

                  {streaming ? (
                    <button
                      type="button"
                      onClick={handleStopStream}
                      title="Stop response"
                      aria-label="Stop response"
                      className="w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-transform hover:scale-105"
                      style={{
                        background: 'var(--selected)',
                        color: 'var(--accent)',
                      }}
                    >
                      <Square className="w-4 h-4 fill-current" />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!canSend}
                      title="Submit prompt"
                      aria-label="Submit prompt"
                      className="w-10 h-10 rounded-full inline-flex items-center justify-center shrink-0 cursor-pointer transition-all disabled:opacity-35 disabled:cursor-not-allowed"
                      style={{
                        background: canSend ? 'var(--accent)' : 'var(--pill)',
                        color: canSend ? 'var(--accent-fg)' : 'var(--text-muted)',
                      }}
                    >
                      <ArrowUp className="w-5 h-5" strokeWidth={2.3} />
                    </button>
                  )}
                </div>
              </div>
            </form>

            <p className="text-center text-[11.5px]" style={{ color: 'var(--text-muted)' }}>
              VidyaMitra AI can make mistakes, so double-check important calculations and formulas.
            </p>
          </div>
        </div>
      </section>

      {/* ================= RIGHT SPLIT PANEL: GEMINI CANVAS (ALWAYS ON THE RIGHT SIDE) ================= */}
      {canvasOpen && (
        <>
          {/* Mobile backdrop when right-side Canvas drawer is open on phones */}
          <div
            className="fixed inset-0 z-30 sm:hidden"
            style={{ background: 'var(--overlay)' }}
            onClick={() => onToggleCanvas(false)}
            aria-hidden="true"
          />
          <aside
            className="fixed inset-y-0 right-0 z-40 w-[92vw] max-w-[520px] sm:static sm:z-auto sm:max-w-none sm:w-[48%] lg:w-[48%] xl:w-[46%] shrink-0 h-full overflow-y-auto p-3 sm:p-4 shadow-2xl sm:shadow-none"
            style={{
              borderLeft: '1px solid var(--border)',
              background: 'var(--page)',
            }}
          >
          <div className="pt-card overflow-hidden">
            {/* Gemini Canvas Top Toolbar (Single-row aligned with far-right close button) */}
            <div
              className="px-3.5 py-2.5 flex items-center justify-between gap-2"
              style={{
                background: 'var(--panel)',
                borderBottom: '1px solid var(--border)',
              }}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setCanvasTab('whiteboard')}
                  className={`gemini-chip h-8 px-3 text-xs ${
                    canvasTab === 'whiteboard' ? 'gemini-chip-active' : ''
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" />
                  <span>Board</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCanvasTab('simulation')}
                  className={`gemini-chip h-8 px-3 text-xs ${
                    canvasTab === 'simulation' ? 'gemini-chip-active' : ''
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Sim</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCanvasTab('sources')}
                  className={`gemini-chip h-8 px-3 text-xs ${
                    canvasTab === 'sources' ? 'gemini-chip-active' : ''
                  }`}
                >
                  <Youtube className="w-3.5 h-3.5" />
                  <span>Sources</span>
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={wbLoading}
                  onClick={() =>
                    void handleGenerateWhiteboard(
                      input.trim() ||
                        messages.filter((m) => m.role === 'user').slice(-1)[0]?.content ||
                        'How to find the radius of a circle?'
                    )
                  }
                  className="gemini-icon-btn gemini-icon-btn-sm"
                  style={{ color: 'var(--accent)' }}
                  aria-label="Generate AI whiteboard sketch"
                  title="Generate AI Sketch"
                >
                  <PenTool className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleCanvas(false)}
                  className="gemini-icon-btn gemini-icon-btn-sm"
                  aria-label="Close Canvas"
                  title="Close Canvas"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-3">
              {/* Quick Preset Switcher when on Whiteboard */}
              {canvasTab === 'whiteboard' && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      {
                        label: 'Circle & Radius',
                        onClick: () =>
                          setActiveScene(buildCircleRadiusScene(5, 'diameter', promptLang)),
                      },
                      {
                        label: 'Pythagoras',
                        onClick: () => setActiveScene(buildPythagorasScene(3, 4)),
                      },
                      {
                        label: "Ohm's Law",
                        onClick: () => setActiveScene(buildOhmsLawScene(12, 6, promptLang)),
                      },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={preset.onClick}
                        className="gemini-chip h-7 px-3 text-xs"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {wbSavedToast && (
                <div
                  className="px-3.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2"
                  style={{
                    background: 'var(--panel)',
                    border: '1px solid var(--success)',
                    color: 'var(--success)',
                  }}
                >
                  <Check className="w-4 h-4" />
                  <span>Whiteboard saved to your Vault</span>
                </div>
              )}

              {wbError && (
                <div
                  className="px-3.5 py-2 rounded-xl text-xs"
                  style={{
                    background: 'var(--panel)',
                    border: '1px solid var(--danger)',
                    color: 'var(--danger)',
                  }}
                >
                  {wbError}
                </div>
              )}

              {canvasTab === 'whiteboard' &&
                (wbLoading ? (
                  <div className="py-14 flex flex-col items-center justify-center text-center gap-3">
                    <Loader2
                      className="w-7 h-7 animate-spin"
                      style={{ color: 'var(--accent)' }}
                    />
                    <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Sketching visual diagram...
                    </div>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Composing step-by-step pencil strokes and formulas.
                    </p>
                  </div>
                ) : (
                  <WhiteboardPlayer
                    scene={activeScene}
                    language={promptLang}
                    voiceRate={profile.voiceRate || 0.95}
                    compact
                    onSaveWhiteboard={handleSaveWhiteboard}
                  />
                ))}

              {canvasTab === 'simulation' && (
                <InteractiveSimulations
                  initialKind={simKind}
                  language={promptLang}
                  onAnimateScene={(scene) => {
                    setActiveScene(scene);
                    setCanvasTab('whiteboard');
                  }}
                />
              )}

              {canvasTab === 'sources' && (
                <div className="space-y-4 p-1">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3
                        className="text-sm font-semibold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Verified Video Lectures
                      </h3>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Grounded via Google Search — never fabricated links
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={videosLoading}
                      onClick={() => void handleFindVideos()}
                      className="pt-btn pt-btn-primary px-3.5 py-1.5 text-xs"
                    >
                      {videosLoading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Youtube className="w-3.5 h-3.5" />
                      )}
                      <span>{videosLoading ? 'Searching...' : 'Find Lectures'}</span>
                    </button>
                  </div>

                  {videosNote && (
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {videosNote}
                    </p>
                  )}

                  {videoSources.length === 0 && !videosLoading && !videosNote && (
                    <div
                      className="p-4 rounded-2xl text-xs"
                      style={{
                        background: 'var(--panel)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      Click &ldquo;Find Lectures&rdquo; to search verified YouTube lessons matching
                      your current question.
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {videoSources.map((v) => (
                      <a
                        key={v.url}
                        href={v.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="pt-card-interactive overflow-hidden block"
                      >
                        {v.thumbnailUrl && (
                          <img
                            src={v.thumbnailUrl}
                            alt={v.title}
                            className="w-full h-28 object-cover"
                          />
                        )}
                        <div className="p-3 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <span
                              className="text-xs font-semibold line-clamp-2"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {v.title}
                            </span>
                            <ExternalLink
                              className="w-3.5 h-3.5 shrink-0 mt-0.5"
                              style={{ color: 'var(--accent)' }}
                            />
                          </div>
                          <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                            {v.language} · YouTube
                          </span>
                        </div>
                      </a>
                    ))}
                  </div>

                  {uploadedSources.length > 0 && (
                    <div className="pt-3 space-y-2" style={{ borderTop: '1px solid var(--border)' }}>
                      <span className="pt-label">Uploaded Attachments</span>
                      {uploadedSources.map((src, i) => (
                        <div
                          key={i}
                          className="p-2.5 rounded-xl flex items-center gap-2.5"
                          style={{ background: 'var(--panel)', border: '1px solid var(--border)' }}
                        >
                          <FileText className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                          <div className="min-w-0">
                            <div
                              className="text-xs font-medium truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {src.name}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {src.at}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>
        </>
      )}
    </div>
  );
};
