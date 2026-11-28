export type CurriculumId = 'kerala_scert' | 'cbse_ncert';

export type VerificationStatus = 'verified' | 'owner_verification_needed';

export type MaterialType =
  | 'video'
  | 'pdf_note'
  | 'textbook'
  | 'worksheet'
  | 'question_paper'
  | 'revision_note'
  | 'assignment'
  | 'model_paper'
  | 'answer_key';

export type SourceType = 'upload' | 'youtube' | 'external_url' | 'google_drive';

export type PublishStatus = 'draft' | 'published';

export type TestCategory =
  | 'chapter_test'
  | 'practice_test'
  | 'unit_test'
  | 'monthly_test'
  | 'model_exam'
  | 'revision_test';

export type QuestionType =
  | 'mcq'
  | 'true_false'
  | 'fill_blank'
  | 'match'
  | 'short_answer'
  | 'long_answer';

export type LanguageCode = 'en' | 'ml';

export interface SiteSettings {
  id: string;
  siteName: string;
  logoUrl?: string;
  tagline?: string;
  customAiUrl?: string;
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface Curriculum {
  id: CurriculumId;
  name: string;
  code: string;
  board: string;
  description?: string;
  activeEdition?: string;
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface AcademicYear {
  id: string;
  curriculumId: CurriculumId;
  label: string;
  edition?: string;
  isCurrent: boolean;
  isPublic: boolean;
  createdAt?: unknown;
}

export interface ClassLevel {
  id: string;
  curriculumId: CurriculumId;
  academicYear: string;
  classNumber: number;
  name: string;
  isPublic: boolean;
  createdAt?: unknown;
}

export interface Subject {
  id: string;
  curriculumId: CurriculumId;
  academicYear: string;
  classNumber: number;
  name: string;
  nameMl?: string;
  code?: string;
  medium?: string;
  imageUrl?: string;
  iconName?: string;
  verificationStatus: VerificationStatus;
  order: number;
  isPublic: boolean;
  createdAt?: unknown;
}

export interface Chapter {
  id: string;
  curriculumId: CurriculumId;
  academicYear: string;
  classNumber: number;
  subjectId: string;
  chapterNumber: number;
  name: string;
  nameMl?: string;
  order: number;
  textbookEdition?: string;
  thumbnailUrl?: string;
  verificationStatus: VerificationStatus;
  summary?: string;
  isPublic: boolean;
  createdAt?: unknown;
}

export interface Material {
  id: string;
  curriculumId: CurriculumId;
  academicYear: string;
  classNumber: number;
  subjectId: string;
  chapterId: string;
  chapterNumber?: number;
  chapterName?: string;
  title: string;
  description?: string;
  materialType: MaterialType;
  sourceType: SourceType;
  fileUrl: string;
  storageFileId?: string;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  thumbnailUrl?: string;
  durationSeconds?: number;
  allowDownload: boolean;
  status: PublishStatus;
  aiDetected?: boolean;
  aiConfidenceNote?: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Test {
  id: string;
  curriculumId: CurriculumId;
  academicYear: string;
  classNumber: number;
  subjectId: string;
  chapterId?: string;
  title: string;
  description?: string;
  category: TestCategory;
  durationMinutes: number;
  totalMarks: number;
  passMarks: number;
  questionCount: number;
  status: PublishStatus;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MatchPair {
  left: string;
  right: string;
}

export interface TestQuestion {
  id: string;
  testId: string;
  order: number;
  questionType: QuestionType;
  prompt: string;
  options?: string[];
  matchPairs?: MatchPair[];
  correctAnswer: string;
  explanation?: string;
  marks: number;
  status: PublishStatus;
  ownerId: string;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  role: 'student' | 'owner';
  preferredCurriculum: CurriculumId;
  preferredClass: number;
  language: LanguageCode;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentProgress {
  uid: string;
  materialId: string;
  materialType: string;
  curriculumId: CurriculumId;
  classNumber: number;
  subjectId: string;
  chapterId: string;
  title: string;
  lastPositionSeconds?: number;
  lastPage?: number;
  totalPages?: number;
  completed: boolean;
  saved: boolean;
  updatedAt?: unknown;
}

export interface CompletedChapter {
  uid: string;
  chapterId: string;
  curriculumId: CurriculumId;
  classNumber: number;
  subjectId: string;
  completedAt?: unknown;
}

export interface TestAttemptResponse {
  questionId: string;
  prompt: string;
  questionType: QuestionType;
  studentAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  marksAwarded: number;
  maxMarks: number;
  explanation?: string;
}

export interface TestAttempt {
  id?: string;
  uid: string;
  testId: string;
  testTitle: string;
  curriculumId: CurriculumId;
  classNumber: number;
  subjectId: string;
  chapterId?: string;
  category: TestCategory;
  score: number;
  totalMarks: number;
  percentage: number;
  responses: TestAttemptResponse[];
  timeSpentSeconds: number;
  submittedAt?: unknown;
}

export interface UploadHistoryLog {
  id: string;
  ownerId: string;
  action: 'upload' | 'edit' | 'replace' | 'publish' | 'unpublish' | 'delete' | 'bulk_upload';
  materialId: string;
  title: string;
  materialType: string;
  fileSizeBytes: number;
  status: string;
  createdAt?: unknown;
}

export interface AiStatusInfo {
  configured: boolean;
  providerMode: 'existing_ai' | 'gemini_secret' | 'unconfigured';
  endpointHost: string | null;
  modelName: string | null;
  verified: boolean;
  lastCheckedAt: string | null;
  lastError: string | null;
}

export const MATERIAL_TYPE_LABELS: Record<MaterialType, { en: string; ml: string }> = {
  video: { en: 'Video Class', ml: 'വീഡിയോ ക്ലാസ്' },
  pdf_note: { en: 'PDF Notes', ml: 'PDF നോട്ടുകൾ' },
  textbook: { en: 'Textbook', ml: 'പാഠപുസ്തകം' },
  worksheet: { en: 'Worksheet', ml: 'വർക്ക്ഷീറ്റ്' },
  question_paper: { en: 'Question Paper', ml: 'ചോദ്യപേപ്പർ' },
  revision_note: { en: 'Revision Notes', ml: 'റിവിഷൻ നോട്ടുകൾ' },
  assignment: { en: 'Assignment', ml: 'അസൈൻമെന്റ്' },
  model_paper: { en: 'Model Paper', ml: 'മാതൃകാ ചോദ്യപേപ്പർ' },
  answer_key: { en: 'Answer Key', ml: 'ഉത്തരസൂചിക' },
};

export const TEST_CATEGORY_LABELS: Record<TestCategory, { en: string; ml: string }> = {
  chapter_test: { en: 'Chapter Test', ml: 'അധ്യായ പരീക്ഷ' },
  practice_test: { en: 'Practice Test', ml: 'പ്രാക്ടീസ് ടെസ്റ്റ്' },
  unit_test: { en: 'Unit Test', ml: 'യൂണിറ്റ് ടെസ്റ്റ്' },
  monthly_test: { en: 'Monthly Test', ml: 'മാസിക പരീക്ഷ' },
  model_exam: { en: 'Model Exam', ml: 'മോഡൽ പരീക്ഷ' },
  revision_test: { en: 'Revision Test', ml: 'റിവിഷൻ ടെസ്റ്റ്' },
};
