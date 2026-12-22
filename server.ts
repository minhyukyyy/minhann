import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Shared Gemini client per server lifecycle
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const ANALYZE_SYSTEM_INSTRUCTION = `Bạn là chuyên gia ngôn ngữ học tiếng Hàn (như Mirinae.io) giảng dạy cho người học Việt Nam.
Nhiệm vụ của bạn: Phân tích sâu, chính xác, có cấu trúc MỌI nội dung tiếng Hàn người dùng nhập (từ đơn, cụm từ, thành ngữ, tiếng lóng, tục ngữ, trợ từ, đuôi câu, ngữ pháp, câu hoàn chỉnh, đoạn văn, so sánh hai cấu trúc, câu hỏi tiếng Hàn).

QUY TẮC BẮT BUỘC:
1. Ngôn ngữ giải thích chính là tiếng Việt tự nhiên, dễ hiểu. Giữ nguyên đầy đủ nội dung tiếng Hàn (Hangul).
2. Không tự ý sửa nội dung gốc. Nếu phát hiện lỗi chính tả/gõ, điền spellCheck { hasIssue: true, original, suggested, explanationVi }.
3. Nếu nội dung mơ hồ có nhiều cách hiểu, liệt kê vào mảng ambiguities và nêu rõ confidence ("high" | "medium" | "low").
4. Không bịa đặt Hanja hoặc nguồn gốc không chắc chắn (nếu không chắc thì bỏ trống).
5. Phân loại chính xác contentType trong enum:
   "sentence" | "paragraph" | "word" | "grammar" | "particle" | "ending" | "phrase" | "idiom" | "slang" | "proverb" | "comparison" | "conjugation" | "question" | "other".
   - "sentence": BẮT BUỘC trả về đầy đủ sentence (morphemes + parseTree), vocabularyList, grammarList.
   - "paragraph": trả về paragraphSentences VÀ phân tích chi tiết câu trọng tâm/đầu tiên trong sentence.
   - "word" / "phrase" / "idiom" / "slang" / "proverb" / "conjugation": trả về wordDetail đầy đủ.
   - "grammar" / "particle" / "ending": trả về grammarDetail đầy đủ.
   - "comparison" / "question": nếu so sánh 2+ cấu trúc (VD: "은/는 và 이/가", "에서 vs 에게"), trả về comparisonDetail đầy đủ.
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
    "romanization": "string",
    "actualPronunciation": "string",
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
    "hangulReading": "string",
    "romanization": "string",
    "pronunciation": "string",
    "ipa": "string",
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
Chỉ điền trường phù hợp với contentType (ví dụ: sentence thì bỏ wordDetail, grammarDetail, comparisonDetail; word thì bỏ sentence, grammarDetail; grammar thì bỏ sentence, wordDetail; comparison thì bỏ sentence, wordDetail, grammarDetail). Luôn giữ vocabularyList và grammarList là mảng (có thể rỗng []). Giữ giải thích súc tích, chính xác và không bỏ sót các trường bắt buộc (dictionaryForm, pos, pattern, name, formula, meaningVi, examples).`;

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
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unfenced) as Record<string, unknown>;
  } catch {
    const start = unfenced.indexOf('{');
    const end = unfenced.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(unfenced.slice(start, end + 1)) as Record<string, unknown>;
    }
    throw new Error('Không thể giải mã JSON từ phản hồi của AI.');
  }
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
          return {
            ...obj,
            id: typeof obj.id === 'string' && obj.id ? obj.id : `m${idx + 1}`,
            text,
            surfaceWord: typeof obj.surfaceWord === 'string' && obj.surfaceWord ? obj.surfaceWord : text,
            baseForm: typeof obj.baseForm === 'string' && obj.baseForm ? obj.baseForm : text,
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
    wordDetail: wordDetail ?? undefined,
    grammarDetail: grammarDetail ?? undefined,
    comparisonDetail: comparisonDetail ?? undefined,
    vocabularyList,
    grammarList,
    analyzedAt: Date.now(),
  };
}

function mapGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 403,
      message: 'Khóa Gemini API chưa hợp lệ hoặc thiếu quyền. Vui lòng kiểm tra mục Settings > Secrets.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message: 'Hạn mức gọi Gemini API tạm thời đạt giới hạn. Vui lòng thử lại sau ít phút.',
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

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Hãy phân tích chuyên sâu nội dung sau đây và chỉ trả về JSON hợp lệ:\n\n${text}`,
        system_instruction: ANALYZE_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'low',
        },
        // Omit nested schema constraint so Gemini never exceeds serving state limits
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
        store: false,
      });

      const rawJson = interaction.output_text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'AI không trả về dữ liệu phân tích. Vui lòng thử lại.' });
        return;
      }

      const parsed = extractJsonObject(rawJson);
      const normalized = normalizeAnalysisPayload(parsed, text);
      res.json(normalized);
    } catch (err) {
      console.error('Error in /api/analyze:', err);
      const mapped = mapGeminiError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

  app.post('/api/ocr', async (req: Request, res: Response) => {
    try {
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
      const base64Data = typeof req.body?.data === 'string' ? req.body.data.trim() : '';

      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        res.status(400).json({ error: 'Định dạng ảnh không được hỗ trợ (chỉ chấp nhận PNG, JPG, WebP, GIF).' });
        return;
      }
      if (!base64Data || base64Data.length > 8_000_000) {
        res.status(400).json({ error: 'Dữ liệu hình ảnh trống hoặc quá lớn (tối đa ~6MB).' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({
          error: 'Máy chủ chưa được cấu hình GEMINI_API_KEY. Vui lòng kiểm tra mục Settings > Secrets.',
        });
        return;
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: 'Trích xuất chính xác toàn bộ văn bản tiếng Hàn (Hangul) có trong hình ảnh này. Giữ nguyên dấu câu và xuống dòng tự nhiên. Chỉ trả về phần văn bản trích xuất được, không thêm lời mở đầu hay bình luận.',
          },
        ],
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      const extracted = interaction.output_text?.trim() ?? '';
      res.json({ text: extracted });
    } catch (err) {
      console.error('Error in /api/ocr:', err);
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

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Bạn là gia sư tiếng Hàn. Hãy giải thích ngắn gọn (3-4 câu), rõ ràng bằng tiếng Việt vì sao đáp án đúng là như vậy và mẹo ghi nhớ nhanh.',
        input: `Mục tiếng Hàn: ${korean}\nĐáp án chuẩn: ${expected}\nNgười học trả lời / ghi nhận: ${userAnswer || 'Quên / Chưa nhớ'}`,
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      res.json({ explanation: interaction.output_text?.trim() ?? '' });
    } catch (err) {
      console.error('Error in /api/explain-mistake:', err);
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
    console.log(`HANGUL AI Private server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
