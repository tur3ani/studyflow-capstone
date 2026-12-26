import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Compass,
  HelpCircle,
  LifeBuoy,
  Loader2,
  Play,
  Plus,
  Send,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import type {
  DashboardResponse,
  DocumentChunkDto,
  DocumentDetailDto,
  HelpLevel,
  ParkedThoughtDto,
  StudyNoteDto,
  StudySessionDto,
} from '../../types/models';
import type { SaveNotePayload } from '../ReaderView';

const TIME_OPTIONS = [15, 25, 45] as const;

const AIM_PRESETS = [
  'Understand the main ideas',
  'Prepare for a quiz or exam',
  'Review weak spots from last time',
] as const;

type StuckPath = 'method' | 'start' | 'mindset' | null;

interface FocusToolPanelProps {
  document: DocumentDetailDto;
  session: StudySessionDto | null;
  warmupPromptNote?: StudyNoteDto | null;
  activeChunk: DocumentChunkDto | null;
  defaultLanguage: 'ar' | 'en';
  canUseAiExplain: boolean;
  dashboard: DashboardResponse | null;
  onStartSession: (payload: {
    plannedMinutes: number;
    goal: string;
    readingQuestion?: string;
    warmupChunkId?: string;
    warmupRecallText?: string;
  }) => Promise<void>;
  onUpdateSession: (patch: {
    readingQuestion?: string;
    readingQuestionAnswer?: string;
    parkedThoughts?: ParkedThoughtDto[];
  }) => Promise<void>;
  onSaveNote: (payload: SaveNotePayload) => Promise<void>;
  onHelpLevelUsed: (level: HelpLevel) => void;
  onOpenWrapUp: () => void;
  onClose: () => void;
}

