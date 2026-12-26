import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Columns2,
  Eye,
  ExternalLink,
  FileSearch,
  Layers,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Plus,
  Save,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { StudyNoteDto } from '../types/models';
import { parseSafeMarkdownBlocks, type InlineSpan } from '../utils/markdownPreview';
import { HIGHLIGHT_SWATCHES } from './reader/PassageBlock';

interface NotesViewProps {
  notes: StudyNoteDto[];
  activeDocumentId: string | null;
  initialSelectedNoteId?: string | null;
  onCreateStandaloneNote?: (title: string, content: string) => Promise<StudyNoteDto | null>;
  onUpdateNote: (
    noteId: string,
    title: string,
    content: string,
    version: number,
    extra?: { tags?: string[]; inReviewQueue?: boolean }
  ) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onJumpToSource: (note: StudyNoteDto, openPdf: boolean) => Promise<void>;
  onOpenSplitWithReader: () => void;
  onOpenFlashcards?: () => void;
}

function renderInlineSpans(spans: InlineSpan[]) {
  return spans.map((sp, i) => {
    if (sp.kind === 'bold') return <strong key={i}>{sp.text}</strong>;
    if (sp.kind === 'italic') return <em key={i}>{sp.text}</em>;
    if (sp.kind === 'code') {
      return (
        <code
          key={i}
          className="font-mono-tech text-[12px] px-1.5 py-0.5 rounded"
          style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--accent)' }}
        >
          {sp.text}
        </code>
      );
    }
    return <span key={i}>{sp.text}</span>;
  });
}

