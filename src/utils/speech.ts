const LOCALE_MAP: Record<string, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN',
  bn: 'bn-IN',
  ta: 'ta-IN',
  te: 'te-IN',
  gu: 'gu-IN',
  kn: 'kn-IN',
  es: 'es-ES',
  fr: 'fr-FR',
};

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
  isFinal: boolean;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

export function isSpeechRecognitionSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

export function startSpeechRecognition(
  language: string,
  onResult: (transcript: string) => void,
  onError: (message: string) => void,
  onEnd: () => void,
): (() => void) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) {
    onError('Voice input is not supported in this browser. Please type your question.');
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = LOCALE_MAP[language] || 'en-IN';
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = (event) => {
    const first = event.results[0];
    if (first && first[0]?.transcript) {
      onResult(first[0].transcript);
    }
  };
  recognition.onerror = (event) => {
    onError(
      event.error === 'not-allowed'
        ? 'Microphone permission was denied. Please allow microphone access or type your question.'
        : 'Could not hear clearly. Please try speaking again.',
    );
  };
  recognition.onend = () => {
    onEnd();
  };

  recognition.start();
  return () => {
    try {
      recognition.stop();
    } catch {
      // Ignore stop errors
    }
  };
}

export function isTtsSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

let activeSessionToken = 0;

function pickBestVoice(targetLocale: string): SpeechSynthesisVoice | undefined {
  if (!isTtsSupported()) return undefined;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return undefined;

  const lowerTarget = targetLocale.toLowerCase();
  const baseLang = lowerTarget.split('-')[0];

  return (
    voices.find((v) => v.lang.toLowerCase() === lowerTarget) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(`${baseLang}-`)) ||
    voices.find((v) => v.lang.toLowerCase() === baseLang) ||
    (baseLang === 'mr' ? voices.find((v) => v.lang.toLowerCase().startsWith('hi')) : undefined) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
    voices.find((v) => v.default) ||
    voices[0]
  );
}

function splitIntoSpeakableChunks(raw: string): string[] {
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_#`>|]/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 4500);

  if (!cleaned) return [];

  const sentences = cleaned.split(/(?<=[.!?।॥\n])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const s of sentences) {
    if ((current + ' ' + s).trim().length <= 220) {
      current = (current ? `${current} ${s}` : s).trim();
    } else {
      if (current) chunks.push(current);
      if (s.length <= 220) {
        current = s;
      } else {
        for (let i = 0; i < s.length; i += 200) {
          chunks.push(s.slice(i, i + 200));
        }
        current = '';
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

/**
 * Speaks long tutor answers reliably across Chrome/Edge/Safari without hitting
 * Chrome's 15-second SpeechSynthesis cutoff, with automatic voice fallback.
 */
export function speakText(
  text: string,
  language: string,
  rate: number,
  onEnd?: () => void,
): void {
  if (!isTtsSupported()) {
    onEnd?.();
    return;
  }

  activeSessionToken += 1;
  const myToken = activeSessionToken;
  window.speechSynthesis.cancel();

  const chunks = splitIntoSpeakableChunks(text);
  if (chunks.length === 0) {
    onEnd?.();
    return;
  }

  const targetLocale = LOCALE_MAP[language] || 'en-IN';
  const clampedRate = Math.max(0.6, Math.min(1.8, rate || 0.95));
  let index = 0;

  const speakNext = () => {
    if (myToken !== activeSessionToken) return;
    if (index >= chunks.length) {
      onEnd?.();
      return;
    }

    const utterance = new SpeechSynthesisUtterance(chunks[index]);
    const voice = pickBestVoice(targetLocale);
    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = targetLocale;
    }
    utterance.rate = clampedRate;

    utterance.onend = () => {
      if (myToken !== activeSessionToken) return;
      index += 1;
      speakNext();
    };

    utterance.onerror = () => {
      if (myToken !== activeSessionToken) return;
      onEnd?.();
    };

    window.speechSynthesis.resume();
    window.speechSynthesis.speak(utterance);
  };

  // If voices haven't populated yet in Chromium, wait briefly once
  if (window.speechSynthesis.getVoices().length === 0) {
    let started = false;
    const startOnce = () => {
      if (started || myToken !== activeSessionToken) return;
      started = true;
      window.speechSynthesis.removeEventListener('voiceschanged', startOnce);
      speakNext();
    };
    window.speechSynthesis.addEventListener('voiceschanged', startOnce);
    window.setTimeout(startOnce, 180);
  } else {
    speakNext();
  }
}

export function stopSpeech(): void {
  activeSessionToken += 1;
  if (isTtsSupported()) {
    window.speechSynthesis.cancel();
  }
}
