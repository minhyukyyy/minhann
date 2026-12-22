export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakKorean(
  text: string,
  rate: 'normal' | 'slow' = 'normal',
  onEnd?: () => void
): boolean {
  if (!isSpeechSupported() || !text.trim()) return false;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.trim());
    utter.lang = 'ko-KR';
    utter.rate = rate === 'slow' ? 0.68 : 0.96;
    utter.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const koreanVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ko'));
    if (koreanVoice) {
      utter.voice = koreanVoice;
    }

    if (onEnd) {
      utter.onend = onEnd;
      utter.onerror = onEnd;
    }
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}
