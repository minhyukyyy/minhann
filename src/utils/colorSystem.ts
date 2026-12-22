import { POSCategory, SyntaxRole } from '../types/hangul';

export interface ColorTokenSpec {
  key: string;
  hex: string;
  labelVi: string;
  labelEn: string;
  shortCode: string;
  /** Accessible dark text or light text tint styling classes */
  lightBg: string;
  lightText: string;
  lightBorder: string;
  darkBg: string;
  darkText: string;
  darkBorder: string;
}

/**
 * System A: Part-of-Speech & Morpheme Color System
 * Soft pastel warm palette harmonizing with minhann's Korean stationery theme.
 */
export const POS_COLOR_MAP: Record<POSCategory, ColorTokenSpec> = {
  noun: {
    key: 'noun',
    hex: '#6C909E',
    labelVi: 'Danh từ',
    labelEn: 'Noun',
    shortCode: 'N',
    lightBg: 'bg-[#C8E4E8]/55',
    lightText: 'text-[#315462]',
    lightBorder: 'border-[#6C909E]/45',
    darkBg: 'dark:bg-[#6C909E]/28',
    darkText: 'dark:text-[#C8E4E8]',
    darkBorder: 'dark:border-[#ADCCD1]/45',
  },
  pronoun_det: {
    key: 'pronoun_det',
    hex: '#ADCCD1',
    labelVi: 'Đại từ / Số từ / Hạn định',
    labelEn: 'Pronoun / Det',
    shortCode: 'PRON',
    lightBg: 'bg-[#ADCCD1]/35',
    lightText: 'text-[#365761]',
    lightBorder: 'border-[#77A6AE]/50',
    darkBg: 'dark:bg-[#ADCCD1]/22',
    darkText: 'dark:text-[#D4ECEF]',
    darkBorder: 'dark:border-[#ADCCD1]/45',
  },
  verb: {
    key: 'verb',
    hex: '#9FAF64',
    labelVi: 'Động từ hành động',
    labelEn: 'Action Verb',
    shortCode: 'V',
    lightBg: 'bg-[#B9D672]/28',
    lightText: 'text-[#43561C]',
    lightBorder: 'border-[#9FAF64]/50',
    darkBg: 'dark:bg-[#9FAF64]/28',
    darkText: 'dark:text-[#D4E69E]',
    darkBorder: 'dark:border-[#B9D672]/45',
  },
  adjective: {
    key: 'adjective',
    hex: '#77C9C5',
    labelVi: 'Tính từ',
    labelEn: 'Descriptive Verb',
    shortCode: 'ADJ',
    lightBg: 'bg-[#77C9C5]/25',
    lightText: 'text-[#215956]',
    lightBorder: 'border-[#58ABA7]/45',
    darkBg: 'dark:bg-[#77C9C5]/24',
    darkText: 'dark:text-[#A9E4E1]',
    darkBorder: 'dark:border-[#77C9C5]/45',
  },
  adverb: {
    key: 'adverb',
    hex: '#EAAF3E',
    labelVi: 'Trạng từ',
    labelEn: 'Adverb',
    shortCode: 'ADV',
    lightBg: 'bg-[#FFDB7B]/40',
    lightText: 'text-[#734A08]',
    lightBorder: 'border-[#EAAF3E]/55',
    darkBg: 'dark:bg-[#EAAF3E]/24',
    darkText: 'dark:text-[#FFE099]',
    darkBorder: 'dark:border-[#FFDB7B]/45',
  },
  particle: {
    key: 'particle',
    hex: '#F97940',
    labelVi: 'Trợ từ',
    labelEn: 'Particle',
    shortCode: 'P',
    lightBg: 'bg-[#FBC9AE]/48',
    lightText: 'text-[#8F3514]',
    lightBorder: 'border-[#F97940]/45',
    darkBg: 'dark:bg-[#F97940]/26',
    darkText: 'dark:text-[#FFC4A8]',
    darkBorder: 'dark:border-[#FF9969]/45',
  },
  ending: {
    key: 'ending',
    hex: '#E8755B',
    labelVi: 'Đuôi từ / Biến tố',
    labelEn: 'Ending',
    shortCode: 'END',
    lightBg: 'bg-[#FFCCCC]/55',
    lightText: 'text-[#832C22]',
    lightBorder: 'border-[#E8755B]/45',
    darkBg: 'dark:bg-[#E8755B]/26',
    darkText: 'dark:text-[#FFD2CC]',
    darkBorder: 'dark:border-[#E8755B]/45',
  },
  affix: {
    key: 'affix',
    hex: '#FEA365',
    labelVi: 'Tiếp đầu / Tiếp hậu tố',
    labelEn: 'Affix',
    shortCode: 'AFX',
    lightBg: 'bg-[#FEE8DD]/95',
    lightText: 'text-[#8B3E17]',
    lightBorder: 'border-[#FEA365]/55',
    darkBg: 'dark:bg-[#FEA365]/24',
    darkText: 'dark:text-[#FFD0AD]',
    darkBorder: 'dark:border-[#FEA365]/45',
  },
  auxiliary: {
    key: 'auxiliary',
    hex: '#B2D0B5',
    labelVi: 'Động từ bổ trợ',
    labelEn: 'Auxiliary Verb',
    shortCode: 'AUX',
    lightBg: 'bg-[#B2D0B5]/45',
    lightText: 'text-[#315236]',
    lightBorder: 'border-[#86B08A]/55',
    darkBg: 'dark:bg-[#B2D0B5]/24',
    darkText: 'dark:text-[#CEE6D0]',
    darkBorder: 'dark:border-[#B2D0B5]/45',
  },
  conjunction: {
    key: 'conjunction',
    hex: '#D8B69B',
    labelVi: 'Liên từ / Thành phần nối',
    labelEn: 'Conjunction',
    shortCode: 'CONJ',
    lightBg: 'bg-[#F6E2C7]/75',
    lightText: 'text-[#5C412E]',
    lightBorder: 'border-[#D8B69B]/65',
    darkBg: 'dark:bg-[#D8B69B]/22',
    darkText: 'dark:text-[#F0DBC8]',
    darkBorder: 'dark:border-[#D8B69B]/45',
  },
  interjection: {
    key: 'interjection',
    hex: '#FFB76D',
    labelVi: 'Thán từ / Tượng thanh',
    labelEn: 'Interjection',
    shortCode: 'INTJ',
    lightBg: 'bg-[#FFD283]/45',
    lightText: 'text-[#78420E]',
    lightBorder: 'border-[#EEAC60]/60',
    darkBg: 'dark:bg-[#FFB76D]/24',
    darkText: 'dark:text-[#FFD9A8]',
    darkBorder: 'dark:border-[#FFB76D]/45',
  },
  unknown: {
    key: 'unknown',
    hex: '#AA695B',
    labelVi: 'Chưa xác định',
    labelEn: 'Unknown',
    shortCode: '?',
    lightBg: 'bg-[#AA695B]/15',
    lightText: 'text-[#6B372C]',
    lightBorder: 'border-[#AA695B]/40',
    darkBg: 'dark:bg-[#AA695B]/28',
    darkText: 'dark:text-[#ECC7BF]',
    darkBorder: 'dark:border-[#AA695B]/50',
  },
};

