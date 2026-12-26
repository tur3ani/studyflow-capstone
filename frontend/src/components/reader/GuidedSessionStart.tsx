import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Compass, HelpCircle, Play, Sparkles } from 'lucide-react';
import type { DocumentDetailDto, StudyNoteDto } from '../../types/models';

const TIME_OPTIONS = [15, 25, 45] as const;

const AIM_PRESETS = [
  'Understand the main ideas',
  'Prepare for a quiz or exam',
  'Review weak spots from last time',
] as const;

interface GuidedSessionStartProps {
  document: DocumentDetailDto;
  warmupPromptNote?: StudyNoteDto | null;
  onStart: (payload: {
    plannedMinutes: number;
    goal: string;
    readingQuestion?: string;
    warmupChunkId?: string;
    warmupRecallText?: string;
  }) => Promise<void>;
  onSkip: () => void;
}

export function GuidedSessionStart({
  warmupPromptNote,
  onStart,
  onSkip,
}: GuidedSessionStartProps) {
  const [minutes, setMinutes] = useState<number>(25);
  const [goal, setGoal] = useState<string>(AIM_PRESETS[0]);
  const [readingQuestion, setReadingQuestion] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [showWarmup, setShowWarmup] = useState(Boolean(warmupPromptNote));
  const [warmupRecall, setWarmupRecall] = useState('');
  const [warmupRevealed, setWarmupRevealed] = useState(false);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (warmupPromptNote) {
      setShowWarmup(true);
    }
  }, [warmupPromptNote?.id]);

  const handleStart = async () => {
    setStarting(true);
    try {
      await onStart({
        plannedMinutes: minutes,
        goal: goal.trim() || AIM_PRESETS[0],
        readingQuestion: readingQuestion.trim() || undefined,
        warmupChunkId: warmupPromptNote?.chunkId ?? undefined,
        warmupRecallText: warmupRecall.trim() || undefined,
      });
    } finally {
      setStarting(false);
    }
  };

  return (
    <div
      className="px-5 py-2.5 border-b shrink-0"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="max-w-3xl mx-auto space-y-3">
        {/* Compact 1-row focus bar so the lecture remains immediately visible above the fold */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold shrink-0" style={{ color: 'var(--accent)' }}>
            <Sparkles className="h-3.5 w-3.5" />
            <span>{minutes}m Focus</span>
          </span>

          <div
            className="flex-1 min-w-[200px] flex items-center gap-2 rounded-full border px-3 py-1.5"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <HelpCircle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--warm)' }} />
            <input
              type="text"
              dir="auto"
              value={readingQuestion}
              onChange={(e) => setReadingQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void handleStart();
                }
              }}
              placeholder="Optional: one question to answer while reading..."
              className="flex-1 bg-transparent text-xs focus:outline-none"
              style={{ color: 'var(--ink-primary)' }}
            />
          </div>

          <button
            type="button"
            disabled={starting}
            onClick={() => void handleStart()}
            className="btn-iris inline-flex items-center gap-1.5 px-4 py-1.5 text-[11px] uppercase cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Play className="h-3 w-3" />
            <span>{starting ? 'Starting...' : 'Start Focus'}</span>
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] cursor-pointer shrink-0"
            style={{
              backgroundColor: expanded ? 'var(--accent-soft)' : 'transparent',
              borderColor: expanded ? 'var(--accent-border)' : 'var(--border-subtle)',
              color: expanded ? 'var(--accent)' : 'var(--ink-muted)',
            }}
          >
            <span>Options</span>
            {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </button>

          <button
            type="button"
            onClick={onSkip}
            className="text-[11px] hover:underline cursor-pointer shrink-0"
            style={{ color: 'var(--ink-muted)' }}
          >
            Just read
          </button>
        </div>

        {/* Progressive disclosure: time block, goal, and optional prior warm-up */}
        {expanded && (
          <div
            className="rounded-2xl border p-3.5 space-y-3"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-1.5">
                <Clock className="h-3 w-3" style={{ color: 'var(--ink-muted)' }} />
                {TIME_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMinutes(m)}
                    className="px-2.5 py-1 rounded-full border text-[11px] font-mono-tech cursor-pointer transition"
                    style={
                      minutes === m
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--accent-border)',
                            color: 'var(--accent)',
                            fontWeight: 600,
                          }
                        : {
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--ink-secondary)',
                          }
                    }
                  >
                    {m}m
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 flex-1">
                <Compass className="h-3 w-3 shrink-0" style={{ color: 'var(--ink-muted)' }} />
                {AIM_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setGoal(preset)}
                    className="px-2.5 py-1 rounded-full border text-[11px] cursor-pointer transition"
                    style={
                      goal === preset
                        ? {
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--accent-border)',
                            color: 'var(--accent)',
                          }
                        : {
                            backgroundColor: 'var(--bg-canvas)',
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

            {warmupPromptNote && showWarmup && (
              <div
                className="rounded-xl border p-3 space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold" style={{ color: 'var(--sage)' }}>
                    Quick Warm-up from earlier in this course:
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowWarmup(false)}
                    className="text-[10px] cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    Hide
                  </button>
                </div>
                <div className="text-xs font-medium" dir="auto">
                  What do you remember about "{warmupPromptNote.title.replace(/\s*—\s*Note$/, '')}"?
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="auto"
                    value={warmupRecall}
                    onChange={(e) => setWarmupRecall(e.target.value)}
                    placeholder="Write a 1-line recall..."
                    className="flex-1 rounded-xl border px-3 py-1.5 text-xs focus:outline-none"
                    style={{
                      backgroundColor: 'var(--bg-canvas)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--ink-primary)',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setWarmupRevealed((v) => !v)}
                    className="px-3 py-1.5 rounded-xl border text-[11px] cursor-pointer shrink-0"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    {warmupRevealed ? 'Hide note' : 'Check'}
                  </button>
                </div>
                {warmupRevealed && (
                  <p
                    dir={warmupPromptNote.language === 'ar' ? 'rtl' : 'ltr'}
                    className="text-[11px] pt-1 leading-relaxed"
                    style={{ color: 'var(--ink-secondary)' }}
                  >
                    {warmupPromptNote.contentMarkdown}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
