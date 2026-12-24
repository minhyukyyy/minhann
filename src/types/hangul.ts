export type ContentType =
  | 'sentence'
  | 'paragraph'
  | 'word'
  | 'grammar'
  | 'particle'
  | 'ending'
  | 'phrase'
  | 'idiom'
  | 'slang'
  | 'proverb'
  | 'comparison'
  | 'conjugation'
  | 'question'
  | 'collection'
  | 'other';

export type POSCategory =
  | 'noun'
  | 'pronoun_det'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'particle'
  | 'ending'
  | 'affix'
  | 'auxiliary'
  | 'conjunction'
  | 'interjection'
  | 'unknown';

export type SyntaxRole =
  | 'root'
  | 'topic'
  | 'subject'
  | 'object'
  | 'predicate'
  | 'adverbial'
  | 'loc_time'
  | 'complement'
  | 'modifier'
  | 'subordinate'
  | 'connector';

export type ArchiveCategory =
  | 'vocabulary'
  | 'grammar'
  | 'sentence'
  | 'phrase'
  | 'comparison';

export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export type MasteryStatus = 'new' | 'learning' | 'mastered';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface ExampleSentence {
  korean: string;
  romanization?: string;
  vietnamese: string;
  english?: string;
  level?: string;
  note?: string;
}

export interface Morpheme {
  id: string;
  text: string;
  surfaceWord: string;
  surfaceIndex: number;
  baseForm: string;
  pos: POSCategory;
  posLabelVi: string;
  posLabelEn: string;
  meaningVi: string;
  meaningEn?: string;
  functionVi: string;
  explanationVi: string;
  romanization?: string;
  pronunciation?: string;
  isContracted?: boolean;
  contractionNote?: string;
  topikLevel?: number;
  conjugationNote?: string;
  // Two-tier structural analysis fields
  surfaceForm?: string;
  lemma?: string;
  particle?: string;
  ending?: string;
  canonicalKey?: string;
  occurrenceId?: string;
}

export interface SyntaxNode {
  id: string;
  labelVi: string;
  labelEn: string;
  role: SyntaxRole;
  koreanText: string;
  meaningVi: string;
  functionVi: string;
  morphemeIds: string[];
  children?: SyntaxNode[];
  linkNote?: string;
}

export interface ConjugationForm {
  formName: string;
  korean: string;
  romanization?: string;
  usageVi: string;
  isHonorific?: boolean;
}

export interface WordAnalysisItem {
  id: string;
  word: string;
  dictionaryForm: string;
  canonicalKey?: string;
  hangulReading?: string;
  romanization: string;
  pronunciation?: string;
  ipa?: string;
  pos: POSCategory;
  posLabelVi: string;
  meaningVi: string;
  meaningInContextVi?: string;
  otherMeaningsVi?: string[];
  meaningEn: string;
  detailedExplanationVi: string;
  wordFormation?: string;
  hanjaOrigin?: string;
  conjugations?: ConjugationForm[];
  honorificForms?: ConjugationForm[];
  examples: ExampleSentence[];
  synonyms?: string[];
  antonyms?: string[];
  collocations?: string[];
  relatedWords?: string[];
  topic?: string;
  topikLevel: number;
}

export interface GrammarAnalysisItem {
  id: string;
  name: string;
  pattern: string;
  canonicalKey?: string;
  formula: string;
  meaningVi: string;
  meaningEn: string;
  usageVi: string;
  attachmentRulesVi: string;
  conjugationNotesVi?: string;
  nuanceVi?: string;
  spokenUsageVi?: string;
  writtenUsageVi?: string;
  specialCasesVi?: string;
  commonMistakesVi?: string;
  examples: ExampleSentence[];
  similarGrammar?: {
    pattern: string;
    meaningVi: string;
    differenceVi: string;
  }[];
  topikLevel: number;
  topic?: string;
  canonicalPattern?: string;
  differenceSummaryVi?: string;
}

