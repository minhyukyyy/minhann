export interface TtsEvent {
  type: 'loading' | 'playing' | 'idle' | 'error';
  text?: string;
  message?: string;
}

type TtsListener = (event: TtsEvent) => void;

const listeners = new Set<TtsListener>();
const audioCache = new Map<string, string>();
const MAX_CLIENT_CACHE = 80;

let activeAudio: HTMLAudioElement | null = null;
let activeController: AbortController | null = null;
let currentSpeakingKey: string | null = null;

function emit(event: TtsEvent) {
  listeners.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // Ignore listener errors
    }
  });
}

export function subscribeTtsEvents(listener: TtsListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveTtsKey(): string | null {
  return currentSpeakingKey;
}

export function stopKoreanSpeech(): void {
  if (activeController) {
    activeController.abort();
    activeController = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore pause errors
    }
    activeAudio = null;
  }
  currentSpeakingKey = null;
  emit({ type: 'idle' });
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && typeof Audio !== 'undefined';
}

export function hasSpecialPronunciation(
  written?: string | null,
  spoken?: string | null
): boolean {
  if (!written || !spoken) return false;
  const cleanWritten = written.replace(/[\s[\].,!?"'()·-]/g, '').trim();
  const cleanSpoken = spoken.replace(/[\s[\].,!?"'()·-]/g, '').trim();
  if (!cleanWritten || !cleanSpoken) return false;
  return cleanWritten !== cleanSpoken;
}

function setClientCache(key: string, dataUrl: string) {
  if (audioCache.size >= MAX_CLIENT_CACHE) {
    const oldest = audioCache.keys().next().value;
    if (oldest) audioCache.delete(oldest);
  }
  audioCache.set(key, dataUrl);
}

/**
 * Plays natural Korean speech generated exclusively by Gemini AI TTS (/api/tts).
 * Includes client-side WAV caching and cancellation of overlapping playback.
 */
export function speakKorean(
  text: string,
  rate: 'normal' | 'slow' = 'normal',
  onEnd?: () => void
): boolean {
  const cleanText = text.trim();
  if (!isSpeechSupported() || !cleanText) return false;

  // Cancel any ongoing AI fetch or audio playback
  stopKoreanSpeech();

  const cacheKey = `${rate}:${cleanText}`;
  currentSpeakingKey = cleanText;

  const playDataUrl = (dataUrl: string) => {
    const audio = new Audio(dataUrl);
    audio.playbackRate = rate === 'slow' ? 0.82 : 1.0;
    activeAudio = audio;
    emit({ type: 'playing', text: cleanText });

    const cleanup = () => {
      if (activeAudio === audio) {
        activeAudio = null;
        currentSpeakingKey = null;
        emit({ type: 'idle' });
      }
      onEnd?.();
    };

    audio.onended = cleanup;
    audio.onerror = () => {
      cleanup();
      emit({
        type: 'error',
        text: cleanText,
        message: 'Không thể phát âm thanh AI trên trình duyệt này.',
      });
    };

    void audio.play().catch(() => {
      cleanup();
      emit({
        type: 'error',
        text: cleanText,
        message: 'Trình duyệt tạm chặn tự động phát âm thanh. Hãy nhấn lại nút nghe.',
      });
    });
  };

  const cached = audioCache.get(cacheKey);
  if (cached) {
    playDataUrl(cached);
    return true;
  }

  const controller = new AbortController();
  activeController = controller;
  emit({ type: 'loading', text: cleanText });

  void (async () => {
    try {
      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: cleanText, rate }),
        signal: controller.signal,
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.audioBase64) {
        throw new Error(data?.error || 'Không thể tạo giọng đọc AI lúc này.');
      }
      const mimeType = typeof data.mimeType === 'string' ? data.mimeType : 'audio/wav';
      const dataUrl = `data:${mimeType};base64,${data.audioBase64}`;
      setClientCache(cacheKey, dataUrl);

      if (controller.signal.aborted) return;
      activeController = null;
      playDataUrl(dataUrl);
    } catch (err) {
      if (controller.signal.aborted) return;
      activeController = null;
      currentSpeakingKey = null;
      emit({
        type: 'error',
        text: cleanText,
        message:
          err instanceof Error ? err.message : 'Không thể kết nối dịch vụ giọng đọc AI.',
      });
      onEnd?.();
    }
  })();

  return true;
}
