import { useEffect, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  CheckCircle2,
  Cloud,
  HelpCircle,
  LifeBuoy,
  Loader2,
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
  HelpLevel,
  ParkedThoughtDto,
  StudySessionDto,
} from '../../types/models';
import type { SaveNotePayload } from '../ReaderView';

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
  onSaveNote: (payload: SaveNotePayload) => Promise<void>;
  onHelpLevelUsed: (level: HelpLevel) => void;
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
  onSaveNote,
  onHelpLevelUsed,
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
    setQuestionDraft(session.readingQuestion ?? '');
    setAnswerDraft(session.readingQuestionAnswer ?? '');
  }, [session.id, session.readingQuestion, session.readingQuestionAnswer]);

  useEffect(() => {
    setStuckLang(defaultLanguage);
  }, [defaultLanguage]);

  useEffect(() => {
    // Reset passage-specific stuck drafts when the active passage changes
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
      setStuckHint('Pick any single paragraph below and write one sentence summarizing only its first idea.');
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
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: parkOpen ? 'var(--accent-soft)' : 'var(--bg-surface)',
              borderColor: parkOpen ? 'var(--accent-border)' : 'var(--border-subtle)',
              color: parkOpen ? 'var(--accent)' : 'var(--ink-secondary)',
            }}
          >
            <Cloud className="h-3 w-3" />
            <span>Park thought</span>
            {unresolvedThoughts > 0 && (
              <span
                className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded-full leading-none"
                style={{ backgroundColor: 'var(--warm-soft)', color: 'var(--warm)' }}
              >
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
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] cursor-pointer whitespace-nowrap"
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
            className="btn-iris inline-flex items-center gap-1 px-3 py-1 text-[11px] cursor-pointer whitespace-nowrap"
          >
            <CheckCircle2 className="h-3 w-3" />
            <span>Wrap up</span>
          </button>
        </div>
      </div>

      {/* Floating Inline Reading Question Popover (never pushes lecture text down) */}
      {editingQuestion && (
        <div
          className="absolute left-5 right-5 top-full mt-2 z-30 max-w-xl rounded-2xl border p-3.5 space-y-2 shadow-2xl"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-strong)' }}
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

      {/* Floating Park a Thought Popover */}
      {parkOpen && (
        <div
          className="absolute right-5 top-full mt-2 z-30 w-full max-w-md rounded-2xl border p-3.5 space-y-2.5 shadow-2xl"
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

      {/* Floating I'm Stuck 3-Path Calm Overlay (bounded height so the lecture never disappears) */}
      {stuckOpen && (
        <div
          className="absolute left-5 right-5 top-full mt-2 z-30 max-w-3xl ml-auto rounded-2xl border p-4 space-y-3 shadow-2xl max-h-[65vh] overflow-y-auto"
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
            <div
              className="rounded-xl border p-3.5 text-xs leading-relaxed space-y-3"
              style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium" style={{ color: 'var(--ink-muted)' }}>
                  {activeChunk
                    ? `Starter step · Page ${activeChunk.pageNumber} (${activeChunk.heading || `Passage #${activeChunk.chunkIndex}`})`
                    : 'Starter step'}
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
                      className="rounded-full px-2 py-0.5 cursor-pointer transition"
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
                  Finding the smallest entry question...
                </span>
              ) : (
                <p dir="auto" style={{ color: 'var(--ink-primary)' }}>{stuckHint}</p>
              )}

              {/* Inline response box so the student can immediately write & test/save their 1-line idea */}
              {!stuckLoading && stuckHint && (
                <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <label className="block text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                    Write your one-line idea here:
                  </label>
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
                        ? 'اكتب فكرتك في سطر واحد بكلماتك هنا...'
                        : 'Write your 1-line attempt in your own words here...'
                    }
                    className="w-full rounded-xl border px-3 py-2 text-xs leading-relaxed resize-none focus:outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--ink-primary)',
                    }}
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    {canUseAiExplain && activeChunk && (
                      <button
                        type="button"
                        disabled={!ideaDraft.trim() || ideaChecking}
                        onClick={() => void handleCheckIdea('nudge')}
                        className="btn-iris inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] cursor-pointer disabled:opacity-45"
                      >
                        {ideaChecking ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Send className="h-3 w-3" />
                        )}
                        <span>Check my idea (Nudge)</span>
                      </button>
                    )}

                    {activeChunk && (
                      <button
                        type="button"
                        disabled={!ideaDraft.trim() || ideaSaving}
                        onClick={() => void handleSaveIdeaToNotes(ideaDraft, 'unstuck', false)}
                        className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] cursor-pointer disabled:opacity-45"
                        style={{
                          backgroundColor: ideaSaved ? 'var(--sage-soft)' : 'var(--bg-surface)',
                          borderColor: ideaSaved ? 'var(--sage-border)' : 'var(--border-subtle)',
                          color: ideaSaved ? 'var(--sage)' : 'var(--ink-secondary)',
                        }}
                      >
                        {ideaSaved ? <Check className="h-3 w-3" /> : <BookmarkPlus className="h-3 w-3" />}
                        <span>{ideaSaved ? 'Saved to notes' : 'Save idea to notes'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setStuckOpen(false)}
                      className="ml-auto text-[11px] cursor-pointer hover:underline"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      I'm ready to read →
                    </button>
                  </div>

                  {ideaError && (
                    <div className="text-[11px]" style={{ color: 'var(--danger)' }}>
                      {ideaError}
                    </div>
                  )}

                  {ideaFeedback && (
                    <div
                      className="rounded-xl border p-3 space-y-2"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent-border)',
                      }}
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono-tech uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                        <span>{ideaFeedback.stage === 'nudge' ? 'Step 1 · Nudge on your idea' : 'Step 2 · Clue'}</span>
                        {ideaFeedback.stage === 'nudge' && canUseAiExplain && (
                          <button
                            type="button"
                            disabled={ideaChecking}
                            onClick={() => void handleCheckIdea('clue')}
                            className="underline cursor-pointer normal-case font-sans text-[11px]"
                            style={{ color: 'var(--warm)' }}
                          >
                            Still stuck? Give me a clue →
                          </button>
                        )}
                      </div>
                      <p dir="auto" className="text-xs leading-relaxed" style={{ color: 'var(--ink-primary)' }}>
                        {ideaFeedback.text}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {stuckPath === 'start' && (
            <div className="rounded-xl border p-3.5 text-xs space-y-2.5" style={{ backgroundColor: 'var(--sage-soft)', borderColor: 'var(--sage-border)' }}>
              <div className="font-semibold" style={{ color: 'var(--sage)' }}>
                2-minute micro-step started
              </div>
              <p style={{ color: 'var(--ink-secondary)' }}>
                Ignore the rest of the lecture. Read only{' '}
                <strong>{activeChunk?.heading || `Passage #${activeChunk?.chunkIndex ?? 1}`}</strong> and
                highlight a phrase below — or jot one quick line right here. You can stop after 2 minutes.
              </p>
              {activeChunk && (
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    dir="auto"
                    value={microNoteDraft}
                    onChange={(e) => {
                      setMicroNoteDraft(e.target.value);
                      setMicroNoteSaved(false);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && microNoteDraft.trim()) {
                        e.preventDefault();
                        void handleSaveIdeaToNotes(microNoteDraft, 'micro-step', true);
                      }
                    }}
                    placeholder="Jot one phrase or takeaway from this paragraph..."
                    className="flex-1 min-w-[200px] rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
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
                    className="inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] cursor-pointer disabled:opacity-45"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--sage-border)',
                      color: 'var(--sage)',
                    }}
                  >
                    {microNoteSaved ? <Check className="h-3 w-3" /> : <BookmarkPlus className="h-3 w-3" />}
                    <span>{microNoteSaved ? 'Saved' : 'Save note'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {stuckPath === 'mindset' && (
            <div className="rounded-xl border p-3.5 text-xs space-y-2" style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--warm)' }}>
                <Sparkles className="h-3.5 w-3.5" />
                <span>Ground yourself in real progress:</span>
              </div>
              {(dashboard?.totalNotes ?? 0) === 0 && (dashboard?.totalRecallSessions ?? 0) === 0 ? (
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  Every difficult concept feels foggy on the first pass — that is normal, not a sign
                  you can't learn it. Shrink the target to just <strong>one sentence</strong> in{' '}
                  <strong>{activeChunk?.heading || `Passage #${activeChunk?.chunkIndex ?? 1}`}</strong> and
                  write what it says in plain words.
                </p>
              ) : (
                <ul className="space-y-1 text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                  {(dashboard?.totalNotes ?? 0) > 0 && (
                    <li>
                      • You have already captured <strong>{dashboard!.totalNotes}</strong> note
                      {dashboard!.totalNotes === 1 ? '' : 's'} &amp; highlight
                      {dashboard!.totalNotes === 1 ? '' : 's'} in your own words.
                    </li>
                  )}
                  {(dashboard?.totalRecallSessions ?? 0) > 0 && (
                    <li>
                      • Completed <strong>{dashboard!.totalRecallSessions}</strong> closed-book recall
                      {dashboard!.totalRecallSessions === 1 ? '' : 's'}.
                    </li>
                  )}
                  {(dashboard?.howILearn?.turningPointsCount ?? 0) > 0 && (
                    <li>
                      • Turning points overcome so far:{' '}
                      <strong>{dashboard!.howILearn!.turningPointsCount}</strong>. Confusion right now
                      is where the next one starts.
                    </li>
                  )}
                  {dashboard?.strongPoints?.[0] && (
                    <li>
                      • Strong lecture on record: <strong>{dashboard.strongPoints[0].title}</strong> (
                      {dashboard.strongPoints[0].reason}).
                    </li>
                  )}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
