import { useState } from 'react';
import { Calendar, Check, CheckCircle2, Cloud, HelpCircle, X } from 'lucide-react';
import type { DocumentDetailDto, ParkedThoughtDto, StudySessionDto } from '../../types/models';

interface GuidedSessionWrapUpProps {
  session: StudySessionDto;
  document: DocumentDetailDto;
  onComplete: (payload: {
    recallText: string;
    readingQuestionAnswer?: string;
    parkedThoughts: ParkedThoughtDto[];
    returnDate?: string;
    returnCue?: string;
  }) => Promise<void>;
  onCancel: () => void;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function GuidedSessionWrapUp({
  session,
  document: doc,
  onComplete,
  onCancel,
}: GuidedSessionWrapUpProps) {
  const [recallText, setRecallText] = useState(session.recallText ?? '');
  const [answerText, setAnswerText] = useState(session.readingQuestionAnswer ?? '');
  const [thoughts, setThoughts] = useState<ParkedThoughtDto[]>(session.parkedThoughts ?? []);
  const [scheduleReturn, setScheduleReturn] = useState(true);
  const [returnDate, setReturnDate] = useState(addDaysIso(2));
  const [returnCue, setReturnCue] = useState('');
  const [saving, setSaving] = useState(false);

  const toggleThought = (id: string) => {
    setThoughts((prev) => prev.map((t) => (t.id === id ? { ...t, resolved: !t.resolved } : t)));
  };

  const handleFinish = async () => {
    setSaving(true);
    try {
      await onComplete({
        recallText: recallText.trim(),
        readingQuestionAnswer: answerText.trim() || undefined,
        parkedThoughts: thoughts,
        returnDate: scheduleReturn && returnDate ? returnDate : undefined,
        returnCue: scheduleReturn && returnCue.trim() ? returnCue.trim() : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-10">
      <div
        className="max-w-2xl mx-auto rounded-3xl border p-6 sm:p-8 space-y-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="eyebrow-spark">Session Wrap-Up · Text Hidden</div>
            <h2 className="font-editorial text-3xl mt-1" dir="auto">
              Lock in {doc.title}
            </h2>
            <p className="text-airy text-xs mt-1" style={{ color: 'var(--ink-secondary)' }}>
              Write what you want to keep before closing, review parked thoughts, and pick when to come back.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-lg cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* 1. Closed-book recall */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold">
            1. Without looking back, what are the key ideas you want to remember?
          </label>
          <textarea
            rows={4}
            dir="auto"
            value={recallText}
            onChange={(e) => setRecallText(e.target.value)}
            placeholder="Summarize the core ideas from memory (+3 heatmap pts)..."
            className="w-full rounded-2xl border p-3.5 text-sm leading-relaxed focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--ink-primary)',
            }}
          />
        </div>

        {/* 2. Reading question resolution */}
        {session.readingQuestion && (
          <div
            className="rounded-2xl border p-4 space-y-2"
            style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <HelpCircle className="h-3.5 w-3.5" style={{ color: 'var(--warm)' }} />
              <span dir="auto">2. Your reading question: "{session.readingQuestion}"</span>
            </div>
            <input
              type="text"
              dir="auto"
              value={answerText}
              onChange={(e) => setAnswerText(e.target.value)}
              placeholder="Write your answer, or leave blank to carry it forward to How I Learn..."
              className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--ink-primary)',
              }}
            />
          </div>
        )}

        {/* 3. Parked Thoughts */}
        {thoughts.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Cloud className="h-3.5 w-3.5" style={{ color: 'var(--warm)' }} />
              <span>Parked thoughts from this session</span>
            </div>
            <div className="space-y-1.5">
              {thoughts.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => toggleThought(t.id)}
                  className="w-full text-left rounded-xl border px-3 py-2 text-xs flex items-center gap-2.5 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-subtle)',
                    color: t.resolved ? 'var(--ink-muted)' : 'var(--ink-primary)',
                    textDecoration: t.resolved ? 'line-through' : 'none',
                  }}
                >
                  <Check className="h-3.5 w-3.5 shrink-0" style={{ color: t.resolved ? 'var(--sage)' : 'var(--border-strong)' }} />
                  <span dir="auto">{t.text}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 4. Return Plan (CalendarEntry) */}
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <Calendar className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              <span>Return plan</span>
            </div>
            <label className="flex items-center gap-1.5 text-[11px] cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
              <input
                type="checkbox"
                checked={scheduleReturn}
                onChange={(e) => setScheduleReturn(e.target.checked)}
              />
              Schedule next review
            </label>
          </div>

          {scheduleReturn && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: 'Tomorrow', date: addDaysIso(1) },
                  { label: 'In 2 days', date: addDaysIso(2) },
                  { label: 'In 4 days', date: addDaysIso(4) },
                  { label: 'Next week', date: addDaysIso(7) },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setReturnDate(opt.date)}
                    className="px-3 py-1 rounded-full border text-[11px] cursor-pointer"
                    style={
                      returnDate === opt.date
                        ? { backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent-border)', color: 'var(--accent)' }
                        : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--ink-secondary)' }
                    }
                  >
                    {opt.label}
                  </button>
                ))}
                <input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  className="rounded-full border px-3 py-1 text-[11px] font-mono-tech"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-primary)',
                  }}
                />
              </div>

              <input
                type="text"
                dir="auto"
                value={returnCue}
                onChange={(e) => setReturnCue(e.target.value)}
                placeholder="Optional trigger cue (e.g. after Thursday lab, before morning quiz)..."
                className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--ink-primary)',
                }}
              />
            </div>
          )}
        </div>

        {/* Finish Actions */}
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="text-xs cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
          >
            Back to lecture
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleFinish()}
            className="btn-iris inline-flex items-center gap-1.5 px-6 py-2.5 text-xs uppercase cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Complete Session'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
