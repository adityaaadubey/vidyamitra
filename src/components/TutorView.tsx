import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  FileDown,
  FileText,
  Globe,
  HelpCircle,
  Languages,
  Lightbulb,
  Link2,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Pencil,
  PenTool,
  Plus,
  Share2,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  Wand2,
  X,
  Youtube,
  Zap,
} from 'lucide-react';
import type {
  AnswerLength,
  AttachmentPayload,
  Conversation,
  CustomGem,
  CustomSourceLink,
  Language,
  LearningMode,
  NoteKind,
  OcrCheckResult,
  SavedNote,
  SimilarQuestionItem,
  StudentProfile,
  TutorMessage,
  UsageQuotaStatus,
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
import { detectSubjectAndTopic } from '../utils/subjectDetector';
import { buildShareableAnswerUrl, type SharedAnswerPayload } from '../utils/shareLink';
import { buildApiHeaders, extractQuotaFromResponse } from '../lib/authToken';
import { loadCustomSources, safeId, saveCustomSources } from '../lib/storage';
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
  customGems?: CustomGem[];
  isOnline: boolean;
  canvasOpen: boolean;
  onToggleCanvas: (open: boolean) => void;
  sharedAnswer?: SharedAnswerPayload | null;
  onDismissSharedAnswer?: () => void;
  initialPrompt?: {
    text: string;
    mode: LearningMode;
    language?: Language;
    nonce: number;
    openWhiteboard?: boolean;
    customGem?: CustomGem;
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
  onOpenGemsExplorer?: () => void;
  onQuestionSolved: (subject: string, topic: string) => void;
  onQuotaUpdate?: (quota: UsageQuotaStatus) => void;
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

function extractClientYouTubeId(rawUrl: string): string | undefined {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : undefined;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : undefined;
      }
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export const TutorView: React.FC<TutorViewProps> = ({
  profile,
  activeConversation,
  customGems = [],
  isOnline,
  canvasOpen,
  onToggleCanvas,
  sharedAnswer,
  onDismissSharedAnswer,
  initialPrompt,
  onPersistTurn,
  onSaveNote,
  onOpenGemsExplorer,
  onQuestionSolved,
  onQuotaUpdate,
}) => {
  const [canvasTab, setCanvasTab] = useState<CanvasTab>('whiteboard');
  const [mode, setMode] = useState<LearningMode>('doubt');
  const [activeCustomGem, setActiveCustomGem] = useState<CustomGem | null>(null);
  const [answerLength, setAnswerLength] = useState<AnswerLength>('detailed');

  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const modeMenuRef = useRef<HTMLDivElement>(null);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const attachMenuRef = useRef<HTMLDivElement>(null);

  const [promptLang, setPromptLang] = useState<Language>(profile.language || 'en');
  const [input, setInput] = useState('');
  const [attachment, setAttachment] = useState<AttachmentPayload | null>(null);

  // OCR Confidence Check & Editable Handwritten Text State
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState<OcrCheckResult | null>(null);
  const [ocrEditableText, setOcrEditableText] = useState('');

  const [uploadedSources, setUploadedSources] = useState<
    Array<{ name: string; mimeType: string; at: string }>
  >([]);
  const [videoSources, setVideoSources] = useState<VideoRecommendation[]>([]);
  const [videosLoading, setVideosLoading] = useState(false);
  const [videosNote, setVideosNote] = useState('');
  const [customSources, setCustomSources] = useState<CustomSourceLink[]>(() => loadCustomSources());
  const [addingSource, setAddingSource] = useState(false);
  const [sourceTitleDraft, setSourceTitleDraft] = useState('');
  const [sourceUrlDraft, setSourceUrlDraft] = useState('');
  const [sourceDraftErr, setSourceDraftErr] = useState('');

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
  const [sharedCopiedId, setSharedCopiedId] = useState<string | null>(null);
  const [printingTurn, setPrintingTurn] = useState<{
    question: string;
    answer: string;
    subject: string;
  } | null>(null);

  // Similar Practice Questions state per assistant message
  const [similarLoadingMap, setSimilarLoadingMap] = useState<Record<string, boolean>>({});
  const [similarRevealHint, setSimilarRevealHint] = useState<Record<string, boolean>>({});
  const [similarRevealAns, setSimilarRevealAns] = useState<Record<string, boolean>>({});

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
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const lastNonceRef = useRef<number | null>(null);

  // Abort any in-flight stream if the user switches to a different conversation
  useEffect(() => {
    abortRef.current?.abort();
  }, [activeConversation?.id]);

  // Keep default composer language synced when learner updates profile language
  useEffect(() => {
    if (profile.language) setPromptLang(profile.language);
  }, [profile.language]);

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

  // Close popover menus on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (modeMenuRef.current && !modeMenuRef.current.contains(e.target as Node)) {
        setModeMenuOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setAttachMenuOpen(false);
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

  // Handle initial prompt passed from Explore / Saved / Analytics
  useEffect(() => {
    if (!initialPrompt || initialPrompt.nonce === lastNonceRef.current) return;
    lastNonceRef.current = initialPrompt.nonce;
    const targetMode = initialPrompt.mode || 'doubt';
    const targetLang = initialPrompt.language || promptLang;
    const gem = initialPrompt.customGem || null;
    setMode(targetMode);
    setActiveCustomGem(gem);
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
      void sendQuestion(text, targetMode, targetLang, undefined, gem);
    }
  }, [initialPrompt?.nonce]);

  // Live Subject & Topic Auto-Detection on typing or conversation context
  const liveDetection = useMemo(() => {
    const sample =
      input.trim() ||
      ocrEditableText.trim() ||
      messages.filter((m) => m.role === 'user').slice(-1)[0]?.content ||
      '';
    return detectSubjectAndTopic(sample, profile.interests?.[0] || 'General');
  }, [input, ocrEditableText, messages, profile.interests]);

  const runOcrConfidenceCheck = async (payload: AttachmentPayload) => {
    if (!isOnline) return;
    setOcrLoading(true);
    setOcrResult(null);
    try {
      const headers = await buildApiHeaders();
      const res = await fetch('/api/ocr/extract', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          attachment: {
            name: payload.name,
            mimeType: payload.mimeType,
            base64: payload.base64,
          },
          language: promptLang,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.ocr) {
        const ocr = data.ocr as OcrCheckResult;
        setOcrResult(ocr);
        setOcrEditableText(ocr.extractedText || '');
        if (ocr.isHandwritten && mode === 'doubt') {
          setMode('homework');
        }
      }
    } catch {
      // Allow direct multimodal send even if OCR preview fails
    } finally {
      setOcrLoading(false);
    }
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachMenuOpen(false);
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
      void runOcrConfidenceCheck(payload);
    } catch {
      setStreamError('Could not read that file. Please try another image or PDF.');
    }
  };

  const clearAttachment = () => {
    setAttachment(null);
    setOcrResult(null);
    setOcrEditableText('');
    setOcrLoading(false);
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
      const headers = await buildApiHeaders();
      const res = await fetch('/api/whiteboard/generate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question: questionText.slice(0, 1500),
          explanation: explanationText?.slice(0, 2000),
          subject: liveDetection.subject,
          language: promptLang,
          grade: profile.grade,
        }),
      });
      const qInfo = extractQuotaFromResponse(res);
      if (qInfo) onQuotaUpdate?.(qInfo);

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
      liveDetection.subject;
    if (!topic) return;
    setVideosLoading(true);
    setVideosNote('');
    setCanvasTab('sources');
    onToggleCanvas(true);

    try {
      const headers = await buildApiHeaders();
      const res = await fetch('/api/videos/search', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          topic: topic.slice(0, 180),
          subject: liveDetection.subject,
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

  const handleAddCustomSource = (e: React.FormEvent) => {
    e.preventDefault();
    setSourceDraftErr('');
    const rawUrl = sourceUrlDraft.trim();
    let normalizedUrl = rawUrl;
    if (rawUrl && !/^https?:\/\//i.test(rawUrl)) {
      normalizedUrl = `https://${rawUrl}`;
    }
    try {
      const parsed = new URL(normalizedUrl);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Invalid URL');
      }
    } catch {
      setSourceDraftErr('Please enter a valid http:// or https:// link.');
      return;
    }

    const ytId = extractClientYouTubeId(normalizedUrl);
    const cleanTitle =
      sourceTitleDraft.trim().slice(0, 120) ||
      (ytId ? 'Custom YouTube Study Video' : 'Custom Study Link');

    const item: CustomSourceLink = {
      id: safeId('src'),
      title: cleanTitle,
      url: normalizedUrl,
      subject: liveDetection.subject || 'General',
      videoId: ytId,
      thumbnailUrl: ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : undefined,
      createdAt: new Date().toISOString(),
    };

    const next = [item, ...customSources.filter((s) => s.url !== normalizedUrl)];
    setCustomSources(next);
    saveCustomSources(next);
    setSourceTitleDraft('');
    setSourceUrlDraft('');
    setAddingSource(false);
  };

  const handleDeleteCustomSource = (id: string) => {
    const next = customSources.filter((s) => s.id !== id);
    setCustomSources(next);
    saveCustomSources(next);
  };

  const sendQuestion = async (
    textToSend?: string,
    modeOverride?: LearningMode,
    langOverride?: Language,
    lengthOverride?: AnswerLength,
    customGemOverride?: CustomGem | null
  ) => {
    const typedText = (textToSend ?? input).trim();
    const verifiedOcr = ocrEditableText.trim();

    let combinedQuestion = typedText;
    if (!textToSend && verifiedOcr) {
      combinedQuestion = typedText
        ? `${typedText}\n\n[Student-verified text from image/notes]:\n${verifiedOcr}`
        : `Please solve and explain step-by-step from my uploaded notes:\n${verifiedOcr}`;
    } else if (!combinedQuestion && attachment) {
      combinedQuestion = 'Please read and explain this uploaded handwritten note or question step by step.';
    }

    combinedQuestion = combinedQuestion.slice(0, 5950);
    if (!combinedQuestion || streaming) return;

    if (!isOnline) {
      setStreamError('You are offline. Saved Vault, STEM Lab, and Canvas simulations still work!');
      return;
    }

    const useMode = modeOverride ?? mode;
    const useLang = langOverride ?? promptLang;
    const useLength = lengthOverride ?? answerLength;
    const useGem = customGemOverride !== undefined ? customGemOverride : activeCustomGem;
    const detection = detectSubjectAndTopic(
      combinedQuestion,
      ocrResult?.detectedSubject || profile.interests?.[0] || 'General'
    );
    const nowIso = new Date().toISOString();
    const baseMessages = messagesRef.current;

    const userMsg: TutorMessage = {
      id: safeId('msg'),
      role: 'user',
      content: combinedQuestion,
      mode: useMode,
      language: useLang,
      subject: detection.subject,
      topic: detection.topic,
      answerLength: useLength,
      attachmentName: attachment?.name,
      ocrConfidencePercent: ocrResult?.confidencePercent,
      createdAt: nowIso,
    };

    const assistantId = safeId('msg');
    const placeholderMsg: TutorMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      mode: useMode,
      language: useLang,
      subject: detection.subject,
      topic: detection.topic,
      answerLength: useLength,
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

    const detectedKind = detectSimulationTopic(combinedQuestion);
    if (detectedKind) {
      setActiveScene(getOfflineWhiteboardScene(detectedKind, useLang));
      setSimKind(detectedKind);
      setCanvasTab('whiteboard');
      onToggleCanvas(true);
    }

    const sentAttachment = attachment;
    clearAttachment();

    const controller = new AbortController();
    abortRef.current = controller;
    let fullText = '';

    try {
      const headers = await buildApiHeaders();
      const res = await fetch('/api/tutor/stream', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          question: combinedQuestion,
          mode: useMode,
          language: useLang,
          answerLength: useLength,
          subject: detection.subject,
          subjectFormatHint: detection.formatHint,
          grade: profile.grade,
          board: profile.board,
          explanationStyle: profile.explanationStyle,
          history: historyForApi,
          ...(useGem
            ? {
                customGemName: useGem.name,
                customGemInstruction: useGem.instructions,
              }
            : {}),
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

      const qInfo = extractQuotaFromResponse(res);
      if (qInfo) onQuotaUpdate?.(qInfo);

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
        title: activeConversation?.title || combinedQuestion.replace(/\s+/g, ' ').slice(0, 64),
        mode: useMode,
        subject: detection.subject,
        topic: detection.topic,
        starred: activeConversation?.starred || false,
        language: useLang,
        lastMessage: finalAssistant.content.slice(0, 180),
        messageCount: finalList.length,
        messages: finalList,
        createdAt: activeConversation?.createdAt || nowIso,
        updatedAt: new Date().toISOString(),
      };
      await onPersistTurn(conv, [userMsg, finalAssistant], isNew);
      onQuestionSolved(detection.subject, detection.topic);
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

  // Generate 3 Similar Practice Questions inline under any AI answer
  const handleGenerateSimilar = async (msg: TutorMessage) => {
    if (similarLoadingMap[msg.id] || !isOnline) return;
    const idx = messages.indexOf(msg);
    const prevUser = [...messages]
      .slice(0, idx)
      .reverse()
      .find((x) => x.role === 'user');
    const origQuestion = prevUser?.content || activeConversation?.title || msg.content.slice(0, 300);

    setSimilarLoadingMap((prev) => ({ ...prev, [msg.id]: true }));
    try {
      const headers = await buildApiHeaders();
      const res = await fetch('/api/tutor/similar', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question: origQuestion.slice(0, 2000),
          answer: msg.content.slice(0, 2500),
          subject: msg.subject || liveDetection.subject,
          grade: profile.grade,
          language: msg.language || promptLang,
        }),
      });
      const qInfo = extractQuotaFromResponse(res);
      if (qInfo) onQuotaUpdate?.(qInfo);

      const data = await res.json();
      if (!res.ok || !Array.isArray(data.questions)) {
        throw new Error(data?.error || 'Could not generate similar questions.');
      }
      const simList = data.questions as SimilarQuestionItem[];
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, similarQuestions: simList } : m))
      );
    } catch (err) {
      setStreamError(
        err instanceof Error ? err.message : 'Unable to generate similar practice questions.'
      );
    } finally {
      setSimilarLoadingMap((prev) => ({ ...prev, [msg.id]: false }));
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
      // Ignore
    }
  };

  const handleShareLink = async (msg: TutorMessage) => {
    const idx = messages.indexOf(msg);
    const prevUser = [...messages]
      .slice(0, idx)
      .reverse()
      .find((x) => x.role === 'user');
    const shownLang = activeLangView[msg.id];
    const answerText = (shownLang && msg.translations?.[shownLang]) || msg.content;
    const shareUrl = buildShareableAnswerUrl(window.location.origin, {
      q: prevUser?.content || activeConversation?.title || 'VidyaMitra Solution',
      a: answerText,
      s: msg.subject || liveDetection.subject,
      l: msg.language,
    });

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'VidyaMitra AI — Step-by-Step Solution',
          text: prevUser?.content?.slice(0, 120) || 'Check out this step-by-step explanation:',
          url: shareUrl,
        });
        return;
      } catch {
        // Fall through to clipboard copy if user dismisses native sheet
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setSharedCopiedId(msg.id);
      window.setTimeout(() => setSharedCopiedId((cur) => (cur === msg.id ? null : cur)), 2200);
    } catch {
      // Ignore
    }
  };

  const handleExportPdf = (msg: TutorMessage) => {
    const idx = messages.indexOf(msg);
    const prevUser = [...messages]
      .slice(0, idx)
      .reverse()
      .find((x) => x.role === 'user');
    const shownLang = activeLangView[msg.id];
    const answerText = (shownLang && msg.translations?.[shownLang]) || msg.content;
    setPrintingTurn({
      question: prevUser?.content || activeConversation?.title || 'Study Question',
      answer: answerText,
      subject: msg.subject || liveDetection.subject,
    });
    window.setTimeout(() => {
      window.print();
    }, 120);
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
      const headers = await buildApiHeaders();
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers,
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
      title: text.replace(/[#*`$]/g, '').trim().slice(0, 64) || 'Saved Explanation',
      content: text,
      subject: msg.subject || liveDetection.subject,
      topic: msg.topic || activeConversation?.title || 'AI Tutor Explanation',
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
      subject: scene.subject || liveDetection.subject,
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

  const activeModeLabel = activeCustomGem
    ? activeCustomGem.name
    : LEARNING_MODES.find((m) => m.id === mode)?.label.en || 'Doubt Solver';
  const canSend = Boolean(input.trim() || ocrEditableText.trim() || attachment);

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
    <>
      {/* Dedicated Clean Print-to-PDF Study Sheet (Only visible when printing/exporting PDF) */}
      {printingTurn && (
        <div className="hidden print:block p-8 bg-white text-black space-y-5">
          <div className="border-b pb-3 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold">VidyaMitra AI — Study Solution</h1>
              <p className="text-xs text-gray-600">
                Subject: {printingTurn.subject} · Generated {new Date().toLocaleDateString()}
              </p>
            </div>
          </div>
          <div className="p-4 rounded-xl bg-gray-100">
            <p className="text-xs font-semibold uppercase text-gray-600 mb-1">Question</p>
            <p className="text-sm font-medium whitespace-pre-wrap">{printingTurn.question}</p>
          </div>
          <div>
            <MarkdownView content={printingTurn.answer} />
          </div>
        </div>
      )}

      <div className="relative flex-1 flex flex-row h-[calc(100vh-3.5rem)] overflow-hidden w-full print:hidden">
        {/* ================= LEFT / MAIN GEMINI CHAT COLUMN ================= */}
        <section
          className={`flex-1 min-w-0 h-full flex flex-col justify-between overflow-hidden transition-all ${
            canvasOpen ? 'sm:w-[52%] lg:w-[52%] xl:w-[54%]' : 'w-full'
          }`}
        >
          {/* Scrollable Conversation Area or Centered Gemini Greeting */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6">
            <div className="max-w-[780px] mx-auto w-full py-6 sm:py-8 space-y-6">
              {/* Shared Answer Card when opened via ?share=... URL */}
              {sharedAnswer && (
                <div
                  className="pt-card p-5 space-y-3"
                  style={{ border: '1.5px solid var(--accent)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="pt-badge" style={{ color: 'var(--accent)' }}>
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Shared Solution · {sharedAnswer.s}</span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void sendQuestion(
                            `Explain this further in simple terms: ${sharedAnswer.q}`,
                            'doubt',
                            sharedAnswer.l
                          );
                          onDismissSharedAnswer?.();
                        }}
                        className="pt-btn pt-btn-primary px-3 py-1 text-xs"
                      >
                        Ask Follow-Up
                      </button>
                      {onDismissSharedAnswer && (
                        <button
                          type="button"
                          onClick={onDismissSharedAnswer}
                          className="gemini-icon-btn gemini-icon-btn-sm"
                          aria-label="Close shared answer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div
                    className="p-3 rounded-xl text-sm font-medium"
                    style={{ background: 'var(--page)', color: 'var(--text-primary)' }}
                  >
                    {sharedAnswer.q}
                  </div>
                  <MarkdownView content={sharedAnswer.a} />
                </div>
              )}

              {messages.length === 0 ? (
                /* GEMINI EMPTY-STATE GREETING & SUGGESTION CARDS */
                <div className="pt-4 sm:pt-10 pb-6 space-y-8">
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
                        <div key={msg.id} className="group flex flex-col items-end gap-1.5">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            {msg.attachmentName && (
                              <div
                                className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium"
                                style={{
                                  background: 'var(--pill)',
                                  color: 'var(--text-secondary)',
                                  border: '1px solid var(--border)',
                                }}
                              >
                                <Paperclip className="w-3.5 h-3.5" />
                                <span>{msg.attachmentName}</span>
                                {typeof msg.ocrConfidencePercent === 'number' && (
                                  <span style={{ color: 'var(--accent)' }}>
                                    · OCR {msg.ocrConfidencePercent}%
                                  </span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 max-w-[88%] sm:max-w-[80%]">
                            <button
                              type="button"
                              onClick={() => {
                                setInput(msg.content);
                                textareaRef.current?.focus();
                              }}
                              className="opacity-0 group-hover:opacity-100 focus:opacity-100 gemini-icon-btn gemini-icon-btn-sm"
                              title="Edit text & resubmit"
                              aria-label="Edit text and resubmit"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <div
                              className="rounded-[24px] rounded-tr-[6px] px-5 py-3 text-[15px] leading-relaxed whitespace-pre-wrap"
                              style={{
                                background: 'var(--user-bubble)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              {msg.content}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    const msgIdx = messages.indexOf(msg);
                    const prevUserQuestion =
                      [...messages]
                        .slice(0, msgIdx)
                        .reverse()
                        .find((x) => x.role === 'user')?.content || '';

                    return (
                      <div key={msg.id} className="flex items-start gap-3.5">
                        {/* Left Gemini Sparkle Emblem */}
                        <div className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 mt-0.5">
                          <VidyaMitraLogoMark px={24} animated={streaming && !msg.content} />
                        </div>

                        <div className="flex-1 min-w-0 space-y-2.5">
                          {/* Response Header: VidyaMitra + Auto-Detected Subject Badge + Answer Depth + Listen */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="text-[13px] font-semibold"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                VidyaMitra
                              </span>
                              {msg.subject && (
                                <span className="pt-badge text-[11px]" style={{ color: 'var(--accent)' }}>
                                  {msg.subject}
                                  {msg.topic ? ` · ${msg.topic}` : ''}
                                </span>
                              )}
                              {msg.answerLength && (
                                <span className="pt-badge text-[10.5px] capitalize">
                                  {msg.answerLength}
                                </span>
                              )}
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
                                title={speakingMsgId === msg.id ? 'Stop reading' : 'Listen (Hindi / Marathi / EN)'}
                              >
                                {speakingMsgId === msg.id ? (
                                  <Square className="w-4 h-4" />
                                ) : (
                                  <Volume2 className="w-4 h-4" />
                                )}
                              </button>
                            )}
                          </div>

                          {/* KaTeX + Markdown Response Body */}
                          {displayedContent ? (
                            <MarkdownView content={displayedContent} />
                          ) : (
                            <div
                              className="flex items-center gap-2.5 py-2 text-[14px]"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
                              <span>Solving step by step...</span>
                            </div>
                          )}

                          {/* Bottom Action Icons + Follow-up Chips + Similar Practice Questions */}
                          {msg.content && (
                            <div className="pt-1 space-y-3">
                              {/* Action Icons Row */}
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
                                  aria-label={speakingMsgId === msg.id ? 'Stop audio' : 'Listen to response'}
                                  title={speakingMsgId === msg.id ? 'Stop audio' : 'Listen (TTS)'}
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
                                  title={savedIds[msg.id] ? 'Saved to Vault' : 'Bookmark / Save'}
                                >
                                  {savedIds[msg.id] ? (
                                    <BookmarkCheck className="w-4 h-4" style={{ color: 'var(--success)' }} />
                                  ) : (
                                    <Bookmark className="w-4 h-4" />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleGenerateWhiteboard(
                                      prevUserQuestion ||
                                        activeConversation?.title ||
                                        'Explain visually',
                                      msg.content
                                    )
                                  }
                                  className="gemini-icon-btn gemini-icon-btn-sm"
                                  aria-label="Sketch on Whiteboard Canvas"
                                  title="Sketch on Canvas"
                                >
                                  <PenTool className="w-4 h-4" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleFindVideos(prevUserQuestion || liveDetection.subject)
                                  }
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

                                <button
                                  type="button"
                                  onClick={() => void handleShareLink(msg)}
                                  className="gemini-icon-btn gemini-icon-btn-sm"
                                  aria-label="Share answer link"
                                  title={sharedCopiedId === msg.id ? 'Share link copied!' : 'Share answer link'}
                                >
                                  {sharedCopiedId === msg.id ? (
                                    <Check className="w-4 h-4" style={{ color: 'var(--success)' }} />
                                  ) : (
                                    <Share2 className="w-4 h-4" />
                                  )}
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleExportPdf(msg)}
                                  className="gemini-icon-btn gemini-icon-btn-sm"
                                  aria-label="Export answer as PDF"
                                  title="Export answer as PDF"
                                >
                                  <FileDown className="w-4 h-4" />
                                </button>
                              </div>

                              {/* Student Follow-Up Quick Chips ("Samajh nahi aaya, aur simple batao" + Short/Detailed + Similar Practice) */}
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={streaming}
                                  onClick={() =>
                                    void sendQuestion(
                                      msg.language === 'hi'
                                        ? 'समझ नहीं आया, और सरल रोज़मर्रा के उदाहरण से स्टेप-बाय-स्टेप समझाओ।'
                                        : msg.language === 'mr'
                                          ? 'समजले नाही, अजून सोप्या दैनंदिन उदाहरणासह समजावून सांगा.'
                                          : 'Samajh nahi aaya — please explain this even more simply from zero using an everyday real-life analogy.',
                                      'zero',
                                      msg.language,
                                      'detailed'
                                    )
                                  }
                                  className="gemini-chip h-8 px-3 text-xs"
                                >
                                  <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                                  <span>
                                    {msg.language === 'hi'
                                      ? 'समझ नहीं आया, और सरल बताओ'
                                      : msg.language === 'mr'
                                        ? 'अजून सोप्या भाषेत सांगा'
                                        : 'Explain simpler (Samajh nahi aaya)'}
                                  </span>
                                </button>

                                {prevUserQuestion && (
                                  <button
                                    type="button"
                                    disabled={streaming}
                                    onClick={() => {
                                      const nextLen: AnswerLength =
                                        msg.answerLength === 'short' ? 'detailed' : 'short';
                                      setAnswerLength(nextLen);
                                      void sendQuestion(
                                        nextLen === 'short'
                                          ? `Give me the short, direct exam-ready summary answer for: ${prevUserQuestion}`
                                          : `Show the full detailed step-by-step derivation and explanation for: ${prevUserQuestion}`,
                                        msg.mode,
                                        msg.language,
                                        nextLen
                                      );
                                    }}
                                    className="gemini-chip h-8 px-3 text-xs"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    <span>
                                      {msg.answerLength === 'short'
                                        ? 'Switch to Detailed Steps'
                                        : 'Give Short Answer'}
                                    </span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={similarLoadingMap[msg.id]}
                                  onClick={() => void handleGenerateSimilar(msg)}
                                  className="gemini-chip h-8 px-3 text-xs"
                                >
                                  {similarLoadingMap[msg.id] ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <HelpCircle className="w-3.5 h-3.5" style={{ color: 'var(--gold)' }} />
                                  )}
                                  <span>
                                    {similarLoadingMap[msg.id]
                                      ? 'Generating...'
                                      : 'Similar Practice Questions'}
                                  </span>
                                </button>
                              </div>

                              {/* Inline Interactive Similar Practice Questions Card */}
                              {msg.similarQuestions && msg.similarQuestions.length > 0 && (
                                <div
                                  className="p-4 rounded-2xl space-y-3"
                                  style={{
                                    background: 'var(--panel)',
                                    border: '1px solid var(--border-strong)',
                                  }}
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="pt-label" style={{ color: 'var(--accent)' }}>
                                      Similar Practice Questions ({msg.similarQuestions.length})
                                    </span>
                                  </div>
                                  <div className="space-y-2.5">
                                    {msg.similarQuestions.map((sq, sqIdx) => {
                                      const sqKey = `${msg.id}-${sq.id || sqIdx}`;
                                      return (
                                        <div
                                          key={sqKey}
                                          className="p-3.5 rounded-xl space-y-2"
                                          style={{
                                            background: 'var(--page)',
                                            border: '1px solid var(--border)',
                                          }}
                                        >
                                          <div className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                                            Practice #{sqIdx + 1}
                                          </div>
                                          <MarkdownView content={sq.question} />
                                          <div className="flex flex-wrap items-center gap-2 pt-1">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setSimilarRevealHint((p) => ({
                                                  ...p,
                                                  [sqKey]: !p[sqKey],
                                                }))
                                              }
                                              className="gemini-chip h-7 px-2.5 text-[11.5px]"
                                            >
                                              <Lightbulb className="w-3 h-3" />
                                              <span>
                                                {similarRevealHint[sqKey] ? 'Hide Hint' : 'Hint'}
                                              </span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setSimilarRevealAns((p) => ({
                                                  ...p,
                                                  [sqKey]: !p[sqKey],
                                                }))
                                              }
                                              className="gemini-chip h-7 px-2.5 text-[11.5px]"
                                            >
                                              <Eye className="w-3 h-3" />
                                              <span>
                                                {similarRevealAns[sqKey]
                                                  ? 'Hide Solution'
                                                  : 'Check Solution'}
                                              </span>
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void sendQuestion(sq.question, 'doubt', msg.language)
                                              }
                                              className="gemini-chip h-7 px-2.5 text-[11.5px]"
                                            >
                                              <span>Solve in Chat</span>
                                            </button>
                                          </div>
                                          {similarRevealHint[sqKey] && (
                                            <div
                                              className="p-2.5 rounded-lg text-xs"
                                              style={{
                                                background: 'var(--panel)',
                                                color: 'var(--text-secondary)',
                                              }}
                                            >
                                              <strong>Hint:</strong> {sq.hint}
                                            </div>
                                          )}
                                          {similarRevealAns[sqKey] && (
                                            <div
                                              className="p-2.5 rounded-lg text-xs"
                                              style={{
                                                background: 'var(--selected)',
                                                border: '1px solid var(--border-strong)',
                                              }}
                                            >
                                              <MarkdownView content={sq.answer} />
                                            </div>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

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
                {/* Attachment + OCR Confidence Check & Editable Text Review Box */}
                {attachment && (
                  <div
                    className="mb-2.5 p-3 rounded-2xl space-y-2"
                    style={{
                      background: 'var(--page)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                        <span className="text-xs font-semibold truncate max-w-[200px]">
                          {attachment.name}
                        </span>

                        {ocrLoading && (
                          <span className="pt-badge text-[11px]" style={{ color: 'var(--accent)' }}>
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>Checking handwriting / OCR...</span>
                          </span>
                        )}

                        {ocrResult && (
                          <>
                            <span
                              className="pt-badge text-[11px]"
                              style={{
                                color:
                                  ocrResult.confidence === 'high'
                                    ? 'var(--success)'
                                    : ocrResult.confidence === 'medium'
                                      ? 'var(--warning)'
                                      : 'var(--danger)',
                              }}
                            >
                              {ocrResult.confidence !== 'high' && (
                                <AlertTriangle className="w-3 h-3" />
                              )}
                              <span>
                                OCR {ocrResult.confidencePercent}% ({ocrResult.confidence})
                              </span>
                            </span>
                            {ocrResult.isHandwritten && (
                              <span className="pt-badge text-[11px]">Handwritten Notes</span>
                            )}
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={clearAttachment}
                        className="gemini-icon-btn gemini-icon-btn-sm"
                        aria-label="Remove attached file"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {ocrResult && (
                      <div className="space-y-1.5">
                        <label
                          className="text-[11px] font-medium block"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          OCR Text Preview — edit any misread symbol or number before submitting:
                        </label>
                        <textarea
                          value={ocrEditableText}
                          onChange={(e) => setOcrEditableText(e.target.value)}
                          rows={2}
                          className="pt-input text-xs py-2 resize-y"
                          placeholder="Transcribed text from your image..."
                        />
                        {ocrResult.uncertainParts.length > 0 && (
                          <p className="text-[11px]" style={{ color: 'var(--warning)' }}>
                            Please double-check: {ocrResult.uncertainParts.join(' · ')}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Active Custom Gem Banner inside Composer */}
                {activeCustomGem && (
                  <div className="px-1.5 pb-1.5 flex items-center justify-between gap-2">
                    <span className="pt-badge text-[11px]" style={{ color: 'var(--accent)' }}>
                      <Wand2 className="w-3 h-3" />
                      <span>Custom Gem: {activeCustomGem.name}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveCustomGem(null)}
                      className="text-[11px] font-medium cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                      title="Switch back to standard VidyaMitra mode"
                    >
                      Clear Gem
                    </button>
                  </div>
                )}

                {/* Live Subject Detection Indicator while typing */}
                {(input.trim().length > 3 || ocrEditableText.trim().length > 3) && (
                  <div className="px-1.5 pb-1 flex items-center gap-2 text-[11.5px]">
                    <span style={{ color: 'var(--text-muted)' }}>Detected:</span>
                    <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                      {liveDetection.subject} · {liveDetection.topic}
                    </span>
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
                  placeholder="Ask VidyaMitra a doubt, or upload handwritten notes..."
                  className="w-full bg-transparent outline-none resize-none text-[15px] leading-relaxed px-1.5 py-1"
                  style={{ color: 'var(--text-primary)' }}
                />

                {/* Bottom Icon Row inside Composer */}
                <div className="flex items-center justify-between gap-2 pt-1.5">
                  {/* Left Icons: + Upload/Camera · Mode · Short/Detailed Toggle · Canvas · Language */}
                  <div className="flex items-center gap-1 flex-wrap">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="hidden"
                      onChange={handleAttachFile}
                    />
                    <input
                      ref={cameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={handleAttachFile}
                    />

                    {/* + Attach / Handwritten Camera Popover */}
                    <div className="relative" ref={attachMenuRef}>
                      <button
                        type="button"
                        onClick={() => setAttachMenuOpen((v) => !v)}
                        className="gemini-icon-btn"
                        title="Upload notes, PDF, or take photo"
                        aria-label="Upload image, PDF, or take handwritten notes photo"
                      >
                        <Plus className="w-5 h-5" strokeWidth={2} />
                      </button>

                      {attachMenuOpen && (
                        <div
                          className="absolute bottom-full left-0 mb-2 w-56 rounded-2xl p-1.5 z-50"
                          style={{
                            background: 'var(--panel)',
                            border: '1px solid var(--border)',
                            boxShadow: 'var(--shadow-lg)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-[13px] font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Paperclip className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                            <span>Upload Image or PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => cameraInputRef.current?.click()}
                            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left text-[13px] font-medium cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            <Camera className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                            <span>Scan Handwritten Notes</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Mode Popover Chip */}
                    <div className="relative" ref={modeMenuRef}>
                      <button
                        type="button"
                        onClick={() => setModeMenuOpen((v) => !v)}
                        className={`gemini-chip ${mode !== 'doubt' || activeCustomGem ? 'gemini-chip-active' : ''}`}
                        title="Choose learning mode or Custom Gem"
                      >
                        {activeCustomGem ? (
                          <Wand2 className="w-4 h-4" strokeWidth={2} />
                        ) : (
                          <SlidersHorizontal className="w-4 h-4" strokeWidth={2} />
                        )}
                        <span className="hidden sm:inline max-w-[140px] truncate">{activeModeLabel}</span>
                      </button>

                      {modeMenuOpen && (
                        <div
                          className="absolute bottom-full left-0 mb-2 w-68 max-h-84 overflow-y-auto rounded-2xl p-1.5 z-50"
                          style={{
                            background: 'var(--panel)',
                            border: '1px solid var(--border)',
                            boxShadow: 'var(--shadow-lg)',
                          }}
                        >
                          {customGems.length > 0 && (
                            <div className="pb-1.5 mb-1.5" style={{ borderBottom: '1px solid var(--border)' }}>
                              <div className="px-3 py-1 text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: 'var(--accent)' }}>
                                Your Custom Gems
                              </div>
                              {customGems.map((cg) => {
                                const selected = activeCustomGem?.id === cg.id;
                                return (
                                  <button
                                    key={cg.id}
                                    type="button"
                                    onClick={() => {
                                      setActiveCustomGem(cg);
                                      if (cg.openWhiteboard) {
                                        setCanvasTab('whiteboard');
                                        onToggleCanvas(true);
                                      }
                                      setModeMenuOpen(false);
                                    }}
                                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-left cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                                  >
                                    <div className="min-w-0">
                                      <div
                                        className="text-[13px] font-medium truncate inline-flex items-center gap-1.5"
                                        style={{ color: 'var(--text-primary)' }}
                                      >
                                        <Wand2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                                        <span className="truncate">{cg.name}</span>
                                      </div>
                                      <div
                                        className="text-[11px] truncate"
                                        style={{ color: 'var(--text-muted)' }}
                                      >
                                        {cg.description}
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

                          {onOpenGemsExplorer && (
                            <button
                              type="button"
                              onClick={() => {
                                setModeMenuOpen(false);
                                onOpenGemsExplorer();
                              }}
                              className="w-full flex items-center gap-2 px-3 py-2 mb-1 rounded-xl text-left text-xs font-semibold cursor-pointer hover:bg-black/5 dark:hover:bg-white/5"
                              style={{ color: 'var(--accent)' }}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Create Your Own Custom Gem...</span>
                            </button>
                          )}

                          {LEARNING_MODES.map((m) => {
                            const selected = !activeCustomGem && mode === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => {
                                  setActiveCustomGem(null);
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

                    {/* Short Answer / Detailed Step-by-Step Segmented Toggle */}
                    <div
                      className="inline-flex items-center p-0.5 rounded-full"
                      style={{
                        background: 'var(--pill)',
                        border: '1px solid var(--border)',
                      }}
                      role="group"
                      aria-label="Answer length toggle"
                    >
                      {(['short', 'detailed'] as const).map((len) => {
                        const active = answerLength === len;
                        return (
                          <button
                            key={len}
                            type="button"
                            onClick={() => setAnswerLength(len)}
                            className="px-2.5 h-7 rounded-full text-xs font-medium capitalize transition-colors cursor-pointer"
                            style={{
                              background: active ? 'var(--selected)' : 'transparent',
                              color: active ? 'var(--accent)' : 'var(--text-secondary)',
                              fontWeight: active ? 600 : 500,
                            }}
                          >
                            {len}
                          </button>
                        );
                      })}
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

                    {/* Reply Language Popover Chip */}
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

                  {/* Right Icons: Mic + Send / Stop */}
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
                {/* Gemini Canvas Top Toolbar */}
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
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3
                            className="text-sm font-semibold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            Verified Lectures &amp; Study Links
                          </h3>
                          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            Search grounded YouTube lessons or add your own links anytime
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAddingSource((v) => !v)}
                            className="pt-btn pt-btn-gold px-3 py-1.5 text-xs"
                          >
                            {addingSource ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                            <span>{addingSource ? 'Cancel' : 'Add Own'}</span>
                          </button>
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
                      </div>

                      {addingSource && (
                        <form
                          onSubmit={handleAddCustomSource}
                          className="p-3.5 rounded-2xl space-y-2.5"
                          style={{ background: 'var(--panel)', border: '1px solid var(--border-strong)' }}
                        >
                          <span className="pt-label">Add Your Own Video or Study URL</span>
                          <input
                            type="text"
                            value={sourceTitleDraft}
                            onChange={(e) => setSourceTitleDraft(e.target.value)}
                            placeholder="Title (e.g., NCERT Optics One-Shot, My Class Notes Link)"
                            className="pt-input py-2 text-xs"
                          />
                          <input
                            type="text"
                            value={sourceUrlDraft}
                            onChange={(e) => setSourceUrlDraft(e.target.value)}
                            placeholder="https://youtube.com/watch?v=... or any https:// URL"
                            className="pt-input py-2 text-xs"
                            required
                          />
                          {sourceDraftErr && (
                            <p className="text-[11px]" style={{ color: 'var(--danger)' }}>
                              {sourceDraftErr}
                            </p>
                          )}
                          <div className="flex justify-end">
                            <button type="submit" className="pt-btn pt-btn-primary px-3.5 py-1.5 text-xs">
                              <Link2 className="w-3.5 h-3.5" />
                              <span>Save Link</span>
                            </button>
                          </div>
                        </form>
                      )}

                      {customSources.length > 0 && (
                        <div className="space-y-2">
                          <span className="pt-label">Your Saved Study Links</span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {customSources.map((cs) => (
                              <div
                                key={cs.id}
                                className="pt-card-interactive overflow-hidden flex flex-col justify-between"
                              >
                                <a
                                  href={cs.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="block"
                                >
                                  {cs.thumbnailUrl && (
                                    <img
                                      src={cs.thumbnailUrl}
                                      alt={cs.title}
                                      className="w-full h-24 object-cover"
                                    />
                                  )}
                                  <div className="p-3 space-y-1">
                                    <div className="flex items-start justify-between gap-2">
                                      <span
                                        className="text-xs font-semibold line-clamp-2"
                                        style={{ color: 'var(--text-primary)' }}
                                      >
                                        {cs.title}
                                      </span>
                                      <ExternalLink
                                        className="w-3.5 h-3.5 shrink-0 mt-0.5"
                                        style={{ color: 'var(--accent)' }}
                                      />
                                    </div>
                                    <span className="text-[11px] block" style={{ color: 'var(--text-muted)' }}>
                                      {cs.videoId ? 'Custom YouTube' : 'Custom Link'} · {cs.subject}
                                    </span>
                                  </div>
                                </a>
                                <div className="px-3 pb-2 flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteCustomSource(cs.id)}
                                    aria-label={`Remove ${cs.title}`}
                                    className="text-[11px] inline-flex items-center gap-1 cursor-pointer"
                                    style={{ color: 'var(--danger)' }}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>Remove</span>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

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
    </>
  );
};
