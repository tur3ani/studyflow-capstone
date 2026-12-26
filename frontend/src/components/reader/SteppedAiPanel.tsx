import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkCheck,
  Check,
  ExternalLink,
  Lightbulb,
  Loader2,
  MessageCircleQuestion,
  RefreshCw,
  Save,
  Sparkles,
  X,
} from 'lucide-react';
import { api } from '../../api/client';
import type {
  DocumentChunkDto,
  ExplainChunkResponse,
  ExplainMode,
  HelpLevel,
} from '../../types/models';
import { parseSafeMarkdownBlocks, type InlineSpan } from '../../utils/markdownPreview';

function renderSafeInline(spans: InlineSpan[]) {
  return spans.map((sp, i) => {
    if (sp.kind === 'bold') return <strong key={i}>{sp.text}</strong>;
    if (sp.kind === 'italic') return <em key={i}>{sp.text}</em>;
    if (sp.kind === 'code') {
      return (
        <code
          key={i}
          className="font-mono-tech text-[11px] px-1 py-0.5 rounded"
          style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--accent)' }}
        >
          {sp.text}
        </code>
      );
    }
    return <span key={i}>{sp.text}</span>;
  });
}

interface SteppedAiPanelProps {
  chunk: DocumentChunkDto;
  initialTab: 'ai' | 'classmate';
  initialTerm?: string;
  defaultLanguage: 'ar' | 'en';
  canUseSteppedHints: boolean;
  canUseClassmateProbe: boolean;
  onClose: () => void;
  onHelpLevelUsed: (level: HelpLevel) => void;
  onSaveTurningPoint: (payload: {
    chunkId: string;
    pageNumber: number;
    beforeText: string;
    afterText: string;
  }) => Promise<void>;
  onSaveNote: (payload: {
    chunk: DocumentChunkDto;
    title: string;
    contentMarkdown: string;
    sourcePageNumber: number;
    language: string;
    sourceType: string;
    inReviewQueue?: boolean;
  }) => Promise<void>;
  onJumpToReference: (chunkId: string, pageNumber: number) => void;
  onGlossaryTermsDiscovered: (terms: string[], chunk: DocumentChunkDto) => void;
  onNotify: (msg: string) => void;
}

type StepStage = 'think' | 'nudge' | 'clue' | 'full';

