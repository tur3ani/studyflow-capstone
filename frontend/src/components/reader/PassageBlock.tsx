import { useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Check,
  FileSearch,
  Highlighter,
  Layers,
  NotebookPen,
  Sparkles,
} from 'lucide-react';
import type { DocumentChunkDto, HighlightColor, StudyNoteDto } from '../../types/models';
import { buildHighlightSegments, type HighlightColorKey } from '../../utils/highlightSegments';

export const HIGHLIGHT_SWATCHES: { key: HighlightColor; label: string; dot: string }[] = [
  { key: 'iris', label: 'Key Concept (Iris)', dot: '#8052ff' },
  { key: 'spark', label: 'Important (Spark)', dot: '#ffb829' },
  { key: 'verdant', label: 'Example / Evidence (Verdant)', dot: '#1fb899' },
  { key: 'rose', label: 'Confusing / Revisit (Rose)', dot: '#ff6b8a' },
];

const HIGHLIGHT_STYLES: Record<HighlightColorKey, { bg: string; border: string }> = {
  iris: { bg: 'var(--hl-iris)', border: 'var(--hl-iris-border)' },
  spark: { bg: 'var(--hl-spark)', border: 'var(--hl-spark-border)' },
  verdant: { bg: 'var(--hl-verdant)', border: 'var(--hl-verdant-border)' },
  rose: { bg: 'var(--hl-rose)', border: 'var(--hl-rose-border)' },
};

interface PassageBlockProps {
  chunk: DocumentChunkDto;
  isSelected: boolean;
  isCitationHighlighted: boolean;
  chunkHighlights: StudyNoteDto[];
  chunkNotes: StudyNoteDto[];
  isRecalled: boolean;
  canUseAiExplain: boolean;
  canUseClassmateProbe: boolean;
  onSelect: () => void;
  onMouseUp: () => void;
  onQuickHighlight: (color: HighlightColor) => void;
  onOpenManualNote: () => void;
  onOpenPdfPage: () => void;
  onOpenAi: (initialTab: 'ai' | 'classmate') => void;
  onClickPaintedHighlight: (noteId: string) => void;
  onOpenNoteInSplit: (noteId: string) => void;
  onToggleNoteFlashcard: (note: StudyNoteDto) => Promise<void>;
  setRef: (el: HTMLElement | null) => void;
  children?: ReactNode;
}

