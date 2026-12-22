import { useMemo, useRef, useState } from 'react';
import {
  BookOpenText,
  CheckCircle2,
  Eye,
  FileUp,
  Loader2,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { ArchiveItem } from '../types/hangul';
import { speakKorean } from '../utils/tts';
import { DoodleFlower } from './DoodleIcons';

interface ReadingViewProps {
  archive: ArchiveItem[];
}

type ReadingMode = 'ai' | 'custom';
type ReadingLength = 'short' | 'medium' | 'long';

interface ReadingVocab {
  word: string;
  meaningVi: string;
  pronunciation?: string;
}

interface ReadingMC {
  id: string;
  questionKo: string;
  questionVi: string;
  options: string[];
  correctIndex: number;
  explanationVi: string;
}

interface ReadingOpenQ {
  id: string;
  promptKo: string;
  promptVi: string;
  guideVi: string;
  sampleAnswer: string;
}

interface ReadingLesson {
  titleKo: string;
  titleVi: string;
  level: number;
  topic: string;
  passage: string;
  translationVi: string;
  vocabList: ReadingVocab[];
  multipleChoice: ReadingMC[];
  openQuestions: ReadingOpenQ[];
}

interface GradeResult {
  score: number;
  feedbackVi: string;
  improvedAnswer: string;
  grammarTipVi?: string;
}

const TOPIC_PRESETS = [
  'Đời sống hằng ngày',
  'Du lịch Hàn Quốc',
  'Ẩm thực',
  'Học tập & Công việc',
  'Văn hóa & Phim ảnh',
];

export function ReadingView({ archive }: ReadingViewProps) {
  const [mode, setMode] = useState<ReadingMode>('ai');
  const [level, setLevel] = useState<number>(2);
  const [topic, setTopic] = useState<string>('Đời sống hằng ngày');
  const [length, setLength] = useState<ReadingLength>('medium');
  const [weaveSaved, setWeaveSaved] = useState<boolean>(true);
  const [customText, setCustomText] = useState<string>('');

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lesson, setLesson] = useState<ReadingLesson | null>(null);
  const [showTranslation, setShowTranslation] = useState(false);

  const [mcSelections, setMcSelections] = useState<Record<string, number>>({});
  const [openAnswers, setOpenAnswers] = useState<Record<string, string>>({});
  const [revealedSamples, setRevealedSamples] = useState<Record<string, boolean>>({});
  const [gradingMap, setGradingMap] = useState<Record<string, boolean>>({});
  const [gradeResults, setGradeResults] = useState<Record<string, GradeResult>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const learnedItems = useMemo(() => {
    const unique = new Set<string>();
    for (const it of archive) {
      const key = (it.dictionaryForm || it.korean || '').trim();
      if (key) unique.add(key);
    }
    return Array.from(unique).slice(0, 40);
  }, [archive]);

  const handleUploadPassage = (file: File) => {
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setCustomText(text.slice(0, 5000));
    };
    reader.onerror = () => setErrorMsg('Không thể đọc tệp bài đọc này.');
    reader.readAsText(file, 'utf-8');
  };

  const handleGenerate = async () => {
    setErrorMsg(null);
    if (mode === 'custom' && customText.trim().length < 15) {
      setErrorMsg('Hãy dán hoặc tải lên bài đọc tiếng Hàn ít nhất 15 ký tự.');
      return;
    }

    setIsLoading(true);
    try {
      const resp = await fetch('/api/reading/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          level,
          topic: topic.trim() || 'Đời sống hằng ngày',
          length,
          customText: mode === 'custom' ? customText.trim() : '',
          learnedItems: mode === 'ai' && weaveSaved ? learnedItems : [],
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Không thể tạo bài đọc.');
      }

      setLesson({
        titleKo: typeof data.titleKo === 'string' ? data.titleKo : '읽기 연습',
        titleVi: typeof data.titleVi === 'string' ? data.titleVi : 'Bài đọc hiểu tiếng Hàn',
        level: Number(data.level) || level,
        topic: typeof data.topic === 'string' ? data.topic : topic,
        passage: typeof data.passage === 'string' ? data.passage : '',
        translationVi: typeof data.translationVi === 'string' ? data.translationVi : '',
        vocabList: Array.isArray(data.vocabList) ? data.vocabList : [],
        multipleChoice: Array.isArray(data.multipleChoice) ? data.multipleChoice : [],
        openQuestions: Array.isArray(data.openQuestions) ? data.openQuestions : [],
      });
      setShowTranslation(false);
      setMcSelections({});
      setOpenAnswers({});
      setRevealedSamples({});
      setGradeResults({});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối khi tạo bài đọc.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGradeOpen = async (q: ReadingOpenQ) => {
    if (!lesson) return;
    const answer = (openAnswers[q.id] || '').trim();
    if (!answer) {
      setErrorMsg('Hãy nhập câu trả lời tự luận trước khi bấm chấm điểm bằng AI.');
      return;
    }

    setErrorMsg(null);
    setGradingMap((prev) => ({ ...prev, [q.id]: true }));
    try {
      const resp = await fetch('/api/reading/grade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passage: lesson.passage,
          question: `${q.promptKo}\n${q.promptVi}`,
          userAnswer: answer,
          level: lesson.level,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Không thể chấm câu trả lời.');
      }
      setGradeResults((prev) => ({
        ...prev,
        [q.id]: {
          score: Number(data.score) || 0,
          feedbackVi: typeof data.feedbackVi === 'string' ? data.feedbackVi : '',
          improvedAnswer: typeof data.improvedAnswer === 'string' ? data.improvedAnswer : '',
          grammarTipVi: typeof data.grammarTipVi === 'string' ? data.grammarTipVi : undefined,
        },
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi kết nối khi chấm bài.');
    } finally {
      setGradingMap((prev) => ({ ...prev, [q.id]: false }));
    }
  };

  const mcScore = useMemo(() => {
    if (!lesson) return { answered: 0, correct: 0, total: 0 };
    let answered = 0;
    let correct = 0;
    for (const q of lesson.multipleChoice) {
      const sel = mcSelections[q.id];
      if (typeof sel === 'number') {
        answered += 1;
        if (sel === q.correctIndex) correct += 1;
      }
    }
    return { answered, correct, total: lesson.multipleChoice.length };
  }, [lesson, mcSelections]);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {/* Reading Setup Card */}
      <div className="relative overflow-hidden rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_8px_28px_-12px_rgba(170,105,91,0.16)] sm:p-6 dark:border-[#523E33] dark:bg-[#2E231D]">
        <DoodleFlower
          className="pointer-events-none absolute top-4 right-5 h-8 w-8 opacity-75"
          color="#FBC9AE"
        />

        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
          <BookOpenText className="h-5 w-5 text-[#6C909E] dark:text-[#ADCCD1]" />
          Luyện đọc hiểu (Reading)
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[#735343] dark:text-[#D8BFA9]">
          Tạo bài đọc theo cấp độ TOPIK 1–6 hoặc tải bài đọc riêng của bạn để làm trắc nghiệm và tự luận có AI chấm &amp; góp ý.
        </p>

        {/* Mode Switcher */}
        <div className="mt-4 inline-flex flex-wrap rounded-full border border-[#EBD8C3] bg-[#F9E5CC]/40 p-1 dark:border-[#523E33] dark:bg-[#231A15]">
          <button
            type="button"
            onClick={() => setMode('ai')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
              mode === 'ai'
                ? 'bg-[#FFFDF9] text-[#B84A24] shadow-sm dark:bg-[#3A2C24] dark:text-[#FFB76D]'
                : 'text-[#735343] hover:text-[#4E3629] dark:text-[#C9B09A]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            Bài đọc theo cấp độ (AI tạo)
          </button>
          <button
            type="button"
            onClick={() => setMode('custom')}
            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
              mode === 'custom'
                ? 'bg-[#FFFDF9] text-[#B84A24] shadow-sm dark:bg-[#3A2C24] dark:text-[#FFB76D]'
                : 'text-[#735343] hover:text-[#4E3629] dark:text-[#C9B09A]'
            }`}
          >
            <FileUp className="h-3.5 w-3.5" />
            Tải / Dán bài đọc riêng
          </button>
        </div>

        {/* TOPIK Level Selector */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[#8C6B59] dark:text-[#C9B09A]">Cấp độ TOPIK:</span>
          {[1, 2, 3, 4, 5, 6].map((lv) => (
            <button
              key={lv}
              type="button"
              onClick={() => setLevel(lv)}
              className={`rounded-full px-3.5 py-1 text-xs font-extrabold transition-colors ${
                level === lv
                  ? 'bg-[#6C909E] text-white dark:bg-[#ADCCD1] dark:text-[#21333B]'
                  : 'bg-[#F9E5CC]/50 text-[#5C412E] hover:bg-[#F9E5CC] dark:bg-[#3A2C24] dark:text-[#E8D4C2]'
              }`}
            >
              TOPIK {lv}
            </button>
          ))}
        </div>

        {mode === 'ai' ? (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[#8C6B59] dark:text-[#C9B09A]">Chủ đề:</span>
              {TOPIC_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTopic(preset)}
                  className={`rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                    topic === preset
                      ? 'bg-[#FEE8DD] text-[#B84A24] ring-1 ring-[#F97940]/45 dark:bg-[#523E33] dark:text-[#FFB76D]'
                      : 'bg-[#FFFBF5] text-[#735343] ring-1 ring-[#EBD8C3] dark:bg-[#3A2C24] dark:text-[#D8BFA9] dark:ring-[#523E33]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <label className="sr-only" htmlFor="reading-custom-topic">
                  Chủ đề tự chọn
                </label>
                <input
                  id="reading-custom-topic"
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Hoặc nhập chủ đề bạn thích..."
                  className="rounded-full border border-[#EBD8C3] bg-[#FFFBF5] px-4 py-1.5 text-xs font-semibold text-[#4E3629] placeholder:text-[#9A7A68] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7]"
                />
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: 'short', label: 'Ngắn' },
                      { id: 'medium', label: 'Vừa' },
                      { id: 'long', label: 'Dài' },
                    ] as const
                  ).map((len) => (
                    <button
                      key={len.id}
                      type="button"
                      onClick={() => setLength(len.id)}
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        length === len.id
                          ? 'bg-[#FFDB7B] text-[#734A08] dark:bg-[#EAAF3E]/40 dark:text-[#FFE099]'
                          : 'bg-[#F9E5CC]/45 text-[#735343] dark:bg-[#3A2C24] dark:text-[#D8BFA9]'
                      }`}
                    >
                      {len.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#5C412E] dark:text-[#E8D4C2]">
                <input
                  type="checkbox"
                  checked={weaveSaved}
                  onChange={(e) => setWeaveSaved(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#DD5A28]"
                />
                Lồng ghép từ &amp; ngữ pháp đã lưu
              </label>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
                Dán văn bản tiếng Hàn hoặc tải tệp .txt / .md để AI tạo 4 câu trắc nghiệm &amp; 2 câu tự luận.
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleUploadPassage(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
              >
                <FileUp className="h-3.5 w-3.5" />
                Tải tệp .txt / .md
              </button>
            </div>
            <label htmlFor="reading-custom-passage" className="sr-only">
              Nội dung bài đọc tiếng Hàn riêng
            </label>
            <textarea
              id="reading-custom-passage"
              rows={5}
              value={customText}
              onChange={(e) => setCustomText(e.target.value)}
              placeholder="Dán đoạn văn hoặc bài đọc tiếng Hàn của bạn vào đây..."
              className="font-korean w-full rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-3.5 text-sm leading-relaxed text-[#4E3629] placeholder:text-[#9A7A68] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#FDF3E7]"
            />
          </div>
        )}

        <div className="mt-4 flex items-center justify-end">
          <button
            type="button"
            disabled={isLoading || (mode === 'custom' && customText.trim().length < 15)}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-2 rounded-full bg-[#DD5A28] px-6 py-2.5 text-xs font-extrabold text-white shadow-[0_6px_16px_-6px_rgba(221,90,40,0.45)] hover:bg-[#C74B1C] disabled:opacity-50 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
          >
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Tạo bài đọc &amp; bài tập
          </button>
        </div>

        {errorMsg && (
          <div className="mt-3 rounded-2xl border border-[#E8755B]/45 bg-[#FFCCCC]/45 px-4 py-2.5 text-xs font-semibold text-[#832C22] dark:bg-[#E8755B]/20 dark:text-[#FFD2CC]">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Generated Reading Lesson */}
      {lesson && (
        <div className="space-y-5">
          {/* Passage Card */}
          <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_8px_28px_-12px_rgba(170,105,91,0.16)] sm:p-7 dark:border-[#523E33] dark:bg-[#2E231D]">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-[#EBD8C3] pb-4 dark:border-[#523E33]">
              <div>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#C8E4E8] px-2.5 py-0.5 text-[11px] font-extrabold text-[#2D4F5C] dark:bg-[#6C909E]/35 dark:text-[#C8E4E8]">
                    TOPIK {lesson.level}
                  </span>
                  <span className="text-xs font-bold text-[#8C6B59] dark:text-[#C9B09A]">
                    {lesson.topic}
                  </span>
                </div>
                <h3 className="font-korean text-xl font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                  {lesson.titleKo}
                </h3>
                <p className="text-xs font-semibold text-[#735343] dark:text-[#D8BFA9]">
                  {lesson.titleVi}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakKorean(lesson.passage, 'normal')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#F9E5CC]/55 px-3.5 py-1.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC] dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[#AA695B] dark:text-[#FFB76D]" />
                  Nghe bài đọc
                </button>
                <button
                  type="button"
                  onClick={() => setShowTranslation((t) => !t)}
                  className="rounded-full border border-[#EBD8C3] bg-[#FFFFFF] px-3.5 py-1.5 text-xs font-bold text-[#5C412E] hover:bg-[#F9E5CC]/60 dark:border-[#523E33] dark:bg-[#3A2C24] dark:text-[#E8D4C2]"
                >
                  {showTranslation ? 'Ẩn bản dịch' : 'Hiện bản dịch'}
                </button>
              </div>
            </div>

            <div className="font-korean mt-5 whitespace-pre-line text-base font-medium leading-[1.95] text-[#4E3629] sm:text-lg dark:text-[#FDF3E7]">
              {lesson.passage}
            </div>

            {showTranslation && lesson.translationVi && (
              <div className="mt-4 rounded-2xl bg-[#F9E5CC]/40 p-4 text-sm leading-relaxed text-[#5C412E] dark:bg-[#3A2C24] dark:text-[#E8D4C2]">
                <div className="mb-1 text-xs font-extrabold text-[#B84A24] dark:text-[#FFB76D]">
                  Bản dịch tiếng Việt
                </div>
                <p className="whitespace-pre-line">{lesson.translationVi}</p>
              </div>
            )}

            {lesson.vocabList.length > 0 && (
              <div className="mt-5 border-t border-dashed border-[#EBD8C3] pt-4 dark:border-[#523E33]">
                <div className="mb-2 text-xs font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                  Từ vựng nổi bật trong bài
                </div>
                <div className="flex flex-wrap gap-2">
                  {lesson.vocabList.map((v, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#EBD8C3] bg-[#FFFBF5] px-3 py-1 text-xs dark:border-[#523E33] dark:bg-[#3A2C24]"
                    >
                      <strong className="font-korean text-[#4E3629] dark:text-[#FDF3E7]">
                        {v.word}
                      </strong>
                      {v.pronunciation && v.pronunciation !== v.word && (
                        <span className="font-korean text-[11px] text-[#6C909E] dark:text-[#ADCCD1]">
                          [{v.pronunciation}]
                        </span>
                      )}
                      <span className="text-[#735343] dark:text-[#D8BFA9]">· {v.meaningVi}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Part 1: Multiple Choice */}
          {lesson.multipleChoice.length > 0 && (
            <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_8px_24px_-12px_rgba(170,105,91,0.14)] sm:p-6 dark:border-[#523E33] dark:bg-[#2E231D]">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                  Phần 1: Trắc nghiệm ({lesson.multipleChoice.length} câu)
                </h3>
                <span className="rounded-full bg-[#B2D0B5]/50 px-3 py-1 font-mono text-xs font-extrabold text-[#315236] dark:bg-[#9FAF64]/25 dark:text-[#D4E69E]">
                  Đúng: {mcScore.correct}/{mcScore.total}
                </span>
              </div>

              <div className="space-y-5">
                {lesson.multipleChoice.map((q, qIdx) => {
                  const chosen = mcSelections[q.id];
                  const answered = typeof chosen === 'number';
                  return (
                    <div
                      key={q.id || qIdx}
                      className="rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-4 dark:border-[#523E33] dark:bg-[#3A2C24]"
                    >
                      <div className="font-korean text-sm font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                        {qIdx + 1}. {q.questionKo}
                      </div>
                      <div className="mt-0.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
                        {q.questionVi}
                      </div>

                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        {q.options.map((opt, oIdx) => {
                          const isSelected = chosen === oIdx;
                          const isRight = oIdx === q.correctIndex;
                          let cls =
                            'border-[#EBD8C3] bg-[#FFFFFF] text-[#4E3629] hover:border-[#F97940]/60 dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#FDF3E7]';
                          if (answered) {
                            if (isRight) {
                              cls =
                                'border-[#9FAF64] bg-[#B2D0B5]/45 text-[#315236] dark:border-[#B9D672] dark:bg-[#9FAF64]/25 dark:text-[#D4E69E]';
                            } else if (isSelected) {
                              cls =
                                'border-[#E8755B] bg-[#FFCCCC]/50 text-[#832C22] dark:border-[#E8755B] dark:bg-[#E8755B]/25 dark:text-[#FFD2CC]';
                            }
                          }
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() =>
                                setMcSelections((prev) => ({ ...prev, [q.id]: oIdx }))
                              }
                              className={`font-korean flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-xs font-bold transition-colors ${cls}`}
                            >
                              <span>{opt}</span>
                              {answered && isRight && (
                                <CheckCircle2 className="h-4 w-4 shrink-0" />
                              )}
                              {answered && isSelected && !isRight && (
                                <XCircle className="h-4 w-4 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {answered && q.explanationVi && (
                        <p className="mt-2.5 rounded-xl bg-[#F9E5CC]/45 px-3 py-2 text-xs leading-relaxed text-[#5C412E] dark:bg-[#2E231D] dark:text-[#E8D4C2]">
                          {q.explanationVi}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Part 2: Open-ended Questions */}
          {lesson.openQuestions.length > 0 && (
            <div className="rounded-3xl border border-[#EBD8C3] bg-[#FFFDF9] p-5 shadow-[0_8px_24px_-12px_rgba(170,105,91,0.14)] sm:p-6 dark:border-[#523E33] dark:bg-[#2E231D]">
              <h3 className="mb-4 text-base font-extrabold text-[#4E3629] dark:text-[#FDF3E7]">
                Phần 2: Tự luận ({lesson.openQuestions.length} câu)
              </h3>

              <div className="space-y-4">
                {lesson.openQuestions.map((q, idx) => {
                  const grade = gradeResults[q.id];
                  const isGrading = Boolean(gradingMap[q.id]);
                  const showSample = Boolean(revealedSamples[q.id]);

                  return (
                    <div
                      key={q.id || idx}
                      className="rounded-2xl border border-[#EBD8C3] bg-[#FFFBF5] p-4 dark:border-[#523E33] dark:bg-[#3A2C24]"
                    >
                      <div className="font-korean text-sm font-bold text-[#4E3629] dark:text-[#FDF3E7]">
                        {idx + 1}. {q.promptKo}
                      </div>
                      <div className="mt-0.5 text-xs text-[#735343] dark:text-[#D8BFA9]">
                        {q.promptVi}
                      </div>
                      {q.guideVi && (
                        <div className="mt-1.5 text-[11px] font-semibold text-[#8C6B59] dark:text-[#C9B09A]">
                          Gợi ý: {q.guideVi}
                        </div>
                      )}

                      <textarea
                        rows={3}
                        value={openAnswers[q.id] || ''}
                        onChange={(e) =>
                          setOpenAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Viết câu trả lời của bạn bằng tiếng Hàn (hoặc tiếng Việt để kiểm tra ý hiểu)..."
                        className="font-korean mt-3 w-full rounded-2xl border border-[#EBD8C3] bg-[#FFFFFF] p-3 text-sm text-[#4E3629] placeholder:text-[#9A7A68] focus:border-[#F97940] focus:outline-none dark:border-[#523E33] dark:bg-[#2E231D] dark:text-[#FDF3E7]"
                      />

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedSamples((prev) => ({ ...prev, [q.id]: !prev[q.id] }))
                          }
                          className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold text-[#735343] hover:bg-[#F9E5CC]/60 dark:text-[#D8BFA9] dark:hover:bg-[#2E231D]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {showSample ? 'Ẩn đáp án mẫu' : 'Xem đáp án mẫu'}
                        </button>
                        <button
                          type="button"
                          disabled={isGrading || !(openAnswers[q.id] || '').trim()}
                          onClick={() => void handleGradeOpen(q)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#DD5A28] px-4 py-1.5 text-xs font-extrabold text-white hover:bg-[#C74B1C] disabled:opacity-50 dark:bg-[#FFB76D] dark:text-[#2E1E14]"
                        >
                          {isGrading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          Chấm &amp; góp ý bằng AI
                        </button>
                      </div>

                      {showSample && q.sampleAnswer && (
                        <div className="mt-3 rounded-xl bg-[#C8E4E8]/40 px-3.5 py-2.5 text-xs dark:bg-[#6C909E]/20">
                          <span className="font-extrabold text-[#2D4F5C] dark:text-[#C8E4E8]">
                            Đáp án mẫu:{' '}
                          </span>
                          <span className="font-korean text-[#4E3629] dark:text-[#FDF3E7]">
                            {q.sampleAnswer}
                          </span>
                        </div>
                      )}

                      {grade && (
                        <div className="mt-3 space-y-1.5 rounded-2xl border border-[#9FAF64]/50 bg-[#B2D0B5]/30 p-3.5 text-xs dark:border-[#B9D672]/40 dark:bg-[#9FAF64]/15">
                          <div className="flex items-center justify-between">
                            <span className="font-extrabold text-[#315236] dark:text-[#D4E69E]">
                              Nhận xét từ AI
                            </span>
                            <span className="rounded-full bg-[#FFFDF9] px-2.5 py-0.5 font-mono font-extrabold text-[#315236] dark:bg-[#2E231D] dark:text-[#D4E69E]">
                              {grade.score}/10
                            </span>
                          </div>
                          <p className="leading-relaxed text-[#4E3629] dark:text-[#E8D4C2]">
                            {grade.feedbackVi}
                          </p>
                          {grade.improvedAnswer && (
                            <p className="pt-1 text-[#4E3629] dark:text-[#FDF3E7]">
                              <strong>Gợi ý viết tự nhiên hơn: </strong>
                              <span className="font-korean">{grade.improvedAnswer}</span>
                            </p>
                          )}
                          {grade.grammarTipVi && (
                            <p className="text-[#5C412E] dark:text-[#D8BFA9]">
                              <strong>Mẹo nhỏ: </strong>
                              {grade.grammarTipVi}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
