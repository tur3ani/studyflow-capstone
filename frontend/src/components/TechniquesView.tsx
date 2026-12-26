import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  HelpCircle,
  Layers,
  Lightbulb,
  Loader2,
  Plus,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import { useAiPreferences } from '../context/AiPreferencesContext';
import type {
  ConfidenceLevel,
  DocumentChunkDto,
  DocumentDetailDto,
  QuizQuestionDto,
  StudyNoteDto,
  StudySessionDto,
} from '../types/models';
import { ActiveRecallView } from './ActiveRecallView';
import { ConstellationBrain } from './ConstellationBrain';

export type TechniqueKind = 'recall' | 'quizzes' | 'mindmap' | 'flashcards';

interface TechniquesViewProps {
  projectId: string | null;
  document: DocumentDetailDto | null;
  notes: StudyNoteDto[];
  sessions: StudySessionDto[];
  initialTechnique?: TechniqueKind;
  preselectedRecallChunkIds?: string[];
  onCreateSession: (goal: string, selectedChunkIds: string[]) => Promise<StudySessionDto>;
  onSaveRecall: (sessionId: string, recallText: string) => Promise<StudySessionDto>;
  onSaveTurningPoint: (payload: {
    chunkId: string;
    pageNumber: number;
    beforeText: string;
    afterText: string;
    sessionId?: string;
  }) => Promise<void>;
  onSaveManualFlashcard: (payload: {
    chunk: DocumentChunkDto;
    front: string;
    back: string;
  }) => Promise<void>;
  onJumpToChunkInReader: (chunkId: string, pageNumber?: number) => void;
  onQuizAttemptSaved: () => void;
  onReviewCompleted: (updatedNote?: StudyNoteDto) => void;
}