export interface ComparisonDimension {
  aspect: string;
  items: string[];
}

export interface ComparisonAnalysis {
  title: string;
  items: {
    label: string;
    meaningVi: string;
    coreNuanceVi: string;
    attachmentRuleVi?: string;
    examples: ExampleSentence[];
  }[];
  comparisonTable: ComparisonDimension[];
  summaryTipVi: string;
  commonMistakesVi?: string;
  topikLevel: number;
}

export interface AmbiguousReading {
  interpretationVi: string;
  reasonVi: string;
  exampleNote?: string;
}

export interface AnalysisResult {
  id: string;
  inputRaw: string;
  detectedLanguage: string;
  contentType: ContentType;
  contentTypeLabelVi: string;
  confidence: ConfidenceLevel;
  confidenceNoteVi?: string;
  spellCheck?: {
    hasIssue: boolean;
    original: string;
    suggested: string;
    explanationVi: string;
  };
  ambiguities?: AmbiguousReading[];
  sentence?: {
    original: string;
    naturalTranslationVi: string;
    literalTranslationVi: string;
    englishTranslation?: string;
    romanization: string;
    actualPronunciation: string;
    topikLevel: number;
    politenessLevelVi?: string;
    morphemes: Morpheme[];
    parseTree: SyntaxNode;
    notesVi?: string;
  };
  paragraphSentences?: {
    original: string;
    translationVi: string;
    romanization: string;
    topikLevel: number;
  }[];
  wordDetail?: WordAnalysisItem;
  grammarDetail?: GrammarAnalysisItem;
  comparisonDetail?: ComparisonAnalysis;
  vocabularyList: WordAnalysisItem[];
  grammarList: GrammarAnalysisItem[];
  generalExplanationVi?: string;
  deepAnalyzed?: boolean;
  tier?: 'structural' | 'deep';
  promptVersion?: string;
  schemaVersion?: string;
  reusedFromArchive?: boolean;
  analyzedAt: number;
}

export interface SRSState {
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  lapses: number;
  nextReviewAt: number;
  lastReviewedAt?: number;
  lastRating?: ReviewRating;
  stepIndex: number;
  stability: number;
  mastery: MasteryStatus;
  totalReviews: number;
  correctReviews: number;
  averageResponseMs?: number;
}

export interface ArchiveItem {
  id: string;
  canonicalKey: string;
  senseId?: string;
  category: ArchiveCategory;
  title: string;
  korean: string;
  dictionaryForm: string;
  meaningVi: string;
  meaningEn?: string;
  romanization?: string;
  pronunciation?: string;
  explanationVi: string;
  topikLevel: number;
  topic: string;
  folder: string;
  tags: string[];
  importance: 1 | 2 | 3;
  notes: string;
  examples: ExampleSentence[];
  // Structured snapshots so items reopen completely
  wordSnapshot?: WordAnalysisItem;
  grammarSnapshot?: GrammarAnalysisItem;
  sentenceSnapshot?: AnalysisResult;
  comparisonSnapshot?: ComparisonAnalysis;
  // Revision tracking & linked knowledge references
  currentVersion?: number;
  lastRevisionId?: string;
  linkedKnowledgeRefs?: {
    canonicalKey: string;
    category: ArchiveCategory;
    senseId?: string;
    archiveItemId?: string;
  }[];
  srs: SRSState;
  createdAt: number;
  updatedAt: number;
}

export type RevisionSource = 'ai_structural' | 'ai_deep' | 'manual_edit' | 'restore' | 'import';

export interface ArchiveRevision {
  revisionId: string;
  itemId: string;
  version: number;
  category: ArchiveCategory;
  title: string;
  korean: string;
  dictionaryForm: string;
  canonicalKey: string;
  meaningVi: string;
  meaningEn?: string;
  pronunciation?: string;
  explanationVi: string;
  examples: ExampleSentence[];
  analyzedAt: number;
  source: RevisionSource;
  sourceHash: string;
  reason: string;
  changeNote?: string;
  wordSnapshot?: WordAnalysisItem;
  grammarSnapshot?: GrammarAnalysisItem;
  sentenceSnapshot?: AnalysisResult;
  comparisonSnapshot?: ComparisonAnalysis;
}

