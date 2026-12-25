import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { extractJsonObjectSafe } from './src/utils/jsonGuard.ts';

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

const YOUTUBE_VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

function extractYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (YOUTUBE_VIDEO_ID_RE.test(trimmed)) return trimmed;

  let parsed: URL;
  try {
    parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;

  let candidate = '';
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    candidate = parsed.pathname.replace(/^\/+/, '').split('/')[0] || '';
  } else if (
    parsed.pathname.startsWith('/embed/') ||
    parsed.pathname.startsWith('/shorts/') ||
    parsed.pathname.startsWith('/live/')
  ) {
    candidate = parsed.pathname.split('/')[2] || '';
  } else {
    candidate = parsed.searchParams.get('v') || '';
  }

  return YOUTUBE_VIDEO_ID_RE.test(candidate) ? candidate : null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function parseYouTubeTimedTextXml(
  xml: string
): Array<{ id: string; startSec: number; endSec: number; text: string }> {
  const cues: Array<{ id: string; startSec: number; endSec: number; text: string }> = [];
  const textTagRe =
    /<text\s+[^>]*start="([0-9.]+)"(?:\s+dur="([0-9.]+)")?[^>]*>([\s\S]*?)<\/text>/g;
  let match: RegExpExecArray | null;
  let idx = 1;
  while ((match = textTagRe.exec(xml)) !== null) {
    const startSec = parseFloat(match[1]) || 0;
    const dur = parseFloat(match[2] || '3') || 3;
    const text = decodeHtmlEntities(match[3].replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ')
      .trim();
    if (text) {
      cues.push({ id: `yt-${idx++}`, startSec, endSec: startSec + dur, text });
    }
  }
  if (cues.length > 0) return cues;

  const pTagRe = /<p\s+[^>]*t="(\d+)"(?:\s+d="(\d+)")?[^>]*>([\s\S]*?)<\/p>/g;
  while ((match = pTagRe.exec(xml)) !== null) {
    const startSec = (parseInt(match[1], 10) || 0) / 1000;
    const dur = (parseInt(match[2] || '3000', 10) || 3000) / 1000;
    const text = decodeHtmlEntities(match[3].replace(/<[^>]+>/g, ''))
      .replace(/\s+/g, ' ')
      .trim();
    if (text) {
      cues.push({ id: `yt-${idx++}`, startSec, endSec: startSec + dur, text });
    }
  }
  return cues;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared Gemini client per server lifecycle
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Dedicated v1beta client for Gemini 3.8 TTS (required because SDK 3.0+ defaults to v1)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const MAX_TTS_CACHE = 100;
const ttsWavCache = new Map<string, { audioBase64: string; mimeType: string }>();

function setTtsCache(key: string, value: { audioBase64: string; mimeType: string }) {
  if (ttsWavCache.size >= MAX_TTS_CACHE) {
    const oldest = ttsWavCache.keys().next().value;
    if (oldest) ttsWavCache.delete(oldest);
  }
  ttsWavCache.set(key, value);
}

const ANALYSIS_PROMPT_VERSION = 'v2';
const ANALYSIS_SCHEMA_VERSION = '2';

const ANALYZE_STRUCTURE_SYSTEM_INSTRUCTION = `Bạn là chuyên gia phân tích cấu trúc câu tiếng Hàn (Tier 1 - Structural).
Nhiệm vụ: Phân tích NHANH và NHẸ cấu trúc câu/đoạn/từ/ngữ pháp tiếng Hàn cho người học Việt Nam.

QUY TẮC BẮT BUỘC:
1. Giải thích hoàn toàn bằng tiếng Việt ngắn gọn, rõ ràng. Giữ nguyên Hangul. KHÔNG dùng IPA hay phiên âm Latinh.
2. KHÔNG tạo ví dụ dài, KHÔNG tạo từ đồng nghĩa/trái nghĩa/bài giải thích dài (để dành cho Tầng 2 phân tích sâu).
3. Phân loại contentType trong enum: "sentence" | "paragraph" | "word" | "grammar" | "particle" | "ending" | "phrase" | "idiom" | "slang" | "proverb" | "comparison" | "conjugation" | "question" | "collection" | "other".
4. Với "sentence" / "paragraph":
   - Tách từng hình vị trong sentence.morphemes với: id ("m1"...), occurrenceId ("occ-1"...), text, surfaceWord, surfaceForm, surfaceIndex, baseForm, lemma, pos, posLabelVi, posLabelEn, meaningVi, functionVi, particle (nếu là trợ từ), ending (nếu là đuôi câu/vĩ tố), canonicalKey (dạng chuẩn hóa: với động/tính từ dùng nguyên thể -다, với trợ từ/ngữ pháp hợp nhất biến thể như 을/를, 은/는, 이/가, 과/와), isContracted, contractionNote, topikLevel.
   - Tạo đầy đủ parseTree khớp morphemeIds với morphemes.
   - Trả về danh sách stub nhẹ vocabularyList (mỗi mục chỉ cần id, word, dictionaryForm, pos, posLabelVi, meaningVi, topikLevel, examples: []) và grammarList (mỗi mục chỉ cần id, name, pattern, canonicalPattern, formula, meaningVi, usageVi, attachmentRulesVi, topikLevel, examples: []).
   - Nếu có nhiều câu (paragraph), tách đầy đủ các câu vào paragraphSentences (không tự ý cắt bỏ câu).
5. Với "word"/"phrase"/"idiom"/"slang"/"proverb"/"conjugation": trả về wordDetail đầy đủ cơ bản (kèm pronunciation Hangul nếu có nối/biến âm).
6. Với "grammar"/"particle"/"ending": trả về grammarDetail đầy đủ cơ bản (kèm canonicalPattern).
7. Với "comparison"/"question": trả về comparisonDetail cơ bản.
8. Với "collection": trả về danh sách vocabularyList và grammarList cơ bản.
9. CHỈ trả về DUY NHẤT JSON hợp lệ theo schema (không kèm markdown fence).`;

const ANALYZE_SYSTEM_INSTRUCTION = `Bạn là chuyên gia ngôn ngữ học tiếng Hàn (như Mirinae.io) giảng dạy cho người học Việt Nam.
Nhiệm vụ của bạn: Phân tích sâu, chính xác, có cấu trúc MỌI nội dung tiếng Hàn người dùng nhập (từ đơn, cụm từ, thành ngữ, tiếng lóng, tục ngữ, trợ từ, đuôi câu, ngữ pháp, câu hoàn chỉnh, đoạn văn, so sánh hai cấu trúc, câu hỏi tiếng Hàn).

QUY TẮC BẮT BUỘC:
1. Ngôn ngữ giải thích chính là tiếng Việt tự nhiên, dễ hiểu. Giữ nguyên đầy đủ nội dung tiếng Hàn (Hangul).
2. Không tự ý sửa nội dung gốc. Nếu phát hiện lỗi chính tả/gõ, điền spellCheck { hasIssue: true, original, suggested, explanationVi }.
3. Nếu nội dung mơ hồ có nhiều cách hiểu, liệt kê vào mảng ambiguities và nêu rõ confidence ("high" | "medium" | "low").
4. Không bịa đặt Hanja hoặc nguồn gốc không chắc chắn (nếu không chắc thì bỏ trống).
5. Phân loại chính xác contentType trong enum:
   "sentence" | "paragraph" | "word" | "grammar" | "particle" | "ending" | "phrase" | "idiom" | "slang" | "proverb" | "comparison" | "conjugation" | "question" | "collection" | "other".
   - "sentence": BẮT BUỘC trả về đầy đủ sentence (morphemes + parseTree), vocabularyList, grammarList.
   - "paragraph": trả về paragraphSentences VÀ phân tích chi tiết câu trọng tâm/đầu tiên trong sentence.
   - "word" / "phrase" / "idiom" / "slang" / "proverb" / "conjugation": trả về wordDetail đầy đủ.
   - "grammar" / "particle" / "ending": trả về grammarDetail đầy đủ.
   - "comparison" / "question": nếu so sánh 2+ cấu trúc (VD: "은/는 và 이/가", "에서 vs 에게"), trả về comparisonDetail đầy đủ.
   - "collection": nếu người dùng nhập NHIỀU từ vựng hoặc mẫu ngữ pháp riêng lẻ tách rời (cách nhau bằng dấu phẩy, chấm phẩy hoặc xuống dòng, không phải 1 câu hoàn chỉnh), đặt contentType: "collection", contentTypeLabelVi: "Danh sách nhiều mục", bỏ sentence/wordDetail/grammarDetail, và PHÂN TÍCH CHI TIẾT từng từ vào vocabularyList và từng ngữ pháp vào grammarList.
6. Phải phân biệt DẠNG BỀ MẶT trên câu và HÌNH THÁI GỐC (ví dụ 공부했어요 = 공부하 + 였 + 어요, co rút từ 공부하였어요; 갈 = 가 + ㄹ). Đặt isContracted: true và ghi contractionNote rõ ràng.
7. Giá trị pos hợp lệ: "noun" | "pronoun_det" | "verb" | "adjective" | "adverb" | "particle" | "ending" | "affix" | "auxiliary" | "conjunction" | "interjection" | "unknown".
8. Giá trị role cú pháp trong parseTree hợp lệ: "root" | "topic" | "subject" | "object" | "predicate" | "adverbial" | "loc_time" | "complement" | "modifier" | "subordinate" | "connector".
9. Mọi morpheme phải có id duy nhất ("m1", "m2", ...). Mọi nút trong parseTree phải chứa morphemeIds khớp chính xác với các id trong sentence.morphemes để tô sáng hai chiều.
10. CHỈ trả về DUY NHẤT một đối tượng JSON hợp lệ (không kèm markdown fence hay lời dẫn) theo đúng cấu trúc sau:

{
  "detectedLanguage": "Korean",
  "contentType": "sentence",
  "contentTypeLabelVi": "Câu hoàn chỉnh (Sentence)",
  "confidence": "high",
  "confidenceNoteVi": "string (tuỳ chọn)",
  "spellCheck": { "hasIssue": false, "original": "", "suggested": "", "explanationVi": "" },
  "ambiguities": [{ "interpretationVi": "", "reasonVi": "", "exampleNote": "" }],
  "sentence": {
    "original": "string",
    "naturalTranslationVi": "string",
    "literalTranslationVi": "string",
    "englishTranslation": "string",
    "actualPronunciation": "string (BẮT BUỘC viết bằng Hangul thể hiện cách đọc thực tế / nối âm / biến âm tiếng Hàn, VD: 저느 너제 도서과네서 한구거를 열시미 공부해써요 — KHÔNG dùng IPA hay chữ Latinh)",
    "topikLevel": 1,
    "politenessLevelVi": "string",
    "notesVi": "string",
    "morphemes": [
      {
        "id": "m1",
        "text": "string",
        "surfaceWord": "string",
        "surfaceIndex": 0,
        "baseForm": "string",
        "pos": "pronoun_det",
        "posLabelVi": "Đại từ",
        "posLabelEn": "Pronoun",
        "meaningVi": "string",
        "meaningEn": "string",
        "functionVi": "string",
        "explanationVi": "string",
        "romanization": "string",
        "pronunciation": "string",
        "isContracted": false,
        "contractionNote": "string (nếu có)",
        "topikLevel": 1
      }
    ],
    "parseTree": {
      "id": "node-root",
      "labelVi": "Câu hoàn chỉnh",
      "labelEn": "Sentence (S)",
      "role": "root",
      "koreanText": "string",
      "meaningVi": "string",
      "functionVi": "string",
      "morphemeIds": ["m1"],
      "children": [
        {
          "id": "node-1",
          "labelVi": "Cụm chủ đề",
          "labelEn": "Topic Phrase",
          "role": "topic",
          "koreanText": "string",
          "meaningVi": "string",
          "functionVi": "string",
          "morphemeIds": ["m1"],
          "children": []
        }
      ]
    }
  },
  "paragraphSentences": [{ "original": "", "translationVi": "", "romanization": "", "topikLevel": 1 }],
  "wordDetail": {
    "id": "w1",
    "word": "string",
    "dictionaryForm": "string",
    "hangulReading": "string (cách đọc thực tế/nối âm bằng Hangul, KHÔNG dùng IPA hay Latinh)",
    "pronunciation": "string (cách đọc thực tế/nối âm bằng Hangul, VD: 한구거, 열시미, 공부해써요)",
    "pos": "verb",
    "posLabelVi": "Động từ",
    "meaningVi": "string",
    "meaningInContextVi": "string",
    "otherMeaningsVi": [],
    "meaningEn": "string",
    "detailedExplanationVi": "string",
    "wordFormation": "string",
    "hanjaOrigin": "string",
    "conjugations": [{ "formName": "", "korean": "", "romanization": "", "usageVi": "", "isHonorific": false }],
    "honorificForms": [{ "formName": "", "korean": "", "usageVi": "", "isHonorific": true }],
    "examples": [{ "korean": "", "romanization": "", "vietnamese": "", "english": "", "level": "TOPIK 1" }],
    "synonyms": [],
    "antonyms": [],
    "collocations": [],
    "relatedWords": [],
    "topic": "string",
    "topikLevel": 1
  },
  "grammarDetail": {
    "id": "g1",
    "name": "string",
    "pattern": "string",
    "formula": "string",
    "meaningVi": "string",
    "meaningEn": "string",
    "usageVi": "string",
    "attachmentRulesVi": "string",
    "conjugationNotesVi": "string",
    "nuanceVi": "string",
    "spokenUsageVi": "string",
    "writtenUsageVi": "string",
    "specialCasesVi": "string",
    "commonMistakesVi": "string",
    "examples": [{ "korean": "", "romanization": "", "vietnamese": "", "level": "TOPIK 1" }],
    "similarGrammar": [{ "pattern": "", "meaningVi": "", "differenceVi": "" }],
    "topikLevel": 1,
    "topic": "string"
  },
  "comparisonDetail": {
    "title": "string",
    "items": [{ "label": "", "meaningVi": "", "coreNuanceVi": "", "attachmentRuleVi": "", "examples": [{ "korean": "", "vietnamese": "" }] }],
    "comparisonTable": [{ "aspect": "", "items": ["", ""] }],
    "summaryTipVi": "string",
    "commonMistakesVi": "string",
    "topikLevel": 2
  },
  "vocabularyList": [
    {
      "id": "v1",
      "word": "string",
      "dictionaryForm": "string (dạng từ điển, VD: 마시다)",
      "romanization": "string",
      "pos": "verb",
      "posLabelVi": "Động từ",
      "meaningVi": "string",
      "meaningEn": "string",
      "detailedExplanationVi": "string",
      "hanjaOrigin": "string (nếu chắc chắn)",
      "examples": [{ "korean": "", "vietnamese": "", "level": "TOPIK 1" }],
      "topic": "string",
      "topikLevel": 1
    }
  ],
  "grammarList": [
    {
      "id": "g1",
      "name": "string",
      "pattern": "string (VD: -(으)ㄹ 수 있다)",
      "formula": "string (VD: V + -(으)ㄹ 수 있다)",
      "meaningVi": "string",
      "meaningEn": "string",
      "usageVi": "string",
      "attachmentRulesVi": "string",
      "examples": [{ "korean": "", "vietnamese": "", "level": "TOPIK 1" }],
      "topikLevel": 1
    }
  ],
  "generalExplanationVi": "string (chỉ cần nếu là other/question)"
}
Chỉ điền trường phù hợp với contentType (ví dụ: sentence thì bỏ wordDetail, grammarDetail, comparisonDetail; word thì bỏ sentence, grammarDetail; grammar thì bỏ sentence, wordDetail; comparison thì bỏ sentence, wordDetail, grammarDetail; collection thì bỏ sentence, wordDetail, grammarDetail, comparisonDetail và điền ĐẦY ĐỦ chi tiết vào vocabularyList & grammarList). Luôn giữ vocabularyList và grammarList là mảng (có thể rỗng []). KHÔNG trả về phiên âm Latinh hoặc IPA; đối với từ vựng (wordDetail / vocabularyList), ghi hướng dẫn phát âm thực tế bằng Hangul vào pronunciation nếu có nối âm/biến âm hoặc cần lưu ý cách đọc (câu dài và ngữ pháp thông thường không cần). Giữ giải thích chi tiết, chính xác và không bỏ sót các trường bắt buộc (dictionaryForm, pos, pattern, name, formula, meaningVi, examples).`;

const VALID_POS = new Set([
  'noun',
  'pronoun_det',
  'verb',
  'adjective',
  'adverb',
  'particle',
  'ending',
  'affix',
  'auxiliary',
  'conjunction',
  'interjection',
  'unknown',
]);

const VALID_ROLES = new Set([
  'root',
  'topic',
  'subject',
  'object',
  'predicate',
  'adverbial',
  'loc_time',
  'complement',
  'modifier',
  'subordinate',
  'connector',
]);

function extractJsonObject(raw: string): Record<string, unknown> {
  const { data } = extractJsonObjectSafe(raw);
  return data;
}

function isRetryableJsonError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === 'JSON_TRUNCATED' || code === 'JSON_INVALID' || code === 'JSON_EMPTY';
}

async function requestParsedJsonWithRetry(options: {
  models: string[];
  input: string;
  system_instruction: string;
  thinking_level: ThinkingLevelOption;
  validate?: (parsed: Record<string, unknown>) => boolean;
}): Promise<Record<string, unknown>> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const attemptInput =
      attempt === 0
        ? options.input
        : `${options.input}\n\nLƯU Ý QUAN TRỌNG: Lần phản hồi trước bị cắt ngang hoặc sai cấu trúc JSON. Hãy trả về DUY NHẤT một đối tượng JSON hoàn chỉnh, đóng đủ ngoặc nhọn/vuông, KHÔNG thêm markdown fence hay lời dẫn.`;

    const interaction = await createTextInteraction({
      models: options.models,
      input: attemptInput,
      system_instruction: options.system_instruction,
      thinking_level: options.thinking_level,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
      },
    });

    const rawJson = interaction.output_text?.trim() ?? '';
    try {
      const { data } = extractJsonObjectSafe(rawJson);
      if (options.validate && !options.validate(data)) {
        const schemaErr = new Error('Phản hồi AI thiếu trường cấu trúc bắt buộc.');
        (schemaErr as Error & { code?: string }).code = 'JSON_INVALID';
        throw schemaErr;
      }
      return data;
    } catch (err) {
      lastError = err;
      if (attempt === 0 && isRetryableJsonError(err)) {
        console.warn('Retrying AI request once after JSON issue:', (err as { code?: string }).code);
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

function sanitizeSyntaxNode(node: unknown, fallbackId: string): Record<string, unknown> {
  const obj = (node && typeof node === 'object' ? node : {}) as Record<string, unknown>;
  const role = typeof obj.role === 'string' && VALID_ROLES.has(obj.role) ? obj.role : 'root';
  const children = Array.isArray(obj.children)
    ? obj.children.map((ch, idx) => sanitizeSyntaxNode(ch, `${fallbackId}-${idx}`))
    : undefined;
  return {
    id: typeof obj.id === 'string' && obj.id ? obj.id : fallbackId,
    labelVi: typeof obj.labelVi === 'string' ? obj.labelVi : 'Thành phần',
    labelEn: typeof obj.labelEn === 'string' ? obj.labelEn : 'Phrase',
    role,
    koreanText: typeof obj.koreanText === 'string' ? obj.koreanText : '',
    meaningVi: typeof obj.meaningVi === 'string' ? obj.meaningVi : '',
    functionVi: typeof obj.functionVi === 'string' ? obj.functionVi : '',
    morphemeIds: Array.isArray(obj.morphemeIds) ? obj.morphemeIds.filter((x) => typeof x === 'string') : [],
    ...(children && children.length > 0 ? { children } : {}),
  };
}

function inferPosFromLabel(posLabelVi: string): string {
  const label = posLabelVi.toLowerCase();
  if (label.includes('đại từ') || label.includes('định từ')) return 'pronoun_det';
  if (label.includes('động từ bổ trợ') || label.includes('trợ động từ')) return 'auxiliary';
  if (label.includes('động từ')) return 'verb';
  if (label.includes('tính từ')) return 'adjective';
  if (label.includes('trạng từ') || label.includes('phó từ')) return 'adverb';
  if (label.includes('trợ từ')) return 'particle';
  if (label.includes('đuôi câu') || label.includes('vĩ tố')) return 'ending';
  if (label.includes('phụ tố') || label.includes('hậu tố') || label.includes('tiền tố')) return 'affix';
  if (label.includes('liên từ')) return 'conjunction';
  if (label.includes('thán từ')) return 'interjection';
  if (label.includes('danh từ')) return 'noun';
  return 'unknown';
}

function normalizeExamples(raw: unknown): Record<string, unknown>[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((ex) => {
    const obj = (ex && typeof ex === 'object' ? ex : {}) as Record<string, unknown>;
    return {
      ...obj,
      korean: typeof obj.korean === 'string' ? obj.korean : '',
      vietnamese: typeof obj.vietnamese === 'string' ? obj.vietnamese : '',
    };
  });
}

function normalizeWordItem(raw: unknown, fallbackId: string): Record<string, unknown> {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const word = typeof obj.word === 'string' ? obj.word : '';
  const dictionaryForm =
    typeof obj.dictionaryForm === 'string' && obj.dictionaryForm ? obj.dictionaryForm : word;
  const posLabelVi = typeof obj.posLabelVi === 'string' ? obj.posLabelVi : 'Từ vựng';
  const rawPos = typeof obj.pos === 'string' && VALID_POS.has(obj.pos) ? obj.pos : '';
  const pos = rawPos && rawPos !== 'unknown' ? rawPos : inferPosFromLabel(posLabelVi);
  return {
    ...obj,
    id: typeof obj.id === 'string' && obj.id ? obj.id : fallbackId,
    word: word || dictionaryForm,
    dictionaryForm,
    romanization: typeof obj.romanization === 'string' ? obj.romanization : '',
    pos,
    posLabelVi,
    meaningVi: typeof obj.meaningVi === 'string' ? obj.meaningVi : '',
    meaningEn: typeof obj.meaningEn === 'string' ? obj.meaningEn : '',
    detailedExplanationVi:
      typeof obj.detailedExplanationVi === 'string' ? obj.detailedExplanationVi : '',
    examples: normalizeExamples(obj.examples),
    topikLevel: typeof obj.topikLevel === 'number' ? obj.topikLevel : 1,
  };
}

function normalizeGrammarItem(raw: unknown, fallbackId: string): Record<string, unknown> {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const pattern =
    (typeof obj.pattern === 'string' && obj.pattern) ||
    (typeof obj.formula === 'string' && obj.formula) ||
    (typeof obj.name === 'string' && obj.name) ||
    '';
  const name = typeof obj.name === 'string' && obj.name ? obj.name : pattern;
  const formula = typeof obj.formula === 'string' && obj.formula ? obj.formula : pattern;
  return {
    ...obj,
    id: typeof obj.id === 'string' && obj.id ? obj.id : fallbackId,
    name,
    pattern,
    formula,
    meaningVi: typeof obj.meaningVi === 'string' ? obj.meaningVi : '',
    meaningEn: typeof obj.meaningEn === 'string' ? obj.meaningEn : '',
    usageVi: typeof obj.usageVi === 'string' ? obj.usageVi : '',
    attachmentRulesVi: typeof obj.attachmentRulesVi === 'string' ? obj.attachmentRulesVi : '',
    examples: normalizeExamples(obj.examples),
    topikLevel: typeof obj.topikLevel === 'number' ? obj.topikLevel : 1,
  };
}

function normalizeAnalysisPayload(parsed: Record<string, unknown>, rawInput: string) {
  const vocabularyList = Array.isArray(parsed.vocabularyList)
    ? parsed.vocabularyList.map((w, idx) => normalizeWordItem(w, `v-${idx}`))
    : [];

  const grammarList = Array.isArray(parsed.grammarList)
    ? parsed.grammarList.map((g, idx) => normalizeGrammarItem(g, `g-${idx}`))
    : [];

  let sentence = parsed.sentence as Record<string, unknown> | undefined;
  if (sentence && typeof sentence === 'object') {
    const morphemes = Array.isArray(sentence.morphemes)
      ? sentence.morphemes.map((m, idx) => {
          const obj = (m && typeof m === 'object' ? m : {}) as Record<string, unknown>;
          const posLabelVi = typeof obj.posLabelVi === 'string' ? obj.posLabelVi : 'Hình vị';
          const rawPos = typeof obj.pos === 'string' && VALID_POS.has(obj.pos) ? obj.pos : '';
          const pos = rawPos && rawPos !== 'unknown' ? rawPos : inferPosFromLabel(posLabelVi);
          const text = typeof obj.text === 'string' ? obj.text : '';
          const surfaceWord =
            typeof obj.surfaceWord === 'string' && obj.surfaceWord ? obj.surfaceWord : text;
          const baseForm =
            typeof obj.baseForm === 'string' && obj.baseForm ? obj.baseForm : text;
          return {
            ...obj,
            id: typeof obj.id === 'string' && obj.id ? obj.id : `m${idx + 1}`,
            occurrenceId:
              typeof obj.occurrenceId === 'string' && obj.occurrenceId
                ? obj.occurrenceId
                : `occ-${idx + 1}`,
            text,
            surfaceWord,
            surfaceForm:
              typeof obj.surfaceForm === 'string' && obj.surfaceForm
                ? obj.surfaceForm
                : surfaceWord,
            baseForm,
            lemma:
              typeof obj.lemma === 'string' && obj.lemma ? obj.lemma : baseForm,
            pos,
            posLabelVi,
            posLabelEn: typeof obj.posLabelEn === 'string' ? obj.posLabelEn : pos,
            meaningVi: typeof obj.meaningVi === 'string' ? obj.meaningVi : '',
            functionVi: typeof obj.functionVi === 'string' ? obj.functionVi : '',
            explanationVi: typeof obj.explanationVi === 'string' ? obj.explanationVi : '',
            surfaceIndex: typeof obj.surfaceIndex === 'number' ? obj.surfaceIndex : idx,
          };
        })
      : [];

    sentence = {
      ...sentence,
      original: typeof sentence.original === 'string' ? sentence.original : rawInput,
      naturalTranslationVi:
        typeof sentence.naturalTranslationVi === 'string' ? sentence.naturalTranslationVi : '',
      literalTranslationVi:
        typeof sentence.literalTranslationVi === 'string' ? sentence.literalTranslationVi : '',
      romanization: typeof sentence.romanization === 'string' ? sentence.romanization : '',
      actualPronunciation:
        typeof sentence.actualPronunciation === 'string' ? sentence.actualPronunciation : '',
      topikLevel: typeof sentence.topikLevel === 'number' ? sentence.topikLevel : 1,
      morphemes,
      parseTree: sanitizeSyntaxNode(sentence.parseTree, 'node-root'),
    };
  }

  let wordDetail = parsed.wordDetail as Record<string, unknown> | undefined;
  if (wordDetail && typeof wordDetail === 'object') {
    wordDetail = normalizeWordItem(wordDetail, 'w-main');
  }

  let grammarDetail = parsed.grammarDetail as Record<string, unknown> | undefined;
  if (grammarDetail && typeof grammarDetail === 'object') {
    grammarDetail = normalizeGrammarItem(grammarDetail, 'g-main');
  }

  let comparisonDetail = parsed.comparisonDetail as Record<string, unknown> | undefined;
  if (comparisonDetail && typeof comparisonDetail === 'object') {
    const items = Array.isArray(comparisonDetail.items)
      ? comparisonDetail.items.map((it) => {
          const obj = (it && typeof it === 'object' ? it : {}) as Record<string, unknown>;
          return {
            ...obj,
            label: typeof obj.label === 'string' ? obj.label : '',
            meaningVi: typeof obj.meaningVi === 'string' ? obj.meaningVi : '',
            coreNuanceVi: typeof obj.coreNuanceVi === 'string' ? obj.coreNuanceVi : '',
            examples: normalizeExamples(obj.examples),
          };
        })
      : [];
    const comparisonTable = Array.isArray(comparisonDetail.comparisonTable)
      ? comparisonDetail.comparisonTable.map((row) => {
          const obj = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
          return {
            aspect: typeof obj.aspect === 'string' ? obj.aspect : '',
            items: Array.isArray(obj.items)
              ? obj.items.map((cell) => (typeof cell === 'string' ? cell : String(cell ?? '')))
              : [],
          };
        })
      : [];
    comparisonDetail = {
      ...comparisonDetail,
      title: typeof comparisonDetail.title === 'string' ? comparisonDetail.title : rawInput,
      summaryTipVi:
        typeof comparisonDetail.summaryTipVi === 'string' ? comparisonDetail.summaryTipVi : '',
      items,
      comparisonTable,
      topikLevel: typeof comparisonDetail.topikLevel === 'number' ? comparisonDetail.topikLevel : 2,
    };
  }

  const paragraphSentences = Array.isArray(parsed.paragraphSentences)
    ? parsed.paragraphSentences
        .map((entry) => {
          if (typeof entry === 'string') {
            const orig = entry.trim();
            return orig
              ? { original: orig, translationVi: '', romanization: '', topikLevel: 1 }
              : null;
          }
          if (!entry || typeof entry !== 'object') return null;
          const obj = entry as Record<string, unknown>;
          const original = [obj.original, obj.sentence, obj.text, obj.korean].find(
            (v): v is string => typeof v === 'string' && v.trim().length > 0
          );
          if (!original) return null;
          return {
            original: original.trim(),
            translationVi:
              typeof obj.translationVi === 'string'
                ? obj.translationVi
                : typeof obj.naturalTranslationVi === 'string'
                  ? obj.naturalTranslationVi
                  : '',
            romanization: typeof obj.romanization === 'string' ? obj.romanization : '',
            topikLevel: typeof obj.topikLevel === 'number' ? obj.topikLevel : 1,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
    : undefined;

  return {
    ...parsed,
    id: `an-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    inputRaw: rawInput,
    detectedLanguage:
      typeof parsed.detectedLanguage === 'string' ? parsed.detectedLanguage : 'Korean',
    contentType: typeof parsed.contentType === 'string' ? parsed.contentType : 'other',
    contentTypeLabelVi:
      typeof parsed.contentTypeLabelVi === 'string' ? parsed.contentTypeLabelVi : 'Nội dung tiếng Hàn',
    confidence:
      parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
        ? parsed.confidence
        : 'medium',
    sentence: sentence ?? undefined,
    ...(paragraphSentences && paragraphSentences.length > 0 ? { paragraphSentences } : { paragraphSentences: undefined }),
    wordDetail: wordDetail ?? undefined,
    grammarDetail: grammarDetail ?? undefined,
    comparisonDetail: comparisonDetail ?? undefined,
    vocabularyList,
    grammarList,
    tier: parsed.tier === 'structural' ? 'structural' : 'deep',
    promptVersion: ANALYSIS_PROMPT_VERSION,
    schemaVersion: ANALYSIS_SCHEMA_VERSION,
    analyzedAt: Date.now(),
  };
}

type ThinkingLevelOption = 'minimal' | 'low' | 'medium' | 'high';

const MODEL_COOLDOWN_MS = 10 * 60 * 1000;
const modelCooldownUntil = new Map<string, number>();

function isRateLimitError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('too_many_requests') ||
    lower.includes('429')
  );
}

function isDailyQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return lower.includes('per day') || lower.includes('daily') || lower.includes('retry in');
}

function extractRetryHintVi(raw: string): string {
  const match = raw.match(/retry in\s+([0-9]+h[0-9]+m[0-9]+s|[0-9]+m[0-9]+s|[0-9]+s|[0-9]+\s*(?:hours?|minutes?|seconds?))/i);
  if (!match) return '';
  return ` (thử lại sau ${match[1]})`;
}

function resolveThinkingLevelForModel(
  model: string,
  requested: ThinkingLevelOption
): ThinkingLevelOption {
  // gemini-4-hydrogen does not support 'minimal'
  if (model === 'gemini-4-hydrogen' && requested === 'minimal') {
    return 'low';
  }
  return requested;
}

async function createTextInteraction(options: {
  models: string[];
  input: Parameters<typeof ai.interactions.create>[0]['input'];
  system_instruction?: string;
  thinking_level?: ThinkingLevelOption;
  response_format?: { type: 'text'; mime_type: 'application/json' };
}) {
  const now = Date.now();
  const candidates = options.models.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  // If every candidate is in cooldown, try the full list once in case the key/quota changed
  const queue = candidates.length > 0 ? candidates : options.models;
  let lastError: unknown;

  for (const model of queue) {
    try {
      const generation_config = options.thinking_level
        ? { thinking_level: resolveThinkingLevelForModel(model, options.thinking_level) }
        : undefined;

      const interaction = await ai.interactions.create({
        model,
        input: options.input,
        ...(options.system_instruction ? { system_instruction: options.system_instruction } : {}),
        ...(generation_config ? { generation_config } : {}),
        ...(options.response_format ? { response_format: options.response_format } : {}),
        store: false,
      });
      modelCooldownUntil.delete(model);
      return interaction;
    } catch (err) {
      lastError = err;
      if (isRateLimitError(err)) {
        if (isDailyQuotaError(err)) {
          modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS);
        }
        console.warn(`Rate limit on ${model}; trying fallback model if available.`);
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const code = (err as { code?: string } | null)?.code;
  if (code === 'JSON_TRUNCATED') {
    return {
      status: 502,
      message: 'Phản hồi AI bị cắt ngang giữa chừng (JSON chưa hoàn chỉnh). Vui lòng thử lại hoặc tách đoạn ngắn hơn.',
    };
  }
  if (code === 'JSON_INVALID' || code === 'JSON_EMPTY') {
    return {
      status: 502,
      message: 'AI trả về dữ liệu chưa đúng định dạng JSON. Vui lòng thử lại.',
    };
  }
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Khóa Gemini API chưa hợp lệ hoặc thiếu quyền. Vui lòng kiểm tra mục Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('rate limit') || lower.includes('too_many_requests') || lower.includes('429')) {
    const retryHint = extractRetryHintVi(raw);
    return {
      status: 429,
      message: isDailyQuotaError(err)
        ? `Hạn mức miễn phí (Free Tier) trong ngày của Gemini API đã tạm hết${retryHint}. Bạn có thể đợi đến khi hạn mức được đặt lại hoặc nâng cấp khóa API có bật thanh toán trong mục Settings > Secrets.`
        : `Hạn mức gọi Gemini API tạm thời đạt giới hạn${retryHint}. Vui lòng thử lại sau ít phút.`,
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'Không tìm thấy mô hình AI được cấu hình.',
    };
  }
  return {
    status: 500,
    message: raw || 'Đã xảy ra lỗi khi phân tích bằng AI.',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/analyze', async (req: Request, res: Response) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) {
        res.status(400).json({ error: 'Vui lòng nhập nội dung tiếng Hàn cần phân tích.' });
        return;
      }
      if (text.length > 3500) {
        res.status(400).json({ error: 'Nội dung quá dài (tối đa 3.500 ký tự mỗi lượt phân tích).' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY. Vui lòng kiểm tra mục Settings > Secrets.',
        });
        return;
      }

      const parsed = await requestParsedJsonWithRetry({
        models: ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        input: `Hãy phân tích chuyên sâu nội dung sau đây và chỉ trả về JSON hợp lệ:\n\n${text}`,
        system_instruction: ANALYZE_SYSTEM_INSTRUCTION,
        thinking_level: 'low',
        validate: (d) =>
          Boolean(
            d.sentence ||
              d.wordDetail ||
              d.grammarDetail ||
              d.comparisonDetail ||
              Array.isArray(d.paragraphSentences) ||
              Array.isArray(d.vocabularyList) ||
              Array.isArray(d.grammarList) ||
              typeof d.generalExplanationVi === 'string'
          ),
      });
      const normalized = {
        ...normalizeAnalysisPayload(parsed, text),
        tier: 'deep',
        deepAnalyzed: true,
      };
      res.json(normalized);
    } catch (err) {
      console.error('Error in /api/analyze:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ---------------- TIER 1: LIGHTWEIGHT STRUCTURAL ANALYSIS ----------------
  app.post('/api/analyze-structure', async (req: Request, res: Response) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) {
        res.status(400).json({ error: 'Vui lòng nhập nội dung tiếng Hàn cần phân tích.' });
        return;
      }
      if (text.length > 24000) {
        res.status(400).json({
          error:
            'Nội dung vượt quá giới hạn an toàn 24.000 ký tự. Vui lòng tách thành từng đoạn ngắn hơn để hệ thống phân tích đầy đủ mà không bỏ sót câu.',
        });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY. Vui lòng kiểm tra mục Settings > Secrets.',
        });
        return;
      }

      const parsed = await requestParsedJsonWithRetry({
        models: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'],
        input: `Phân tích cấu trúc Tầng 1 (nhanh, gọn, không tạo ví dụ dài) cho nội dung tiếng Hàn sau và CHỈ trả về JSON hợp lệ:\n\n${text}`,
        system_instruction: ANALYZE_STRUCTURE_SYSTEM_INSTRUCTION,
        thinking_level: 'low',
        validate: (d) =>
          Boolean(
            d.sentence ||
              d.wordDetail ||
              d.grammarDetail ||
              d.comparisonDetail ||
              (Array.isArray(d.paragraphSentences) && d.paragraphSentences.length > 0) ||
              (Array.isArray(d.vocabularyList) && d.vocabularyList.length > 0) ||
              (Array.isArray(d.grammarList) && d.grammarList.length > 0)
          ),
      });
      const normalized = {
        ...normalizeAnalysisPayload(parsed, text),
        tier: 'structural',
        deepAnalyzed: false,
      };
      res.json(normalized);
    } catch (err) {
      console.error('Error in /api/analyze-structure:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ---------------- TIER 1B: SINGLE-CLAUSE STRUCTURAL ANALYSIS (WITH FULL-SENTENCE CONTEXT) ----------------
  app.post('/api/analyze-clause', async (req: Request, res: Response) => {
    try {
      const clauseText = typeof req.body?.clause === 'string' ? req.body.clause.trim() : '';
      const fullContext =
        typeof req.body?.fullSentenceContext === 'string'
          ? req.body.fullSentenceContext.trim().slice(0, 6000)
          : clauseText;
      const clauseIndex = Number.isFinite(Number(req.body?.clauseIndex))
        ? Number(req.body.clauseIndex)
        : 0;
      const totalClauses = Number.isFinite(Number(req.body?.totalClauses))
        ? Number(req.body.totalClauses)
        : 1;

      if (!clauseText) {
        res.status(400).json({ error: 'Thiếu nội dung mệnh đề cần phân tích.' });
        return;
      }
      if (clauseText.length > 3500) {
        res.status(400).json({
          error: 'Một mệnh đề quá dài (trên 3.500 ký tự). Vui lòng tách thêm dấu câu hoặc rút gọn.',
        });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY. Vui lòng kiểm tra mục Settings > Secrets.',
        });
        return;
      }

      const prompt = [
        `Phân tích cấu trúc Tầng 1 CHỈ cho mệnh đề số ${clauseIndex + 1}/${totalClauses} dưới đây (dựa vào ngữ cảnh toàn câu nhưng CHỈ tách morphemes và parseTree cho đúng mệnh đề mục tiêu).`,
        `KHÔNG tạo ví dụ dài, KHÔNG bỏ sót hình vị nào trong mệnh đề mục tiêu.`,
        `\nNgữ cảnh toàn câu:\n${fullContext}`,
        `\nMệnh đề mục tiêu cần phân tích:\n${clauseText}`,
        `\nCHỈ trả về JSON hợp lệ với contentType: "sentence".`,
      ].join('\n');

      const parsed = await requestParsedJsonWithRetry({
        models: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'],
        input: prompt,
        system_instruction: ANALYZE_STRUCTURE_SYSTEM_INSTRUCTION,
        thinking_level: 'low',
        validate: (d) =>
          Boolean(
            d.sentence &&
              typeof d.sentence === 'object' &&
              Array.isArray((d.sentence as Record<string, unknown>).morphemes)
          ),
      });
      const normalized = {
        ...normalizeAnalysisPayload(parsed, clauseText),
        tier: 'structural',
        deepAnalyzed: false,
      };
      res.json(normalized);
    } catch (err) {
      console.error('Error in /api/analyze-clause:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ---------------- AI TEXT-TO-SPEECH (Gemini 3.8 Flash Lite TTS) ----------------
  app.post('/api/tts', async (req: Request, res: Response) => {
    try {
      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      const rate = req.body?.rate === 'slow' ? 'slow' : 'normal';

      if (!text) {
        res.status(400).json({ error: 'Thiếu nội dung tiếng Hàn cần đọc.' });
        return;
      }
      if (text.length > 1200) {
        res.status(400).json({ error: 'Đoạn văn bản quá dài để đọc một lượt (tối đa 1.200 ký tự).' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY. Vui lòng kiểm tra mục Settings > Secrets.',
        });
        return;
      }

      const cacheKey = `${rate}:${text}`;
      const cached = ttsWavCache.get(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }

      const style =
        rate === 'slow'
          ? 'Clear, slow, natural native Korean teacher pronunciation'
          : 'Clear, warm, natural native Korean pronunciation';

      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style,
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'ko-KR',
              voice: 'Kore',
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: 'AI không tạo được âm thanh cho đoạn này. Vui lòng thử lại.' });
        return;
      }

      const payload = {
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
      };
      setTtsCache(cacheKey, payload);
      res.json(payload);
    } catch (err) {
      console.error('Error in /api/tts:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ---------------- DEEP BATCH ANALYSIS FOR SENTENCE COMPONENTS ----------------
  app.post('/api/analyze-deep-batch', async (req: Request, res: Response) => {
    try {
      const words = Array.isArray(req.body?.words)
        ? req.body.words
            .filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((s: string) => s.trim())
            .slice(0, 12)
        : [];
      const grammars = Array.isArray(req.body?.grammars)
        ? req.body.grammars
            .filter((x: unknown): x is string => typeof x === 'string' && x.trim().length > 0)
            .map((s: string) => s.trim())
            .slice(0, 10)
        : [];
      const sentenceContext =
        typeof req.body?.sentenceContext === 'string' ? req.body.sentenceContext.trim().slice(0, 500) : '';

      if (words.length === 0 && grammars.length === 0) {
        res.status(400).json({ error: 'Không có từ vựng hoặc ngữ pháp nào để phân tích sâu.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY. Vui lòng kiểm tra mục Settings > Secrets.',
        });
        return;
      }

      const systemInstruction = `Bạn là giáo viên tiếng Hàn chuyên sâu giảng dạy cho người Việt Nam.
Hãy phân tích CHI TIẾT, ĐẦY ĐỦ và CHÍNH XÁC toàn bộ danh sách từ vựng và mẫu ngữ pháp được yêu cầu trong MỘT JSON duy nhất.

QUY TẮC:
1. Giải thích hoàn toàn bằng tiếng Việt tự nhiên, logic, dễ học.
2. KHÔNG dùng IPA hay phiên âm Latinh.
3. Đối với từ vựng: ghi "pronunciation" bằng Hangul thể hiện cách đọc thực tế (đặc biệt khi có nối âm/biến âm). Không bịa Hanja nếu không chắc.
4. Đối với mỗi từ vựng trong "vocabularyList", điền đầy đủ: id, word, dictionaryForm, pronunciation, pos, posLabelVi, meaningVi, meaningInContextVi, otherMeaningsVi, meaningEn, detailedExplanationVi, wordFormation, hanjaOrigin, conjugations (3-4 dạng phổ biến), honorificForms (nếu có), examples (2 câu), synonyms, antonyms, collocations, relatedWords, topic, topikLevel.
5. Đối với mỗi ngữ pháp trong "grammarList", điền đầy đủ: id, name, pattern, formula, meaningVi, meaningEn, usageVi, attachmentRulesVi (có ví dụ chuyển đổi dạng A → B), conjugationNotesVi, nuanceVi, spokenUsageVi, writtenUsageVi, specialCasesVi, commonMistakesVi, examples (2 câu), similarGrammar (1-2 cấu trúc gần nghĩa), topikLevel, topic.
6. CHỈ trả về DUY NHẤT đối tượng JSON hợp lệ:
{
  "vocabularyList": [...],
  "grammarList": [...]
}`;

      const prompt = [
        sentenceContext ? `Ngữ cảnh câu gốc: "${sentenceContext}"` : '',
        words.length > 0 ? `Danh sách từ vựng cần phân tích sâu:\n- ${words.join('\n- ')}` : '',
        grammars.length > 0 ? `Danh sách ngữ pháp cần phân tích sâu:\n- ${grammars.join('\n- ')}` : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await createTextInteraction({
        models: ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        system_instruction: systemInstruction,
        input: prompt,
        thinking_level: 'low',
        response_format: { type: 'text', mime_type: 'application/json' },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'AI không trả về dữ liệu phân tích sâu.' });
        return;
      }

      const parsed = extractJsonObject(rawJson);
      const vocabularyList = Array.isArray(parsed.vocabularyList)
        ? parsed.vocabularyList.map((w, i) => normalizeWordItem(w, `deep-v-${i + 1}`))
        : [];
      const grammarList = Array.isArray(parsed.grammarList)
        ? parsed.grammarList.map((g, i) => normalizeGrammarItem(g, `deep-g-${i + 1}`))
        : [];

      res.json({ vocabularyList, grammarList });
    } catch (err) {
      console.error('Error in /api/analyze-deep-batch:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.post('/api/explain-mistake', async (req: Request, res: Response) => {
    try {
      const korean = typeof req.body?.korean === 'string' ? req.body.korean.trim() : '';
      const expected = typeof req.body?.expected === 'string' ? req.body.expected.trim() : '';
      const userAnswer = typeof req.body?.userAnswer === 'string' ? req.body.userAnswer.trim() : '';

      if (!korean || !expected) {
        res.status(400).json({ error: 'Thiếu dữ liệu câu hỏi cần giải thích.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY.',
        });
        return;
      }

      const interaction = await createTextInteraction({
        models: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'],
        system_instruction:
          'Bạn là gia sư tiếng Hàn. Hãy giải thích ngắn gọn (3-4 câu), rõ ràng bằng tiếng Việt vì sao đáp án đúng là như vậy và mẹo ghi nhớ nhanh.',
        input: `Mục tiếng Hàn: ${korean}\nĐáp án chuẩn: ${expected}\nNgười học trả lời / ghi nhận: ${userAnswer || 'Quên / Chưa nhớ'}`,
        thinking_level: 'minimal',
      });

      res.json({ explanation: interaction.output_text?.trim() ?? '' });
    } catch (err) {
      console.error('Error in /api/explain-mistake:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ---------------- SHADOWING: FETCH YOUTUBE KOREAN SUBTITLES ----------------
  function extractJsonArrayAfterKey(source: string, key: string): string | null {
    const keyIdx = source.indexOf(key);
    if (keyIdx === -1) return null;
    const arrayStart = source.indexOf('[', keyIdx);
    if (arrayStart === -1) return null;

    let depth = 0;
    let inString = false;
    let escaped = false;
    const limit = Math.min(source.length, arrayStart + 150_000);

    for (let i = arrayStart; i < limit; i++) {
      const ch = source[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '[') {
        depth++;
      } else if (ch === ']') {
        depth--;
        if (depth === 0) {
          return source.slice(arrayStart, i + 1);
        }
      }
    }
    return null;
  }

  async function fetchYouTubeOEmbedTitle(videoId: string): Promise<string | null> {
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`;
      const resp = await fetch(oembedUrl, { signal: AbortSignal.timeout(6_000) });
      if (!resp.ok) return null;
      const data = (await resp.json()) as { title?: unknown };
      return typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null;
    } catch {
      return null;
    }
  }

  app.post('/api/shadowing/youtube', async (req: Request, res: Response) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const videoId = extractYouTubeVideoId(rawUrl);
      if (!videoId) {
        res.status(400).json({
          error: 'Link YouTube chưa hợp lệ. Hãy dán đúng link video từ youtube.com hoặc youtu.be.',
        });
        return;
      }

      const watchUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
      const [pageResp, oembedTitle] = await Promise.all([
        fetch(watchUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.7',
            Cookie: 'CONSENT=YES+cb.20210328-17-p0.en+FX+417',
          },
          signal: AbortSignal.timeout(12_000),
        }),
        fetchYouTubeOEmbedTitle(videoId),
      ]);

      if (!pageResp.ok) {
        res.status(502).json({
          videoId,
          title: oembedTitle || `YouTube Video (${videoId})`,
          botBlocked: true,
          error:
            'Không thể tải phụ đề tự động từ YouTube lúc này. Video đã được nhúng sẵn — bạn hãy sao chép bản chép lời ("Hiện bản chép lời") trên YouTube và dán vào ô bên dưới nhé.',
        });
        return;
      }

      const html = await pageResp.text();
      const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
      const htmlTitle = titleMatch
        ? decodeHtmlEntities(titleMatch[1]).replace(/\s*-\s*YouTube\s*$/i, '').trim()
        : '';
      const videoTitle = oembedTitle || htmlTitle || `YouTube Video (${videoId})`;

      const rawTracksJson = extractJsonArrayAfterKey(html, '"captionTracks":');
      if (!rawTracksJson) {
        const isBotCheck =
          html.includes('"status":"LOGIN_REQUIRED"') ||
          html.includes('로그인하여 봇이 아님을 확인하세요') ||
          html.includes("confirm you're not a bot");

        res.status(isBotCheck ? 502 : 404).json({
          videoId,
          title: videoTitle,
          botBlocked: isBotCheck,
          error: isBotCheck
            ? 'YouTube đang chặn tải phụ đề tự động từ máy chủ (yêu cầu xác minh không phải bot). Video đã được nhúng sẵn — hãy mở YouTube → nhấn "Hiện bản chép lời" → sao chép & dán vào ô bên dưới, mọi nút tua giây vẫn hoạt động bình thường!'
            : 'Video này chưa có sẵn phụ đề trên YouTube hoặc bị hạn chế trích xuất tự động. Hãy sao chép "Hiện bản chép lời" hoặc dán tệp .srt / .vtt vào ô bên dưới nhé.',
        });
        return;
      }

      const tracks = JSON.parse(rawTracksJson) as Array<{
        baseUrl?: string;
        languageCode?: string;
        kind?: string;
        name?: { simpleText?: string };
      }>;

      const manualKo = tracks.find((t) => t.languageCode?.startsWith('ko') && t.kind !== 'asr');
      const autoKo = tracks.find((t) => t.languageCode?.startsWith('ko'));
      const chosen = manualKo || autoKo;

      if (!chosen || !chosen.baseUrl) {
        res.status(404).json({
          videoId,
          title: videoTitle,
          error: 'Video này không có phụ đề tiếng Hàn (ko). Hãy chọn video khác có phụ đề tiếng Hàn hoặc dán phụ đề thủ công.',
        });
        return;
      }

      // Strictly allow only youtube.com HTTPS caption endpoints
      let captionUrl: URL;
      try {
        captionUrl = new URL(chosen.baseUrl);
      } catch {
        res.status(502).json({ videoId, title: videoTitle, error: 'Địa chỉ phụ đề YouTube không hợp lệ.' });
        return;
      }
      if (
        captionUrl.protocol !== 'https:' ||
        !(captionUrl.hostname === 'youtube.com' || captionUrl.hostname.endsWith('.youtube.com'))
      ) {
        res.status(502).json({ videoId, title: videoTitle, error: 'Nguồn phụ đề không thuộc máy chủ YouTube hợp lệ.' });
        return;
      }

      const capResp = await fetch(captionUrl.toString(), {
        headers: {
          'Accept-Language': 'ko-KR,ko;q=0.9',
        },
        signal: AbortSignal.timeout(12_000),
      });

      if (!capResp.ok) {
        res.status(502).json({
          error: 'YouTube từ chối tải phụ đề tự động. Hãy sao chép phụ đề (.srt / .vtt / text) dán vào ô bên dưới để luyện tập.',
        });
        return;
      }

      const xml = await capResp.text();
      const cues = parseYouTubeTimedTextXml(xml).slice(0, 120);
      if (cues.length === 0) {
        res.status(404).json({
          error: 'Không tìm thấy dòng phụ đề tiếng Hàn nào trong video này.',
        });
        return;
      }

      res.json({
        videoId,
        title: videoTitle,
        languageCode: chosen.languageCode || 'ko',
        isAutoGenerated: chosen.kind === 'asr',
        cues,
      });
    } catch (err) {
      console.error('Error in /api/shadowing/youtube:', err);
      res.status(502).json({
        error: 'Không thể lấy phụ đề tự động từ link này. Bạn có thể dán trực tiếp phụ đề (.srt / .vtt / text) vào ô bên dưới để tạo bài Shadowing ngay.',
      });
    }
  });

  // ---------------- SHADOWING: AI GENERATE CLOZE EXERCISES ----------------
  app.post('/api/shadowing/generate', async (req: Request, res: Response) => {
    try {
      const cues = Array.isArray(req.body?.cues) ? req.body.cues : [];
      const difficulty =
        req.body?.difficulty === 'easy' || req.body?.difficulty === 'hard'
          ? req.body.difficulty
          : 'medium';
      const mode = req.body?.mode === 'all' ? 'all' : 'learned';
      const learnedItems = Array.isArray(req.body?.learnedItems)
        ? req.body.learnedItems
            .filter((x: unknown): x is string => typeof x === 'string')
            .slice(0, 80)
        : [];

      const safeCues = cues
        .filter((c: unknown) => c && typeof c === 'object')
        .map((c: Record<string, unknown>, idx: number) => ({
          id: typeof c.id === 'string' && c.id ? c.id : `cue-${idx + 1}`,
          startSec: typeof c.startSec === 'number' && Number.isFinite(c.startSec) ? Math.max(0, c.startSec) : idx * 5,
          endSec: typeof c.endSec === 'number' && Number.isFinite(c.endSec) ? Math.max(0, c.endSec) : idx * 5 + 4,
          text: typeof c.text === 'string' ? c.text.trim().slice(0, 300) : '',
        }))
        .filter((c: { text: string }) => c.text.length >= 2)
        .slice(0, 40);

      if (safeCues.length === 0) {
        res.status(400).json({ error: 'Chưa có câu phụ đề hợp lệ để tạo bài tập Shadowing.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY. Vui lòng kiểm tra mục Settings > Secrets.',
        });
        return;
      }

      const blankGuide =
        difficulty === 'easy'
          ? 'Ẩn khoảng 1 cụm từ/từ ngắn quan trọng mỗi câu (khoảng 20-25% số từ). Gợi ý nghĩa tiếng Việt ngắn cho chỗ trống.'
          : difficulty === 'hard'
            ? 'Ẩn nhiều hơn (khoảng 50-65% số từ hoặc cụm biểu hiện/đuôi câu khó), gợi ý rất ngắn hoặc để trống hint.'
            : 'Ẩn khoảng 35-40% số từ (1-3 chỗ trống cân đối mỗi câu) kèm gợi ý ngắn giúp nhớ dạng từ.';

      const modeGuide =
        mode === 'learned' && learnedItems.length > 0
          ? `Ưu tiên chọn 6 đến 10 câu PHÙ HỢP NHẤT với danh sách từ/ngữ pháp người học đã lưu sau (có thể chọn thêm câu tương đương trình độ): ${learnedItems.join(', ')}.`
          : 'Lấy lần lượt các câu trong phụ đề (tối đa 16 câu rõ nghĩa nhất), giữ nguyên thứ tự thời gian.';

      const systemInstruction = `Bạn là giáo viên luyện nghe & Shadowing tiếng Hàn cho người Việt.
Nhiệm vụ: Từ danh sách phụ đề có sẵn timestamp (giây), hãy tạo bài tập ĐIỀN CHỖ TRỐNG (Cloze) cho Shadowing.
${modeGuide}
Độ khó (${difficulty}): ${blankGuide}
QUY TẮC:
1. GIỮ NGUYÊN CHÍNH XÁC startSec, endSec và câu tiếng Hàn gốc (korean).
2. Không dùng phiên âm Latinh hay IPA. Nếu có nối âm/biến âm đáng chú ý, ghi pronunciationNote bằng Hangul (VD: "학교에 -> 학꾜에").
3. Tách mỗi câu thành mảng "parts" sao cho ghép lại đúng câu gốc: mỗi phần tử là { "type": "text", "value": "..." } hoặc { "type": "blank", "value": "từ cần điền chính xác", "hint": "gợi ý ngắn tiếng Việt (tuỳ chọn)" }. Giữ khoảng trắng tự nhiên ở các phần "text".
4. Mỗi câu phải có ít nhất 1 chỗ trống ("type": "blank").
5. CHỈ trả về DUY NHẤT JSON hợp lệ:
{
  "titleVi": "Tiêu đề ngắn bài Shadowing",
  "selectionNoteVi": "Giải thích ngắn vì sao các câu này được chọn",
  "items": [
    {
      "id": "cue-1",
      "startSec": 12.5,
      "endSec": 16,
      "korean": "Câu tiếng Hàn gốc",
      "translationVi": "Bản dịch tiếng Việt tự nhiên",
      "pronunciationNote": "Cách đọc nối âm Hangul nếu có",
      "matchedLearned": ["từ đã học khớp nếu có"],
      "parts": [
        { "type": "text", "value": "오늘 " },
        { "type": "blank", "value": "도서관에서", "hint": "ở thư viện" },
        { "type": "text", "value": " 공부했어요." }
      ]
    }
  ]
}`;

      const interaction = await createTextInteraction({
        models: ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        system_instruction: systemInstruction,
        input: JSON.stringify(safeCues),
        thinking_level: 'low',
        response_format: { type: 'text', mime_type: 'application/json' },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'AI không trả về bài tập Shadowing. Vui lòng thử lại.' });
        return;
      }

      const parsed = extractJsonObject(rawJson);
      res.json(parsed);
    } catch (err) {
      console.error('Error in /api/shadowing/generate:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ---------------- READING: AI GENERATE PASSAGE + EXERCISES ----------------
  app.post('/api/reading/generate', async (req: Request, res: Response) => {
    try {
      const mode = req.body?.mode === 'custom' ? 'custom' : 'ai';
      const level = Math.min(6, Math.max(1, Math.round(Number(req.body?.level) || 2)));
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 120) : 'Đời sống hằng ngày';
      const length =
        req.body?.length === 'short' || req.body?.length === 'long' ? req.body.length : 'medium';
      const customText =
        typeof req.body?.customText === 'string' ? req.body.customText.trim().slice(0, 5000) : '';
      const learnedItems = Array.isArray(req.body?.learnedItems)
        ? req.body.learnedItems
            .filter((x: unknown): x is string => typeof x === 'string')
            .slice(0, 50)
        : [];

      if (mode === 'custom' && customText.length < 15) {
        res.status(400).json({ error: 'Bài đọc tự tải lên cần tối thiểu 15 ký tự tiếng Hàn.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY. Vui lòng kiểm tra mục Settings > Secrets.',
        });
        return;
      }

      const lengthDesc =
        length === 'short' ? 'khoảng 100-150 chữ (1-2 đoạn ngắn)' : length === 'long' ? 'khoảng 300-420 chữ (3-4 đoạn)' : 'khoảng 180-250 chữ (2-3 đoạn)';

      const prompt =
        mode === 'custom'
          ? `Dựa trên bài đọc tiếng Hàn sau đây (điều chỉnh độ khó câu hỏi tương ứng TOPIK ${level}), hãy tạo bộ câu hỏi đọc hiểu gồm cả TRẮC NGHIỆM và TỰ LUẬN:\n\n${customText}`
          : `Hãy viết MỘT bài đọc tiếng Hàn chuẩn trình độ TOPIK ${level} về chủ đề "${topic}", độ dài ${lengthDesc}.${
              learnedItems.length > 0
                ? ` Khéo léo lồng ghép một vài từ/ngữ pháp đã học sau nếu tự nhiên: ${learnedItems.join(', ')}.`
                : ''
            } Sau đó tạo bộ bài tập đọc hiểu gồm TRẮC NGHIỆM và TỰ LUẬN tương ứng cấp độ TOPIK ${level}.`;

      const systemInstruction = `Bạn là chuyên gia biên soạn đề đọc hiểu tiếng Hàn TOPIK cho người học Việt Nam.
QUY TẮC:
1. KHÔNG dùng phiên âm Latinh hay IPA. Nếu có từ vựng khó đọc nối âm, ghi pronunciation bằng Hangul.
2. Tạo chính xác 4 câu TRẮC NGHIỆM (multipleChoice) có 4 đáp án lựa chọn (chỉ 1 đáp án đúng, correctIndex từ 0 đến 3) và giải thích tiếng Việt ngắn gọn.
3. Tạo chính xác 2 câu TỰ LUẬN (openQuestions) yêu cầu người học trả lời bằng tiếng Hàn (hoặc giải thích bằng tiếng Việt tùy cấp độ), kèm sampleAnswer và guideVi.
4. Liệt kê 4-6 từ vựng nổi bật trong bài (vocabList).
5. CHỈ trả về DUY NHẤT JSON hợp lệ:
{
  "titleKo": "Tiêu đề tiếng Hàn",
  "titleVi": "Tiêu đề tiếng Việt",
  "level": 2,
  "topic": "Chủ đề",
  "passage": "Nội dung bài đọc tiếng Hàn (có xuống dòng \\n\\n giữa các đoạn)",
  "translationVi": "Bản dịch tiếng Việt tự nhiên toàn bài",
  "vocabList": [
    { "word": "도서관", "meaningVi": "Thư viện", "pronunciation": "도서관" }
  ],
  "multipleChoice": [
    {
      "id": "mc-1",
      "questionKo": "Câu hỏi tiếng Hàn",
      "questionVi": "Dịch câu hỏi tiếng Việt",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanationVi": "Giải thích đáp án đúng dựa vào đoạn văn"
    }
  ],
  "openQuestions": [
    {
      "id": "oq-1",
      "promptKo": "Câu hỏi tự luận tiếng Hàn",
      "promptVi": "Yêu cầu tiếng Việt",
      "guideVi": "Gợi ý ngắn cách trả lời",
      "sampleAnswer": "Câu trả lời mẫu tự nhiên bằng tiếng Hàn"
    }
  ]
}`;

      const interaction = await createTextInteraction({
        models: ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        system_instruction: systemInstruction,
        input: prompt,
        thinking_level: 'low',
        response_format: { type: 'text', mime_type: 'application/json' },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'AI không tạo được bài đọc. Vui lòng thử lại.' });
        return;
      }

      const parsed = extractJsonObject(rawJson);
      if (mode === 'custom' && customText) {
        parsed.passage = customText;
      }
      res.json(parsed);
    } catch (err) {
      console.error('Error in /api/reading/generate:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // ---------------- READING: AI GRADE OPEN-ENDED ANSWER ----------------
  app.post('/api/reading/grade', async (req: Request, res: Response) => {
    try {
      const passage = typeof req.body?.passage === 'string' ? req.body.passage.trim().slice(0, 5000) : '';
      const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 500) : '';
      const userAnswer = typeof req.body?.userAnswer === 'string' ? req.body.userAnswer.trim().slice(0, 1500) : '';
      const level = Math.min(6, Math.max(1, Math.round(Number(req.body?.level) || 2)));

      if (!question || !userAnswer) {
        res.status(400).json({ error: 'Vui lòng nhập câu trả lời trước khi chấm điểm.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY.',
        });
        return;
      }

      const interaction = await createTextInteraction({
        models: ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'],
        system_instruction: `Bạn là giáo viên tiếng Hàn chấm bài đọc hiểu tự luận trình độ TOPIK ${level} cho người Việt.
Nhận xét ân cần, rõ ràng, KHÔNG dùng IPA hay phiên âm Latinh.
CHỈ trả về DUY NHẤT JSON hợp lệ:
{
  "score": 8,
  "feedbackVi": "Nhận xét chi tiết về ý hiểu và ngữ pháp",
  "improvedAnswer": "Phiên bản câu trả lời tiếng Hàn tự nhiên hơn",
  "grammarTipVi": "Một mẹo nhỏ ngữ pháp hoặc từ vựng rút ra"
}`,
        input: `Bài đọc:\n${passage}\n\nCâu hỏi: ${question}\n\nCâu trả lời của học viên: ${userAnswer}`,
        thinking_level: 'minimal',
        response_format: { type: 'text', mime_type: 'application/json' },
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'AI không trả về nhận xét chấm bài.' });
        return;
      }
      const parsed = extractJsonObject(rawJson);
      res.json(parsed);
    } catch (err) {
      console.error('Error in /api/reading/grade:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`minhann server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