export function NotesView({
  notes,
  activeDocumentId,
  initialSelectedNoteId,
  onCreateStandaloneNote,
  onUpdateNote,
  onDeleteNote,
  onJumpToSource,
  onOpenSplitWithReader,
  onOpenFlashcards,
}: NotesViewProps) {
  const [query, setQuery] = useState('');
  const [onlyCurrentDoc, setOnlyCurrentDoc] = useState(false);
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(
    initialSelectedNoteId ?? notes[0]?.id ?? null
  );

  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editTags, setEditTags] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState('');
  const [editInReviewQueue, setEditInReviewQueue] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingCard, setTogglingCard] = useState(false);
  const [creatingNote, setCreatingNote] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [listCollapsed, setListCollapsed] = useState(false);

  useEffect(() => {
    if (initialSelectedNoteId) {
      setSelectedNoteId(initialSelectedNoteId);
    }
  }, [initialSelectedNoteId]);

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const n of notes) {
      for (const t of n.tags ?? []) {
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (onlyCurrentDoc && activeDocumentId && n.documentId !== activeDocumentId) {
        return false;
      }
      if (activeTagFilter && !(n.tags ?? []).includes(activeTagFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.contentMarkdown.toLowerCase().includes(q) ||
        (n.tags ?? []).some((t) => t.toLowerCase().includes(q)) ||
        (n.documentTitle?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [notes, query, onlyCurrentDoc, activeDocumentId, activeTagFilter]);

  const selectedNote = useMemo(
    () => filteredNotes.find((n) => n.id === selectedNoteId) ?? filteredNotes[0] ?? null,
    [filteredNotes, selectedNoteId]
  );

  useEffect(() => {
    if (selectedNote) {
      setEditTitle(selectedNote.title);
      setEditContent(selectedNote.contentMarkdown);
      setEditTags(selectedNote.tags ?? []);
      setEditInReviewQueue(Boolean(selectedNote.inReviewQueue));
      setNewTagInput('');
      setSavedToast(false);
    }
  }, [selectedNote?.id, selectedNote?.version]);

  const tagsChanged =
    selectedNote !== null &&
    JSON.stringify(editTags) !== JSON.stringify(selectedNote.tags ?? []);

  const isDirty =
    selectedNote !== null &&
    (editTitle !== selectedNote.title ||
      editContent !== selectedNote.contentMarkdown ||
      tagsChanged ||
      editInReviewQueue !== Boolean(selectedNote.inReviewQueue));

  const handleSave = async () => {
    if (!selectedNote || !editTitle.trim()) return;
    setSaving(true);
    try {
      await onUpdateNote(
        selectedNote.id,
        editTitle.trim(),
        editContent,
        selectedNote.version,
        { tags: editTags, inReviewQueue: editInReviewQueue }
      );
      setSavedToast(true);
    } finally {
      setSaving(false);
    }
  };

  const handleAddTag = () => {
    const clean = newTagInput.trim().replace(/^#/, '').toLowerCase().slice(0, 32);
    if (!clean || editTags.includes(clean) || editTags.length >= 12) {
      setNewTagInput('');
      return;
    }
    setEditTags((prev) => [...prev, clean]);
    setNewTagInput('');
    setSavedToast(false);
  };

  const previewBlocks = useMemo(
    () => (viewMode === 'preview' ? parseSafeMarkdownBlocks(editContent) : []),
    [viewMode, editContent]
  );

  const handleCreateNewNote = async () => {
    if (!onCreateStandaloneNote) return;
    setCreatingNote(true);
    try {
      const created = await onCreateStandaloneNote('Untitled Study Note', 'Write your key concept or takeaway here...');
      if (created) {
        setSelectedNoteId(created.id);
        setViewMode('edit');
      }
    } finally {
      setCreatingNote(false);
    }
  };

  const handleToggleFlashcardsImmediate = async () => {
    if (!selectedNote || selectedNote.sourceType === 'GlossaryTerm') return;
    const nextVal = !editInReviewQueue;
    setEditInReviewQueue(nextVal);
    setTogglingCard(true);
    try {
      await onUpdateNote(
        selectedNote.id,
        editTitle.trim() || selectedNote.title,
        editContent,
        selectedNote.version,
        { tags: editTags, inReviewQueue: nextVal }
      );
      setSavedToast(true);
    } catch {
      setEditInReviewQueue(!nextVal);
    } finally {
      setTogglingCard(false);
    }
  };

  if (notes.length === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
        <NotebookPen className="h-8 w-8 mb-3" style={{ color: 'var(--warm)' }} />
        <h2 className="font-editorial text-2xl font-medium">Your notebook is empty</h2>
        <p className="text-xs mt-2 max-w-md leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          Highlight phrases or write margin notes while reading a lecture, or start a standalone note below.
          Every lecture note stays anchored to its exact source page.
        </p>
        {onCreateStandaloneNote && (
          <button
            type="button"
            disabled={creatingNote}
            onClick={() => void handleCreateNewNote()}
            className="btn-iris mt-5 inline-flex items-center gap-1.5 px-5 py-2 text-xs uppercase cursor-pointer disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{creatingNote ? 'Creating...' : 'New Note'}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 flex min-h-0 overflow-hidden">
      {/* Left Master List (collapsible + compact width so the editor stays wide and readable) */}
      {!listCollapsed && (
        <aside
          className="w-56 xl:w-64 shrink-0 border-r flex flex-col"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
        <div className="p-3 border-b space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-1.5">
            <div
              className="flex-1 flex items-center gap-2 rounded-xl border px-2.5 py-1.5 min-w-0"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ink-muted)' }} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter notes..."
                className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none"
                style={{ color: 'var(--ink-primary)' }}
              />
            </div>

            {onCreateStandaloneNote && (
              <button
                type="button"
                disabled={creatingNote}
                onClick={() => void handleCreateNewNote()}
                title="New note"
                className="btn-iris p-2 shrink-0 cursor-pointer disabled:opacity-50"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {allTags.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              <button
                type="button"
                onClick={() => setActiveTagFilter(null)}
                className="px-2 py-0.5 rounded-full text-[10px] cursor-pointer"
                style={
                  activeTagFilter === null
                    ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 }
                    : { backgroundColor: 'var(--bg-surface)', color: 'var(--ink-muted)' }
                }
              >
                All
              </button>
              {allTags.slice(0, 8).map(([tag, count]) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveTagFilter((cur) => (cur === tag ? null : tag))}
                  className="px-2 py-0.5 rounded-full text-[10px] cursor-pointer"
                  style={
                    activeTagFilter === tag
                      ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 }
                      : { backgroundColor: 'var(--bg-surface)', color: 'var(--ink-secondary)' }
                  }
                >
                  #{tag} ({count})
                </button>
              ))}
            </div>
          )}

          {activeDocumentId && (
            <div className="flex items-center justify-between gap-2 px-1">
              <label
                className="flex items-center gap-1.5 text-[11px] cursor-pointer select-none"
                style={{ color: 'var(--ink-secondary)' }}
              >
                <input
                  type="checkbox"
                  checked={onlyCurrentDoc}
                  onChange={(e) => setOnlyCurrentDoc(e.target.checked)}
                />
                Active lecture only
              </label>
              <button
                type="button"
                onClick={onOpenSplitWithReader}
                className="inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer"
                style={{ color: 'var(--accent)' }}
              >
                <Columns2 className="h-3 w-3" />
                Split w/ Reader
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredNotes.map((note) => {
            const active = selectedNote?.id === note.id;
            const swatch = HIGHLIGHT_SWATCHES.find((s) => s.key === note.highlightColor);
            return (
              <button
                key={note.id}
                type="button"
                onClick={() => setSelectedNoteId(note.id)}
                className="w-full text-left rounded-xl p-3 transition cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                }}
              >
                <div className="flex items-center gap-1.5">
                  {swatch && (
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: swatch.dot }}
                    />
                  )}
                  <div
                    dir={note.language === 'ar' ? 'rtl' : 'ltr'}
                    className="text-xs font-semibold truncate flex-1"
                  >
                    {note.title}
                  </div>
                </div>
                <p
                  dir={note.language === 'ar' ? 'rtl' : 'ltr'}
                  className="text-[11px] line-clamp-2 mt-1 leading-relaxed"
                  style={{ color: 'var(--ink-secondary)' }}
                >
                  {note.contentMarkdown}
                </p>
                <div
                  className="mt-2 flex items-center justify-between gap-2 text-[10px]"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  <span className="truncate max-w-[155px]">
                    {note.documentTitle ?? 'General Note'}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {(note.sourceType === 'GlossaryTerm' || note.inReviewQueue) && (
                      <span style={{ color: 'var(--sage)' }} title="Included in Flashcards Review Queue">
                        <Layers className="h-3 w-3" />
                      </span>
                    )}
                    {note.sourcePageNumber && (
                      <span className="font-mono-tech">p.{note.sourcePageNumber}</span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>
      )}

      {/* Right Editorial Note Editor / Preview */}
      {selectedNote ? (
        <main className="flex-1 flex flex-col min-w-0 overflow-y-auto px-5 lg:px-8 py-6">
          <div className="max-w-3xl mx-auto w-full space-y-5">
            {/* Top Bar: List Toggle + Source Anchor + Edit/Preview + Instant Flashcards Bridge + Save */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setListCollapsed((v) => !v)}
                  title={listCollapsed ? 'Show notes list' : 'Expand editor (hide notes list)'}
                  className="p-1.5 rounded-lg border cursor-pointer shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  {listCollapsed ? <PanelLeftOpen className="h-3.5 w-3.5" /> : <PanelLeftClose className="h-3.5 w-3.5" />}
                </button>
              {selectedNote.documentId ? (
                <div
                  className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs min-w-0"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                    color: 'var(--accent)',
                  }}
                >
                  <span className="font-mono-tech text-[11px] shrink-0">
                    p.{selectedNote.sourcePageNumber ?? 1}
                    {selectedNote.chunkIndex ? ` · #${selectedNote.chunkIndex}` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => void onJumpToSource(selectedNote, false)}
                    className="inline-flex items-center gap-1 underline font-medium cursor-pointer whitespace-nowrap"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Passage
                  </button>
                  <button
                    type="button"
                    onClick={() => void onJumpToSource(selectedNote, true)}
                    className="inline-flex items-center gap-1 underline font-medium cursor-pointer whitespace-nowrap"
                  >
                    <FileSearch className="h-3 w-3" />
                    Source
                  </button>
                </div>
              ) : (
                <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                  Standalone Note
                </span>
              )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {/* Edit / Preview Switcher */}
                <div
                  className="inline-flex rounded-xl border p-0.5 text-[11px]"
                  style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('edit')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer"
                    style={
                      viewMode === 'edit'
                        ? { backgroundColor: 'var(--bg-surface)', color: 'var(--ink-primary)' }
                        : { color: 'var(--ink-muted)' }
                    }
                  >
                    <PenLine className="h-3 w-3" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('preview')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer"
                    style={
                      viewMode === 'preview'
                        ? { backgroundColor: 'var(--bg-surface)', color: 'var(--ink-primary)' }
                        : { color: 'var(--ink-muted)' }
                    }
                  >
                    <Eye className="h-3 w-3" />
                    Preview
                  </button>
                </div>

                {/* Instant Flashcard Opt-In Toggle + Organic Practice Bridge */}
                {selectedNote.sourceType !== 'GlossaryTerm' && (
                  <button
                    type="button"
                    disabled={togglingCard}
                    onClick={() => void handleToggleFlashcardsImmediate()}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap disabled:opacity-50"
                    style={
                      editInReviewQueue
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
                    <Layers className="h-3 w-3" />
                    {editInReviewQueue ? 'In Flashcards' : 'Add to Flashcards'}
                  </button>
                )}

                {(editInReviewQueue || selectedNote.sourceType === 'GlossaryTerm') && onOpenFlashcards && (
                  <button
                    type="button"
                    onClick={onOpenFlashcards}
                    className="inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent-border)',
                      color: 'var(--accent)',
                    }}
                  >
                    <span>Practice</span>
                    <ArrowRight className="h-3 w-3" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={!isDirty || saving}
                  onClick={() => void handleSave()}
                  className="btn-iris inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs cursor-pointer disabled:opacity-40 whitespace-nowrap"
                  style={savedToast ? { backgroundColor: 'var(--sage)' } : undefined}
                >
                  {savedToast ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
                  {saving ? 'Saving...' : savedToast ? 'Saved' : 'Save'}
                </button>

                <button
                  type="button"
                  onClick={() => void onDeleteNote(selectedNote.id)}
                  title="Delete note"
                  className="p-1.5 rounded-xl border transition cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Editable Title */}
            <input
              type="text"
              dir={selectedNote.language === 'ar' ? 'rtl' : 'ltr'}
              value={editTitle}
              onChange={(e) => {
                setEditTitle(e.target.value);
                setSavedToast(false);
              }}
              className="w-full bg-transparent font-editorial text-3xl font-medium focus:outline-none border-b pb-3"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--ink-primary)',
              }}
            />

            {/* Tags Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              <Tag className="h-3.5 w-3.5 mr-0.5" style={{ color: 'var(--ink-muted)' }} />
              {editTags.map((t) => (
                <span
                  key={t}
                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  #{t}
                  <button
                    type="button"
                    onClick={() => {
                      setEditTags((prev) => prev.filter((item) => item !== t));
                      setSavedToast(false);
                    }}
                    className="cursor-pointer hover:opacity-75"
                  >
                    <X className="h-2.5 w-2.5" />
                  </button>
                </span>
              ))}
              <div className="inline-flex items-center gap-1">
                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="+ add tag"
                  className="w-24 bg-transparent text-[11px] px-2 py-0.5 rounded-full border focus:outline-none"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--ink-primary)' }}
                />
                {newTagInput.trim() && (
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="p-0.5 rounded-full cursor-pointer"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Body: Edit Markdown OR Safe Rendered Preview */}
            {viewMode === 'edit' ? (
              <textarea
                rows={18}
                dir={selectedNote.language === 'ar' ? 'rtl' : 'ltr'}
                value={editContent}
                onChange={(e) => {
                  setEditContent(e.target.value);
                  setSavedToast(false);
                }}
                className="w-full bg-transparent text-sm leading-[1.9] focus:outline-none resize-none"
                style={{ color: 'var(--ink-primary)' }}
              />
            ) : (
              <div
                dir={selectedNote.language === 'ar' ? 'rtl' : 'auto'}
                className="space-y-4 py-2 text-sm leading-[1.9]"
              >
                {previewBlocks.length === 0 ? (
                  <p style={{ color: 'var(--ink-muted)' }}>Nothing to preview yet.</p>
                ) : (
                  previewBlocks.map((block, idx) => {
                    if (block.kind === 'heading') {
                      const cls =
                        block.level === 1
                          ? 'font-editorial text-2xl'
                          : block.level === 2
                            ? 'font-editorial text-xl'
                            : 'text-base font-semibold';
                      return (
                        <div key={idx} className={cls}>
                          {renderInlineSpans(block.spans)}
                        </div>
                      );
                    }
                    if (block.kind === 'list') {
                      return (
                        <ul key={idx} className="list-disc pl-5 space-y-1.5">
                          {block.items.map((item, li) => (
                            <li key={li}>{renderInlineSpans(item)}</li>
                          ))}
                        </ul>
                      );
                    }
                    if (block.kind === 'blockquote') {
                      return (
                        <blockquote
                          key={idx}
                          className="border-l-2 pl-4 py-1 italic"
                          style={{
                            borderColor: 'var(--accent)',
                            color: 'var(--ink-secondary)',
                          }}
                        >
                          {renderInlineSpans(block.spans)}
                        </blockquote>
                      );
                    }
                    return <p key={idx}>{renderInlineSpans(block.spans)}</p>;
                  })
                )}
              </div>
            )}
          </div>
        </main>
      ) : (
        <div className="flex-1 flex items-center justify-center text-xs" style={{ color: 'var(--ink-muted)' }}>
          Select a note to read or edit.
        </div>
      )}
    </div>
  );
}
