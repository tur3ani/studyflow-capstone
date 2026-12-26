import type { ReactNode } from 'react';
import {
  AlertTriangle,
  FileSearch,
  Highlighter,
  MessageCircleQuestion,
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
  noteCount: number;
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
  setRef: (el: HTMLElement | null) => void;
  children?: ReactNode;
}

export function PassageBlock({
  chunk,
  isSelected,
  isCitationHighlighted,
  chunkHighlights,
  noteCount,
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
  setRef,
  children,
}: PassageBlockProps) {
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
  const statusColor = isRecalled
    ? 'var(--sage)'
    : noteCount > 0 || hasHighlights
      ? 'var(--warm)'
      : 'transparent';

  return (
    <article
      ref={setRef}
      onClick={onSelect}
      onMouseUp={onMouseUp}
      className={`group rounded-2xl border p-5 transition relative ${
        isCitationHighlighted ? 'citation-pulse' : ''
      }`}
      style={{
        backgroundColor: isSelected ? 'var(--bg-surface)' : 'transparent',
        borderColor: isSelected ? 'var(--border-strong)' : 'var(--border-subtle)',
      }}
    >
      {/* Top Meta + Progressive Hover Actions */}
      <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          {statusColor !== 'transparent' && (
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{ backgroundColor: statusColor }}
              title={isRecalled ? 'Practiced in Active Recall' : 'Marked with notes or highlights'}
            />
          )}
          <span className="font-mono-tech text-[10px]" style={{ color: 'var(--ink-muted)' }}>
            #{chunk.chunkIndex}
          </span>
          {chunk.heading && (
            <span className="text-xs font-medium truncate" dir="auto" style={{ color: 'var(--ink-secondary)' }}>
              {chunk.heading}
            </span>
          )}
          {noteCount > 0 && (
            <span
              className="text-[10px] px-1.5 py-0.5 rounded-full font-mono-tech"
              style={{ backgroundColor: 'var(--warm-soft)', color: 'var(--warm)' }}
            >
              {noteCount} note{noteCount > 1 ? 's' : ''}
            </span>
          )}
        </div>

        {/* Hover / Active Action Bar */}
        <div
          className={`flex items-center gap-1 transition-opacity ${
            isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          {/* 4-Color Quick Highlight Dots */}
          <div
            className="inline-flex items-center gap-1 rounded-full border px-2 py-1"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
            title="Highlight passage"
          >
            <Highlighter className="h-3 w-3 mr-0.5" style={{ color: 'var(--ink-muted)' }} />
            {HIGHLIGHT_SWATCHES.map((sw) => (
              <button
                key={sw.key}
                type="button"
                title={sw.label}
                onClick={() => onQuickHighlight(sw.key)}
                className="h-2.5 w-2.5 rounded-full cursor-pointer transition-transform hover:scale-125"
                style={{ backgroundColor: sw.dot }}
              />
            ))}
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
            title={`Open original PDF at page ${chunk.pageNumber}`}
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
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent)',
              }}
            >
              <Sparkles className="h-3 w-3" />
              <span>Ask AI</span>
            </button>
          )}

          {canUseClassmateProbe && !chunk.needsOcr && (
            <button
              type="button"
              onClick={() => onOpenAi('classmate')}
              title="Teach this passage to a simulated classmate who asks follow-up questions"
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: 'var(--sage-soft)',
                borderColor: 'var(--sage-border)',
                color: 'var(--sage)',
              }}
            >
              <MessageCircleQuestion className="h-3 w-3" />
              <span>Classmate</span>
            </button>
          )}
        </div>
      </div>

      {/* OCR Warning or Inline Highlighted Passage Content */}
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

      {/* Inline Composers / Stepped AI Slot */}
      {children}
    </article>
  );
}
