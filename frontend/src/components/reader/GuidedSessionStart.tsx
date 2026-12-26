import { useState } from 'react';
import { Clock, Compass, HelpCircle, Play, Sparkles } from 'lucide-react';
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
  document: doc,
  warmupPromptNote,
  onStart,
  onSkip,
}: GuidedSessionStartProps) {
  const [minutes, setMinutes] = useState<number>(25);
  const [goal, setGoal] = useState<string>(AIM_PRESETS[0]);
  const [readingQuestion, setReadingQuestion] = useState('');
  const [showWarmup, setShowWarmup] = useState(Boolean(warmupPromptNote));
  const [warmupRecall, setWarmupRecall] = useState('');
  const [warmupRevealed, setWarmupRevealed] = useState(false);
  const [starting, setStarting] = useState(false);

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
      className="px-5 py-4 border-b shrink-0"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span className="eyebrow-spark">Guided Session</span>
            <span className="text-xs truncate" dir="auto" style={{ color: 'var(--ink-muted)' }}>
              · {doc.title}
            </span>
          </div>

          <button
            type="button"
            onClick={onSkip}
            className="text-xs underline cursor-pointer hover:opacity-80"
            style={{ color: 'var(--ink-muted)' }}
          >
            Skip to lecture
          </button>
        </div>

        {/* Time & Aim Row */}
        <div className="grid md:grid-cols-[auto_1fr] gap-3 items-start">
          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              <Clock className="h-3 w-3" />
              <span>Block</span>
            </div>
            <div className="flex items-center gap-1.5">
              {TIME_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMinutes(m)}
                  className="px-3 py-1.5 rounded-full border text-xs font-mono-tech cursor-pointer transition"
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
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: 'var(--ink-secondary)' }}>
              <Compass className="h-3 w-3" />
              <span>When this ends, I want to...</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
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
        </div>

        {/* Optional Warm-up Recall from Prior Study */}
        {warmupPromptNote && showWarmup && (
          <div
            className="rounded-2xl border p-3.5 space-y-2"
            style={{
              backgroundColor: 'var(--bg-elevated)',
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
                Skip warm-up
              </button>
            </div>
            <div className="text-xs font-medium" dir="auto">
              What do you remember about "{warmupPromptNote.title}"?
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                dir="auto"
                value={warmupRecall}
                onChange={(e) => setWarmupRecall(e.target.value)}
                placeholder="Write a 1-line recall before opening today's lecture..."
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

        {/* Reading Question + CTA */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="flex-1 min-w-[240px] flex items-center gap-2 rounded-xl border px-3 py-2"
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
              placeholder="Optional reading question to keep pinned while reading..."
              className="flex-1 bg-transparent text-xs focus:outline-none"
              style={{ color: 'var(--ink-primary)' }}
            />
          </div>

          <button
            type="button"
            disabled={starting}
            onClick={() => void handleStart()}
            className="btn-iris inline-flex items-center gap-1.5 px-5 py-2 text-xs uppercase cursor-pointer disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{starting ? 'Starting...' : 'Start Session'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
