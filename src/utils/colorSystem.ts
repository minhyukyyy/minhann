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
 * System A: Part-of-Speech & Morpheme Color System (Section 3.1)
 * Strictly independent from Syntax Tree colors.
 */
export const POS_COLOR_MAP: Record<POSCategory, ColorTokenSpec> = {
  noun: {
    key: 'noun',
    hex: '#2563EB',
    labelVi: 'Danh từ',
    labelEn: 'Noun',
    shortCode: 'N',
    lightBg: 'bg-[#2563EB]/10',
    lightText: 'text-[#1D4ED8]',
    lightBorder: 'border-[#2563EB]/30',
    darkBg: 'dark:bg-[#2563EB]/20',
    darkText: 'dark:text-[#93C5FD]',
    darkBorder: 'dark:border-[#60A5FA]/40',
  },
  pronoun_det: {
    key: 'pronoun_det',
    hex: '#0891B2',
    labelVi: 'Đại từ / Số từ / Hạn định',
    labelEn: 'Pronoun / Det',
    shortCode: 'PRON',
    lightBg: 'bg-[#0891B2]/10',
    lightText: 'text-[#0E7490]',
    lightBorder: 'border-[#0891B2]/30',
    darkBg: 'dark:bg-[#0891B2]/20',
    darkText: 'dark:text-[#67E8F9]',
    darkBorder: 'dark:border-[#22D3EE]/40',
  },
  verb: {
    key: 'verb',
    hex: '#16A34A',
    labelVi: 'Động từ hành động',
    labelEn: 'Action Verb',
    shortCode: 'V',
    lightBg: 'bg-[#16A34A]/10',
    lightText: 'text-[#15803D]',
    lightBorder: 'border-[#16A34A]/30',
    darkBg: 'dark:bg-[#16A34A]/20',
    darkText: 'dark:text-[#86EFAC]',
    darkBorder: 'dark:border-[#4ADE80]/40',
  },
  adjective: {
    key: 'adjective',
    hex: '#0D9488',
    labelVi: 'Tính từ',
    labelEn: 'Descriptive Verb',
    shortCode: 'ADJ',
    lightBg: 'bg-[#0D9488]/10',
    lightText: 'text-[#0F766E]',
    lightBorder: 'border-[#0D9488]/30',
    darkBg: 'dark:bg-[#0D9488]/20',
    darkText: 'dark:text-[#5EEAD4]',
    darkBorder: 'dark:border-[#2DD4BF]/40',
  },
  adverb: {
    key: 'adverb',
    hex: '#D97706',
    labelVi: 'Trạng từ',
    labelEn: 'Adverb',
    shortCode: 'ADV',
    lightBg: 'bg-[#D97706]/10',
    lightText: 'text-[#B45309]',
    lightBorder: 'border-[#D97706]/30',
    darkBg: 'dark:bg-[#D97706]/20',
    darkText: 'dark:text-[#FCD34D]',
    darkBorder: 'dark:border-[#FBBF24]/40',
  },
  particle: {
    key: 'particle',
    hex: '#7C3AED',
    labelVi: 'Trợ từ',
    labelEn: 'Particle',
    shortCode: 'P',
    lightBg: 'bg-[#7C3AED]/10',
    lightText: 'text-[#6D28D9]',
    lightBorder: 'border-[#7C3AED]/30',
    darkBg: 'dark:bg-[#7C3AED]/20',
    darkText: 'dark:text-[#C4B5FD]',
    darkBorder: 'dark:border-[#A78BFA]/40',
  },
  ending: {
    key: 'ending',
    hex: '#DB2777',
    labelVi: 'Đuôi từ / Biến tố',
    labelEn: 'Ending',
    shortCode: 'END',
    lightBg: 'bg-[#DB2777]/10',
    lightText: 'text-[#BE185D]',
    lightBorder: 'border-[#DB2777]/30',
    darkBg: 'dark:bg-[#DB2777]/20',
    darkText: 'dark:text-[#F9A8D4]',
    darkBorder: 'dark:border-[#F472B6]/40',
  },
  affix: {
    key: 'affix',
    hex: '#EA580C',
    labelVi: 'Tiếp đầu / Tiếp hậu tố',
    labelEn: 'Affix',
    shortCode: 'AFX',
    lightBg: 'bg-[#EA580C]/10',
    lightText: 'text-[#C2410C]',
    lightBorder: 'border-[#EA580C]/30',
    darkBg: 'dark:bg-[#EA580C]/20',
    darkText: 'dark:text-[#FDBA74]',
    darkBorder: 'dark:border-[#FB923C]/40',
  },
  auxiliary: {
    key: 'auxiliary',
    hex: '#4F46E5',
    labelVi: 'Động từ bổ trợ',
    labelEn: 'Auxiliary Verb',
    shortCode: 'AUX',
    lightBg: 'bg-[#4F46E5]/10',
    lightText: 'text-[#4338CA]',
    lightBorder: 'border-[#4F46E5]/30',
    darkBg: 'dark:bg-[#4F46E5]/20',
    darkText: 'dark:text-[#A5B4FC]',
    darkBorder: 'dark:border-[#818CF8]/40',
  },
  conjunction: {
    key: 'conjunction',
    hex: '#64748B',
    labelVi: 'Liên từ / Thành phần nối',
    labelEn: 'Conjunction',
    shortCode: 'CONJ',
    lightBg: 'bg-[#64748B]/10',
    lightText: 'text-[#475569]',
    lightBorder: 'border-[#64748B]/30',
    darkBg: 'dark:bg-[#64748B]/20',
    darkText: 'dark:text-[#CBD5E1]',
    darkBorder: 'dark:border-[#94A3B8]/40',
  },
  interjection: {
    key: 'interjection',
    hex: '#A16207',
    labelVi: 'Thán từ / Tượng thanh',
    labelEn: 'Interjection',
    shortCode: 'INTJ',
    lightBg: 'bg-[#A16207]/10',
    lightText: 'text-[#854D0E]',
    lightBorder: 'border-[#A16207]/30',
    darkBg: 'dark:bg-[#A16207]/20',
    darkText: 'dark:text-[#FDE047]',
    darkBorder: 'dark:border-[#EAB308]/40',
  },
  unknown: {
    key: 'unknown',
    hex: '#DC2626',
    labelVi: 'Chưa xác định',
    labelEn: 'Unknown',
    shortCode: '?',
    lightBg: 'bg-[#DC2626]/10',
    lightText: 'text-[#B91C1C]',
    lightBorder: 'border-[#DC2626]/30',
    darkBg: 'dark:bg-[#DC2626]/20',
    darkText: 'dark:text-[#FCA5A5]',
    darkBorder: 'dark:border-[#F87171]/40',
  },
};