export function TechniquesView({
  projectId,
  document: doc,
  notes,
  sessions,
  initialTechnique,
  preselectedRecallChunkIds,
  onCreateSession,
  onSaveRecall,
  onSaveTurningPoint,
  onSaveManualFlashcard,
  onJumpToChunkInReader,
  onQuizAttemptSaved,
  onReviewCompleted,
}: TechniquesViewProps) {
  const { canUseAiQuiz } = useAiPreferences();
  const [activeTechnique, setActiveTechnique] = useState<TechniqueKind>(initialTechnique ?? 'recall');

  useEffect(() => {
    if (initialTechnique) {
      setActiveTechnique(initialTechnique);
    }
  }, [initialTechnique]);

  // --- Quizzes State (Non-AI Manual Authoring First + Optional AI Drafts) ---
  const [questions, setQuestions] = useState<QuizQuestionDto[]>([]);
  const [loadingQuiz, setLoadingQuiz] = useState(false);
  const [generatingQuiz, setGeneratingQuiz] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [expandedSourceQIds, setExpandedSourceQIds] = useState<Set<string>>(() => new Set());
  const [localRecallChunkIds, setLocalRecallChunkIds] = useState<string[]>(preselectedRecallChunkIds ?? []);

  useEffect(() => {
    if (preselectedRecallChunkIds && preselectedRecallChunkIds.length > 0) {
      setLocalRecallChunkIds(preselectedRecallChunkIds);
    }
  }, [preselectedRecallChunkIds]);

  // Manual Quiz Composer
  const [showQuizBuilder, setShowQuizBuilder] = useState(false);
  const [qChunkId, setQChunkId] = useState('');
  const [qType, setQType] = useState<'written' | 'mcq'>('written');
  const [qPrompt, setQPrompt] = useState('');
  const [qOpt1, setQOpt1] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qOpt3, setQOpt3] = useState('');
  const [qCorrectIdx, setQCorrectIdx] = useState(0);
  const [qExpected, setQExpected] = useState('');
  const [savingQuestion, setSavingQuestion] = useState(false);

  // --- Mind Map State ---
  const [selectedMapChunkId, setSelectedMapChunkId] = useState<string | null>(null);

  // --- Durable Flashcards & Due Review State ---
  const [dueCards, setDueCards] = useState<StudyNoteDto[]>([]);
  const [totalEligibleCards, setTotalEligibleCards] = useState(0);
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [onlyActiveLectureCards, setOnlyActiveLectureCards] = useState(false);
  const [cardIndex, setCardIndex] = useState(0);
  const [selectedConfidence, setSelectedConfidence] = useState<ConfidenceLevel | null>(null);
  const [showHookHint, setShowHookHint] = useState(false);
  const [missedCardForHook, setMissedCardForHook] = useState<StudyNoteDto | null>(null);
  const [retryCardIds, setRetryCardIds] = useState<Set<string>>(() => new Set());
  const [hookDraft, setHookDraft] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [showCardBuilder, setShowCardBuilder] = useState(false);
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [cardChunkId, setCardChunkId] = useState('');
  const [savingCard, setSavingCard] = useState(false);
  const [savingPreviewId, setSavingPreviewId] = useState<string | null>(null);

  const loadReviewQueue = async () => {
    if (!projectId) {
      setDueCards([]);
      setTotalEligibleCards(0);
      return;
    }
    setLoadingQueue(true);
    try {
      const res = await api.getReviewQueue(
        projectId,
        onlyActiveLectureCards ? doc?.id : undefined
      );
      setDueCards(res.dueCards);
      setTotalEligibleCards(res.totalEligibleCount);
      setCardIndex(0);
      setSelectedConfidence(null);
      setShowHookHint(false);
    } catch {
      setDueCards([]);
    } finally {
      setLoadingQueue(false);
    }
  };

  useEffect(() => {
    void loadReviewQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, doc?.id, onlyActiveLectureCards, notes.length]);

  useEffect(() => {
    if (!doc) {
      setQuestions([]);
      return;
    }
    const firstChunkId = doc.chunks[0]?.id ?? '';
    setSelectedMapChunkId(firstChunkId || null);
    setQChunkId(firstChunkId);
    setCardChunkId(firstChunkId);

    setLoadingQuiz(true);
    api
      .getDocumentQuiz(doc.id)
      .then((list) => setQuestions(list))
      .catch(() => setQuestions([]))
      .finally(() => setLoadingQuiz(false));
  }, [doc?.id]);

  // Practice-only lecture preview cards (never auto-saved unless student clicks "Save as Card")
  const practicePreviewCards = useMemo(() => {
    return (doc?.chunks ?? [])
      .filter((c) => !c.needsOcr)
      .slice(0, 6)
      .map((c) => ({
        chunk: c,
        id: `preview-${c.id}`,
        front: c.heading || `Recall Page ${c.pageNumber} · Passage #${c.chunkIndex}`,
        back: c.content,
        pageNumber: c.pageNumber,
      }));
  }, [doc]);

  const notedChunkIds = useMemo(
    () => new Set(notes.filter((n) => n.documentId === doc?.id && n.chunkId).map((n) => n.chunkId!)),
    [notes, doc?.id]
  );

  // Build Mind Map grouped by Page (100% deterministic lecture structure)
  const mindMapGroups = useMemo(() => {
    if (!doc) return [];
    const byPage = new Map<number, typeof doc.chunks>();
    for (const c of doc.chunks) {
      const list = byPage.get(c.pageNumber) ?? [];
      list.push(c);
      byPage.set(c.pageNumber, list);
    }
    return Array.from(byPage.entries()).sort((a, b) => a[0] - b[0]);
  }, [doc]);

  const handleCreateManualQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!doc || !qChunkId || !qPrompt.trim()) return;

    const options =
      qType === 'mcq' ? [qOpt1, qOpt2, qOpt3].map((o) => o.trim()).filter(Boolean) : undefined;
    const correctOption =
      qType === 'mcq' && options && options.length >= 2
        ? options[Math.min(qCorrectIdx, options.length - 1)]
        : undefined;

    setSavingQuestion(true);
    try {
      const created = await api.createManualQuizQuestion(doc.id, {
        chunkId: qChunkId,
        questionType: qType,
        prompt: qPrompt.trim(),
        options,
        correctOption,
        expectedPoints: qExpected.trim() || undefined,
      });
      setQuestions((prev) => [created, ...prev]);
      setQPrompt('');
      setQOpt1('');
      setQOpt2('');
      setQOpt3('');
      setQExpected('');
      setShowQuizBuilder(false);
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleGenerateQuiz = async () => {
    if (!doc) return;
    setGeneratingQuiz(true);
    try {
      const created = await api.generateDocumentQuiz(doc.id, 4);
      setQuestions((prev) => [...created, ...prev]);
    } finally {
      setGeneratingQuiz(false);
    }
  };

  const handleSubmitAnswer = async (q: QuizQuestionDto) => {
    const answer = answers[q.id]?.trim();
    if (!answer) return;
    setSubmittingId(q.id);
    try {
      const res = await api.submitQuizAttempt(q.id, answer);
      setQuestions((prev) =>
        prev.map((item) => (item.id === q.id ? { ...item, latestAttempt: res.attempt } : item))
      );
      onQuizAttemptSaved();
    } finally {
      setSubmittingId(null);
    }
  };

  const handleCreateCard = async (e: FormEvent) => {
    e.preventDefault();
    if (!doc || !cardFront.trim() || !cardBack.trim()) return;
    const chunk = doc.chunks.find((c) => c.id === cardChunkId) ?? doc.chunks[0];
    if (!chunk) return;

    setSavingCard(true);
    try {
      await onSaveManualFlashcard({
        chunk,
        front: cardFront.trim(),
        back: cardBack.trim(),
      });
      setCardFront('');
      setCardBack('');
      setShowCardBuilder(false);
      setCardIndex(0);
      setSelectedConfidence(null);
      await loadReviewQueue();
    } finally {
      setSavingCard(false);
    }
  };

  const handleRecordCardReview = async (card: StudyNoteDto, wasCorrect: boolean) => {
    if (!selectedConfidence) return;
    setSubmittingReview(true);
    try {
      const updated = await api.reviewNote(card.id, {
        confidence: selectedConfidence,
        wasCorrect,
      });
      onReviewCompleted(updated);

      if (!wasCorrect) {
        setMissedCardForHook(updated);
        setHookDraft(updated.memoryHook ?? '');
      } else {
        setMissedCardForHook(null);
        setDueCards((prev) => prev.filter((c) => c.id !== card.id));
        setRetryCardIds((prev) => {
          const next = new Set(prev);
          next.delete(card.id);
          return next;
        });
        setCardIndex(0);
        setSelectedConfidence(null);
        setShowHookHint(false);
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  // Re-queue missed card at the end of the current round so the student actually retries it with their new Memory Hook
  const requeueMissedCard = (updatedCard: StudyNoteDto) => {
    setDueCards((prev) => {
      const others = prev.filter((c) => c.id !== updatedCard.id);
      return [...others, updatedCard];
    });
    setRetryCardIds((prev) => new Set(prev).add(updatedCard.id));
    setMissedCardForHook(null);
    setHookDraft('');
    setCardIndex(0);
    setSelectedConfidence(null);
    setShowHookHint(false);
  };

  const handleSkipMemoryHook = () => {
    if (!missedCardForHook) return;
    requeueMissedCard(missedCardForHook);
  };

  const handleSaveMemoryHookAndContinue = async () => {
    if (!missedCardForHook) return;
    const trimmedHook = hookDraft.trim();
    const existingHook = (missedCardForHook.memoryHook ?? '').trim();

    if (trimmedHook === existingHook) {
      requeueMissedCard(missedCardForHook);
      return;
    }

    setSubmittingReview(true);
    try {
      const updated = await api.updateNote(missedCardForHook.id, {
        title: missedCardForHook.title,
        contentMarkdown: missedCardForHook.contentMarkdown,
        expectedVersion: missedCardForHook.version,
        tags: missedCardForHook.tags,
        inReviewQueue: missedCardForHook.inReviewQueue,
        memoryHook: trimmedHook,
      });
      onReviewCompleted(updated);
      requeueMissedCard(updated);
    } finally {
      setSubmittingReview(false);
    }
  };

  const techniqueTabs: { id: TechniqueKind; label: string; icon: typeof Brain }[] = [
    { id: 'recall', label: 'Active Recall', icon: Brain },
    { id: 'quizzes', label: 'Quizzes', icon: HelpCircle },
    { id: 'mindmap', label: 'Mind Map', icon: GitBranch },
    { id: 'flashcards', label: 'Flashcards', icon: Layers },
  ];

  const currentDueCard = dueCards[cardIndex] ?? dueCards[0] ?? null;
  const selectedMapChunk =
    doc?.chunks.find((c) => c.id === selectedMapChunkId) ?? doc?.chunks[0] ?? null;

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Sub-navigation bar inside Techniques */}
      <div
        className="px-6 py-3 border-b flex items-center justify-center gap-2 flex-wrap"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {techniqueTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTechnique === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTechnique(t.id)}
              className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition cursor-pointer"
              style={
                active
                  ? {
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--accent-border)',
                      color: 'var(--ink-primary)',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                    }
                  : {
                      backgroundColor: 'transparent',
                      borderColor: 'transparent',
                      color: 'var(--ink-secondary)',
                    }
              }
            >
              <Icon
                className="h-3.5 w-3.5"
                style={{ color: active ? 'var(--accent)' : 'var(--ink-muted)' }}
              />
              <span>{t.label}</span>
              {t.id === 'flashcards' && dueCards.length > 0 && (
                <span
                  className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-full leading-none"
                  style={{
                    backgroundColor: 'var(--sage-soft)',
                    color: 'var(--sage)',
                  }}
                >
                  {dueCards.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Technique 1: Active Recall (100% Non-AI) */}
      {activeTechnique === 'recall' && (
        <ActiveRecallView
          projectId={projectId}
          document={doc}
          sessions={sessions}
          preselectedChunkIds={localRecallChunkIds}
          onCreateSession={onCreateSession}
          onSaveRecall={onSaveRecall}
          onSaveTurningPoint={onSaveTurningPoint}
          onSaveManualFlashcard={onSaveManualFlashcard}
          onOpenFlashcards={() => setActiveTechnique('flashcards')}
          onOpenQuizzes={() => setActiveTechnique('quizzes')}
          onJumpToChunkInReader={(chunkId) => onJumpToChunkInReader(chunkId)}
        />
      )}

      {/* Technique 2: Self-Authored Quizzes First + Optional AI Drafts */}
      {activeTechnique === 'quizzes' && (
        <div className="flex-1 overflow-y-auto px-6 sm:px-10 lg:px-14 py-9">
          <div className="max-w-4xl mx-auto space-y-6">
            {!doc ? (
              <div className="py-16 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                Select a lecture from the sidebar to create or take quizzes.
              </div>
            ) : (
              <>
                <header className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium uppercase tracking-widest mb-1" style={{ color: 'var(--accent)' }}>
                      Source-Anchored Quizzes
                    </div>
                    <h2 className="font-editorial text-3xl font-medium" dir="auto">
                      {doc.title}
                    </h2>
                    <p className="text-xs mt-1" style={{ color: 'var(--ink-secondary)' }}>
                      Author your own self-test questions from any passage. Every attempt updates
                      your Strong & Weak Points on the Home Dashboard.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setShowQuizBuilder((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-medium text-white cursor-pointer"
                      style={{ backgroundColor: 'var(--accent)' }}
                    >
                      <Plus className="h-4 w-4" />
                      Add Question
                    </button>

                    {canUseAiQuiz && (
                      <button
                        type="button"
                        disabled={generatingQuiz}
                        onClick={() => void handleGenerateQuiz()}
                        className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium cursor-pointer disabled:opacity-50"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent-border)',
                          color: 'var(--accent)',
                        }}
                      >
                        {generatingQuiz ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        {generatingQuiz ? 'Drafting...' : 'Draft with AI'}
                      </button>
                    )}
                  </div>
                </header>

                {/* Non-AI Manual Question Authoring Form */}
                {showQuizBuilder && (
                  <form
                    onSubmit={handleCreateManualQuestion}
                    className="rounded-3xl border p-6 space-y-4"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--accent-border)',
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs font-semibold">Create Self-Test Question</span>
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            ['written', 'Written Recall'],
                            ['mcq', 'Multiple Choice'],
                          ] as const
                        ).map(([t, label]) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setQType(t)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer"
                            style={
                              qType === t
                                ? { backgroundColor: 'var(--accent)', color: '#ffffff' }
                                : { backgroundColor: 'var(--bg-elevated)', color: 'var(--ink-secondary)' }
                            }
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                        Source Passage Anchor
                      </label>
                      <select
                        value={qChunkId}
                        onChange={(e) => setQChunkId(e.target.value)}
                        className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--ink-primary)',
                        }}
                      >
                        {doc.chunks.map((c) => (
                          <option key={c.id} value={c.id}>
                            Page {c.pageNumber} · #{c.chunkIndex} — {(c.heading || c.content).slice(0, 65)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                        Question Prompt
                      </label>
                      <input
                        type="text"
                        required
                        dir="auto"
                        value={qPrompt}
                        onChange={(e) => setQPrompt(e.target.value)}
                        placeholder="e.g. What happens to cloud resources during both demand spikes and drops?"
                        className="w-full rounded-xl border px-3.5 py-2 text-xs focus:outline-none"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--ink-primary)',
                        }}
                      />
                    </div>

                    {qType === 'mcq' ? (
                      <div className="space-y-2">
                        <div className="text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                          Choices (select the radio button for the correct answer)
                        </div>
                        {[
                          { val: qOpt1, set: setQOpt1, idx: 0, ph: 'Option A (required)' },
                          { val: qOpt2, set: setQOpt2, idx: 1, ph: 'Option B (required)' },
                          { val: qOpt3, set: setQOpt3, idx: 2, ph: 'Option C (optional)' },
                        ].map((o) => (
                          <div key={o.idx} className="flex items-center gap-2">
                            <input
                              type="radio"
                              name="correctOpt"
                              checked={qCorrectIdx === o.idx}
                              onChange={() => setQCorrectIdx(o.idx)}
                            />
                            <input
                              type="text"
                              dir="auto"
                              required={o.idx < 2}
                              value={o.val}
                              onChange={(e) => o.set(e.target.value)}
                              placeholder={o.ph}
                              className="flex-1 rounded-xl border px-3 py-1.5 text-xs focus:outline-none"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--ink-primary)',
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                          Key Points to Check Against (optional — defaults to source passage)
                        </label>
                        <textarea
                          rows={2}
                          dir="auto"
                          value={qExpected}
                          onChange={(e) => setQExpected(e.target.value)}
                          placeholder="Key concepts your answer should mention..."
                          className="w-full rounded-xl border p-2.5 text-xs focus:outline-none"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--ink-primary)',
                          }}
                        />
                      </div>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowQuizBuilder(false)}
                        className="rounded-xl px-3.5 py-2 text-xs cursor-pointer"
                        style={{ color: 'var(--ink-muted)' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingQuestion}
                        className="rounded-xl px-4 py-2 text-xs font-medium text-white cursor-pointer disabled:opacity-50"
                        style={{ backgroundColor: 'var(--sage)' }}
                      >
                        {savingQuestion ? 'Saving...' : 'Save Question'}
                      </button>
                    </div>
                  </form>
                )}

                {loadingQuiz ? (
                  <div className="py-12 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
                    Loading quiz questions...
                  </div>
                ) : questions.length === 0 ? (
                  <div
                    className="rounded-3xl border border-dashed p-12 text-center space-y-3"
                    style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}
                  >
                    <HelpCircle className="h-8 w-8 mx-auto" style={{ color: 'var(--accent)' }} />
                    <div className="font-editorial text-xl font-medium">Build your own quiz deck</div>
                    <p className="text-xs max-w-md mx-auto leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                      Click <strong>Add Question</strong> to author MCQ or written recall questions
                      linked directly to lecture pages — writing your own exam questions is one of
                      the strongest non-AI study methods.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {questions.map((q, idx) => {
                      const attempt = q.latestAttempt;
                      const currentVal = answers[q.id] ?? attempt?.submittedAnswer ?? '';

                      return (
                        <div
                          key={q.id}
                          className="rounded-3xl border p-6 space-y-4"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono-tech" style={{ color: 'var(--ink-muted)' }}>
                              Q{idx + 1} · {q.questionType.toUpperCase()} · Page {q.pageNumber}
                            </span>
                            <button
                              type="button"
                              onClick={() => onJumpToChunkInReader(q.chunkId, q.pageNumber)}
                              className="inline-flex items-center gap-1 font-medium cursor-pointer"
                              style={{ color: 'var(--accent)' }}
                            >
                              <ExternalLink className="h-3 w-3" />
                              View Source p.{q.pageNumber}
                            </button>
                          </div>

                          <div className="text-sm font-medium leading-relaxed" dir="auto">
                            {q.prompt}
                          </div>

                          {q.questionType === 'mcq' ? (
                            <div className="space-y-2">
                              {q.options.map((opt) => {
                                const selected = currentVal === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                                    className="w-full text-left rounded-xl border px-4 py-3 text-xs leading-relaxed transition cursor-pointer"
                                    style={{
                                      backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                                      borderColor: selected ? 'var(--accent-border)' : 'var(--border-subtle)',
                                      color: 'var(--ink-primary)',
                                    }}
                                  >
                                    <span dir="auto">{opt}</span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <textarea
                              rows={4}
                              dir="auto"
                              value={currentVal}
                              onChange={(e) =>
                                setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                              }
                              placeholder="Write your answer in Arabic or English..."
                              className="w-full rounded-xl border p-3.5 text-xs leading-relaxed focus:outline-none"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--ink-primary)',
                              }}
                            />
                          )}

                          <div className="flex items-center justify-between gap-3 pt-1">
                            <button
                              type="button"
                              disabled={submittingId === q.id || !currentVal.trim()}
                              onClick={() => void handleSubmitAnswer(q)}
                              className="rounded-xl px-4 py-2 text-xs font-medium text-white cursor-pointer disabled:opacity-45"
                              style={{ backgroundColor: 'var(--accent)' }}
                            >
                              {submittingId === q.id ? 'Checking...' : attempt ? 'Submit New Attempt' : 'Check Answer'}
                            </button>

                            {attempt && (
                              <span
                                className="inline-flex items-center gap-1.5 text-xs font-medium"
                                style={{
                                  color: attempt.isCorrect ? 'var(--sage)' : 'var(--warm)',
                                }}
                              >
                                {attempt.isCorrect ? (
                                  <CheckCircle2 className="h-4 w-4" />
                                ) : (
                                  <XCircle className="h-4 w-4" />
                                )}
                                Score: {attempt.score ?? 0}%
                              </span>
                            )}
                          </div>

                          {attempt?.feedbackText && (
                            <div
                              className="rounded-2xl border p-3.5 text-xs leading-relaxed space-y-2"
                              style={{
                                backgroundColor: attempt.isCorrect ? 'var(--sage-soft)' : 'var(--warm-soft)',
                                borderColor: attempt.isCorrect ? 'var(--sage-border)' : 'var(--warm-border)',
                                color: 'var(--ink-primary)',
                              }}
                            >
                              <div>{attempt.feedbackText}</div>
                              {doc.chunks.find((c) => c.id === q.chunkId) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedSourceQIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(q.id)) next.delete(q.id);
                                      else next.add(q.id);
                                      return next;
                                    })
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-medium underline cursor-pointer"
                                  style={{ color: 'var(--accent)' }}
                                >
                                  <BookOpen className="h-3 w-3" />
                                  <span>
                                    {expandedSourceQIds.has(q.id)
                                      ? 'Hide source passage'
                                      : `Compare with Page ${q.pageNumber} passage inline`}
                                  </span>
                                </button>
                              )}
                              {expandedSourceQIds.has(q.id) && (
                                <p
                                  dir="auto"
                                  className="rounded-xl border p-3 text-xs leading-relaxed whitespace-pre-wrap"
                                  style={{
                                    backgroundColor: 'var(--bg-canvas)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--ink-secondary)',
                                  }}
                                >
                                  {doc.chunks.find((c) => c.id === q.chunkId)?.content}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Technique 3: Structural Lecture Mind Map (100% Non-AI) */}
      {activeTechnique === 'mindmap' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {!doc ? (
            <div className="flex-1 flex items-center justify-center text-xs" style={{ color: 'var(--ink-muted)' }}>
              Select a lecture from the sidebar to explore its concept mind map.
            </div>
          ) : (
            <>
              <div className="flex-1 overflow-auto p-8 lg:p-12 relative">
                <div className="absolute inset-0 pointer-events-none opacity-65">
                  <ConstellationBrain variant="ambient" />
                </div>
                <div className="max-w-4xl mx-auto relative z-10">
                  <div className="flex justify-center mb-8">
                    <div
                      className="rounded-2xl border-2 px-6 py-3.5 shadow-sm text-center max-w-md"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--accent)',
                      }}
                    >
                      <div className="font-mono-tech text-[10px] uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                        Central Lecture Structure
                      </div>
                      <div className="font-editorial text-xl font-medium mt-0.5" dir="auto">
                        {doc.title}
                      </div>
                    </div>
                  </div>

                  <div className={`grid gap-5 ${mindMapGroups.length > 1 ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
                    {mindMapGroups.map(([pageNumber, chunks]) => (
                      <div
                        key={pageNumber}
                        className="rounded-3xl border p-5 space-y-3 min-w-0"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="font-mono-tech text-[11px] font-semibold px-2.5 py-0.5 rounded-full"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            Page {pageNumber}
                          </span>
                          <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                            {chunks.length} section{chunks.length === 1 ? '' : 's'}
                          </span>
                        </div>

                        <div className="space-y-2.5 pl-3 border-l-2" style={{ borderColor: 'var(--border-strong)' }}>
                          {chunks.map((c) => {
                            const selected = selectedMapChunk?.id === c.id;
                            const hasNote = notedChunkIds.has(c.id);
                            const label = c.heading?.trim() || `Passage #${c.chunkIndex}`;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => setSelectedMapChunkId(c.id)}
                                className="w-full text-left rounded-xl border px-3.5 py-3 transition cursor-pointer block min-w-0"
                                style={{
                                  backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                                  borderColor: selected ? 'var(--accent-border)' : 'var(--border-subtle)',
                                  color: 'var(--ink-primary)',
                                }}
                              >
                                <div className="flex items-center justify-between gap-2 min-w-0">
                                  <span
                                    className="text-xs font-semibold truncate block flex-1 min-w-0"
                                    dir="auto"
                                    style={{ color: 'var(--ink-primary)' }}
                                  >
                                    {label}
                                  </span>
                                  {hasNote && (
                                    <span
                                      className="h-2 w-2 rounded-full shrink-0"
                                      style={{ backgroundColor: 'var(--sage)' }}
                                      title="You have notes on this passage"
                                    />
                                  )}
                                </div>
                                <div
                                  className="text-[11px] truncate mt-1 block"
                                  dir="auto"
                                  style={{ color: 'var(--ink-secondary)' }}
                                >
                                  {c.content.slice(0, 120)}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {selectedMapChunk && (
                <aside
                  className="w-72 xl:w-80 shrink-0 border-l p-5 overflow-y-auto space-y-4"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="font-mono-tech text-[11px]" style={{ color: 'var(--accent)' }}>
                    Page {selectedMapChunk.pageNumber} · Section #{selectedMapChunk.chunkIndex}
                  </div>
                  <h3 className="font-editorial text-xl font-medium" dir="auto">
                    {selectedMapChunk.heading || `Passage #${selectedMapChunk.chunkIndex}`}
                  </h3>
                  <p dir="auto" className="text-xs leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--ink-secondary)' }}>
                    {selectedMapChunk.content}
                  </p>
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onJumpToChunkInReader(selectedMapChunk.id, selectedMapChunk.pageNumber)}
                      className="btn-iris w-full inline-flex items-center justify-center gap-1.5 py-2.5 text-xs cursor-pointer"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open in Study Reader
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLocalRecallChunkIds([selectedMapChunk.id]);
                        setActiveTechnique('recall');
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-full border py-2 text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--sage-soft)',
                        borderColor: 'var(--sage-border)',
                        color: 'var(--sage)',
                      }}
                    >
                      <Brain className="h-3.5 w-3.5" />
                      Recall this section
                    </button>
                  </div>
                </aside>
              )}
            </>
          )}
        </div>
      )}

      {/* Technique 4: Durable Spaced Flashcards, Confidence Calibration & Memory Hooks */}
      {activeTechnique === 'flashcards' && (
        <div className="flex-1 overflow-y-auto px-6 py-10 flex flex-col items-center">
          <div className="w-full max-w-xl space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-editorial text-2xl font-medium">Flashcards & Spaced Review</h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                  {dueCards.length} due now · {totalEligibleCards} total scheduled card
                  {totalEligibleCards === 1 ? '' : 's'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {doc && (
                  <label className="flex items-center gap-1.5 text-[11px] cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={onlyActiveLectureCards}
                      onChange={(e) => setOnlyActiveLectureCards(e.target.checked)}
                    />
                    Active lecture only
                  </label>
                )}
                {doc && (
                  <button
                    type="button"
                    onClick={() => setShowCardBuilder((v) => !v)}
                    className="btn-iris inline-flex items-center gap-1 px-3.5 py-1.5 text-xs cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Card
                  </button>
                )}
              </div>
            </div>

            {showCardBuilder && doc && (
              <form
                onSubmit={handleCreateCard}
                className="rounded-2xl border p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent-border)',
                }}
              >
                <select
                  value={cardChunkId}
                  onChange={(e) => setCardChunkId(e.target.value)}
                  className="w-full rounded-xl border px-3 py-1.5 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                >
                  {doc.chunks.map((c) => (
                    <option key={c.id} value={c.id}>
                      Anchor: Page {c.pageNumber} · #{c.chunkIndex}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  dir="auto"
                  value={cardFront}
                  onChange={(e) => setCardFront(e.target.value)}
                  placeholder="Front (Question or Technical Term)"
                  className="w-full rounded-xl border px-3 py-2 text-xs font-medium focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                />
                <textarea
                  rows={3}
                  required
                  dir="auto"
                  value={cardBack}
                  onChange={(e) => setCardBack(e.target.value)}
                  placeholder="Back (Your explanation / answer)"
                  className="w-full rounded-xl border p-3 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowCardBuilder(false)}
                    className="px-3 py-1.5 text-xs cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingCard}
                    className="rounded-full px-4 py-1.5 text-xs font-medium text-white cursor-pointer"
                    style={{ backgroundColor: 'var(--sage)' }}
                  >
                    {savingCard ? 'Saving...' : 'Add to Queue'}
                  </button>
                </div>
              </form>
            )}

            {loadingQueue ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
                <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
                Loading due cards...
              </div>
            ) : missedCardForHook ? (
              /* Memory Hook prompt shown smoothly after a missed card */
              <div
                className="rounded-3xl border p-6 space-y-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--warm-border)',
                }}
              >
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--warm)' }}>
                  <Lightbulb className="h-4 w-4" />
                  <span>Add a Memory Hook (Optional)</span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  Rereading the same words rarely sticks on a card that slipped. Attach an analogy,
                  mental image, or place — you will see this cue before revealing the answer next time.
                </p>
                <div className="rounded-xl border p-3 text-xs" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <div className="font-semibold" dir="auto">{missedCardForHook.title}</div>
                  <div className="mt-1 line-clamp-2" dir="auto" style={{ color: 'var(--ink-secondary)' }}>
                    {missedCardForHook.contentMarkdown}
                  </div>
                </div>
                <input
                  type="text"
                  dir="auto"
                  value={hookDraft}
                  onChange={(e) => setHookDraft(e.target.value)}
                  placeholder="e.g. Picture a rubber band stretching & snapping back for Elasticity..."
                  className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={handleSkipMemoryHook}
                    className="px-3 py-1.5 text-xs cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    Skip
                  </button>
                  <button
                    type="button"
                    disabled={submittingReview}
                    onClick={() => void handleSaveMemoryHookAndContinue()}
                    className="btn-iris px-4 py-1.5 text-xs cursor-pointer disabled:opacity-50"
                  >
                    {submittingReview ? 'Saving...' : 'Save Hook & Next Card'}
                  </button>
                </div>
              </div>
            ) : currentDueCard ? (
              <>
                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--ink-muted)' }}>
                  <span className="inline-flex items-center gap-2">
                    <span>
                      Card {cardIndex + 1} of {dueCards.length} ·{' '}
                      {currentDueCard.documentTitle || 'Course Card'}
                    </span>
                    {retryCardIds.has(currentDueCard.id) && (
                      <span
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: 'var(--warm-soft)', color: 'var(--warm)' }}
                      >
                        Retry this round
                      </span>
                    )}
                  </span>
                  <span className="font-mono-tech">
                    Reviewed {currentDueCard.reviewCount}×
                  </span>
                </div>

                <div
                  className="min-h-[280px] rounded-3xl border p-7 flex flex-col justify-between transition"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: selectedConfidence ? 'var(--accent-border)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between text-[11px]">
                    <span
                      className="font-mono-tech px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: selectedConfidence ? 'var(--sage-soft)' : 'var(--accent-soft)',
                        color: selectedConfidence ? 'var(--sage)' : 'var(--accent)',
                      }}
                    >
                      {selectedConfidence
                        ? `Answer (Confidence: ${selectedConfidence})`
                        : 'Recall first — pick how sure you are to reveal'}
                    </span>
                    <span className="font-mono-tech" style={{ color: 'var(--ink-muted)' }}>
                      p.{currentDueCard.sourcePageNumber ?? 1}
                    </span>
                  </div>

                  <div className="my-6 space-y-4">
                    <div
                      dir={currentDueCard.language === 'ar' ? 'rtl' : 'auto'}
                      className="font-editorial text-2xl font-medium text-center"
                    >
                      {currentDueCard.title.replace(/\s*—\s*Note$/, '')}
                    </div>

                    {/* Optional Memory Hook Cue before revealing */}
                    {!selectedConfidence && currentDueCard.memoryHook && (
                      <div className="text-center">
                        {showHookHint ? (
                          <div
                            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs"
                            style={{
                              backgroundColor: 'var(--warm-soft)',
                              borderColor: 'var(--warm-border)',
                              color: 'var(--warm)',
                            }}
                          >
                            <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                            <span dir="auto">{currentDueCard.memoryHook}</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setShowHookHint(true)}
                            className="inline-flex items-center gap-1 text-[11px] underline cursor-pointer"
                            style={{ color: 'var(--warm)' }}
                          >
                            <Lightbulb className="h-3 w-3" />
                            Show my memory hook
                          </button>
                        )}
                      </div>
                    )}

                    {/* Revealed Back */}
                    {selectedConfidence && (
                      <div
                        dir={currentDueCard.language === 'ar' ? 'rtl' : 'auto'}
                        className="rounded-2xl border p-4 text-sm leading-relaxed whitespace-pre-wrap max-h-56 overflow-y-auto"
                        style={{
                          backgroundColor: 'var(--bg-elevated)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--ink-primary)',
                        }}
                      >
                        {currentDueCard.contentMarkdown}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    <span>
                      {currentDueCard.tags?.map((t) => `#${t}`).join(' ')}
                    </span>
                    {currentDueCard.chunkId && (
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToChunkInReader(
                            currentDueCard.chunkId!,
                            currentDueCard.sourcePageNumber ?? 1
                          )
                        }
                        className="underline font-medium cursor-pointer"
                        style={{ color: 'var(--accent)' }}
                      >
                        Check Source p.{currentDueCard.sourcePageNumber ?? 1}
                      </button>
                    )}
                  </div>
                </div>

                {/* Confidence Reveal Buttons OR Outcome Rating */}
                {!selectedConfidence ? (
                  <div className="space-y-2">
                    <div className="text-center text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                      How sure are you? (Tap to reveal answer)
                    </div>
                    <div className="grid grid-cols-3 gap-2.5">
                      {(
                        [
                          ['sure', 'Sure', 'var(--sage-soft)', 'var(--sage-border)', 'var(--sage)'],
                          ['shaky', 'Shaky', 'var(--warm-soft)', 'var(--warm-border)', 'var(--warm)'],
                          ['guessing', 'Guessing', 'var(--bg-surface)', 'var(--border-strong)', 'var(--ink-secondary)'],
                        ] as const
                      ).map(([level, label, bg, border, fg]) => (
                        <button
                          key={level}
                          type="button"
                          onClick={() => setSelectedConfidence(level)}
                          className="rounded-2xl border py-2.5 text-xs font-semibold cursor-pointer transition hover:opacity-90"
                          style={{ backgroundColor: bg, borderColor: border, color: fg }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={submittingReview}
                      onClick={() => void handleRecordCardReview(currentDueCard, false)}
                      className="rounded-2xl border py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--danger-soft)',
                        borderColor: 'var(--danger)',
                        color: 'var(--danger)',
                      }}
                    >
                      Missed It (Review Soon)
                    </button>
                    <button
                      type="button"
                      disabled={submittingReview}
                      onClick={() => void handleRecordCardReview(currentDueCard, true)}
                      className="rounded-2xl py-2.5 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
                      style={{ backgroundColor: 'var(--sage)' }}
                    >
                      Got It (Schedule Next)
                    </button>
                  </div>
                )}
              </>
            ) : (
              <div
                className="rounded-3xl border border-dashed p-8 text-center space-y-3"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <CheckCircle2 className="h-7 w-7 mx-auto" style={{ color: 'var(--sage)' }} />
                <div className="font-editorial text-xl">All caught up for now</div>
                <p className="text-xs max-w-sm mx-auto" style={{ color: 'var(--ink-muted)' }}>
                  No scheduled flashcards are due right now. Add a card above, toggle{' '}
                  <strong>+ Flashcard</strong> on any note, or keep momentum with Active Recall or a Quiz.
                </p>
                {doc && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveTechnique('recall')}
                      className="inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--sage-soft)',
                        borderColor: 'var(--sage-border)',
                        color: 'var(--sage)',
                      }}
                    >
                      <Brain className="h-3.5 w-3.5" />
                      <span>Active Recall</span>
                      <ArrowRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTechnique('quizzes')}
                      className="inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent-border)',
                        color: 'var(--accent)',
                      }}
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span>Take a Quiz</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Practice-Only Lecture Passage Previews (Explicit Save as Card) */}
            {practicePreviewCards.length > 0 && (
              <div className="pt-4 border-t space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                  Practice Previews from Active Lecture (not saved until you add them)
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  {practicePreviewCards.slice(0, 4).map((p) => (
                    <div
                      key={p.id}
                      className="rounded-2xl border p-3.5 space-y-2"
                      style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-xs font-semibold line-clamp-1" dir="auto">
                        {p.front}
                      </div>
                      <p className="text-[11px] line-clamp-2" dir="auto" style={{ color: 'var(--ink-secondary)' }}>
                        {p.back}
                      </p>
                      <button
                        type="button"
                        disabled={savingPreviewId === p.id}
                        onClick={async () => {
                          setSavingPreviewId(p.id);
                          try {
                            await onSaveManualFlashcard({
                              chunk: p.chunk,
                              front: p.front,
                              back: p.back.slice(0, 400),
                            });
                            await loadReviewQueue();
                          } finally {
                            setSavingPreviewId(null);
                          }
                        }}
                        className="text-[11px] font-medium underline cursor-pointer disabled:opacity-50"
                        style={{ color: 'var(--accent)' }}
                      >
                        {savingPreviewId === p.id ? 'Saving...' : '+ Save as Card'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