/**
 * System B: Syntax Parse Tree Role Color System
 * Warm pastel accents strictly independent from POS labels.
 */
export const SYNTAX_COLOR_MAP: Record<SyntaxRole, ColorTokenSpec> = {
  root: {
    key: 'root',
    hex: '#AA695B',
    labelVi: 'Câu hoàn chỉnh',
    labelEn: 'Root / Sentence',
    shortCode: 'S',
    lightBg: 'bg-[#F9E5CC]/80',
    lightText: 'text-[#5A392C]',
    lightBorder: 'border-[#AA695B]/45',
    darkBg: 'dark:bg-[#AA695B]/28',
    darkText: 'dark:text-[#F6E2C7]',
    darkBorder: 'dark:border-[#D8B69B]/50',
  },
  topic: {
    key: 'topic',
    hex: '#6C909E',
    labelVi: 'Chủ đề câu',
    labelEn: 'Topic Phrase',
    shortCode: 'TOP',
    lightBg: 'bg-[#C8E4E8]/60',
    lightText: 'text-[#2D4F5C]',
    lightBorder: 'border-[#6C909E]/45',
    darkBg: 'dark:bg-[#6C909E]/28',
    darkText: 'dark:text-[#C8E4E8]',
    darkBorder: 'dark:border-[#ADCCD1]/45',
  },
  subject: {
    key: 'subject',
    hex: '#77C9C5',
    labelVi: 'Chủ ngữ',
    labelEn: 'Subject Phrase',
    shortCode: 'SUBJ',
    lightBg: 'bg-[#77C9C5]/25',
    lightText: 'text-[#205855]',
    lightBorder: 'border-[#58ABA7]/50',
    darkBg: 'dark:bg-[#77C9C5]/24',
    darkText: 'dark:text-[#A9E4E1]',
    darkBorder: 'dark:border-[#77C9C5]/45',
  },
  object: {
    key: 'object',
    hex: '#F97940',
    labelVi: 'Tân ngữ',
    labelEn: 'Object Phrase',
    shortCode: 'OBJ',
    lightBg: 'bg-[#FBC9AE]/50',
    lightText: 'text-[#8F3514]',
    lightBorder: 'border-[#F97940]/45',
    darkBg: 'dark:bg-[#F97940]/26',
    darkText: 'dark:text-[#FFC4A8]',
    darkBorder: 'dark:border-[#FF9969]/45',
  },
  predicate: {
    key: 'predicate',
    hex: '#9FAF64',
    labelVi: 'Vị ngữ',
    labelEn: 'Predicate / VP',
    shortCode: 'VP',
    lightBg: 'bg-[#B9D672]/30',
    lightText: 'text-[#43561C]',
    lightBorder: 'border-[#9FAF64]/50',
    darkBg: 'dark:bg-[#9FAF64]/28',
    darkText: 'dark:text-[#D4E69E]',
    darkBorder: 'dark:border-[#B9D672]/45',
  },
  adverbial: {
    key: 'adverbial',
    hex: '#EAAF3E',
    labelVi: 'Trạng ngữ',
    labelEn: 'Adverbial Phrase',
    shortCode: 'ADVP',
    lightBg: 'bg-[#FFDB7B]/40',
    lightText: 'text-[#734A08]',
    lightBorder: 'border-[#EAAF3E]/55',
    darkBg: 'dark:bg-[#EAAF3E]/24',
    darkText: 'dark:text-[#FFE099]',
    darkBorder: 'dark:border-[#FFDB7B]/45',
  },
  loc_time: {
    key: 'loc_time',
    hex: '#ADCCD1',
    labelVi: 'Địa điểm / Thời gian',
    labelEn: 'Loc / Time Phrase',
    shortCode: 'LOC/T',
    lightBg: 'bg-[#ADCCD1]/35',
    lightText: 'text-[#365761]',
    lightBorder: 'border-[#77A6AE]/50',
    darkBg: 'dark:bg-[#ADCCD1]/22',
    darkText: 'dark:text-[#D4ECEF]',
    darkBorder: 'dark:border-[#ADCCD1]/45',
  },
  complement: {
    key: 'complement',
    hex: '#B9D672',
    labelVi: 'Bổ ngữ',
    labelEn: 'Complement',
    shortCode: 'COMP',
    lightBg: 'bg-[#B2D0B5]/45',
    lightText: 'text-[#315236]',
    lightBorder: 'border-[#9FAF64]/50',
    darkBg: 'dark:bg-[#B9D672]/22',
    darkText: 'dark:text-[#D9ECAC]',
    darkBorder: 'dark:border-[#B9D672]/45',
  },
  modifier: {
    key: 'modifier',
    hex: '#EFA681',
    labelVi: 'Cụm định ngữ',
    labelEn: 'Modifier Phrase',
    shortCode: 'MOD',
    lightBg: 'bg-[#FEE8DD]/95',
    lightText: 'text-[#873D1E]',
    lightBorder: 'border-[#EFA681]/60',
    darkBg: 'dark:bg-[#EFA681]/24',
    darkText: 'dark:text-[#FBC9AE]',
    darkBorder: 'dark:border-[#EFA681]/45',
  },
  subordinate: {
    key: 'subordinate',
    hex: '#E8755B',
    labelVi: 'Mệnh đề phụ',
    labelEn: 'Subordinate Clause',
    shortCode: 'SUBC',
    lightBg: 'bg-[#FFCCCC]/55',
    lightText: 'text-[#832C22]',
    lightBorder: 'border-[#E8755B]/45',
    darkBg: 'dark:bg-[#E8755B]/26',
    darkText: 'dark:text-[#FFD2CC]',
    darkBorder: 'dark:border-[#E8755B]/45',
  },
  connector: {
    key: 'connector',
    hex: '#D9A373',
    labelVi: 'Liên kết mệnh đề',
    labelEn: 'Clause Connector',
    shortCode: 'LINK',
    lightBg: 'bg-[#EABD86]/35',
    lightText: 'text-[#5C412E]',
    lightBorder: 'border-[#D9A373]/60',
    darkBg: 'dark:bg-[#D9A373]/24',
    darkText: 'dark:text-[#F6E2C7]',
    darkBorder: 'dark:border-[#D9A373]/45',
  },
};

export function getPosSpec(pos: string): ColorTokenSpec {
  return POS_COLOR_MAP[(pos as POSCategory) in POS_COLOR_MAP ? (pos as POSCategory) : 'unknown'];
}

export function getSyntaxSpec(role: string): ColorTokenSpec {
  return SYNTAX_COLOR_MAP[(role as SyntaxRole) in SYNTAX_COLOR_MAP ? (role as SyntaxRole) : 'root'];
}

export function getColorClasses(spec: ColorTokenSpec): string {
  return `${spec.lightBg} ${spec.lightText} ${spec.lightBorder} ${spec.darkBg} ${spec.darkText} ${spec.darkBorder}`;
}

export const POS_LEGEND_LIST: ColorTokenSpec[] = Object.values(POS_COLOR_MAP);
export const SYNTAX_LEGEND_LIST: ColorTokenSpec[] = Object.values(SYNTAX_COLOR_MAP);