/**
 * System B: Syntax Parse Tree Role Color System (Section 3.2)
 * Strictly independent from POS morpheme colors.
 */
export const SYNTAX_COLOR_MAP: Record<SyntaxRole, ColorTokenSpec> = {
  root: {
    key: 'root',
    hex: '#475569',
    labelVi: 'Câu hoàn chỉnh',
    labelEn: 'Root / Sentence',
    shortCode: 'S',
    lightBg: 'bg-[#475569]/10',
    lightText: 'text-[#334155]',
    lightBorder: 'border-[#475569]/35',
    darkBg: 'dark:bg-[#475569]/25',
    darkText: 'dark:text-[#E2E8F0]',
    darkBorder: 'dark:border-[#94A3B8]/45',
  },
  topic: {
    key: 'topic',
    hex: '#2563EB',
    labelVi: 'Chủ đề câu',
    labelEn: 'Topic Phrase',
    shortCode: 'TOP',
    lightBg: 'bg-[#2563EB]/10',
    lightText: 'text-[#1D4ED8]',
    lightBorder: 'border-[#2563EB]/35',
    darkBg: 'dark:bg-[#2563EB]/20',
    darkText: 'dark:text-[#93C5FD]',
    darkBorder: 'dark:border-[#60A5FA]/45',
  },
  subject: {
    key: 'subject',
    hex: '#0891B2',
    labelVi: 'Chủ ngữ',
    labelEn: 'Subject Phrase',
    shortCode: 'SUBJ',
    lightBg: 'bg-[#0891B2]/10',
    lightText: 'text-[#0E7490]',
    lightBorder: 'border-[#0891B2]/35',
    darkBg: 'dark:bg-[#0891B2]/20',
    darkText: 'dark:text-[#67E8F9]',
    darkBorder: 'dark:border-[#22D3EE]/45',
  },
  object: {
    key: 'object',
    hex: '#7C3AED',
    labelVi: 'Tân ngữ',
    labelEn: 'Object Phrase',
    shortCode: 'OBJ',
    lightBg: 'bg-[#7C3AED]/10',
    lightText: 'text-[#6D28D9]',
    lightBorder: 'border-[#7C3AED]/35',
    darkBg: 'dark:bg-[#7C3AED]/20',
    darkText: 'dark:text-[#C4B5FD]',
    darkBorder: 'dark:border-[#A78BFA]/45',
  },
  predicate: {
    key: 'predicate',
    hex: '#16A34A',
    labelVi: 'Vị ngữ',
    labelEn: 'Predicate / VP',
    shortCode: 'VP',
    lightBg: 'bg-[#16A34A]/10',
    lightText: 'text-[#15803D]',
    lightBorder: 'border-[#16A34A]/35',
    darkBg: 'dark:bg-[#16A34A]/20',
    darkText: 'dark:text-[#86EFAC]',
    darkBorder: 'dark:border-[#4ADE80]/45',
  },
  adverbial: {
    key: 'adverbial',
    hex: '#D97706',
    labelVi: 'Trạng ngữ',
    labelEn: 'Adverbial Phrase',
    shortCode: 'ADVP',
    lightBg: 'bg-[#D97706]/10',
    lightText: 'text-[#B45309]',
    lightBorder: 'border-[#D97706]/35',
    darkBg: 'dark:bg-[#D97706]/20',
    darkText: 'dark:text-[#FCD34D]',
    darkBorder: 'dark:border-[#FBBF24]/45',
  },
  loc_time: {
    key: 'loc_time',
    hex: '#0EA5E9',
    labelVi: 'Địa điểm / Thời gian',
    labelEn: 'Loc / Time Phrase',
    shortCode: 'LOC/T',
    lightBg: 'bg-[#0EA5E9]/10',
    lightText: 'text-[#0369A1]',
    lightBorder: 'border-[#0EA5E9]/35',
    darkBg: 'dark:bg-[#0EA5E9]/20',
    darkText: 'dark:text-[#7DD3FC]',
    darkBorder: 'dark:border-[#38BDF8]/45',
  },
  complement: {
    key: 'complement',
    hex: '#4F46E5',
    labelVi: 'Bổ ngữ',
    labelEn: 'Complement',
    shortCode: 'COMP',
    lightBg: 'bg-[#4F46E5]/10',
    lightText: 'text-[#4338CA]',
    lightBorder: 'border-[#4F46E5]/35',
    darkBg: 'dark:bg-[#4F46E5]/20',
    darkText: 'dark:text-[#A5B4FC]',
    darkBorder: 'dark:border-[#818CF8]/45',
  },
  modifier: {
    key: 'modifier',
    hex: '#0D9488',
    labelVi: 'Cụm định ngữ',
    labelEn: 'Modifier Phrase',
    shortCode: 'MOD',
    lightBg: 'bg-[#0D9488]/10',
    lightText: 'text-[#0F766E]',
    lightBorder: 'border-[#0D9488]/35',
    darkBg: 'dark:bg-[#0D9488]/20',
    darkText: 'dark:text-[#5EEAD4]',
    darkBorder: 'dark:border-[#2DD4BF]/45',
  },
  subordinate: {
    key: 'subordinate',
    hex: '#DB2777',
    labelVi: 'Mệnh đề phụ',
    labelEn: 'Subordinate Clause',
    shortCode: 'SUBC',
    lightBg: 'bg-[#DB2777]/10',
    lightText: 'text-[#BE185D]',
    lightBorder: 'border-[#DB2777]/35',
    darkBg: 'dark:bg-[#DB2777]/20',
    darkText: 'dark:text-[#F9A8D4]',
    darkBorder: 'dark:border-[#F472B6]/45',
  },
  connector: {
    key: 'connector',
    hex: '#64748B',
    labelVi: 'Liên kết mệnh đề',
    labelEn: 'Clause Connector',
    shortCode: 'LINK',
    lightBg: 'bg-[#64748B]/10',
    lightText: 'text-[#475569]',
    lightBorder: 'border-[#64748B]/35',
    darkBg: 'dark:bg-[#64748B]/20',
    darkText: 'dark:text-[#CBD5E1]',
    darkBorder: 'dark:border-[#94A3B8]/45',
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