export interface AnalysisCacheEntry {
  cacheKey: string;
  canonicalKey: string;
  category: ArchiveCategory | 'structural';
  senseId: string;
  promptVersion: string;
  schemaVersion: string;
  result: AnalysisResult;
  createdAt: number;
  expiresAt: number;
  invalidated?: boolean;
}

export interface SyncOutboxItem {
  id: string;
  itemId: string;
  operation: 'upsert' | 'delete';
  timestamp: number;
  retries: number;
}

export interface SyncTombstone {
  id: string;
  deletedAt: number;
}

export type KnowledgeStatus =
  | 'saved_deep'
  | 'saved_basic'
  | 'new'
  | 'analyzing'
  | 'unsaved_new'
  | 'pending_update';

export interface ArchiveAuditAnomaly {
  itemId: string;
  korean: string;
  category: ArchiveCategory;
  issue: string;
}

export interface ArchiveAuditReport {
  total: number;
  withWordSnapshot: number;
  withGrammarSnapshot: number;
  withSentenceSnapshot: number;
  withComparisonSnapshot: number;
  incompatibleMultipleSnapshots: ArchiveAuditAnomaly[];
  categoryMismatch: ArchiveAuditAnomaly[];
  invalidCanonicalKey: ArchiveAuditAnomaly[];
  duplicates: {
    key: string;
    itemIds: string[];
    korean: string;
  }[];
  missingSnapshot: ArchiveAuditAnomaly[];
}

export type ExerciseKind =
  | 'flashcard_ko_vi'
  | 'flashcard_vi_ko'
  | 'multiple_choice'
  | 'fill_blank'
  | 'word_order'
  | 'conjugation'
  | 'listening_recall'
  | 'grammar_choice'
  | 'comparison_pick';

export interface ReviewExercise {
  id: string;
  itemId: string;
  category: ArchiveCategory;
  kind: ExerciseKind;
  promptLabelVi: string;
  questionMain: string;
  questionSub?: string;
  audioText?: string;
  hint?: string;
  options?: string[];
  wordBank?: string[];
  correctAnswer: string;
  expectedDisplay: string;
  explanationVi: string;
  contextSentence?: string;
}

export interface ReviewAttempt {
  itemId: string;
  itemTitle: string;
  korean: string;
  rating: ReviewRating;
  usedHint: boolean;
  responseTimeMs: number;
  isCorrect: boolean;
  kind: ExerciseKind;
  userAnswer?: string;
  correctAnswer: string;
  nextIntervalDays: number;
  timestamp: number;
}

export interface BackupPayload {
  app: 'HANGUL_AI_PRIVATE';
  version: number;
  schemaVersion?: number;
  exportedAt: number;
  archive: ArchiveItem[];
  history: ReviewAttempt[];
  revisions?: ArchiveRevision[];
}

export interface SaveModalDraft {
  category: ArchiveCategory;
  title: string;
  korean: string;
  dictionaryForm: string;
  canonicalKey: string;
  meaningVi: string;
  meaningEn?: string;
  romanization?: string;
  pronunciation?: string;
  explanationVi: string;
  topikLevel: number;
  topic: string;
  examples: ExampleSentence[];
  wordSnapshot?: WordAnalysisItem;
  grammarSnapshot?: GrammarAnalysisItem;
  sentenceSnapshot?: AnalysisResult;
  comparisonSnapshot?: ComparisonAnalysis;
  senseId?: string;
  examplePolicy?: 'merge' | 'replace';
  source?: RevisionSource;
  changeNote?: string;
}

export type ActiveTab = 'analyzer' | 'archive' | 'review';
export type AnalyzerSubTab = 'overview' | 'words' | 'grammar';
export type ThemeMode = 'light' | 'dark';
