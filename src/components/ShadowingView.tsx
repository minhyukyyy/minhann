import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileText,
  Headphones,
  HelpCircle,
  Lightbulb,
  Loader2,
  Play,
  RotateCcw,
  Upload,
  Volume2,
  XCircle,
  Youtube,
} from 'lucide-react';
import { ArchiveItem } from '../types/hangul';
import {
  extractYouTubeVideoId,
  formatTimestamp,
  isClozeAnswerCorrect,
  parseSubtitleText,
  SubtitleCue,
} from '../utils/shadowingParser';
import { speakKorean } from '../utils/tts';
import { DoodleSparkle } from './DoodleIcons';

interface ShadowingViewProps {
  archive: ArchiveItem[];
}

type DifficultyLevel = 'easy' | 'medium' | 'hard';
type SelectionMode = 'learned' | 'all';
type SourceTab = 'youtube' | 'transcript';

interface ClozePart {
  type: 'text' | 'blank';
  value: string;
  hint?: string;
}

interface ShadowingItem {
  id: string;
  startSec: number;
  endSec: number;
  korean: string;
  translationVi: string;
  pronunciationNote?: string;
  matchedLearned?: string[];
  parts: ClozePart[];
}

interface ShadowingExercise {
  titleVi: string;
  selectionNoteVi?: string;
  items: ShadowingItem[];
}

const SAMPLE_CONVERSATION_CUES: SubtitleCue[] = [
  { id: 'sample-1', startSec: 0, endSec: 4, text: '안녕하세요! 오늘 날씨가 정말 좋네요.' },
  { id: 'sample-2', startSec: 5, endSec: 9, text: '네, 맞아요. 주말에 친구하고 같이 공원에 갈 거예요.' },
  { id: 'sample-3', startSec: 10, endSec: 15, text: '저도 어제 도서관에서 한국어를 열심히 공부했어요.' },
  { id: 'sample-4', startSec: 16, endSec: 21, text: '방학 때 한국에 같이 여행을 갈래요?' },
  { id: 'sample-5', startSec: 22, endSec: 27, text: '좋아요! 맛있는 음식도 많이 먹고 싶어요.' },
];

const SAMPLE_EXERCISE: ShadowingExercise = {
  titleVi: 'Hội thoại mẫu luyện tập: Thời tiết & kế hoạch cuối tuần',
  selectionNoteVi:
    'Bài mẫu ngoại tuyến để thử nhanh thao tác nghe lặp lại và điền chỗ trống trước khi dùng video YouTube hoặc phụ đề riêng.',
  items: [
    {
      id: 'sample-1',
      startSec: 0,
      endSec: 4,
      korean: '안녕하세요! 오늘 날씨가 정말 좋네요.',
      translationVi: 'Xin chào! Thời tiết hôm nay đẹp thật đấy.',
      pronunciationNote: '좋네요 → 존네요',
      matchedLearned: [],
      parts: [
        { type: 'text', value: '안녕하세요! 오늘 ' },
        { type: 'blank', value: '날씨가', hint: 'thời tiết (kèm trợ từ)' },
        { type: 'text', value: ' 정말 좋네요.' },
      ],
    },
    {
      id: 'sample-2',
      startSec: 5,
      endSec: 9,
      korean: '네, 맞아요. 주말에 친구하고 같이 공원에 갈 거예요.',
      translationVi: 'Vâng, đúng rồi. Cuối tuần tôi sẽ đi công viên cùng bạn.',
      pronunciationNote: '맞아요 → 마자요 · 같이 → 가치',
      matchedLearned: [],
      parts: [
        { type: 'text', value: '네, 맞아요. 주말에 친구하고 ' },
        { type: 'blank', value: '같이', hint: 'cùng nhau' },
        { type: 'text', value: ' 공원에 ' },
        { type: 'blank', value: '갈 거예요.', hint: 'sẽ đi' },
      ],
    },
    {
      id: 'sample-3',
      startSec: 10,
      endSec: 15,
      korean: '저도 어제 도서관에서 한국어를 열심히 공부했어요.',
      translationVi: 'Hôm qua tôi cũng học tiếng Hàn chăm chỉ ở thư viện.',
      pronunciationNote: '도서관에서 → 도서과네서 · 한국어를 → 한구거를',
      matchedLearned: ['도서관', '한국어', '공부하다'],
      parts: [
        { type: 'text', value: '저도 어제 ' },
        { type: 'blank', value: '도서관에서', hint: 'ở thư viện' },
        { type: 'text', value: ' 한국어를 열심히 ' },
        { type: 'blank', value: '공부했어요.', hint: 'đã học' },
      ],
    },
    {
      id: 'sample-4',
      startSec: 16,
      endSec: 21,
      korean: '방학 때 한국에 같이 여행을 갈래요?',
      translationVi: 'Kỳ nghỉ này đi du lịch Hàn Quốc cùng nhau nhé?',
      pronunciationNote: '여행을 → 여행을 · 갈래요 → 갈래요',
      matchedLearned: [],
      parts: [
        { type: 'text', value: '방학 때 한국에 같이 ' },
        { type: 'blank', value: '여행을', hint: 'chuyến du lịch' },
        { type: 'text', value: ' 갈래요?' },
      ],
    },
  ],
};

