import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cloud,
  HelpCircle,
  LifeBuoy,
  Loader2,
  Plus,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import type {
  DashboardResponse,
  DocumentChunkDto,
  ParkedThoughtDto,
  StudySessionDto,
} from '../../types/models';

interface GuidedSessionBarProps {
  session: StudySessionDto;
  activeChunk: DocumentChunkDto | null;
  defaultLanguage: 'ar' | 'en';
  canUseAiExplain: boolean;
  dashboard: DashboardResponse | null;
  onUpdateSession: (patch: {
    readingQuestion?: string;
    readingQuestionAnswer?: string;
    parkedThoughts?: ParkedThoughtDto[];
  }) => Promise<void>;
  onOpenWrapUp: () => void;
}

type StuckPath = 'method' | 'start' | 'mindset' | null;

export function GuidedSessionBar({
  session,
  activeChunk,
  defaultLanguage,
  canUseAiExplain,
  dashboard,
  onUpdateSession,
  onOpenWrapUp,
}: GuidedSessionBarProps) {
  const [editingQuestion, setEditingQuestion] = useState(false);
  const [questionDraft, setQuestionDraft] = useState(session.readingQuestion ?? '');
  const [answerDraft, setAnswerDraft] = useState(session.readingQuestionAnswer ?? '');

  // Park a Thought state
  const [parkOpen, setParkOpen] = useState(false);
  const [thoughtInput, setThoughtInput] = useState('');

  // I'm Stuck 3-path drawer
  const [stuckOpen, setStuckOpen] = useState(false);
  const [stuckPath, setStuckPath] = useState<StuckPath>(null);
  const [stuckHint, setStuckHint] = useState<string | null>(null);
  const [stuckLoading, setStuckLoading] = useState(false);
  const [microSeconds, setMicroSeconds] = useState<number | null>(null);

  useEffect(() => {
    setQuestionDraft(session.readingQuestion ?? '');
    setAnswerDraft(session.readingQuestionAnswer ?? '');
  }, [session.id, session.readingQuestion, session.readingQuestionAnswer]);

  useEffect(() => {
    if (microSeconds === null || microSeconds <= 0) return;
    const t = setTimeout(() => setMicroSeconds((s) => (s !== null ? s - 1 : null)), 1000);
    return () => clearTimeout(t);
  }, [microSeconds]);

  const handleSaveQuestion = async () => {
    await onUpdateSession({
      readingQuestion: questionDraft.trim(),
      readingQuestionAnswer: answerDraft.trim(),
    });
    setEditingQuestion(false);
  };

  const handleAddThought = async () => {
    const clean = thoughtInput.trim();
    if (!clean) return;
    const next: ParkedThoughtDto[] = [
      ...(session.parkedThoughts ?? []),
      {
        id: `pt_${Date.now()}`,
        text: clean,
        createdAt: new Date().toISOString(),
        resolved: false,
      },
    ];
    setThoughtInput('');
    await onUpdateSession({ parkedThoughts: next });
  };

  const handleTriggerMethodHelp = async () => {
    setStuckPath('method');
    if (!activeChunk) {
      setStuckHint('Pick any single paragraph below and write one sentence summarizing only its first idea.');
      return;
    }
    if (!canUseAiExplain) {
      setStuckHint(
        `Smallest first step on Page ${activeChunk.pageNumber}: read only the first sentence of "${activeChunk.heading || `Passage #${activeChunk.chunkIndex}`}" and restate it in 10 words.`
      );
      return;
    }
    setStuckLoading(true);
    setStuckHint(null);
    try {
      const res = await api.explainChunk(activeChunk.id, {
        targetLanguage: defaultLanguage,
        mode: 'stuck_reframe',
        scope: 'paragraph',
      });
      setStuckHint(res.explanation);
    } catch {
      setStuckHint(
        `Smallest first step on Page ${activeChunk.pageNumber}: pick one technical term in this passage and write what it causes or changes.`
      );
    } finally {
      setStuckLoading(false);
    }
  };

  const unresolvedThoughts = (session.parkedThoughts ?? []).filter((t) => !t.resolved).length;
  const questionAnswered = Boolean(session.readingQuestionAnswer?.trim());

  return (
    <div
      className="px-5 py-2 border-b shrink-0 relative"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Pinned Reading Question */}
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <HelpCircle
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: questionAnswered ? 'var(--sage)' : 'var(--warm)' }}
          />
          {session.readingQuestion ? (
            <button
              type="button"
              onClick={() => setEditingQuestion((v) => !v)}
              className="text-left text-xs truncate cursor-pointer hover:underline"
              dir="auto"
              style={{ color: 'var(--ink-primary)' }}
              title="Click to answer or edit your reading question"
            >
              <span className="font-semibold" style={{ color: questionAnswered ? 'var(--sage)' : 'var(--warm)' }}>
                {questionAnswered ? 'Answered: ' : 'Reading Q: '}
              </span>
              {session.readingQuestion}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setEditingQuestion((v) => !v)}
              className="text-xs cursor-pointer hover:underline"
              style={{ color: 'var(--ink-muted)' }}
            >
              + Pin a reading question for this {session.plannedMinutes ?? 25}m session
            </button>
          )}
        </div>

        {/* Right: Park Thought, I'm Stuck, Wrap Up */}
        <div className="flex items-center gap-1.5 shrink-0">
          {microSeconds !== null && microSeconds > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-mono-tech"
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
            onClick={() => {
              setParkOpen((v) => !v);
              setStuckOpen(false);
            }}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] cursor-pointer"
            style={{
              backgroundColor: parkOpen ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: parkOpen ? 'var(--accent-border)' : 'var(--border-subtle)',
              color: parkOpen ? 'var(--accent)' : 'var(--ink-secondary)',
            }}
          >
            <Cloud className="h-3 w-3" />
            <span>Park thought</span>
            {unresolvedThoughts > 0 && (
              <span className="font-mono-tech text-[10px] px-1 rounded-full" style={{ backgroundColor: 'var(--warm-soft)', color: 'var(--warm)' }}>
                {unresolvedThoughts}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setStuckOpen((v) => !v);
              setParkOpen(false);
            }}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] cursor-pointer"
            style={{
              backgroundColor: stuckOpen ? 'var(--warm-soft)' : 'var(--bg-surface)',
              borderColor: stuckOpen ? 'var(--warm-border)' : 'var(--border-subtle)',
              color: stuckOpen ? 'var(--warm)' : 'var(--ink-secondary)',
            }}
          >
            <LifeBuoy className="h-3 w-3" />
            <span>I'm stuck</span>
          </button>

          <button
            type="button"
            onClick={onOpenWrapUp}
            className="btn-iris inline-flex items-center gap-1 px-3 py-1 text-[11px] cursor-pointer"
          >
            <CheckCircle2 className="h-3 w-3" />
            <span>Wrap up</span>
          </button>
        </div>
      </div>

      {/* Inline Reading Question Editor */}
      {editingQuestion && (
        <div
          className="mt-2.5 rounded-xl border p-3 space-y-2"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
        >
          <input
            type="text"
            dir="auto"
            value={questionDraft}
            onChange={(e) => setQuestionDraft(e.target.value)}
            placeholder="Your reading question..."
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)', color: 'var(--ink-primary)' }}
          />
          <input
            type="text"
            dir="auto"
            value={answerDraft}
            onChange={(e) => setAnswerDraft(e.target.value)}
            placeholder="Your answer once you find it (leave empty if still open)..."
            className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
            style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)', color: 'var(--ink-primary)' }}
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleSaveQuestion()}
              className="btn-iris inline-flex items-center gap-1 px-3 py-1 text-[11px] cursor-pointer"
            >
              <Check className="h-3 w-3" />
              Save
            </button>
            <button
              type="button"
              onClick={() => setEditingQuestion(false)}
              className="text-[11px] cursor-pointer"
              style={{ color: 'var(--ink-muted)' }}
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Park a Thought Popover */}
      {parkOpen && (
        <div
          className="mt-2.5 rounded-xl border p-3 space-y-2.5"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
        >
          <div className="flex items-center justify-between text-xs font-medium">
            <span>Park a distracting thought (it waits until wrap-up)</span>
            <button type="button" onClick={() => setParkOpen(false)} className="cursor-pointer" style={{ color: 'var(--ink-muted)' }}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex gap-2">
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
              placeholder="e.g. Reply to lab partner, check exam room..."
              className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)', color: 'var(--ink-primary)' }}
            />
            <button
              type="button"
              onClick={() => void handleAddThought()}
              className="btn-iris inline-flex items-center gap-1 px-3 py-1 text-[11px] cursor-pointer"
            >
              <Plus className="h-3 w-3" />
              Park
            </button>
          </div>
          {(session.parkedThoughts ?? []).length > 0 && (
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {session.parkedThoughts.map((pt) => (
                <div key={pt.id} className="text-[11px] flex items-center gap-2" style={{ color: 'var(--ink-secondary)' }}>
                  <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: 'var(--warm)' }} />
                  <span dir="auto">{pt.text}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* I'm Stuck 3-Path Calm Drawer */}
      {stuckOpen && (
        <div
          className="mt-2.5 rounded-2xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--warm-border)' }}
        >
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold">What kind of stuck is this?</div>
            <button type="button" onClick={() => setStuckOpen(false)} className="cursor-pointer" style={{ color: 'var(--ink-muted)' }}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => void handleTriggerMethodHelp()}
              className="text-left rounded-xl border p-3 cursor-pointer transition"
              style={{
                backgroundColor: stuckPath === 'method' ? 'var(--accent-soft)' : 'var(--bg-canvas)',
                borderColor: stuckPath === 'method' ? 'var(--accent-border)' : 'var(--border-subtle)',
              }}
            >
              <div className="text-xs font-semibold">I don't see how</div>
              <div className="text-[10px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                Break this passage into one tiny starting question
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStuckPath('start');
                setMicroSeconds(120);
              }}
              className="text-left rounded-xl border p-3 cursor-pointer transition"
              style={{
                backgroundColor: stuckPath === 'start' ? 'var(--sage-soft)' : 'var(--bg-canvas)',
                borderColor: stuckPath === 'start' ? 'var(--sage-border)' : 'var(--border-subtle)',
              }}
            >
              <div className="text-xs font-semibold">I can't get going</div>
              <div className="text-[10px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                Start a 2-minute micro-step on just one paragraph
              </div>
            </button>

            <button
              type="button"
              onClick={() => setStuckPath('mindset')}
              className="text-left rounded-xl border p-3 cursor-pointer transition"
              style={{
                backgroundColor: stuckPath === 'mindset' ? 'var(--warm-soft)' : 'var(--bg-canvas)',
                borderColor: stuckPath === 'mindset' ? 'var(--warm-border)' : 'var(--border-subtle)',
              }}
            >
              <div className="text-xs font-semibold">I don't think I can</div>
              <div className="text-[10px] mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                Check real facts from your own past study record
              </div>
            </button>
          </div>

          {stuckPath === 'method' && (
            <div className="rounded-xl border p-3 text-xs leading-relaxed" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              {stuckLoading ? (
                <span className="inline-flex items-center gap-2" style={{ color: 'var(--ink-muted)' }}>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} />
                  Finding the smallest entry question...
                </span>
              ) : (
                <p dir="auto">{stuckHint}</p>
              )}
            </div>
          )}

          {stuckPath === 'start' && (
            <div className="rounded-xl border p-3 text-xs space-y-1" style={{ backgroundColor: 'var(--sage-soft)', borderColor: 'var(--sage-border)' }}>
              <div className="font-semibold" style={{ color: 'var(--sage)' }}>
                2-minute micro-step started
              </div>
              <p style={{ color: 'var(--ink-secondary)' }}>
                Ignore the rest of the lecture. Read only{' '}
                <strong>{activeChunk?.heading || `Passage #${activeChunk?.chunkIndex ?? 1}`}</strong> and
                highlight a single phrase that matters. You can stop after 2 minutes.
              </p>
            </div>
          )}

          {stuckPath === 'mindset' && (
            <div className="rounded-xl border p-3 text-xs space-y-1.5" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--warm)' }}>
                <Sparkles className="h-3.5 w-3.5" />
                <span>What your actual study record shows:</span>
              </div>
              <ul className="space-y-1 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                <li>
                  • You have already written <strong>{dashboard?.totalNotes ?? 0}</strong> notes/highlights and completed{' '}
                  <strong>{dashboard?.totalRecallSessions ?? 0}</strong> closed-book recalls.
                </li>
                <li>
                  • Turning points overcome so far: <strong>{dashboard?.howILearn?.turningPointsCount ?? 0}</strong>.
                  Confusion right now is where a turning point starts, not a dead end.
                </li>
                {dashboard?.strongPoints?.[0] && (
                  <li>
                    • Recent strong lecture: <strong>{dashboard.strongPoints[0].title}</strong> ({dashboard.strongPoints[0].reason}).
                  </li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
