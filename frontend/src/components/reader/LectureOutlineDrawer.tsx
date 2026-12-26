import { useMemo } from 'react';
import { BookOpen, X } from 'lucide-react';
import type { DocumentChunkDto } from '../../types/models';

interface LectureOutlineDrawerProps {
  chunks: DocumentChunkDto[];
  selectedChunkId: string | null;
  highlightedChunkIds: Set<string>;
  notedChunkIds: Set<string>;
  recalledChunkIds: Set<string>;
  embedded?: boolean;
  onSelectChunk: (chunkId: string, pageNumber: number) => void;
  onClose: () => void;
}

export function LectureOutlineDrawer({
  chunks,
  selectedChunkId,
  highlightedChunkIds,
  notedChunkIds,
  recalledChunkIds,
  embedded = false,
  onSelectChunk,
  onClose,
}: LectureOutlineDrawerProps) {
  const byPage = useMemo(() => {
    const map = new Map<number, DocumentChunkDto[]>();
    for (const c of chunks) {
      const list = map.get(c.pageNumber) ?? [];
      list.push(c);
      map.set(c.pageNumber, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [chunks]);

  return (
    <aside
      className={embedded ? 'flex-1 flex flex-col min-h-0' : 'w-64 shrink-0 border-r flex flex-col min-h-0'}
      style={{
        backgroundColor: 'var(--bg-sidebar)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div
        className="px-3.5 py-2.5 border-b flex items-center justify-between"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
          <BookOpen className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
          <span>Lecture Outline</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          title="Close outline"
          className="p-1 rounded-md cursor-pointer hover:opacity-80"
          style={{ color: 'var(--ink-muted)' }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        {byPage.map(([page, pageChunks]) => (
          <div key={page} className="space-y-1">
            <div className="px-2 text-[10px] font-mono-tech uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
              Page {page}
            </div>
            {pageChunks.map((c) => {
              const active = c.id === selectedChunkId;
              const isRecalled = recalledChunkIds.has(c.id);
              const isTouched = notedChunkIds.has(c.id) || highlightedChunkIds.has(c.id);
              const dotColor = isRecalled
                ? 'var(--sage)'
                : isTouched
                  ? 'var(--warm)'
                  : 'var(--border-strong)';

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectChunk(c.id, c.pageNumber)}
                  className="w-full text-left px-2.5 py-1.5 rounded-xl text-[11px] transition cursor-pointer flex items-start gap-2"
                  style={{
                    backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                    color: active ? 'var(--ink-primary)' : 'var(--ink-secondary)',
                    border: active ? '1px solid var(--border-subtle)' : '1px solid transparent',
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full mt-1.5 shrink-0"
                    style={{ backgroundColor: dotColor }}
                    title={
                      isRecalled
                        ? 'Recalled'
                        : isTouched
                          ? 'Noted or highlighted'
                          : 'Unread / untouched'
                    }
                  />
                  <span className="line-clamp-2 leading-snug" dir="auto">
                    {c.heading || c.content.slice(0, 60)}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div
        className="px-3 py-2 border-t flex items-center gap-3 text-[10px]"
        style={{ borderColor: 'var(--border-subtle)', color: 'var(--ink-muted)' }}
      >
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--sage)' }} />
          Recalled
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: 'var(--warm)' }} />
          Marked
        </span>
      </div>
    </aside>
  );
}