function sanitizeBlanksKey(itemId: string, blankIdx: number) {
  return `${itemId}::${blankIdx}`;
}

export function ShadowingView({ archive }: ShadowingViewProps) {
  const [sourceTab, setSourceTab] = useState<SourceTab>('youtube');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [transcriptText, setTranscriptText] = useState('');
  const [videoId, setVideoId] = useState<string | null>(null);
  const [videoTitle, setVideoTitle] = useState<string>('');
  const [isAutoCaptions, setIsAutoCaptions] = useState(false);
  const [cues, setCues] = useState<SubtitleCue[]>([]);
  const [isSamplePreset, setIsSamplePreset] = useState(false);

  const [selectionMode, setSelectionMode] = useState<SelectionMode>('learned');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('medium');

  const [isFetchingSubs, setIsFetchingSubs] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [exercise, setExercise] = useState<ShadowingExercise | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [revealedItems, setRevealedItems] = useState<Record<string, boolean>>({});
  const [showTranslations, setShowTranslations] = useState(false);
  const [showHints, setShowHints] = useState(true);
  const [activeJumpSec, setActiveJumpSec] = useState<number | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const learnedItems = useMemo(() => {
    const unique = new Set<string>();
    for (const item of archive) {
      const key = (item.dictionaryForm || item.korean || '').trim();
      if (key) unique.add(key);
    }
    return Array.from(unique).slice(0, 60);
  }, [archive]);

  const handleFetchYouTube = async () => {
    setErrorMsg(null);
    const trimmed = youtubeUrl.trim();
    const extractedId = extractYouTubeVideoId(trimmed);
    if (!extractedId) {
      setErrorMsg('Link YouTube chưa hợp lệ. Hãy dán đúng đường dẫn từ youtube.com hoặc youtu.be.');
      return;
    }

    setIsFetchingSubs(true);
    setIsSamplePreset(false);
    try {
      const resp = await fetch('/api/shadowing/youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        // Keep the valid videoId embedded with real title so user can immediately paste subtitles and jump timestamps!
        setVideoId(data.videoId || extractedId);
        setVideoTitle(typeof data.title === 'string' ? data.title : '');
        setSourceTab('transcript');
        setErrorMsg(
          data.error ||
            'Không lấy được phụ đề tự động. Video đã được nhúng sẵn — bạn hãy dán phụ đề ("Hiện bản chép lời" / .srt / .vtt) vào ô bên dưới để dùng kèm video.'
        );
        return;
      }

      setVideoId(data.videoId || extractedId);
      setVideoTitle(data.title || '');
      setIsAutoCaptions(Boolean(data.isAutoGenerated));
      setCues(Array.isArray(data.cues) ? data.cues : []);
      setExercise(null);
      setAnswers({});
      setChecked(false);
      setRevealedItems({});
    } catch {
      setVideoId(extractedId);
      setErrorMsg('Lỗi kết nối khi lấy phụ đề. Bạn có thể dán phụ đề thủ công ở thẻ bên cạnh.');
    } finally {
      setIsFetchingSubs(false);
    }
  };

  const handleTranscriptFile = (file: File) => {
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setTranscriptText(content);
      const parsed = parseSubtitleText(content);
      setCues(parsed);
      setIsSamplePreset(false);
      if (parsed.length === 0) {
        setErrorMsg('Tệp phụ đề chưa có dòng nội dung hợp lệ.');
      }
    };
    reader.onerror = () => setErrorMsg('Không thể đọc tệp phụ đề này.');
    reader.readAsText(file, 'utf-8');
  };

  const handleLoadTranscript = () => {
    setErrorMsg(null);
    const parsed = parseSubtitleText(transcriptText);
    if (parsed.length === 0) {
      setErrorMsg('Hãy dán nội dung phụ đề tiếng Hàn (.srt, .vtt, dòng có mốc thời gian hoặc văn bản thường).');
      return;
    }
    setCues(parsed);
    setIsSamplePreset(false);
    // Optional: keep linked YouTube videoId if user also pasted a valid YouTube link
    const maybeId = extractYouTubeVideoId(youtubeUrl);
    if (maybeId) setVideoId(maybeId);
  };

  const handleUseSamplePreset = () => {
    setErrorMsg(null);
    setVideoId(null);
    setVideoTitle('');
    setIsSamplePreset(true);
    setCues(SAMPLE_CONVERSATION_CUES);
    setExercise(SAMPLE_EXERCISE);
    setAnswers({});
    setChecked(false);
    setRevealedItems({});
    setActiveJumpSec(null);
  };

  const handleGenerateExercise = async () => {
    setErrorMsg(null);
    const activeCues =
      cues.length > 0
        ? cues
        : sourceTab === 'transcript'
          ? parseSubtitleText(transcriptText)
          : [];

    if (activeCues.length === 0) {
      setErrorMsg('Hãy lấy phụ đề YouTube, dán phụ đề tiếng Hàn hoặc chọn Hội thoại mẫu trước.');
      return;
    }

    if (cues.length === 0) {
      setCues(activeCues);
    }

    setIsGenerating(true);
    try {
      const resp = await fetch('/api/shadowing/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cues: activeCues,
          mode: selectionMode,
          difficulty,
          learnedItems: selectionMode === 'learned' ? learnedItems : [],
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Không thể tạo bài tập Shadowing.');
      }
      if (!Array.isArray(data.items) || data.items.length === 0) {
        throw new Error('AI chưa tách được câu nào phù hợp. Hãy thử chế độ "Toàn bộ video".');
      }
      setExercise({
        titleVi: typeof data.titleVi === 'string' && data.titleVi ? data.titleVi : 'Bài tập Shadowing',
        selectionNoteVi:
          typeof data.selectionNoteVi === 'string' ? data.selectionNoteVi : undefined,
        items: data.items,
      });
      setAnswers({});
      setChecked(false);
      setRevealedItems({});
      setActiveJumpSec(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối khi tạo bài tập.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleJumpToTimestamp = (sec: number, fallbackKorean?: string) => {
    const targetSec = Math.max(0, Math.floor(sec));
    setActiveJumpSec(targetSec);
    if (videoId && iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func: 'seekTo', args: [targetSec, true] }),
        'https://www.youtube.com'
      );
      iframeRef.current.contentWindow.postMessage(
        JSON.stringify({ event: 'command', func: 'playVideo', args: [] }),
        'https://www.youtube.com'
      );
    } else if (fallbackKorean) {
      speakKorean(fallbackKorean, 'normal');
    }
  };

  const scoreSummary = useMemo(() => {
    if (!exercise) return { total: 0, correct: 0, filled: 0 };
    let total = 0;
    let correct = 0;
    let filled = 0;
    for (const item of exercise.items) {
      let bIdx = 0;
      for (const part of item.parts) {
        if (part.type === 'blank') {
          total += 1;
          const val = answers[sanitizeBlanksKey(item.id, bIdx)] || '';
          if (val.trim()) filled += 1;
          if (isClozeAnswerCorrect(val, part.value)) correct += 1;
          bIdx += 1;
        }
      }
    }
    return { total, correct, filled };
  }, [exercise, answers]);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Intro & Input Card */}
      <div className="relative overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_8px_28px_-12px_rgba(170,105,91,0.16)] sm:p-6 dark:border-[#523E33] dark:bg-[#2E231D]">
        <DoodleSparkle
          className="pointer-events-none absolute top-4 right-5 h-5 w-5 opacity-75"
          color="#77C9C5"
        />

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
              <Headphones className="h-5 w-5 text-[#F97940] dark:text-[#FFB76D]" />
              Luyện nghe &amp; Shadowing
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#735343] dark:text-[#D8BFA9]">
              Dán link YouTube có phụ đề tiếng Hàn hoặc tải/dán file phụ đề (.srt, .vtt) để tạo bài điền chỗ trống kèm nút tua đúng giây.
            </p>
          </div>
          <button
            type="button"
            onClick={handleUseSamplePreset}
            className="rounded-full border border-[#EABD86] bg-[#F9E5CC]/65 px-3.5 py-1.5 text-xs font-bold text-[#734A08] hover:bg-[#F9E5CC] dark:border-[#6B5142] dark:bg-[#3A2C24] dark:text-[#FFD283]"
          >
            Thử nhanh hội thoại mẫu
          </button>
        </div>

        {/* Source Switcher */}
        <div className="mt-4 inline-flex rounded-full border border-[#EBD8C3] bg-[#F9E5CC]/40 p-1 dark:border-[#523E33] dark:bg-[#231A15]">
          <button
            type="button"
            onClick={() => setSourceTab('youtube')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
              sourceTab === 'youtube'
                ? 'bg-[#FFFDF9] text-[#B84A24] shadow-sm dark:bg-[#3A2C24] dark:text-[#FFB76D]'
                : 'text-[#735343] hover:text-[#4E3629] dark:text-[#C9B09A]'
            }`}
          >
            <Youtube className="h-3.5 w-3.5" />
            Link YouTube
          </button>
          <button
            type="button"
            onClick={() => setSourceTab('transcript')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
              sourceTab === 'transcript'
                ? 'bg-[#FFFDF9] text-[#B84A24] shadow-sm dark:bg-[#3A2C24] dark:text-[#FFB76D]'
                : 'text-[#735343] hover:text-[#4E3629] dark:text-[#C9B09A]'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            Dán / Tải phụ đề
          </button>
        </div>

        {sourceTab === 'youtube' ? (
          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
            <label htmlFor="shadowing-yt-url" className="sr-only">
              Link video YouTube tiếng Hàn
            </label>
            <input
              id="shadowing-yt-url"
              type="url"
              value={youtubeUrl}
              onChange={(e) => setYoutubeUrl(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=... (video có phụ đề tiếng Hàn)"
              className="flex-1 rounded-full border border-[#EBD8C3] bg-[#FFFBF5] px-4 py-2.5 text-sm text-[#4E3629] placeholder:text-[#9A7A68] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7]"
            />
            <button
              type="button"
              disabled={isFetchingSubs || !youtubeUrl.trim()}
              onClick={() => void handleFetchYouTube()}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#F97940]/45 bg-[#FEE8DD] px-5 py-2.5 text-xs font-extrabold text-[#B84A24] hover:bg-[#FBC9AE]/75 disabled:opacity-50 dark:border-[#FFB76D]/40 dark:bg-[#3A2C24] dark:text-[#FFB76D]"
            >
              {isFetchingSubs && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Lấy phụ đề YouTube
            </button>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
                Hỗ trợ dán thẳng từ &ldquo;Hiện bản chép lời&rdquo; trên YouTube (0:05 xuống dòng lời thoại), .srt, .vtt hoặc từng câu tiếng Hàn.
              </span>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".srt,.vtt,.txt"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleTranscriptFile(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Tải tệp .srt / .vtt / .txt
                </button>
                <button
                  type="button"
                  onClick={handleLoadTranscript}
                  className="rounded-full border border-[#EABD86] bg-[#F9E5CC]/70 px-3.5 py-1.5 text-xs font-bold text-[#734A08] hover:bg-[#F9E5CC] dark:border-[#6B5142] dark:bg-[#3A2C24] dark:text-[#FFD283]"
                >
                  Đọc phụ đề
                </button>
              </div>
            </div>
            <label htmlFor="shadowing-transcript" className="sr-only">
              Nội dung phụ đề tiếng Hàn
            </label>
            <textarea
              id="shadowing-transcript"
              rows={4}
              value={transcriptText}
              onChange={(e) => setTranscriptText(e.target.value)}
              placeholder={'0:05\n안녕하세요!\n0:09\n오늘 도서관에서 한국어를 공부했어요.'}
              className="font-korean w-full rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-3.5 text-sm leading-relaxed text-[#4E3629] placeholder:text-[#9A7A68] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7]"
            />
          </div>
        )}

        {/* Mode & Difficulty Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-[#EBD8C3] pt-4 dark:border-[#523E33]">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#8C6B59] dark:text-[#C9B09A]">Chọn câu:</span>
              <button
                type="button"
                onClick={() => setSelectionMode('learned')}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                  selectionMode === 'learned'
                    ? 'bg-[#C8E4E8] text-[#2D4F5C] dark:bg-[#6C909E]/35 dark:text-[#C8E4E8]'
                    : 'bg-[#F9E5CC]/45 text-[#735343] dark:bg-[#3A2C24] dark:text-[#D8BFA9]'
                }`}
              >
                Theo kiến thức đã học
              </button>
              <button
                type="button"
                onClick={() => setSelectionMode('all')}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                  selectionMode === 'all'
                    ? 'bg-[#C8E4E8] text-[#2D4F5C] dark:bg-[#6C909E]/35 dark:text-[#C8E4E8]'
                    : 'bg-[#F9E5CC]/45 text-[#735343] dark:bg-[#3A2C24] dark:text-[#D8BFA9]'
                }`}
              >
                Toàn bộ video
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#8C6B59] dark:text-[#C9B09A]">Độ khó:</span>
              {(
                [
                  { id: 'easy', label: 'Dễ' },
                  { id: 'medium', label: 'Trung bình' },
                  { id: 'hard', label: 'Khó' },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDifficulty(d.id)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                    difficulty === d.id
                      ? 'bg-[#FFDB7B] text-[#734A08] dark:bg-[#EAAF3E]/40 dark:text-[#FFE099]'
                      : 'bg-[#F9E5CC]/45 text-[#735343] dark:bg-[#3A2C24] dark:text-[#D8BFA9]'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating || (cues.length === 0 && !transcriptText.trim())}
            onClick={() => void handleGenerateExercise()}
            className="inline-flex items-center gap-2 rounded-full bg-[#DD5A28] px-5 py-2 text-xs font-extrabold text-white shadow-[0_6px_16px_-6px_rgba(221,90,40,0.45)] hover:bg-[#C74B1C] disabled:opacity-50 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
          >
            {isGenerating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Tạo bài Shadowing
          </button>
        </div>

        {cues.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold text-[#5C412E] dark:text-[#E8D4C2]">
            <span className="rounded-full bg-[#B2D0B5]/50 px-3 py-0.5 font-bold text-[#315236] dark:bg-[#9FAF64]/25 dark:text-[#D4E69E]">
              {isSamplePreset
                ? `Đang dùng ${cues.length} câu hội thoại mẫu`
                : `Đã nạp ${cues.length} dòng phụ đề${isAutoCaptions ? ' (tự động)' : ''}`}
            </span>
            {videoTitle && <span className="truncate text-[#735343] dark:text-[#C9B09A]">{videoTitle}</span>}
            {selectionMode === 'learned' && learnedItems.length === 0 && (
              <span className="text-[#B84A24] dark:text-[#FFB76D]">
                Kho lưu trữ đang trống — AI sẽ chọn các câu cơ bản nhất.
              </span>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="mt-3 rounded-2xl border border-[#E8755B]/45 bg-[#FFCCCC]/45 px-4 py-2.5 text-xs font-semibold text-[#832C22] dark:bg-[#E8755B]/20 dark:text-[#FFD2CC]">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Embedded YouTube Player (strictly youtube.com embed with validated 11-char ID) */}
      {videoId && (
        <div className="overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-3 shadow-[0_8px_24px_-12px_rgba(170,105,91,0.16)] dark:border-[#523E33] dark:bg-[#2E231D]">
          <div className="aspect-video w-full overflow-hidden rounded-2xl bg-black">
            <iframe
              ref={iframeRef}
              title={videoTitle || 'Video luyện Shadowing YouTube'}
              src={`https://www.youtube.com/embed/${videoId}?enablejsapi=1&rel=0&modestbranding=1`}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          {activeJumpSec !== null && (
            <div className="mt-2 px-2 text-xs font-semibold text-[#735343] dark:text-[#D8BFA9]">
              Đang phát từ mốc thời gian <span className="font-mono font-bold text-[#B84A24] dark:text-[#FFB76D]">{formatTimestamp(activeJumpSec)}</span>
            </div>
          )}
        </div>
      )}

      {/* Shadowing Exercise List */}
      {exercise && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] px-5 py-4 shadow-[0_6px_20px_-10px_rgba(170,105,91,0.14)] dark:border-[#523E33] dark:bg-[#2E231D]">
            <div>
              <h3 className="text-base font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                {exercise.titleVi}
              </h3>
              {exercise.selectionNoteVi && (
                <p className="mt-0.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
                  {exercise.selectionNoteVi}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHints((h) => !h)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold ${
                  showHints
                    ? 'bg-[#FFDB7B]/55 text-[#734A08] dark:bg-[#EAAF3E]/25 dark:text-[#FFE099]'
                    : 'bg-[#F9E5CC]/50 text-[#735343] dark:bg-[#3A2C24] dark:text-[#D8BFA9]'
                }`}
              >
                <HelpCircle className="h-3.5 w-3.5" />
                {showHints ? 'Đang hiện gợi ý' : 'Hiện gợi ý'}
              </button>
              <button
                type="button"
                onClick={() => setShowTranslations((t) => !t)}
                className="rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
              >
                {showTranslations ? 'Ẩn dịch nghĩa' : 'Hiện dịch nghĩa'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAnswers({});
                  setChecked(false);
                  setRevealedItems({});
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-3 py-1.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Làm lại
              </button>
              <button
                type="button"
                onClick={() => setChecked(true)}
                className="rounded-full bg-[#9FAF64] px-4 py-1.5 text-xs font-extrabold text-white hover:bg-[#8E9E55] dark:bg-[#B9D672] dark:text-[#243018]"
              >
                Kiểm tra ({scoreSummary.filled}/{scoreSummary.total})
              </button>
            </div>
          </div>

          {checked && (
            <div className="rounded-2xl border border-[#9FAF64]/55 bg-[#B2D0B5]/35 px-4 py-3 text-center text-sm font-extrabold text-[#315236] dark:border-[#B9D672]/40 dark:bg-[#9FAF64]/20 dark:text-[#D4E69E]">
              Kết quả: {scoreSummary.correct} / {scoreSummary.total} chỗ trống chính xác
            </div>
          )}

          <div className="space-y-3">
            {exercise.items.map((item, idx) => {
              const isRevealed = Boolean(revealedItems[item.id]);
              let blankCursor = 0;

              return (
                <div
                  key={`${item.id}-${idx}`}
                  className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-4 shadow-[0_6px_18px_-12px_rgba(170,105,91,0.14)] sm:p-5 dark:border-[#523E33] dark:bg-[#2E231D]"
                >
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleJumpToTimestamp(item.startSec, item.korean)}
                        title={
                          videoId
                            ? `Tua video đến giây ${formatTimestamp(item.startSec)}`
                            : 'Nghe mẫu câu này'
                        }
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 font-mono text-xs font-bold transition-colors ${
                          activeJumpSec === Math.floor(item.startSec)
                            ? 'bg-[#DD5A28] text-white dark:bg-[#FFB76D] dark:text-[#2E1E14]'
                            : 'bg-[#FEE8DD] text-[#B84A24] hover:bg-[#FBC9AE]/80 dark:bg-[#3A2C24] dark:text-[#FFB76D]'
                        }`}
                      >
                        <Play className="h-3 w-3 fill-current" />
                        {formatTimestamp(item.startSec)}
                      </button>

                      <button
                        type="button"
                        onClick={() => speakKorean(item.korean, 'normal')}
                        className="inline-flex items-center gap-1 rounded-full border border-[#EBD8C3] bg-[#FFFBF5] px-3 py-1 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
                      >
                        <Volume2 className="h-3.5 w-3.5 text-[#AA695B] dark:text-[#FFB76D]" />
                        Nghe câu
                      </button>

                      {item.matchedLearned && item.matchedLearned.length > 0 && (
                        <span className="rounded-full bg-[#C8E4E8]/60 px-2.5 py-0.5 text-[11px] font-bold text-[#2D4F5C] dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]">
                          Khớp đã học: {item.matchedLearned.slice(0, 3).join(', ')}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setRevealedItems((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-[#8C6B59] hover:bg-[#F9E5CC]/60 hover:text-[#4E3629] dark:text-[#C9B09A] dark:hover:bg-[#3A2C24]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {isRevealed ? 'Ẩn đáp án' : 'Hiện đáp án'}
                    </button>
                  </div>

                  {/* Cloze Sentence with inline inputs */}
                  <div className="font-korean flex flex-wrap items-baseline gap-y-2.5 text-lg font-bold leading-relaxed text-[#4E3629] dark:text-[#FDF3E7]">
                    {item.parts.map((part, pIdx) => {
                      if (part.type === 'text') {
                        return (
                          <span key={pIdx} className="whitespace-pre-wrap">
                            {part.value}
                          </span>
                        );
                      }

                      const currentBlankIdx = blankCursor++;
                      const key = sanitizeBlanksKey(item.id, currentBlankIdx);
                      const userVal = answers[key] || '';
                      const isCorrect = isClozeAnswerCorrect(userVal, part.value);
                      const hangulCount = (part.value.match(/[\uAC00-\uD7AF\u3130-\u318F]/g) || []).length;
                      const otherCount = Math.max(0, part.value.length - hangulCount);
                      const inputWidthRem = Math.min(
                        18,
                        Math.max(5.5, hangulCount * 1.2 + otherCount * 0.65 + 2.2)
                      );

                      let inputCls =
                        'border-[#EABD86] bg-[#FFFBF5] text-[#4E3629] focus:border-[#F97940] dark:border-[#6B5142] dark:bg-[#3A2C24] dark:text-[#FDF3E7]';
                      if (checked) {
                        inputCls = isCorrect
                          ? 'border-[#9FAF64] bg-[#B2D0B5]/40 text-[#315236] dark:border-[#B9D672] dark:bg-[#9FAF64]/25 dark:text-[#D4E69E]'
                          : 'border-[#E8755B] bg-[#FFCCCC]/45 text-[#832C22] dark:border-[#E8755B] dark:bg-[#E8755B]/25 dark:text-[#FFD2CC]';
                      }

                      return (
                        <span key={pIdx} className="mx-1 inline-flex flex-col items-center align-baseline">
                          <span className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              value={userVal}
                              aria-label={`Chỗ trống ${currentBlankIdx + 1} câu ${idx + 1}`}
                              onChange={(e) =>
                                setAnswers((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              style={{ width: `${inputWidthRem.toFixed(1)}rem` }}
                              placeholder="..."
                              className={`font-korean rounded-xl border-2 px-3 py-0.5 text-center text-base font-bold focus:outline-none ${inputCls}`}
                            />
                            {checked &&
                              (isCorrect ? (
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#315236] dark:text-[#B9D672]" />
                              ) : (
                                <XCircle className="h-4 w-4 shrink-0 text-[#832C22] dark:text-[#FFD2CC]" />
                              ))}
                          </span>
                          {(isRevealed || (checked && !isCorrect)) && (
                            <span className="mt-0.5 text-[11px] font-bold text-[#B84A24] dark:text-[#FFB76D]">
                              {part.value}
                            </span>
                          )}
                          {showHints && part.hint && !isRevealed && !(checked && !isCorrect) && (
                            <span className="mt-0.5 font-sans text-[10px] font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
                              ({part.hint})
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>

                  {/* Optional Vietnamese translation & Hangul liaison note */}
                  {(showTranslations || isRevealed || item.pronunciationNote) && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-dashed border-[#EBD8C3]/80 pt-2.5 text-xs dark:border-[#523E33]">
                      {item.pronunciationNote && (
                        <span className="font-korean rounded-full bg-[#C8E4E8]/45 px-2.5 py-0.5 font-semibold text-[#2D4F5C] dark:bg-[#6C909E]/25 dark:text-[#C8E4E8]">
                          Nối âm: [{item.pronunciationNote}]
                        </span>
                      )}
                      {(showTranslations || isRevealed) && (
                        <span className="text-[#6B4F3E] dark:text-[#E8D4C2]">
                          {item.translationVi}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Practical Shadowing Workflow Tip */}
      <div className="flex items-start gap-3 rounded-3xl border border-[#EABD86]/60 bg-[#F9E5CC]/40 p-4 text-xs leading-relaxed text-[#5C412E] dark:border-[#6B5142] dark:bg-[#3A2C24]/70 dark:text-[#E8D4C2]">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-[#EAAF3E]" />
        <div>
          <span className="font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
            Mẹo luyện Shadowing hiệu quả:
          </span>{' '}
          (1) Bấm mốc thời gian để nghe câu trọn vẹn 2 lần không nhìn chữ → (2) Nhại theo đúng ngữ điệu và nối âm → (3) Điền chỗ trống ở mức Dễ rồi nâng lên Trung bình/Khó → (4) Nếu video bị giới hạn phụ đề tự động, hãy tải tệp .srt/.vtt từ video dán vào là luôn tua đúng giây được.
        </div>
      </div>
    </div>
  );
}