export function FocusToolPanel({
  document: doc,
  session,
  warmupPromptNote,
  activeChunk,
  defaultLanguage,
  canUseAiExplain,
  dashboard,
  onStartSession,
  onUpdateSession,
  onSaveNote,
  onHelpLevelUsed,
  onOpenWrapUp,
  onClose,
}: FocusToolPanelProps) {
  // Start-session form state
  const [minutes, setMinutes] = useState<number>(25);
  const [goal, setGoal] = useState<string>(AIM_PRESETS[0]);
  const [startQuestion, setStartQuestion] = useState('');
  const [warmupRecall, setWarmupRecall] = useState('');
  const [warmupRevealed, setWarmupRevealed] = useState(false);
  const [starting, setStarting] = useState(false);

  // Active session state
  const [questionDraft, setQuestionDraft] = useState(session?.readingQuestion ?? '');
  const [answerDraft, setAnswerDraft] = useState(session?.readingQuestionAnswer ?? '');
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [thoughtInput, setThoughtInput] = useState('');

  // I'm Stuck state
  const [stuckPath, setStuckPath] = useState<StuckPath>(null);
  const [stuckLang, setStuckLang] = useState<'ar' | 'en'>(defaultLanguage);
  const [stuckHint, setStuckHint] = useState<string | null>(null);
  const [stuckLoading, setStuckLoading] = useState(false);
  const [ideaDraft, setIdeaDraft] = useState('');
  const [ideaFeedback, setIdeaFeedback] = useState<{ stage: 'nudge' | 'clue'; text: string } | null>(null);
  const [ideaChecking, setIdeaChecking] = useState(false);
  const [ideaError, setIdeaError] = useState<string | null>(null);
  const [ideaSaving, setIdeaSaving] = useState(false);
  const [ideaSaved, setIdeaSaved] = useState(false);
  const [microNoteDraft, setMicroNoteDraft] = useState('');
  const [microNoteSaved, setMicroNoteSaved] = useState(false);
  const [microSeconds, setMicroSeconds] = useState<number | null>(null);

  useEffect(() => {
    setQuestionDraft(session?.readingQuestion ?? '');
    setAnswerDraft(session?.readingQuestionAnswer ?? '');
  }, [session?.id, session?.readingQuestion, session?.readingQuestionAnswer]);

  useEffect(() => {
    setStuckLang(defaultLanguage);
  }, [defaultLanguage]);

  useEffect(() => {
    setStuckHint(null);
    setIdeaDraft('');
    setIdeaFeedback(null);
    setIdeaError(null);
    setIdeaSaved(false);
    setMicroNoteDraft('');
    setMicroNoteSaved(false);
  }, [activeChunk?.id]);

  useEffect(() => {
    if (microSeconds === null || microSeconds <= 0) return;
    const t = setTimeout(() => setMicroSeconds((s) => (s !== null ? s - 1 : null)), 1000);
    return () => clearTimeout(t);
  }, [microSeconds]);

  const handleStart = async () => {
    setStarting(true);
    try {
      await onStartSession({
        plannedMinutes: minutes,
        goal: goal.trim() || AIM_PRESETS[0],
        readingQuestion: startQuestion.trim() || undefined,
        warmupChunkId: warmupPromptNote?.chunkId ?? undefined,
        warmupRecallText: warmupRecall.trim() || undefined,
      });
      setStartQuestion('');
    } finally {
      setStarting(false);
    }
  };

  const handleSaveQuestion = async () => {
    setSavingQuestion(true);
    try {
      await onUpdateSession({
        readingQuestion: questionDraft.trim(),
        readingQuestionAnswer: answerDraft.trim(),
      });
    } finally {
      setSavingQuestion(false);
    }
  };

  const handleAddThought = async () => {
    const clean = thoughtInput.trim();
    if (!clean || !session) return;
    const next: ParkedThoughtDto[] = [
      ...(session.parkedThoughts ?? []),
      {
        id: `pt_${Date.now()}`,
        text: clean,
        createdAt: new Date().toISOString(),
        resolved: false,
      },
    ];
    await onUpdateSession({ parkedThoughts: next });
    setThoughtInput('');
  };

  const handleTriggerMethodHelp = async (langOverride?: 'ar' | 'en') => {
    const targetLang = langOverride ?? stuckLang;
    setStuckPath('method');
    setIdeaFeedback(null);
    setIdeaError(null);
    setIdeaSaved(false);
    if (!activeChunk) {
      setStuckHint('Pick any single paragraph on the left and restate its first idea in one line.');
      return;
    }
    if (!canUseAiExplain) {
      setStuckHint(
        targetLang === 'ar'
          ? `أصغر خطوة أولى في ص ${activeChunk.pageNumber}: اقرأ الجملة الأولى فقط من «${activeChunk.heading || `الفقرة #${activeChunk.chunkIndex}`}» وأعد صياغتها في سطر واحد أدناه.`
          : `Smallest first step on Page ${activeChunk.pageNumber}: read only the first sentence of "${activeChunk.heading || `Passage #${activeChunk.chunkIndex}`}" and restate it in one line below.`
      );
      return;
    }
    setStuckLoading(true);
    setStuckHint(null);
    try {
      const res = await api.explainChunk(activeChunk.id, {
        targetLanguage: targetLang,
        mode: 'stuck_reframe',
        scope: 'paragraph',
      });
      setStuckHint(res.explanation);
      onHelpLevelUsed('nudge');
    } catch {
      setStuckHint(
        targetLang === 'ar'
          ? `أصغر خطوة أولى في ص ${activeChunk.pageNumber}: اختر مصطلحاً واحداً من هذه الفقرة واكتب أدناه ماذا يفعل أو لماذا ذُكر.`
          : `Smallest first step on Page ${activeChunk.pageNumber}: pick one technical term in this passage and write below what it causes or changes.`
      );
    } finally {
      setStuckLoading(false);
    }
  };

  const handleCheckIdea = async (stage: 'nudge' | 'clue') => {
    const clean = ideaDraft.trim();
    if (!activeChunk || !clean || !canUseAiExplain) return;
    setIdeaChecking(true);
    setIdeaError(null);
    try {
      const res = await api.explainChunk(activeChunk.id, {
        targetLanguage: stuckLang,
        mode: stage === 'nudge' ? 'hint_nudge' : 'hint_clue',
        scope: 'paragraph',
        question: clean.slice(0, 1000),
      });
      setIdeaFeedback({ stage, text: res.explanation });
      onHelpLevelUsed(stage);
    } catch (err) {
      setIdeaError(err instanceof Error ? err.message : 'Could not check your idea right now.');
    } finally {
      setIdeaChecking(false);
    }
  };

  const handleSaveIdeaToNotes = async (textToSave: string, sourceTag: string, isMicro = false) => {
    const clean = textToSave.trim();
    if (!activeChunk || !clean) return;
    setIdeaSaving(true);
    setIdeaError(null);
    try {
      const heading = activeChunk.heading || `Passage #${activeChunk.chunkIndex}`;
      const bodyParts = [clean];
      if (!isMicro && ideaFeedback?.text) {
        bodyParts.push('', `> Hint: ${ideaFeedback.text}`);
      }
      await onSaveNote({
        chunk: activeChunk,
        title: `${heading} — My takeaway (p.${activeChunk.pageNumber})`,
        contentMarkdown: bodyParts.join('\n'),
        language: stuckLang,
        sourceType: 'Manual',
        sourcePageNumber: activeChunk.pageNumber,
        tags: [sourceTag],
        inReviewQueue: false,
      });
      if (isMicro) {
        setMicroNoteSaved(true);
      } else {
        setIdeaSaved(true);
      }
    } catch (err) {
      setIdeaError(err instanceof Error ? err.message : 'Could not save note.');
    } finally {
      setIdeaSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div
        className="px-4 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <LifeBuoy className="h-3.5 w-3.5 shrink-0" style={{ color: session ? 'var(--warm)' : 'var(--accent)' }} />
          <span className="text-xs font-semibold truncate">
            {session ? `Focus Session (${session.plannedMinutes ?? 25}m)` : 'Focus Session'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {microSeconds !== null && microSeconds > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-mono-tech"
              style={{
                backgroundColor: 'var(--sage-soft)',
                borderColor: 'var(--sage-border)',
                color: 'var(--sage)',
              }}
            >
              <Timer className="h-3 w-3" />
              {Math.floor(microSeconds / 60)}:{String(microSeconds % 60).padStart(2, '0')}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Close drawer"
            className="p-1 rounded-md cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {!session ? (
          /* Start Focus Session Form (Lives cleanly in the right drawer — never covers the lecture!) */
          <div className="space-y-4">
            <div className="space-y-1">
              <div className="eyebrow-spark">Optional Focus Block</div>
              <p className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                Set a reading question and time block for <strong>{doc.title}</strong> to unlock
                thought parking, the 3-path stuck helper, and a closed-book wrap-up.
              </p>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                <Clock className="h-3 w-3" />
                <span>Duration</span>
              </div>
              <div className="flex items-center gap-1.5">
                {TIME_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMinutes(m)}
                    className="flex-1 py-1.5 rounded-xl border text-xs font-mono-tech cursor-pointer transition"
                    style={
                      minutes === m
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--accent-border)',
                            color: 'var(--accent)',
                            fontWeight: 600,
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--ink-secondary)',
                          }
                    }
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                <Compass className="h-3 w-3" />
                <span>Goal for this block</span>
              </div>
              <div className="space-y-1.5">
                {AIM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setGoal(preset)}
                    className="w-full text-left px-3 py-2 rounded-xl border text-xs cursor-pointer transition"
                    style={
                      goal === preset
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--accent-border)',
                            color: 'var(--accent)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--ink-secondary)',
                          }
                    }
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {warmupPromptNote && (
              <div
                className="rounded-2xl border p-3 space-y-2"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="text-[11px] font-semibold" style={{ color: 'var(--sage)' }}>
                  Quick Warm-up from earlier
                </div>
                <div className="text-xs" dir="auto">
                  What do you remember about "{warmupPromptNote.title.replace(/\s*—\s*Note$/, '')}"?
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    dir="auto"
                    value={warmupRecall}
                    onChange={(e) => setWarmupRecall(e.target.value)}
                    placeholder="1-line recall..."
                    className="flex-1 min-w-0 rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--ink-primary)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setWarmupRevealed((v) => !v)}
                    className="px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer shrink-0"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--ink-secondary)' }}
                  >
                    {warmupRevealed ? 'Hide' : 'Check'}
                  </button>
                </div>
                {warmupRevealed && (
                  <p className="text-[11px] leading-relaxed" dir="auto" style={{ color: 'var(--ink-secondary)' }}>
                    {warmupPromptNote.contentMarkdown}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                <HelpCircle className="h-3 w-3" style={{ color: 'var(--warm)' }} />
                <span>Reading question (optional)</span>
              </label>
              <input
                type="text"
                dir="auto"
                value={startQuestion}
                onChange={(e) => setStartQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleStart();
                  }
                }}
                placeholder="One question you want answered..."
                className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--ink-primary)',
                }}
              />
            </div>

            <button
              type="button"
              disabled={starting}
              onClick={() => void handleStart()}
              className="btn-iris w-full py-2.5 text-xs uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{starting ? 'Starting...' : `Start ${minutes}m Focus`}</span>
            </button>
          </div>
        ) : (
          /* Active Focus Session Drawer: Reading Q + Park Thought + 3-Path Stuck Helper + Wrap Up */
          <>
            {/* 1. Reading Question */}
            <section
              className="rounded-2xl border p-3.5 space-y-2"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                <HelpCircle className="h-3.5 w-3.5" style={{ color: 'var(--warm)' }} />
                <span>Reading Question</span>
              </div>
              <input
                type="text"
                dir="auto"
                value={questionDraft}
                onChange={(e) => setQuestionDraft(e.target.value)}
                placeholder="Pin one question for this session..."
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--ink-primary)',
                }}
              />
              {questionDraft.trim() && (
                <input
                  type="text"
                  dir="auto"
                  value={answerDraft}
                  onChange={(e) => setAnswerDraft(e.target.value)}
                  placeholder="Your answer once you find it..."
                  className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                />
              )}
              {(questionDraft !== (session.readingQuestion ?? '') ||
                answerDraft !== (session.readingQuestionAnswer ?? '')) && (
                <button
                  type="button"
                  disabled={savingQuestion}
                  onClick={() => void handleSaveQuestion()}
                  className="btn-iris inline-flex items-center gap-1 px-3 py-1 text-[11px] cursor-pointer"
                >
                  <Check className="h-3 w-3" />
                  <span>{savingQuestion ? 'Saving...' : 'Save'}</span>
                </button>
              )}
            </section>

            {/* 2. Park a Thought */}
            <section
              className="rounded-2xl border p-3.5 space-y-2.5"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span className="inline-flex items-center gap-1.5">
                  <Cloud className="h-3.5 w-3.5" style={{ color: 'var(--warm)' }} />
                  <span>Park a Thought</span>
                </span>
                {(session.parkedThoughts ?? []).length > 0 && (
                  <span className="font-mono-tech text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    {session.parkedThoughts.length}
                  </span>
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  dir="auto"
                  value={thoughtInput}
                  onChange={(e) => setThoughtInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddThought();
                    }
                  }}
                  placeholder="Distraction to handle later..."
                  className="flex-1 min-w-0 rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => void handleAddThought()}
                  className="btn-iris px-2.5 py-1 text-[11px] cursor-pointer shrink-0"
                  title="Park thought"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {(session.parkedThoughts ?? []).length > 0 && (
                <div className="space-y-1 max-h-24 overflow-y-auto">
                  {session.parkedThoughts.map((pt) => (
                    <div key={pt.id} className="text-[11px] flex items-center gap-2" style={{ color: 'var(--ink-secondary)' }}>
                      <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--warm)' }} />
                      <span dir="auto" className="truncate">{pt.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 3. I'm Stuck 3-Path Calm Helper */}
            <section
              className="rounded-2xl border p-3.5 space-y-3"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--warm-border)' }}
            >
              <div className="text-xs font-semibold">I'm stuck — what kind?</div>

              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => void handleTriggerMethodHelp()}
                  className="w-full text-left rounded-xl border px-3 py-2 cursor-pointer transition"
                  style={{
                    backgroundColor: stuckPath === 'method' ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                    borderColor: stuckPath === 'method' ? 'var(--accent-border)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="text-xs font-semibold">I don't see how</div>
                  <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    Break this passage into one tiny starting question
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStuckPath('start');
                    setMicroSeconds(120);
                  }}
                  className="w-full text-left rounded-xl border px-3 py-2 cursor-pointer transition"
                  style={{
                    backgroundColor: stuckPath === 'start' ? 'var(--sage-soft)' : 'var(--bg-canvas)',
                    borderColor: stuckPath === 'start' ? 'var(--sage-border)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="text-xs font-semibold">I can't get going</div>
                  <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    Start a 2-minute micro-step on one paragraph
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setStuckPath('mindset')}
                  className="w-full text-left rounded-xl border px-3 py-2 cursor-pointer transition"
                  style={{
                    backgroundColor: stuckPath === 'mindset' ? 'var(--warm-soft)' : 'var(--bg-canvas)',
                    borderColor: stuckPath === 'mindset' ? 'var(--warm-border)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="text-xs font-semibold">I don't think I can</div>
                  <div className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                    Ground yourself in real facts from your record
                  </div>
                </button>
              </div>

              {stuckPath === 'method' && (
                <div
                  className="rounded-xl border p-3 text-xs leading-relaxed space-y-2.5"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono-tech truncate" style={{ color: 'var(--ink-muted)' }}>
                      {activeChunk ? `p.${activeChunk.pageNumber} · #${activeChunk.chunkIndex}` : 'Starter step'}
                    </span>
                    <div
                      className="inline-flex rounded-full border p-0.5 text-[10px]"
                      style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                    >
                      {(['en', 'ar'] as const).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          onClick={() => {
                            setStuckLang(lang);
                            void handleTriggerMethodHelp(lang);
                          }}
                          className="rounded-full px-2 py-0.5 cursor-pointer"
                          style={
                            stuckLang === lang
                              ? { backgroundColor: 'var(--accent)', color: '#ffffff' }
                              : { color: 'var(--ink-muted)' }
                          }
                        >
                          {lang === 'en' ? 'EN' : 'عربي'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {stuckLoading ? (
                    <span className="inline-flex items-center gap-2" style={{ color: 'var(--ink-muted)' }}>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} />
                      Finding smallest step...
                    </span>
                  ) : (
                    <p dir="auto">{stuckHint}</p>
                  )}

                  {!stuckLoading && stuckHint && (
                    <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <textarea
                        rows={2}
                        dir="auto"
                        value={ideaDraft}
                        onChange={(e) => {
                          setIdeaDraft(e.target.value);
                          setIdeaSaved(false);
                        }}
                        placeholder={
                          stuckLang === 'ar'
                            ? 'اكتب فكرتك في سطر واحد هنا...'
                            : 'Write your 1-line idea in your own words...'
                        }
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs resize-none focus:outline-none"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--ink-primary)',
                        }}
                      />

                      <div className="flex flex-wrap items-center gap-1.5">
                        {canUseAiExplain && activeChunk && (
                          <button
                            type="button"
                            disabled={!ideaDraft.trim() || ideaChecking}
                            onClick={() => void handleCheckIdea('nudge')}
                            className="btn-iris inline-flex items-center gap-1 px-2.5 py-1 text-[11px] cursor-pointer disabled:opacity-45"
                          >
                            {ideaChecking ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                            <span>Check (Nudge)</span>
                          </button>
                        )}
                        {activeChunk && (
                          <button
                            type="button"
                            disabled={!ideaDraft.trim() || ideaSaving}
                            onClick={() => void handleSaveIdeaToNotes(ideaDraft, 'unstuck', false)}
                            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] cursor-pointer disabled:opacity-45"
                            style={{
                              backgroundColor: ideaSaved ? 'var(--sage-soft)' : 'var(--bg-surface)',
                              borderColor: ideaSaved ? 'var(--sage-border)' : 'var(--border-subtle)',
                              color: ideaSaved ? 'var(--sage)' : 'var(--ink-secondary)',
                            }}
                          >
                            {ideaSaved ? <Check className="h-3 w-3" /> : <BookmarkPlus className="h-3 w-3" />}
                            <span>{ideaSaved ? 'Saved' : 'Save note'}</span>
                          </button>
                        )}
                      </div>

                      {ideaError && (
                        <div className="text-[11px]" style={{ color: 'var(--danger)' }}>
                          {ideaError}
                        </div>
                      )}

                      {ideaFeedback && (
                        <div
                          className="rounded-lg border p-2.5 space-y-1.5"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--accent-border)',
                          }}
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono-tech uppercase" style={{ color: 'var(--accent)' }}>
                            <span>{ideaFeedback.stage === 'nudge' ? 'Nudge' : 'Clue'}</span>
                            {ideaFeedback.stage === 'nudge' && canUseAiExplain && (
                              <button
                                type="button"
                                disabled={ideaChecking}
                                onClick={() => void handleCheckIdea('clue')}
                                className="underline cursor-pointer normal-case font-sans text-[10px]"
                                style={{ color: 'var(--warm)' }}
                              >
                                Stronger clue →
                              </button>
                            )}
                          </div>
                          <p dir="auto" className="text-xs leading-relaxed">
                            {ideaFeedback.text}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {stuckPath === 'start' && (
                <div className="rounded-xl border p-3 text-xs space-y-2" style={{ backgroundColor: 'var(--sage-soft)', borderColor: 'var(--sage-border)' }}>
                  <div className="font-semibold" style={{ color: 'var(--sage)' }}>
                    2-minute micro-step running
                  </div>
                  <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    Read only <strong>{activeChunk?.heading || `Passage #${activeChunk?.chunkIndex ?? 1}`}</strong> and jot one phrase below.
                  </p>
                  {activeChunk && (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        dir="auto"
                        value={microNoteDraft}
                        onChange={(e) => {
                          setMicroNoteDraft(e.target.value);
                          setMicroNoteSaved(false);
                        }}
                        placeholder="1 phrase takeaway..."
                        className="flex-1 min-w-0 rounded-lg border px-2 py-1 text-xs focus:outline-none"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--ink-primary)',
                        }}
                      />
                      <button
                        type="button"
                        disabled={!microNoteDraft.trim() || ideaSaving}
                        onClick={() => void handleSaveIdeaToNotes(microNoteDraft, 'micro-step', true)}
                        className="rounded-lg border px-2.5 py-1 text-[11px] cursor-pointer disabled:opacity-45 shrink-0"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--sage-border)',
                          color: 'var(--sage)',
                        }}
                      >
                        {microNoteSaved ? 'Saved' : 'Save'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {stuckPath === 'mindset' && (
                <div className="rounded-xl border p-3 text-xs space-y-1.5" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--warm)' }}>
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Real progress check</span>
                  </div>
                  {(dashboard?.totalNotes ?? 0) === 0 && (dashboard?.totalRecallSessions ?? 0) === 0 ? (
                    <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                      Confusion on a first pass is normal. Shrink the goal to just one sentence in{' '}
                      <strong>{activeChunk?.heading || `Passage #${activeChunk?.chunkIndex ?? 1}`}</strong>.
                    </p>
                  ) : (
                    <ul className="space-y-1 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                      {(dashboard?.totalNotes ?? 0) > 0 && (
                        <li>• {dashboard!.totalNotes} saved note{dashboard!.totalNotes === 1 ? '' : 's'} &amp; highlights</li>
                      )}
                      {(dashboard?.totalRecallSessions ?? 0) > 0 && (
                        <li>• {dashboard!.totalRecallSessions} closed-book recall{dashboard!.totalRecallSessions === 1 ? '' : 's'}</li>
                      )}
                      {(dashboard?.howILearn?.turningPointsCount ?? 0) > 0 && (
                        <li>• {dashboard!.howILearn!.turningPointsCount} turning point{dashboard!.howILearn!.turningPointsCount === 1 ? '' : 's'} overcome</li>
                      )}
                    </ul>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {/* Footer Wrap-Up CTA when a session is active */}
      {session && (
        <div className="p-3 border-t shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={onOpenWrapUp}
            className="btn-iris w-full py-2 text-xs uppercase inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Wrap Up &amp; Lock In</span>
          </button>
        </div>
      )}
    </div>
  );
}
