export interface UserDto {
  id: string;
  email: string;
  displayName: string;
  preferredLanguage: string;
  dailyGoalPoints: number;
  defaultWorkspaceId: string;
}

export interface UpdateProfileRequest {
  displayName: string;
  preferredLanguage: string;
  dailyGoalPoints: number;
}

export interface AuthResponse {
  accessToken: string;
  expiresAt: string;
  user: UserDto;
}

export interface HealthResponse {
  status: string;
  database: string;
  aiProviderMode: string;
  timestamp: string;
}

export interface ProjectSummaryDto {
  id: string;
  workspaceId: string;
  name: string;
  courseCode?: string | null;
  description?: string | null;
  explanationRulesJson: string;
  documentCount: number;
  noteCount: number;
  createdAt: string;
}

export interface DocumentSummaryDto {
  id: string;
  projectId: string;
  title: string;
  originalFileName: string;
  fileSizeBytes: number;
  status: 'Processing' | 'Ready' | 'Failed' | string;
  pageCount: number;
  chunkCount: number;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentChunkDto {
  id: string;
  documentId: string;
  chunkIndex: number;
  pageNumber: number;
  heading?: string | null;
  content: string;
  needsOcr: boolean;
}

export interface DocumentDetailDto {
  id: string;
  projectId: string;
  title: string;
  originalFileName: string;
  fileSizeBytes: number;
  status: string;
  pageCount: number;
  errorMessage?: string | null;
  createdAt: string;
  chunks: DocumentChunkDto[];
}

export type ExplainMode =
  | 'explain_concept'
  | 'explain_term'
  | 'example'
  | 'story_mode'
  | 'hint_nudge'
  | 'hint_clue'
  | 'classmate_probe'
  | 'stuck_reframe';

export interface ExplainChunkRequest {
  scope?: 'paragraph' | 'lecture';
  question?: string;
  targetLanguage: 'ar' | 'en';
  mode: ExplainMode;
  selectedTerm?: string | null;
  sessionId?: string | null;
}

export interface ExplainChunkResponse {
  references?: { chunkId: string; pageNumber: number }[];
  documentId: string;
  chunkId: string;
  sourcePageNumber: number;
  heading?: string | null;
  targetLanguage: string;
  explanation: string;
  keyTerms: string[];
  suggestedNoteTitle: string;
  providerMode: string;
}

export type HighlightColor = 'iris' | 'spark' | 'verdant' | 'rose';
export type ConfidenceLevel = 'sure' | 'shaky' | 'guessing';
export type HelpLevel = 'none' | 'nudge' | 'clue' | 'full';

export interface StudyNoteDto {
  id: string;
  projectId: string;
  documentId?: string | null;
  documentTitle?: string | null;
  chunkId?: string | null;
  chunkIndex?: number | null;
  sessionId?: string | null;
  title: string;
  contentMarkdown: string;
  sourcePageNumber?: number | null;
  language: string;
  sourceType: string;
  tags: string[];
  highlightColor?: HighlightColor | string | null;
  highlightQuote?: string | null;
  highlightStart?: number | null;
  highlightEnd?: number | null;
  inReviewQueue: boolean;
  reviewCount: number;
  reviewIntervalDays: number;
  nextReviewAt?: string | null;
  lastConfidence?: ConfidenceLevel | string | null;
  lastRecallCorrect?: boolean | null;
  memoryHook?: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateNoteRequest {
  projectId: string;
  documentId?: string | null;
  chunkId?: string | null;
  sessionId?: string | null;
  title: string;
  contentMarkdown: string;
  sourcePageNumber?: number | null;
  language: string;
  sourceType?: string;
  tags?: string[];
  highlightColor?: HighlightColor | null;
  highlightQuote?: string | null;
  highlightStart?: number | null;
  highlightEnd?: number | null;
  inReviewQueue?: boolean;
  memoryHook?: string | null;
}

export interface UpdateNoteRequest {
  title: string;
  contentMarkdown: string;
  expectedVersion: number;
  tags?: string[];
  inReviewQueue?: boolean;
  memoryHook?: string | null;
}

export interface ReviewNoteRequest {
  confidence: ConfidenceLevel;
  wasCorrect: boolean;
  memoryHook?: string | null;
}

export interface ReviewQueueResponse {
  dueCards: StudyNoteDto[];
  totalEligibleCount: number;
  dueCount: number;
}

export interface ParkedThoughtDto {
  id: string;
  text: string;
  createdAt: string;
  resolved: boolean;
}

export interface TurningPointDto {
  id: string;
  chunkId?: string | null;
  pageNumber?: number | null;
  beforeText: string;
  afterText: string;
  createdAt: string;
}

export interface StudySessionDto {
  id: string;
  projectId: string;
  documentId: string;
  mode: string;
  goal?: string | null;
  currentStep: number;
  selectedChunkIds: string[];
  recallText?: string | null;
  recallFeedbackText?: string | null;
  plannedMinutes?: number | null;
  readingQuestion?: string | null;
  readingQuestionAnswer?: string | null;
  warmupChunkId?: string | null;
  warmupRecallText?: string | null;
  parkedThoughts: ParkedThoughtDto[];
  turningPoints: TurningPointDto[];
  helpLevelUsed: HelpLevel | string;
  lastChunkId?: string | null;
  status: string;
  startedAt: string;
  completedAt?: string | null;
}

export interface CreateStudySessionRequest {
  projectId: string;
  documentId: string;
  mode?: string;
  goal?: string;
  selectedChunkIds?: string[];
  plannedMinutes?: number;
  readingQuestion?: string;
  warmupChunkId?: string;
  warmupRecallText?: string;
  lastChunkId?: string;
  helpLevelUsed?: HelpLevel;
}

export interface PatchStudySessionRequest {
  currentStep?: number;
  status?: 'Active' | 'Paused' | 'Completed';
  goal?: string;
  plannedMinutes?: number;
  readingQuestion?: string;
  readingQuestionAnswer?: string;
  warmupRecallText?: string;
  recallText?: string;
  parkedThoughts?: ParkedThoughtDto[];
  turningPoints?: TurningPointDto[];
  helpLevelUsed?: HelpLevel;
  lastChunkId?: string;
}

export interface CalendarEntryDto {
  id: string;
  projectId: string;
  courseName: string;
  documentId?: string | null;
  documentTitle?: string | null;
  chunkId?: string | null;
  sessionId?: string | null;
  title: string;
  cueText?: string | null;
  scheduledDate: string;
  status: 'planned' | 'completed' | 'dismissed' | string;
  createdAt: string;
}

export interface CreateCalendarEntryRequest {
  projectId: string;
  documentId?: string | null;
  chunkId?: string | null;
  sessionId?: string | null;
  title: string;
  scheduledDate: string;
  cueText?: string | null;
}

export interface PatchCalendarEntryRequest {
  status?: 'planned' | 'completed' | 'dismissed';
  scheduledDate?: string;
  title?: string;
  cueText?: string | null;
}

export interface HeatmapDayDto {
  date: string;
  count: number;
  level: number;
  goalMet: boolean;
}

export interface GeneralInsightDto {
  category: string;
  headline: string;
  observation: string;
  severity: 'high' | 'medium' | 'low' | string;
  affectedCount: number;
}

export interface InsightPointDto {
  title: string;
  courseName: string;
  reason: string;
  scorePercent: number;
  projectId: string;
  documentId?: string | null;
  chunkId?: string | null;
  pageNumber?: number | null;
}

export interface ContinueStudyingDto {
  projectId: string;
  courseName: string;
  documentId: string;
  documentTitle: string;
  chunkId?: string | null;
  pageNumber: number;
  sessionId?: string | null;
  sessionMode?: string | null;
  readingQuestion?: string | null;
  updatedAt: string;
}

export interface ConfidenceCalibrationDto {
  sureAndRight: number;
  sureAndMissed: number;
  uncertainAndRight: number;
  uncertainAndMissed: number;
}

export interface HelpLevelBreakdownDto {
  none: number;
  nudge: number;
  clue: number;
  full: number;
}

export interface TurningPointSummaryDto {
  sessionId: string;
  projectId: string;
  courseName: string;
  documentId: string;
  documentTitle: string;
  chunkId?: string | null;
  pageNumber?: number | null;
  beforeText: string;
  afterText: string;
  createdAt: string;
}

export interface OpenQuestionDto {
  sessionId: string;
  projectId: string;
  courseName: string;
  documentId: string;
  documentTitle: string;
  chunkId?: string | null;
  pageNumber: number;
  question: string;
  createdAt: string;
}

export interface HowILearnDto {
  calibration: ConfidenceCalibrationDto;
  helpLevels: HelpLevelBreakdownDto;
  turningPointsCount: number;
  recentTurningPoints: TurningPointSummaryDto[];
  openQuestions: OpenQuestionDto[];
}

export interface DashboardResponse {
  displayName: string;
  email: string;
  preferredLanguage: string;
  memberSince: string;
  dailyGoalPoints: number;
  todayPoints: number;
  goalMetDays: number;
  totalCourses: number;
  totalLectures: number;
  totalNotes: number;
  totalRecallSessions: number;
  totalQuizAttempts: number;
  currentStreakDays: number;
  independenceScorePercent: number;
  heatmap: HeatmapDayDto[];
  generalWeakPoints: GeneralInsightDto[];
  strongPoints: InsightPointDto[];
  detailedWeakPoints: InsightPointDto[];
  continueStudying?: ContinueStudyingDto | null;
  upcomingPlans: CalendarEntryDto[];
  dueFlashcardsCount: number;
  mostOverdueProjectId?: string | null;
  howILearn: HowILearnDto;
}

export interface QuizAttemptSummaryDto {
  id: string;
  submittedAnswer: string;
  isCorrect?: boolean | null;
  score?: number | null;
  feedbackStatus: string;
  feedbackText?: string | null;
  attemptedAt: string;
}

export interface QuizQuestionDto {
  id: string;
  sessionId: string;
  documentId: string;
  chunkId: string;
  pageNumber: number;
  heading?: string | null;
  questionType: 'mcq' | 'written' | string;
  prompt: string;
  options: string[];
  latestAttempt?: QuizAttemptSummaryDto | null;
}

export interface SubmitQuizAttemptResponse {
  attempt: QuizAttemptSummaryDto;
  correctAnswer?: string | null;
  sourcePageNumber: number;
  chunkId: string;
}

export interface CreateManualQuizQuestionRequest {
  chunkId: string;
  questionType: 'mcq' | 'written';
  prompt: string;
  options?: string[];
  correctOption?: string;
  expectedPoints?: string;
}