export function PassageBlock({
  chunk,
  isSelected,
  isCitationHighlighted,
  chunkHighlights,
  chunkNotes,
  isRecalled,
  canUseAiExplain,
  canUseClassmateProbe,
  onSelect,
  onMouseUp,
  onQuickHighlight,
  onOpenManualNote,
  onOpenPdfPage,
  onOpenAi,
  onClickPaintedHighlight,
  onOpenNoteInSplit,
  onToggleNoteFlashcard,
  setRef,
  children,
}: PassageBlockProps) {
  const [showSwatchMenu, setShowSwatchMenu] = useState(false);
  const [togglingNoteId, setTogglingNoteId] = useState<string | null>(null);

  const segments = buildHighlightSegments(
    chunk.content,
    chunkHighlights.map((h) => ({
      id: h.id,
      color: h.highlightColor ?? 'spark',
      quote: h.highlightQuote ?? h.contentMarkdown.replace(/^>\s*/, '').trim(),
      start: h.highlightStart,
      end: h.highlightEnd,
    }))
  );

  const hasHighlights = chunkHighlights.length > 0;
  const noteCount = chunkNotes.length;
  const statusColor = isRecalled
    ? 'var(--sage)'
    : noteCount > 0 || hasHighlights
      ? 'var(--warm)'
      : 'transparent';

  return (
    <article
      ref={setRef}
      onClick={onSelect}
      className={`group rounded-2xl border p-5 transition relative ${
        isCitationHighlighted ? 'citation-pulse' : ''
      }`}
      style={{
        backgroundColor: isSelected ? 'var(--bg-surface)' : 'transparent',
        borderColor: isSelected ? 'var(--border-strong)' : 'var(--border-subtle)',
      }}
    >
      {/* Top Meta + Calm Progressive Actions */}
      <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {statusColor !== 'transparent' && (
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{ backgroundColor: statusColor }}
              title={isRecalled ? 'Practiced in Active Recall' : 'Marked with notes or highlights'}
            />
          )}
          <span className="font-mono-tech text-[10px] shrink-0" style={{ color: 'var(--ink-muted)' }}>
            #{chunk.chunkIndex}
          </span>
          {chunk.heading && (
            <span className="text-xs font-medium truncate" dir="auto" style={{ color: 'var(--ink-secondary)' }}>
              {chunk.heading}
            </span>
          )}
        </div>

        {/* Calm Hover / Active Action Bar (reduced to 3-4 quiet actions) */}
        <div
          className={`flex items-center gap-1.5 transition-opacity relative ${
            isSelected || showSwatchMenu ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Single Highlight button that expands color dots on click */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowSwatchMenu((v) => !v)}
              title="Highlight key sentence (or drag-select any text)"
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: showSwatchMenu ? 'var(--warm-soft)' : 'var(--bg-elevated)',
                borderColor: showSwatchMenu ? 'var(--warm-border)' : 'var(--border-subtle)',
                color: showSwatchMenu ? 'var(--warm)' : 'var(--ink-secondary)',
              }}
            >
              <Highlighter className="h-3 w-3" />
            </button>

            {showSwatchMenu && (
              <div
                className="absolute right-0 top-full mt-1.5 z-20 flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 shadow-xl"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                {HIGHLIGHT_SWATCHES.map((sw) => (
                  <button
                    key={sw.key}
                    type="button"
                    title={sw.label}
                    onClick={() => {
                      setShowSwatchMenu(false);
                      onQuickHighlight(sw.key);
                    }}
                    className="h-3.5 w-3.5 rounded-full cursor-pointer transition-transform hover:scale-125"
                    style={{ backgroundColor: sw.dot }}
                  />
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenManualNote}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] transition cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--ink-secondary)',
            }}
          >
            <NotebookPen className="h-3 w-3" />
            <span>Note</span>
          </button>

          <button
            type="button"
            onClick={onOpenPdfPage}
            title={`Open original source at page ${chunk.pageNumber}`}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-mono-tech transition cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--ink-muted)',
            }}
          >
            <FileSearch className="h-3 w-3" />
            <span>p.{chunk.pageNumber}</span>
          </button>

          {canUseAiExplain && !chunk.needsOcr && (
            <button
              type="button"
              onClick={() => onOpenAi('ai')}
              title={
                canUseClassmateProbe
                  ? 'Stepped AI help & Explain to a Classmate'
                  : 'Stepped AI explanation'
              }
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
            >
              <Sparkles className="h-3 w-3" />
              <span>AI</span>
            </button>
          )}
        </div>
      </div>

      {/* OCR Warning or Inline Highlighted Passage Content (mouseup scoped strictly to passage <p>) */}
      {chunk.needsOcr ? (
        <div
          className="rounded-xl border p-3.5 text-xs flex items-start gap-2.5"
          style={{
            backgroundColor: 'var(--warm-soft)',
            borderColor: 'var(--warm-border)',
            color: 'var(--warm)',
          }}
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <p dir="auto" className="leading-relaxed">
            {chunk.content}
          </p>
        </div>
      ) : (
        <p
          dir="auto"
          onMouseUp={onMouseUp}
          className="text-[15px] leading-[1.8] whitespace-pre-wrap"
          style={{ color: 'var(--ink-primary)' }}
        >
          {segments.map((seg, idx) => {
            if (!seg.highlightId || !seg.color) {
              return <span key={idx}>{seg.text}</span>;
            }
            const st = HIGHLIGHT_STYLES[seg.color];
            return (
              <mark
                key={`${seg.highlightId}-${idx}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onClickPaintedHighlight(seg.highlightId!);
                }}
                title="Click to inspect highlight in Notes"
                className="rounded px-0.5 py-0.5 cursor-pointer transition hover:opacity-85"
                style={{
                  backgroundColor: st.bg,
                  color: 'inherit',
                  borderBottom: `1.5px solid ${st.border}`,
                }}
              >
                {seg.text}
              </mark>
            );
          })}
        </p>
      )}

      {/* Organic Inline Saved Note Chips (visible right under the passage with 1-click Flashcard bridge) */}
      {chunkNotes.length > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="mt-3 pt-2.5 border-t space-y-1.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {chunkNotes.slice(0, 3).map((note) => {
            const inCards = note.sourceType === 'GlossaryTerm' || Boolean(note.inReviewQueue);
            const busy = togglingNoteId === note.id;
            return (
              <div
                key={note.id}
                className="flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => onOpenNoteInSplit(note.id)}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer hover:opacity-85"
                >
                  <NotebookPen className="h-3 w-3 shrink-0" style={{ color: 'var(--warm)' }} />
                  <span className="font-medium truncate" dir="auto" style={{ color: 'var(--ink-primary)' }}>
                    {note.title}
                  </span>
                  <span className="truncate hidden sm:inline" dir="auto" style={{ color: 'var(--ink-muted)' }}>
                    — {note.contentMarkdown.replace(/\s+/g, ' ').slice(0, 60)}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={busy || note.sourceType === 'GlossaryTerm'}
                  onClick={async () => {
                    setTogglingNoteId(note.id);
                    try {
                      await onToggleNoteFlashcard(note);
                    } finally {
                      setTogglingNoteId(null);
                    }
                  }}
                  title={
                    inCards
                      ? 'Scheduled in Flashcards review queue'
                      : 'Add this note directly to Flashcards'
                  }
                  className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] shrink-0 cursor-pointer transition disabled:opacity-60"
                  style={
                    inCards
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
                  {inCards ? <Check className="h-2.5 w-2.5" /> : <Layers className="h-2.5 w-2.5" />}
                  <span>{inCards ? 'In Flashcards' : '+ Flashcard'}</span>
                </button>
              </div>
            );
          })}
          {chunkNotes.length > 3 && (
            <button
              type="button"
              onClick={() => onOpenNoteInSplit(chunkNotes[3].id)}
              className="text-[11px] hover:underline cursor-pointer pl-1"
              style={{ color: 'var(--ink-muted)' }}
            >
              +{chunkNotes.length - 3} more note{chunkNotes.length - 3 === 1 ? '' : 's'} in Split Notes
            </button>
          )}
        </div>
      )}

      {/* Inline Composers / Stepped AI Slot */}
      {children}
    </article>
  );
}