export function SteppedAiPanel({
  chunk,
  initialTab,
  initialTerm,
  defaultLanguage,
  canUseSteppedHints,
  canUseClassmateProbe,
  onClose,
  onHelpLevelUsed,
  onSaveTurningPoint,
  onSaveNote,
  onJumpToReference,
  onGlossaryTermsDiscovered,
  onNotify,
}: SteppedAiPanelProps) {
  const [tab, setTab] = useState<'ai' | 'classmate'>(
    initialTab === 'classmate' && canUseClassmateProbe ? 'classmate' : 'ai'
  );
  const [lang, setLang] = useState<'ar' | 'en'>(defaultLanguage);
  const [scope, setScope] = useState<'paragraph' | 'lecture'>('paragraph');
  const [fullMode, setFullMode] = useState<'explain_concept' | 'explain_term' | 'example' | 'story_mode'>(
    initialTerm ? 'explain_term' : 'explain_concept'
  );
  const [selectedTerm, setSelectedTerm] = useState(initialTerm ?? '');

  // Stepped Help state
  const [stage, setStage] = useState<StepStage>(
    !canUseSteppedHints || initialTerm ? 'full' : 'think'
  );
  const [initialDraft, setInitialDraft] = useState('');
  const [revisedDraft, setRevisedDraft] = useState('');
  const [lectureQuestion, setLectureQuestion] = useState('');

  // Response state
  const reqSeq = useRef(0);
  const lastCallRef = useRef<{
    mode: ExplainMode;
    questionText?: string;
    targetLang: 'ar' | 'en';
    nextScope: 'paragraph' | 'lecture';
    helpLevel?: HelpLevel;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ExplainChunkResponse | null>(null);

  // Turning Point state
  const [savingTurningPoint, setSavingTurningPoint] = useState(false);
  const [turningPointSaved, setTurningPointSaved] = useState(false);

  // Explicit Save-to-Notes Draft state (AI NEVER saves notes automatically)
  const [showSaveForm, setShowSaveForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [addToFlashcards, setAddToFlashcards] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);

  const callExplain = async (
    mode: ExplainMode,
    questionText?: string,
    targetLang: 'ar' | 'en' = lang,
    nextScope: 'paragraph' | 'lecture' = scope,
    helpLevel?: HelpLevel
  ) => {
    const seq = ++reqSeq.current;
    lastCallRef.current = { mode, questionText, targetLang, nextScope, helpLevel };
    setLoading(true);
    setErrorMsg(null);
    setNoteSaved(false);
    setTurningPointSaved(false);

    try {
      const res = await api.explainChunk(chunk.id, {
        targetLanguage: targetLang,
        mode,
        selectedTerm: selectedTerm.trim() || undefined,
        scope: nextScope,
        question: questionText?.trim() ? questionText.trim().slice(0, 1000) : undefined,
      });
      if (reqSeq.current !== seq) return;
      setResult(res);
      setNoteTitle(res.suggestedNoteTitle || `${chunk.heading || `Page ${chunk.pageNumber}`} — Note`);
      setNoteBody(res.explanation);
      if (res.keyTerms.length > 0) {
        onGlossaryTermsDiscovered(res.keyTerms, chunk);
      }
      if (helpLevel) {
        onHelpLevelUsed(helpLevel);
      }
    } catch (err) {
      if (reqSeq.current !== seq) return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'AI explanation service unavailable. Manual study and notes continue working.'
      );
    } finally {
      if (reqSeq.current === seq) setLoading(false);
    }
  };

  // Auto-run only if skipping Think First (e.g., term lookup or stepped hints disabled in Custom)
  useEffect(() => {
    if (tab === 'ai' && stage === 'full' && !result && !loading) {
      void callExplain(fullMode, lectureQuestion, lang, scope, 'full');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chunk.id, initialTerm]);

  const handleRequestNudge = () => {
    setStage('nudge');
    void callExplain('hint_nudge', initialDraft, lang, scope, 'nudge');
  };

  const handleRequestClue = () => {
    setStage('clue');
    void callExplain('hint_clue', revisedDraft || initialDraft, lang, scope, 'clue');
  };

  const handleRequestFull = (modeOverride?: typeof fullMode, langOverride?: 'ar' | 'en', scopeOverride?: 'paragraph' | 'lecture') => {
    const m = modeOverride ?? fullMode;
    const l = langOverride ?? lang;
    const sc = scopeOverride ?? scope;
    setStage('full');
    void callExplain(m, sc === 'lecture' ? lectureQuestion || initialDraft : initialDraft, l, sc, 'full');
  };

  const handleClassmateSubmit = () => {
    if (!initialDraft.trim()) {
      onNotify('Write a short explanation first so your classmate has something to ask about.');
      return;
    }
    void callExplain('classmate_probe', initialDraft, lang, 'paragraph', 'nudge');
  };

  const handleSaveTurningPointClick = async () => {
    const before = initialDraft.trim();
    const after = revisedDraft.trim();
    if (!before || !after) return;
    setSavingTurningPoint(true);
    try {
      await onSaveTurningPoint({
        chunkId: chunk.id,
        pageNumber: chunk.pageNumber,
        beforeText: before,
        afterText: after,
      });
      setTurningPointSaved(true);
    } finally {
      setSavingTurningPoint(false);
    }
  };

  const handleKeepInNotes = async (bodyOverride?: string) => {
    const finalBody = (bodyOverride ?? noteBody).trim();
    const finalTitle = (noteTitle.trim() || `${chunk.heading || `Page ${chunk.pageNumber}`} — Takeaway`).trim();
    if (!finalTitle || !finalBody) return;
    setSavingNote(true);
    try {
      await onSaveNote({
        chunk,
        title: finalTitle,
        contentMarkdown: finalBody,
        sourcePageNumber: chunk.pageNumber,
        language: lang,
        sourceType: bodyOverride ? 'Manual' : 'AiExplanationEdited',
        inReviewQueue: addToFlashcards,
      });
      setNoteSaved(true);
      setShowSaveForm(false);
    } finally {
      setSavingNote(false);
    }
  };

  const canCaptureTurningPoint =
    Boolean(result) &&
    initialDraft.trim().length >= 6 &&
    revisedDraft.trim().length >= 6 &&
    revisedDraft.trim().toLowerCase() !== initialDraft.trim().toLowerCase();

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="mt-4 rounded-2xl border p-4 space-y-3.5"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--accent-border)',
      }}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTab('ai');
              setResult(null);
              setErrorMsg(null);
              setStage(canUseSteppedHints ? 'think' : 'full');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition"
            style={
              tab === 'ai'
                ? { backgroundColor: 'var(--accent)', color: '#ffffff' }
                : { backgroundColor: 'var(--bg-surface)', color: 'var(--ink-secondary)' }
            }
          >
            <Sparkles className="h-3 w-3" />
            <span>{canUseSteppedHints ? 'Stepped AI Help' : 'AI Explain'}</span>
          </button>

          {canUseClassmateProbe && (
            <button
              type="button"
              onClick={() => {
                setTab('classmate');
                setResult(null);
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-medium cursor-pointer transition"
              style={
                tab === 'classmate'
                  ? { backgroundColor: 'var(--sage)', color: '#ffffff' }
                  : { backgroundColor: 'var(--bg-surface)', color: 'var(--ink-secondary)' }
              }
            >
              <MessageCircleQuestion className="h-3 w-3" />
              <span>Explain to Classmate</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* AR / EN Language Toggle */}
          <div
            className="inline-flex rounded-full border p-0.5 text-[10px]"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            {(['ar', 'en'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => {
                  setLang(l);
                  if (result && tab === 'ai' && stage === 'full') {
                    handleRequestFull(fullMode, l, scope);
                  }
                }}
                className="px-2 py-0.5 rounded-full uppercase font-semibold cursor-pointer"
                style={
                  lang === l
                    ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                    : { color: 'var(--ink-muted)' }
                }
              >
                {l}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg cursor-pointer hover:opacity-80"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Stepper Breadcrumb (for Stepped AI Help) */}
      {tab === 'ai' && canUseSteppedHints && (
        <div className="flex items-center gap-1.5 text-[10px] flex-wrap" style={{ color: 'var(--ink-muted)' }}>
          {(
            [
              ['think', '1. Your Guess'],
              ['nudge', '2. Nudge'],
              ['clue', '3. Clue'],
              ['full', '4. Full Explanation'],
            ] as const
          ).map(([st, label], idx) => (
            <span key={st} className="inline-flex items-center gap-1.5">
              {idx > 0 && <ArrowRight className="h-2.5 w-2.5 opacity-40" />}
              <span
                className="px-2 py-0.5 rounded-full"
                style={
                  stage === st
                    ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 }
                    : { backgroundColor: 'transparent' }
                }
              >
                {label}
              </span>
            </span>
          ))}
        </div>
      )}

      {/* TAB 1: STEPPED AI HELP */}
      {tab === 'ai' && (
        <div className="space-y-3">
          {/* Think First Input */}
          {canUseSteppedHints && stage !== 'full' && (
            <div className="space-y-2">
              <label className="block text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                {stage === 'think'
                  ? 'Try putting this passage in your own words first (even a rough guess helps):'
                  : 'Your initial attempt:'}
              </label>
              <textarea
                rows={2}
                dir="auto"
                value={initialDraft}
                onChange={(e) => setInitialDraft(e.target.value)}
                placeholder="Write a 1–2 sentence guess before asking AI..."
                className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--ink-primary)',
                }}
              />

              <div className="flex flex-wrap items-center gap-2">
                {stage === 'think' && (
                  <>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleRequestNudge}
                      className="btn-iris inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] cursor-pointer disabled:opacity-50"
                    >
                      <Lightbulb className="h-3.5 w-3.5" />
                      <span>Give me a nudge</span>
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleRequestFull()}
                      className="text-[11px] px-2.5 py-1.5 rounded-full border cursor-pointer"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--ink-muted)',
                      }}
                    >
                      Skip straight to explanation
                    </button>
                  </>
                )}

                {stage === 'nudge' && (
                  <>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleRequestClue}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-[11px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: 'var(--warm-soft)',
                        borderColor: 'var(--warm-border)',
                        color: 'var(--warm)',
                      }}
                    >
                      <Lightbulb className="h-3 w-3" />
                      <span>Still stuck — give a clue</span>
                    </button>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleRequestFull()}
                      className="text-[11px] px-2.5 py-1.5 rounded-full border cursor-pointer"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--ink-secondary)',
                      }}
                    >
                      Show full explanation
                    </button>
                  </>
                )}

                {stage === 'clue' && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleRequestFull()}
                    className="btn-iris inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Show full explanation</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Full Explanation Controls (Scope + Mode + Lecture RAG Question) */}
          {stage === 'full' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['explain_concept', 'Concept'],
                    ['example', 'Example'],
                    ['explain_term', 'Term'],
                    ['story_mode', '1-Line'],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setFullMode(m);
                      handleRequestFull(m, lang, scope);
                    }}
                    className="px-2.5 py-1 rounded-full text-[11px] border cursor-pointer"
                    style={
                      fullMode === m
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
                    {label}
                  </button>
                ))}

                <span className="mx-1 opacity-25">|</span>

                {(['paragraph', 'lecture'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => {
                      setScope(sc);
                      setErrorMsg(null);
                      if (sc === 'paragraph') {
                        handleRequestFull(fullMode, lang, 'paragraph');
                      }
                    }}
                    className="px-2.5 py-1 rounded-full text-[11px] border cursor-pointer"
                    style={
                      scope === sc
                        ? {
                            backgroundColor: 'var(--sage-soft)',
                            borderColor: 'var(--sage-border)',
                            color: 'var(--sage)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--ink-muted)',
                          }
                    }
                  >
                    {sc === 'paragraph' ? 'This passage' : 'Search whole lecture'}
                  </button>
                ))}
              </div>

              {fullMode === 'explain_term' && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="auto"
                    value={selectedTerm}
                    onChange={(e) => setSelectedTerm(e.target.value)}
                    placeholder="Technical term to define..."
                    className="flex-1 rounded-xl border px-3 py-1.5 text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--ink-primary)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleRequestFull('explain_term', lang, scope)}
                    className="btn-iris px-3 py-1.5 text-[11px] cursor-pointer"
                  >
                    Define
                  </button>
                </div>
              )}

              {scope === 'lecture' && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="auto"
                    value={lectureQuestion}
                    onChange={(e) => setLectureQuestion(e.target.value)}
                    placeholder="Ask a question grounded in this lecture..."
                    className="flex-1 rounded-xl border px-3 py-1.5 text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--ink-primary)',
                    }}
                  />
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleRequestFull(fullMode, lang, 'lecture')}
                    className="btn-iris px-3.5 py-1.5 text-[11px] cursor-pointer"
                  >
                    Ask lecture
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EXPLAIN TO A CLASSMATE */}
      {tab === 'classmate' && (
        <div className="space-y-2.5">
          <p className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
            Teach this passage to a classmate in your own words. They will ask one targeted question
            about any gap instead of giving away the answer.
          </p>
          <textarea
            rows={3}
            dir="auto"
            value={initialDraft}
            onChange={(e) => setInitialDraft(e.target.value)}
            placeholder="Explain this concept as if your classmate missed today's lecture..."
            className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--ink-primary)',
            }}
          />
          <button
            type="button"
            disabled={loading}
            onClick={handleClassmateSubmit}
            className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
            style={{ backgroundColor: 'var(--sage)' }}
          >
            <MessageCircleQuestion className="h-3.5 w-3.5" />
            <span>Ask classmate what's unclear</span>
          </button>
        </div>
      )}

      {/* Loading / Error State */}
      {loading && (
        <div className="flex items-center gap-2 text-xs py-2" style={{ color: 'var(--ink-muted)' }}>
          <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>Thinking with your lecture source...</span>
        </div>
      )}

      {errorMsg && (
        <div
          className="rounded-xl border p-3 text-xs flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--danger-soft)',
            borderColor: 'var(--danger)',
            color: 'var(--danger)',
          }}
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => {
              const last = lastCallRef.current;
              if (last) {
                void callExplain(last.mode, last.questionText, last.targetLang, last.nextScope, last.helpLevel);
              } else {
                handleRequestFull();
              }
            }}
            className="inline-flex items-center gap-1 underline shrink-0 cursor-pointer"
          >
            <RefreshCw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* AI Output Card (Unsaved until explicit Keep in Notes) */}
      {result && !loading && (
        <div
          className="rounded-xl border p-3.5 space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            <span className="uppercase tracking-wider font-semibold" style={{ color: 'var(--warm)' }}>
              {tab === 'classmate'
                ? 'Classmate Question'
                : stage === 'nudge'
                  ? 'Nudge (Step 1)'
                  : stage === 'clue'
                    ? 'Clue (Step 2)'
                    : 'AI Draft (Not saved to notes)'}
            </span>
            <span className="font-mono-tech">
              Source · p.{result.sourcePageNumber}
            </span>
          </div>

          <div
            dir={result.targetLanguage === 'ar' ? 'rtl' : 'ltr'}
            className="text-xs leading-relaxed space-y-2"
            style={{ color: 'var(--ink-primary)' }}
          >
            {parseSafeMarkdownBlocks(result.explanation).map((block, idx) => {
              if (block.kind === 'heading') {
                return (
                  <div key={idx} className="font-semibold text-xs pt-0.5">
                    {renderSafeInline(block.spans)}
                  </div>
                );
              }
              if (block.kind === 'list') {
                return (
                  <ul key={idx} className="list-disc pl-4 space-y-1">
                    {block.items.map((item, j) => (
                      <li key={j}>{renderSafeInline(item)}</li>
                    ))}
                  </ul>
                );
              }
              if (block.kind === 'blockquote') {
                return (
                  <blockquote
                    key={idx}
                    className="border-l-2 pl-2.5 italic"
                    style={{ borderColor: 'var(--accent)', color: 'var(--ink-secondary)' }}
                  >
                    {renderSafeInline(block.spans)}
                  </blockquote>
                );
              }
              return <p key={idx}>{renderSafeInline(block.spans)}</p>;
            })}
          </div>

          {/* Grounded Lecture RAG References */}
          {result.references && result.references.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                Sources:
              </span>
              {result.references.map((ref) => (
                <button
                  key={ref.chunkId}
                  type="button"
                  onClick={() => onJumpToReference(ref.chunkId, ref.pageNumber)}
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-mono-tech cursor-pointer"
                  style={{
                    backgroundColor: 'var(--sage-soft)',
                    borderColor: 'var(--sage-border)',
                    color: 'var(--sage)',
                  }}
                >
                  <ExternalLink className="h-2.5 w-2.5" />
                  p.{ref.pageNumber}
                </button>
              ))}
            </div>
          )}

          {/* Turning Point: Revise Draft & Keep Before/After */}
          {initialDraft.trim().length > 0 && (
            <div
              className="pt-2.5 border-t space-y-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <label className="block text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
                Now revise in your own words (optional — saves a Turning Point if your idea changed):
              </label>
              <textarea
                rows={2}
                dir="auto"
                value={revisedDraft}
                onChange={(e) => {
                  setRevisedDraft(e.target.value);
                  setTurningPointSaved(false);
                }}
                placeholder="Write your updated understanding..."
                className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--ink-primary)',
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                {canCaptureTurningPoint && (
                  <button
                    type="button"
                    disabled={savingTurningPoint || turningPointSaved}
                    onClick={() => void handleSaveTurningPointClick()}
                    className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor: turningPointSaved ? 'var(--sage-soft)' : 'var(--warm-soft)',
                      borderColor: turningPointSaved ? 'var(--sage-border)' : 'var(--warm-border)',
                      color: turningPointSaved ? 'var(--sage)' : 'var(--warm)',
                    }}
                  >
                    {turningPointSaved ? <Check className="h-3 w-3" /> : <BookmarkCheck className="h-3 w-3" />}
                    <span>{turningPointSaved ? 'Turning Point Saved' : 'Save Turning Point'}</span>
                  </button>
                )}

                {revisedDraft.trim().length > 0 && !noteSaved && (
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={() => void handleKeepInNotes(revisedDraft.trim())}
                    className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent-border)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Save className="h-3 w-3" />
                    <span>{savingNote ? 'Saving...' : 'Save my words to Notes'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Explicit Save-to-Notes Action */}
          <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            {noteSaved ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: 'var(--sage)' }}>
                <Check className="h-3.5 w-3.5" />
                Saved to Notes (p.{chunk.pageNumber})
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!showSaveForm && revisedDraft.trim().length > 0) {
                    setNoteBody(revisedDraft.trim());
                  }
                  setShowSaveForm((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                <Save className="h-3.5 w-3.5" />
                <span>{showSaveForm ? 'Hide Note Editor' : 'Edit & Keep in Notes'}</span>
              </button>
            )}
          </div>

          {showSaveForm && (
            <div className="space-y-2 pt-1">
              <input
                type="text"
                dir="auto"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                className="w-full rounded-xl border px-3 py-1.5 text-xs font-medium focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--ink-primary)',
                }}
              />
              <textarea
                rows={4}
                dir="auto"
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--ink-primary)',
                }}
              />
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="flex items-center gap-1.5 text-[11px] cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={addToFlashcards}
                    onChange={(e) => setAddToFlashcards(e.target.checked)}
                  />
                  Also add to Flashcards
                </label>
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={() => void handleKeepInNotes()}
                  className="btn-iris px-4 py-1.5 text-[11px] cursor-pointer disabled:opacity-50"
                >
                  {savingNote ? 'Saving...' : 'Keep in Notes'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
