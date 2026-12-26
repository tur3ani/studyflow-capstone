import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Copy,
  FileSearch,
  GitBranch,
  GripVertical,
  Highlighter,
  Layers,
  ListTree,
  Loader2,
  Maximize2,
  Minimize2,
  NotebookPen,
  PenLine,
  Plus,
  Save,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAiPreferences } from '../context/AiPreferencesContext';
import type {
  DocumentChunkDto,
  DocumentDetailDto,
  HelpLevel,
  HighlightColor,
  StudyNoteDto,
  StudySessionDto,
} from '../types/models';
import { LectureOutlineDrawer } from './reader/LectureOutlineDrawer';
import { HIGHLIGHT_SWATCHES, PassageBlock } from './reader/PassageBlock';
import { SteppedAiPanel } from './reader/SteppedAiPanel';
import { extractFirstSentence, resolveHighlightOffsets } from '../utils/highlightSegments';

export type ReaderSplitMode = 'none' | 'notes' | 'pdf';

interface GlossaryEntry {
  term: string;
  definition?: string;
  chunkId: string;
  pageNumber: number;
  fromAi?: boolean;
}

interface FloatingSelection {
  text: string;
  chunk: DocumentChunkDto;
  start?: number;
  end?: number;
  x: number;
  y: number;
}

type InlineManualKind = 'Manual' | 'StoryMode' | 'GlossaryTerm';

export interface SaveNotePayload {
  chunk: DocumentChunkDto;
  title: string;
  contentMarkdown: string;
  sourcePageNumber: number;
  language: string;
  sourceType?: string;
  tags?: string[];
  highlightColor?: HighlightColor | null;
  highlightQuote?: string | null;
  highlightStart?: number | null;
  highlightEnd?: number | null;
  inReviewQueue?: boolean;
}

interface ReaderViewProps {
  document: DocumentDetailDto | null;
  notes: StudyNoteDto[];
  sessions: StudySessionDto[];
  defaultLanguage: 'ar' | 'en';
  selectedChunkId: string | null;
  highlightedChunkId: string | null;
  splitMode: ReaderSplitMode;
  pdfViewPage: number;
  zenMode: boolean;
  guidedHeaderSlot?: ReactNode;
  guidedOverlaySlot?: ReactNode;
  returnContextBanner?: { label: string; detail?: string } | null;
  onDismissReturnBanner?: () => void;
  hasActiveGuidedSession?: boolean;
  dueFlashcardsCount?: number;
  onOpenWrapUp?: () => void;
  onStartRecallFromReader?: (chunkIds: string[]) => void;
  onOpenFlashcardsFromReader?: () => void;
  onOpenMindMapFromReader?: () => void;
  onToggleZen: () => void;
  onSelectChunk: (chunk: DocumentChunkDto) => void;
  onChangeSplitMode: (mode: ReaderSplitMode, page?: number) => void;
  onOpenPdfAtPage: (pageNumber: number) => void;
  onTriggerUpload: () => void;
  onSaveNote: (payload: SaveNotePayload) => Promise<void>;
  onUpdateNote: (
    noteId: string,
    title: string,
    content: string,
    version: number,
    extra?: { tags?: string[]; inReviewQueue?: boolean }
  ) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onJumpToChunk: (chunkId: string, openPdfPage?: number) => void;
  onHelpLevelUsed: (level: HelpLevel) => void;
  onSaveTurningPoint: (payload: {
    chunkId: string;
    pageNumber: number;
    beforeText: string;
    afterText: string;
  }) => Promise<void>;
  onNotify: (message: string) => void;
}

export function ReaderView({
  document: doc,
  notes,
  sessions,
  defaultLanguage,
  selectedChunkId,
  highlightedChunkId,
  splitMode,
  pdfViewPage,
  zenMode,
  guidedHeaderSlot,
  guidedOverlaySlot,
  returnContextBanner,
  onDismissReturnBanner,
  hasActiveGuidedSession,
  dueFlashcardsCount = 0,
  onOpenWrapUp,
  onStartRecallFromReader,
  onOpenFlashcardsFromReader,
  onOpenMindMapFromReader,
  onToggleZen,
  onSelectChunk,
  onChangeSplitMode,
  onOpenPdfAtPage,
  onTriggerUpload,
  onSaveNote,
  onUpdateNote,
  onDeleteNote,
  onJumpToChunk,
  onHelpLevelUsed,
  onSaveTurningPoint,
  onNotify,
}: ReaderViewProps) {
  const { canUseAiExplain, canUseAiHints, canUseClassmateProbe } = useAiPreferences();

  const [outlineOpen, setOutlineOpen] = useState(false);
  const [selectedPageFilter, setSelectedPageFilter] = useState<number | 'all'>('all');

  // Cached original file Blob per document + fresh object URL per page jump (or plain text for .txt/.md)
  const pdfBlobRef = useRef<{ docId: string; blob: Blob } | null>(null);
  const [pdfIframeSrc, setPdfIframeSrc] = useState<string | null>(null);
  const [plainSourceText, setPlainSourceText] = useState<string | null>(null);
  const [pdfRenderNonce, setPdfRenderNonce] = useState(0);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  // Resizable right split pane width
  const [splitPercent, setSplitPercent] = useState(42);
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  // Non-AI inline annotation composer
  const [manualComposeChunkId, setManualComposeChunkId] = useState<string | null>(null);
  const [manualKind, setManualKind] = useState<InlineManualKind>('Manual');
  const [manualTitle, setManualTitle] = useState('');
  const [manualBody, setManualBody] = useState('');
  const [manualTags, setManualTags] = useState('');
  const [savingManual, setSavingManual] = useState(false);

  // Stepped AI panel state
  const [activeAiPanel, setActiveAiPanel] = useState<{
    chunkId: string;
    tab: 'ai' | 'classmate';
    term?: string;
  } | null>(null);
  const [aiGlossary, setAiGlossary] = useState<GlossaryEntry[]>([]);

  // Split Notes pane state
  const [showQuickNote, setShowQuickNote] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBody, setQuickBody] = useState('');
  const [savingQuickNote, setSavingQuickNote] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editNoteTitle, setEditNoteTitle] = useState('');
  const [editNoteBody, setEditNoteBody] = useState('');
  const [notesFilter, setNotesFilter] = useState<'all' | 'highlights' | 'glossary'>('all');
  const [focusedSplitNoteId, setFocusedSplitNoteId] = useState<string | null>(null);

  // Floating text-selection popover
  const [floatingSel, setFloatingSel] = useState<FloatingSelection | null>(null);

  const chunkRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (!canUseAiExplain) {
      setActiveAiPanel(null);
    }
  }, [canUseAiExplain]);

  useEffect(() => {
    setSelectedPageFilter('all');
    setManualComposeChunkId(null);
    setActiveAiPanel(null);
    setAiGlossary([]);
    setFloatingSel(null);
    setFocusedSplitNoteId(null);
    pdfBlobRef.current = null;
    setPdfIframeSrc(null);
    setPlainSourceText(null);
  }, [doc?.id]);

  // Prevent Outline + Right Split Pane from simultaneously crushing the reading column on standard laptop widths
  useEffect(() => {
    if (splitMode !== 'none' && outlineOpen && window.innerWidth < 1536) {
      setOutlineOpen(false);
    }
  }, [splitMode, outlineOpen]);

  useEffect(() => {
    if (!highlightedChunkId) return;
    setSelectedPageFilter('all');
    const t = setTimeout(() => {
      chunkRefs.current[highlightedChunkId]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }, 90);
    return () => clearTimeout(t);
  }, [highlightedChunkId, doc?.id]);

  const isPdfDoc = Boolean(doc?.originalFileName.toLowerCase().endsWith('.pdf'));

  // Load original source blob once per document: PDF embeds at #page=N, TXT/MD renders cleanly as readable text
  useEffect(() => {
    if (!doc || splitMode !== 'pdf') return;

    let cancelled = false;
    let createdObjectUrl: string | null = null;

    const renderBlob = async (blob: Blob) => {
      if (isPdfDoc) {
        createdObjectUrl = URL.createObjectURL(blob);
        const targetPage = Math.max(1, pdfViewPage);
        setPdfIframeSrc(`${createdObjectUrl}#page=${targetPage}&view=FitH`);
        setPlainSourceText(null);
        setPdfRenderNonce((n) => n + 1);
        setPdfError(null);
      } else {
        const text = await blob.text();
        if (cancelled) return;
        setPdfIframeSrc(null);
        setPlainSourceText(text);
        setPdfError(null);
      }
    };

    if (pdfBlobRef.current && pdfBlobRef.current.docId === doc.id) {
      void renderBlob(pdfBlobRef.current.blob);
    } else {
      setPdfLoading(true);
      setPdfError(null);
      api
        .fetchDocumentBlob(doc.id)
        .then(async (blob) => {
          if (cancelled) return;
          pdfBlobRef.current = { docId: doc.id, blob };
          await renderBlob(blob);
        })
        .catch((err) => {
          if (!cancelled) {
            setPdfError(err instanceof Error ? err.message : 'Failed to load original source file');
          }
        })
        .finally(() => {
          if (!cancelled) setPdfLoading(false);
        });
    }

    return () => {
      cancelled = true;
      if (createdObjectUrl) URL.revokeObjectURL(createdObjectUrl);
    };
  }, [doc?.id, doc?.originalFileName, isPdfDoc, splitMode, pdfViewPage]);

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!draggingRef.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      const fromRight = rect.right - e.clientX;
      setSplitPercent(Math.min(64, Math.max(28, (fromRight / rect.width) * 100)));
    };
    const onUp = () => {
      draggingRef.current = false;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  useEffect(() => {
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-selection-toolbar="true"]')) {
        setFloatingSel(null);
      }
    };
    window.addEventListener('mousedown', onMouseDown);
    return () => window.removeEventListener('mousedown', onMouseDown);
  }, []);

  const activeChunk = useMemo(
    () => doc?.chunks.find((c) => c.id === selectedChunkId) ?? doc?.chunks[0] ?? null,
    [doc, selectedChunkId]
  );

  const docNotes = useMemo(
    () => notes.filter((n) => !doc || n.documentId === doc.id),
    [notes, doc]
  );

  const highlightsByChunk = useMemo(() => {
    const map = new Map<string, StudyNoteDto[]>();
    for (const n of docNotes) {
      if (n.sourceType === 'Highlight' && n.chunkId) {
        const list = map.get(n.chunkId) ?? [];
        list.push(n);
        map.set(n.chunkId, list);
      }
    }
    return map;
  }, [docNotes]);

  const notesByChunk = useMemo(() => {
    const map = new Map<string, StudyNoteDto[]>();
    for (const n of docNotes) {
      if (n.sourceType !== 'Highlight' && n.chunkId) {
        const list = map.get(n.chunkId) ?? [];
        list.push(n);
        map.set(n.chunkId, list);
      }
    }
    return map;
  }, [docNotes]);

  const highlightedChunkIds = useMemo(() => new Set(highlightsByChunk.keys()), [highlightsByChunk]);
  const notedChunkIds = useMemo(() => new Set(notesByChunk.keys()), [notesByChunk]);

  const recalledChunkIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of sessions) {
      if (s.documentId === doc?.id && s.recallText?.trim()) {
        for (const id of s.selectedChunkIds) set.add(id);
        if (s.lastChunkId) set.add(s.lastChunkId);
      }
    }
    return set;
  }, [sessions, doc?.id]);

  const filteredSplitNotes = useMemo(() => {
    if (notesFilter === 'highlights') return docNotes.filter((n) => n.sourceType === 'Highlight');
    if (notesFilter === 'glossary') return docNotes.filter((n) => n.sourceType === 'GlossaryTerm');
    return docNotes;
  }, [docNotes, notesFilter]);

  const glossaryEntries = useMemo<GlossaryEntry[]>(() => {
    const manualTerms: GlossaryEntry[] = docNotes
      .filter((n) => n.sourceType === 'GlossaryTerm' && n.chunkId)
      .map((n) => ({
        term: n.title,
        definition: n.contentMarkdown,
        chunkId: n.chunkId!,
        pageNumber: n.sourcePageNumber ?? 1,
        fromAi: false,
      }));
    if (!canUseAiExplain) return manualTerms;
    const seen = new Set(manualTerms.map((g) => g.term.toLowerCase()));
    const combined = [...manualTerms];
    for (const item of aiGlossary) {
      if (!seen.has(item.term.toLowerCase())) {
        seen.add(item.term.toLowerCase());
        combined.push(item);
      }
    }
    return combined;
  }, [docNotes, aiGlossary, canUseAiExplain]);

  const availablePages = useMemo(() => {
    if (!doc) return [];
    return Array.from(new Set(doc.chunks.map((c) => c.pageNumber))).sort((a, b) => a - b);
  }, [doc]);

  const visibleChunks = useMemo(() => {
    if (!doc) return [];
    return selectedPageFilter === 'all'
      ? doc.chunks
      : doc.chunks.filter((c) => c.pageNumber === selectedPageFilter);
  }, [doc, selectedPageFilter]);

  const openManualComposer = (
    chunk: DocumentChunkDto,
    kind: InlineManualKind = 'Manual',
    prefillQuote?: string
  ) => {
    onSelectChunk(chunk);
    setActiveAiPanel(null);
    setManualComposeChunkId(chunk.id);
    setManualKind(kind);
    setManualTags('');
    setFloatingSel(null);

    if (kind === 'GlossaryTerm') {
      setManualTitle(prefillQuote ?? '');
      setManualBody('');
    } else if (kind === 'StoryMode') {
      setManualTitle(`1-Line Summary · Page ${chunk.pageNumber}`);
      setManualBody('');
    } else {
      const sectionLabel = chunk.heading || extractFirstSentence(chunk.content, 52) || `Page ${chunk.pageNumber}`;
      setManualTitle(
        prefillQuote
          ? `${prefillQuote.slice(0, 48)} (p.${chunk.pageNumber})`
          : sectionLabel
      );
      setManualBody(
        prefillQuote
          ? `> "${prefillQuote}"\n\n**What I make of it:** \n\n**I could use this when:** `
          : ''
      );
    }
  };

  const handleQuickHighlight = async (
    chunk: DocumentChunkDto,
    color: HighlightColor,
    selectedQuote?: string,
    start?: number,
    end?: number
  ) => {
    setFloatingSel(null);
    const quoteText = selectedQuote?.trim() || extractFirstSentence(chunk.content, 220);
    const offsets = resolveHighlightOffsets(chunk.content, quoteText, start, end);

    const existingCount = (highlightsByChunk.get(chunk.id) ?? []).length;

    await onSaveNote({
      chunk,
      title: selectedQuote
        ? `Highlight: ${selectedQuote.slice(0, 48)}`
        : `Highlight · ${chunk.heading || `Passage #${chunk.chunkIndex}`}`,
      contentMarkdown: `> ${quoteText}`,
      sourcePageNumber: chunk.pageNumber,
      language: /[\u0600-\u06FF]/.test(quoteText) ? 'ar' : 'en',
      sourceType: 'Highlight',
      highlightColor: color,
      highlightQuote: quoteText,
      highlightStart: offsets.start,
      highlightEnd: offsets.end,
    });

    if (existingCount >= 5) {
      onNotify('6+ highlights on this passage — try writing one short takeaway in your own words.');
    }
  };

  const handleSaveManualInline = async (chunk: DocumentChunkDto) => {
    if (!manualTitle.trim() || !manualBody.trim()) return;
    const parsedTags = manualTags
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    setSavingManual(true);
    try {
      await onSaveNote({
        chunk,
        title: manualTitle.trim(),
        contentMarkdown: manualBody.trim(),
        sourcePageNumber: chunk.pageNumber,
        language: /[\u0600-\u06FF]/.test(manualBody) ? 'ar' : 'en',
        sourceType: manualKind,
        tags: parsedTags.length > 0 ? parsedTags : undefined,
        inReviewQueue: manualKind === 'GlossaryTerm',
      });
      setManualComposeChunkId(null);
      setManualTitle('');
      setManualBody('');
      setManualTags('');
    } finally {
      setSavingManual(false);
    }
  };

  const handlePassageMouseUp = (chunk: DocumentChunkDto) => {
    const sel = window.getSelection();
    const text = sel?.toString().trim();
    if (!sel || !text || text.length < 2 || text.length > 260) return;
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    const idx = chunk.content.indexOf(text);
    setFloatingSel({
      text,
      chunk,
      start: idx >= 0 ? idx : undefined,
      end: idx >= 0 ? idx + text.length : undefined,
      x: Math.min(window.innerWidth - 280, Math.max(24, rect.left + rect.width / 2)),
      y: Math.max(64, rect.top - 52),
    });
  };

  const handleGlossaryTermsDiscovered = (terms: string[], chunk: DocumentChunkDto) => {
    setAiGlossary((prev) => {
      const existing = new Set(prev.map((g) => g.term.toLowerCase()));
      const additions: GlossaryEntry[] = [];
      for (const t of terms) {
        if (!existing.has(t.toLowerCase())) {
          existing.add(t.toLowerCase());
          additions.push({ term: t, chunkId: chunk.id, pageNumber: chunk.pageNumber, fromAi: true });
        }
      }
      return [...additions, ...prev].slice(0, 12);
    });
  };

  if (!doc) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-10 text-center">
        <div
          className="h-14 w-14 rounded-2xl border flex items-center justify-center mb-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--accent)',
          }}
        >
          <FileSearch className="h-6 w-6" />
        </div>
        <h2 className="font-editorial text-2xl font-medium">No lecture open yet</h2>
        <p className="text-xs mt-2 max-w-md leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
          Import a lecture file (PDF, TXT, or Markdown) or pick one from the sidebar to read,
          highlight inline, build your own glossary &amp; margin notes, and check the original source side by side.
        </p>
        <button
          type="button"
          onClick={onTriggerUpload}
          className="btn-iris mt-5 px-5 py-2 text-xs uppercase cursor-pointer"
        >
          Import Lecture
        </button>
      </div>
    );
  }

  const currentContextPage =
    selectedPageFilter !== 'all' ? selectedPageFilter : (activeChunk?.pageNumber ?? 1);

  return (
    <div ref={splitContainerRef} className="flex-1 flex min-h-0 overflow-hidden relative">
      {/* Floating Text-Selection Toolbar */}
      {floatingSel && (
        <div
          data-selection-toolbar="true"
          className="fixed z-40 -translate-x-1/2 flex items-center gap-1 rounded-full border px-2.5 py-1.5 shadow-xl"
          style={{
            left: `${floatingSel.x}px`,
            top: `${floatingSel.y}px`,
            backgroundColor: 'var(--ink-primary)',
            color: 'var(--bg-canvas)',
            borderColor: 'var(--border-strong)',
          }}
        >
          {/* 4-color inline highlight swatches */}
          <span className="inline-flex items-center gap-1 px-1">
            <Highlighter className="h-3 w-3 opacity-75" />
            {HIGHLIGHT_SWATCHES.map((sw) => (
              <button
                key={sw.key}
                type="button"
                title={sw.label}
                onClick={() =>
                  void handleQuickHighlight(
                    floatingSel.chunk,
                    sw.key,
                    floatingSel.text,
                    floatingSel.start,
                    floatingSel.end
                  )
                }
                className="h-3 w-3 rounded-full cursor-pointer transition-transform hover:scale-125 border border-black/20"
                style={{ backgroundColor: sw.dot }}
              />
            ))}
          </span>

          <span className="opacity-25">|</span>

          <button
            type="button"
            onClick={() => openManualComposer(floatingSel.chunk, 'Manual', floatingSel.text)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium hover:opacity-85 cursor-pointer"
          >
            <PenLine className="h-3 w-3" />
            Note
          </button>

          <span className="opacity-25">|</span>

          <button
            type="button"
            onClick={() => openManualComposer(floatingSel.chunk, 'GlossaryTerm', floatingSel.text)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium hover:opacity-85 cursor-pointer"
          >
            <Layers className="h-3 w-3" />
            Card
          </button>

          {canUseAiExplain && (
            <>
              <span className="opacity-25">|</span>
              <button
                type="button"
                onClick={() => {
                  const sel = floatingSel;
                  setFloatingSel(null);
                  setManualComposeChunkId(null);
                  onSelectChunk(sel.chunk);
                  setActiveAiPanel({ chunkId: sel.chunk.id, tab: 'ai', term: sel.text });
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-medium hover:opacity-85 cursor-pointer"
                style={{ color: '#c4b5fd' }}
              >
                <Sparkles className="h-3 w-3" />
                Ask AI
              </button>
            </>
          )}

          <span className="opacity-25">|</span>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(floatingSel.text);
              setFloatingSel(null);
              onNotify('Copied quote to clipboard');
            }}
            className="p-1 rounded-full hover:opacity-85 cursor-pointer"
            title="Copy selected text"
          >
            <Copy className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Zen Mode Floating Exit (bottom-right so it never blocks Split Notes header buttons) */}
      {zenMode && (
        <button
          type="button"
          onClick={onToggleZen}
          className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium shadow-md cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
            color: 'var(--ink-primary)',
          }}
        >
          <Minimize2 className="h-3.5 w-3.5" />
          Exit Zen Desk
        </button>
      )}

      {/* Collapsible Lecture Outline Drawer (Bird's-Eye View) */}
      {outlineOpen && !zenMode && (
        <LectureOutlineDrawer
          chunks={doc.chunks}
          selectedChunkId={selectedChunkId}
          highlightedChunkIds={highlightedChunkIds}
          notedChunkIds={notedChunkIds}
          recalledChunkIds={recalledChunkIds}
          onSelectChunk={(chunkId) => {
            setSelectedPageFilter('all');
            onJumpToChunk(chunkId);
          }}
          onClose={() => setOutlineOpen(false)}
        />
      )}

      {/* Primary Reading Column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Compact Reader Toolbar */}
        {!zenMode && (
          <div
            className="px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  const next = !outlineOpen;
                  setOutlineOpen(next);
                  if (next && splitMode !== 'none' && window.innerWidth < 1536) {
                    onChangeSplitMode('none');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer transition whitespace-nowrap shrink-0"
                style={
                  outlineOpen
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
                <ListTree className="h-3.5 w-3.5" />
                <span>Outline</span>
              </button>

              {availablePages.length > 1 && (
                <select
                  value={selectedPageFilter === 'all' ? 'all' : String(selectedPageFilter)}
                  onChange={(e) =>
                    setSelectedPageFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))
                  }
                  className="rounded-xl border px-2.5 py-1.5 text-[11px] font-mono-tech focus:outline-none cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <option value="all">All pages ({availablePages.length})</option>
                  {availablePages.map((p) => (
                    <option key={p} value={p}>
                      Page {p}
                    </option>
                  ))}
                </select>
              )}

              <span className="text-[11px] truncate hidden lg:inline" dir="auto" style={{ color: 'var(--ink-muted)' }}>
                {doc.chunks.length} passage{doc.chunks.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onChangeSplitMode(splitMode === 'notes' ? 'none' : 'notes')}
                className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                style={
                  splitMode === 'notes'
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
                <NotebookPen className="h-3.5 w-3.5" />
                <span>Split Notes ({docNotes.length})</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  splitMode === 'pdf'
                    ? onChangeSplitMode('none')
                    : onOpenPdfAtPage(currentContextPage)
                }
                className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                style={
                  splitMode === 'pdf'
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
                <FileSearch className="h-3.5 w-3.5" />
                <span>{isPdfDoc ? 'Original PDF' : 'Original Source'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleZen}
                title="Zen reading mode"
                className="p-1.5 rounded-xl border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--ink-muted)',
                }}
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Guided Session Header Slot (Start card or active Session Bar — ONLY when guidedSessions enabled) */}
        {guidedHeaderSlot}

        {/* Guided Session Overlay Slot (e.g., Wrap-Up view with text hidden) OR Reading Stream */}
        {guidedOverlaySlot ? (
          guidedOverlaySlot
        ) : (
          <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-8">
            <div className="max-w-3xl mx-auto space-y-6">
              {/* Dismissible Return Plan / Open Question Context Strip when arriving from Home Dashboard */}
              {returnContextBanner && (
                <div
                  className="rounded-2xl border px-4 py-3 flex items-start justify-between gap-3"
                  style={{
                    backgroundColor: 'var(--warm-soft)',
                    borderColor: 'var(--warm-border)',
                  }}
                >
                  <div className="text-xs space-y-0.5 min-w-0">
                    <div className="font-semibold" style={{ color: 'var(--warm)' }}>
                      {returnContextBanner.label}
                    </div>
                    {returnContextBanner.detail && (
                      <div dir="auto" style={{ color: 'var(--ink-primary)' }}>
                        {returnContextBanner.detail}
                      </div>
                    )}
                  </div>
                  {onDismissReturnBanner && (
                    <button
                      type="button"
                      onClick={onDismissReturnBanner}
                      className="p-1 rounded-md cursor-pointer shrink-0"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Lecture Title & Glossary Ribbon */}
              <header className="space-y-3 pb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="eyebrow-spark">Study Reader</span>
                  <span className="font-mono-tech text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                    {doc.pageCount} page{doc.pageCount === 1 ? '' : 's'} · {docNotes.filter((n) => n.sourceType !== 'Highlight').length} note{docNotes.filter((n) => n.sourceType !== 'Highlight').length === 1 ? '' : 's'} · {highlightedChunkIds.size} highlighted
                  </span>
                </div>
                <h1 className="font-editorial text-3xl sm:text-4xl" dir="auto">
                  {doc.title}
                </h1>

                {glossaryEntries.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    <span className="text-[10px] uppercase tracking-wider mr-1" style={{ color: 'var(--ink-muted)' }}>
                      Glossary:
                    </span>
                    {glossaryEntries.slice(0, 10).map((g) => (
                      <button
                        key={`${g.term}-${g.chunkId}`}
                        type="button"
                        onClick={() => onJumpToChunk(g.chunkId)}
                        title={g.definition || `Jump to p.${g.pageNumber}`}
                        className="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] cursor-pointer"
                        style={{
                          backgroundColor: g.fromAi ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          borderColor: g.fromAi ? 'var(--accent-border)' : 'var(--border-subtle)',
                          color: g.fromAi ? 'var(--accent)' : 'var(--ink-secondary)',
                        }}
                      >
                        <Tag className="h-2.5 w-2.5" />
                        <span>{g.term}</span>
                      </button>
                    ))}
                  </div>
                )}
              </header>

              {/* Passages grouped with page dividers */}
              <div className="space-y-4">
                {visibleChunks.map((chunk, idx) => {
                  const prevPage = idx > 0 ? visibleChunks[idx - 1].pageNumber : null;
                  const showPageDivider = prevPage !== chunk.pageNumber;
                  const isManualOpen = manualComposeChunkId === chunk.id;
                  const isAiOpen = activeAiPanel?.chunkId === chunk.id;

                  return (
                    <div key={chunk.id} className="space-y-3">
                      {showPageDivider && (
                        <div className="flex items-center gap-3 pt-2">
                          <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                          <button
                            type="button"
                            onClick={() => onOpenPdfAtPage(chunk.pageNumber)}
                            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[10px] font-mono-tech uppercase tracking-wider cursor-pointer hover:opacity-85"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--ink-muted)',
                            }}
                          >
                            <BookOpen className="h-2.5 w-2.5" />
                            Page {chunk.pageNumber} · {isPdfDoc ? 'Open PDF' : 'Original Source'}
                          </button>
                          <div className="h-px flex-1" style={{ backgroundColor: 'var(--border-subtle)' }} />
                        </div>
                      )}

                      <PassageBlock
                        chunk={chunk}
                        isSelected={selectedChunkId === chunk.id}
                        isCitationHighlighted={highlightedChunkId === chunk.id}
                        chunkHighlights={highlightsByChunk.get(chunk.id) ?? []}
                        chunkNotes={notesByChunk.get(chunk.id) ?? []}
                        isRecalled={recalledChunkIds.has(chunk.id)}
                        canUseAiExplain={canUseAiExplain}
                        canUseClassmateProbe={canUseClassmateProbe}
                        onSelect={() => onSelectChunk(chunk)}
                        onMouseUp={() => handlePassageMouseUp(chunk)}
                        onQuickHighlight={(color) => void handleQuickHighlight(chunk, color)}
                        onOpenManualNote={() => openManualComposer(chunk, 'Manual')}
                        onOpenPdfPage={() => onOpenPdfAtPage(chunk.pageNumber)}
                        onOpenAi={(initialTab) => {
                          setManualComposeChunkId(null);
                          onSelectChunk(chunk);
                          setActiveAiPanel({ chunkId: chunk.id, tab: initialTab });
                        }}
                        onClickPaintedHighlight={(noteId) => {
                          setFocusedSplitNoteId(noteId);
                          setNotesFilter('highlights');
                          onChangeSplitMode('notes');
                        }}
                        onOpenNoteInSplit={(noteId) => {
                          setFocusedSplitNoteId(noteId);
                          setNotesFilter('all');
                          onChangeSplitMode('notes');
                        }}
                        onToggleNoteFlashcard={async (note) => {
                          const nextVal = !note.inReviewQueue;
                          await onUpdateNote(note.id, note.title, note.contentMarkdown, note.version, {
                            tags: note.tags,
                            inReviewQueue: nextVal,
                          });
                          onNotify(nextVal ? 'Added to Flashcards queue' : 'Removed from Flashcards queue');
                        }}
                        setRef={(el) => {
                          chunkRefs.current[chunk.id] = el;
                        }}
                      >
                        {/* Inline Non-AI Composer */}
                        {isManualOpen && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mt-4 rounded-2xl border p-4 space-y-3"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                {(
                                  [
                                    ['Manual', 'Margin Note'],
                                    ['StoryMode', '1-Line Summary'],
                                    ['GlossaryTerm', 'Flashcard / Term'],
                                  ] as const
                                ).map(([k, label]) => (
                                  <button
                                    key={k}
                                    type="button"
                                    onClick={() => setManualKind(k)}
                                    className="px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer"
                                    style={
                                      manualKind === k
                                        ? { backgroundColor: 'var(--accent)', color: '#ffffff' }
                                        : { backgroundColor: 'var(--bg-surface)', color: 'var(--ink-secondary)' }
                                    }
                                  >
                                    {label}
                                  </button>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() => setManualComposeChunkId(null)}
                                className="p-1 cursor-pointer"
                                style={{ color: 'var(--ink-muted)' }}
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <input
                              type="text"
                              dir="auto"
                              value={manualTitle}
                              onChange={(e) => setManualTitle(e.target.value)}
                              placeholder={
                                manualKind === 'GlossaryTerm'
                                  ? 'Term or flashcard front (question)...'
                                  : 'Note title...'
                              }
                              className="w-full rounded-xl border px-3 py-2 text-xs font-medium focus:outline-none"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--ink-primary)',
                              }}
                            />

                            <textarea
                              rows={manualKind === 'StoryMode' ? 2 : 4}
                              dir="auto"
                              value={manualBody}
                              onChange={(e) => setManualBody(e.target.value)}
                              placeholder={
                                manualKind === 'GlossaryTerm'
                                  ? 'Definition or answer in your own words...'
                                  : 'Write your own takeaway (Markdown supported)...'
                              }
                              className="w-full rounded-xl border px-3 py-2 text-xs focus:outline-none"
                              style={{
                                backgroundColor: 'var(--bg-canvas)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--ink-primary)',
                              }}
                            />

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <input
                                type="text"
                                value={manualTags}
                                onChange={(e) => setManualTags(e.target.value)}
                                placeholder="Tags (comma-separated, e.g. exam, core)"
                                className="flex-1 min-w-[180px] rounded-xl border px-3 py-1.5 text-[11px] focus:outline-none"
                                style={{
                                  backgroundColor: 'var(--bg-canvas)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--ink-primary)',
                                }}
                              />
                              <button
                                type="button"
                                disabled={savingManual || !manualTitle.trim() || !manualBody.trim()}
                                onClick={() => void handleSaveManualInline(chunk)}
                                className="btn-iris inline-flex items-center gap-1.5 px-4 py-1.5 text-[11px] cursor-pointer disabled:opacity-50"
                              >
                                <Save className="h-3 w-3" />
                                <span>{savingManual ? 'Saving...' : 'Save'}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Stepped AI & Classmate Panel */}
                        {isAiOpen && canUseAiExplain && (
                          <SteppedAiPanel
                            key={`${chunk.id}-${activeAiPanel.tab}-${activeAiPanel.term ?? ''}`}
                            chunk={chunk}
                            initialTab={activeAiPanel.tab}
                            initialTerm={activeAiPanel.term}
                            defaultLanguage={defaultLanguage}
                            canUseSteppedHints={canUseAiHints}
                            canUseClassmateProbe={canUseClassmateProbe}
                            onClose={() => setActiveAiPanel(null)}
                            onHelpLevelUsed={onHelpLevelUsed}
                            onSaveTurningPoint={onSaveTurningPoint}
                            onSaveNote={(payload) => onSaveNote(payload)}
                            onJumpToReference={(cid) => onJumpToChunk(cid)}
                            onGlossaryTermsDiscovered={handleGlossaryTermsDiscovered}
                            onNotify={onNotify}
                          />
                        )}
                      </PassageBlock>
                    </div>
                  );
                })}
              </div>

              {/* Organic End-of-Lecture Bridge: invites the natural next step based on what you actually did */}
              {!zenMode && visibleChunks.length > 0 && (
                <section
                  className="mt-8 rounded-3xl border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="space-y-1">
                    <div className="eyebrow-spark">
                      {hasActiveGuidedSession
                        ? 'Ready to close this focus block?'
                        : notedChunkIds.size > 0 || highlightedChunkIds.size > 0
                          ? 'Lock in what you marked'
                          : 'Finished reading?'}
                    </div>
                    <h3 className="font-editorial text-2xl">
                      {hasActiveGuidedSession
                        ? 'Wrap up & test what stuck'
                        : notedChunkIds.size > 0 || highlightedChunkIds.size > 0
                          ? `Try closed-book recall on the ${new Set([...notedChunkIds, ...highlightedChunkIds]).size} passage${new Set([...notedChunkIds, ...highlightedChunkIds]).size === 1 ? '' : 's'} you touched`
                          : 'Turn passive reading into active recall'}
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                      {hasActiveGuidedSession
                        ? 'Hide the text, write a quick summary from memory, and pick when to return.'
                        : 'Testing yourself right after reading builds far stronger retention than rereading.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {hasActiveGuidedSession && onOpenWrapUp ? (
                      <button
                        type="button"
                        onClick={onOpenWrapUp}
                        className="btn-iris inline-flex items-center gap-1.5 px-5 py-2.5 text-xs uppercase cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Wrap Up Session</span>
                      </button>
                    ) : onStartRecallFromReader ? (
                      <button
                        type="button"
                        onClick={() => {
                          const touched = Array.from(new Set([...notedChunkIds, ...highlightedChunkIds]));
                          onStartRecallFromReader(
                            touched.length > 0 ? touched : doc.chunks.slice(0, 4).map((c) => c.id)
                          );
                        }}
                        className="btn-iris inline-flex items-center gap-1.5 px-5 py-2.5 text-xs uppercase cursor-pointer"
                      >
                        <Brain className="h-3.5 w-3.5" />
                        <span>Active Recall</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : null}

                    {dueFlashcardsCount > 0 && onOpenFlashcardsFromReader && (
                      <button
                        type="button"
                        onClick={onOpenFlashcardsFromReader}
                        className="inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-medium cursor-pointer"
                        style={{
                          backgroundColor: 'var(--sage-soft)',
                          borderColor: 'var(--sage-border)',
                          color: 'var(--sage)',
                        }}
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>{dueFlashcardsCount} due card{dueFlashcardsCount === 1 ? '' : 's'}</span>
                      </button>
                    )}

                    {onOpenMindMapFromReader && (
                      <button
                        type="button"
                        onClick={onOpenMindMapFromReader}
                        className="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs cursor-pointer"
                        style={{
                          backgroundColor: 'var(--bg-canvas)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--ink-secondary)',
                        }}
                      >
                        <GitBranch className="h-3.5 w-3.5" />
                        <span>Concept Map</span>
                      </button>
                    )}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Resizable Drag Divider + Right Split Pane (Notes OR Original PDF) */}
      {splitMode !== 'none' && (
        <>
          <div
            onMouseDown={() => {
              draggingRef.current = true;
              document.body.style.cursor = 'col-resize';
            }}
            title="Drag to resize split pane"
            className="w-1.5 shrink-0 flex items-center justify-center cursor-col-resize border-x hover:opacity-100 opacity-70 transition"
            style={{
              backgroundColor: 'var(--bg-sidebar)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <GripVertical className="h-3.5 w-3.5" style={{ color: 'var(--ink-muted)' }} />
          </div>

          <aside
            style={{
              width: `${splitPercent}%`,
              backgroundColor: 'var(--bg-sidebar)',
            }}
            className="shrink-0 flex flex-col min-h-0 overflow-hidden"
          >
            {splitMode === 'pdf' ? (
              <div className="flex-1 flex flex-col min-h-0">
                <div
                  className="px-4 py-2.5 border-b flex items-center justify-between text-xs"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="font-mono-tech text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                    {isPdfDoc ? `Original PDF · Page ${pdfViewPage}` : `Original Source · ${doc.originalFileName}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeSplitMode('none')}
                    className="p-1 rounded-md cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {pdfLoading ? (
                  <div className="flex-1 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--ink-muted)' }}>
                    <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent)' }} />
                    Loading original source...
                  </div>
                ) : pdfError ? (
                  <div className="p-6 text-xs" style={{ color: 'var(--danger)' }}>
                    {pdfError}
                  </div>
                ) : pdfIframeSrc ? (
                  <iframe
                    key={`${doc.id}-${pdfViewPage}-${pdfRenderNonce}`}
                    src={pdfIframeSrc}
                    title={`Original PDF Page ${pdfViewPage}`}
                    className="flex-1 w-full border-0 bg-white"
                  />
                ) : plainSourceText !== null ? (
                  <div className="flex-1 overflow-y-auto p-5">
                    <pre
                      dir="auto"
                      className="text-xs leading-relaxed whitespace-pre-wrap font-sans"
                      style={{ color: 'var(--ink-primary)' }}
                    >
                      {plainSourceText}
                    </pre>
                  </div>
                ) : null}
              </div>
            ) : (
              /* Split Notes Pane */
              <div className="flex-1 flex flex-col min-h-0">
                <div
                  className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-1">
                    {(['all', 'highlights', 'glossary'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setNotesFilter(f)}
                        className="px-2.5 py-1 rounded-full text-[11px] capitalize cursor-pointer"
                        style={
                          notesFilter === f
                            ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 }
                            : { color: 'var(--ink-muted)' }
                        }
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowQuickNote((v) => !v)}
                      title="Quick note on current passage"
                      className="p-1.5 rounded-lg cursor-pointer"
                      style={{ color: 'var(--accent)' }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeSplitMode('none')}
                      className="p-1.5 rounded-lg cursor-pointer"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {showQuickNote && activeChunk && (
                  <div className="p-3 border-b space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
                    <input
                      type="text"
                      dir="auto"
                      value={quickTitle}
                      onChange={(e) => setQuickTitle(e.target.value)}
                      placeholder={`Note title (p.${activeChunk.pageNumber})...`}
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                    <textarea
                      rows={3}
                      dir="auto"
                      value={quickBody}
                      onChange={(e) => setQuickBody(e.target.value)}
                      placeholder="Write your note..."
                      className="w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none"
                      style={{
                        backgroundColor: 'var(--bg-canvas)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--ink-primary)',
                      }}
                    />
                    <button
                      type="button"
                      disabled={savingQuickNote || !quickTitle.trim() || !quickBody.trim()}
                      onClick={async () => {
                        setSavingQuickNote(true);
                        try {
                          await onSaveNote({
                            chunk: activeChunk,
                            title: quickTitle.trim(),
                            contentMarkdown: quickBody.trim(),
                            sourcePageNumber: activeChunk.pageNumber,
                            language: /[\u0600-\u06FF]/.test(quickBody) ? 'ar' : 'en',
                            sourceType: 'Manual',
                          });
                          setQuickTitle('');
                          setQuickBody('');
                          setShowQuickNote(false);
                        } finally {
                          setSavingQuickNote(false);
                        }
                      }}
                      className="btn-iris px-3.5 py-1 text-[11px] cursor-pointer disabled:opacity-50"
                    >
                      {savingQuickNote ? 'Saving...' : 'Save Note'}
                    </button>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                  {filteredSplitNotes.length === 0 ? (
                    <div className="text-center py-10 text-xs" style={{ color: 'var(--ink-muted)' }}>
                      No items in this view yet. Highlight text or add a margin note while reading.
                    </div>
                  ) : (
                    filteredSplitNotes.map((note) => {
                      const isEditing = editingNoteId === note.id;
                      const isFocused = focusedSplitNoteId === note.id;
                      const swatch = HIGHLIGHT_SWATCHES.find((s) => s.key === note.highlightColor);

                      return (
                        <div
                          key={note.id}
                          className="rounded-2xl border p-3.5 space-y-2 transition"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: isFocused ? 'var(--accent-border)' : 'var(--border-subtle)',
                          }}
                        >
                          {isEditing ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                dir="auto"
                                value={editNoteTitle}
                                onChange={(e) => setEditNoteTitle(e.target.value)}
                                className="w-full rounded-lg border px-2.5 py-1 text-xs font-medium"
                                style={{
                                  backgroundColor: 'var(--bg-canvas)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--ink-primary)',
                                }}
                              />
                              <textarea
                                rows={3}
                                dir="auto"
                                value={editNoteBody}
                                onChange={(e) => setEditNoteBody(e.target.value)}
                                className="w-full rounded-lg border px-2.5 py-1 text-xs"
                                style={{
                                  backgroundColor: 'var(--bg-canvas)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--ink-primary)',
                                }}
                              />
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onUpdateNote(
                                      note.id,
                                      editNoteTitle.trim() || note.title,
                                      editNoteBody,
                                      note.version
                                    );
                                    setEditingNoteId(null);
                                  }}
                                  className="btn-iris inline-flex items-center gap-1 px-3 py-1 text-[10px] cursor-pointer"
                                >
                                  <Check className="h-3 w-3" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteId(null)}
                                  className="text-[11px] cursor-pointer"
                                  style={{ color: 'var(--ink-muted)' }}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {swatch && (
                                    <span
                                      className="h-2 w-2 rounded-full shrink-0"
                                      style={{ backgroundColor: swatch.dot }}
                                    />
                                  )}
                                  <span className="text-xs font-semibold truncate" dir="auto">
                                    {note.title}
                                  </span>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingNoteId(note.id);
                                      setEditNoteTitle(note.title);
                                      setEditNoteBody(note.contentMarkdown);
                                    }}
                                    className="p-1 rounded cursor-pointer hover:opacity-80"
                                    style={{ color: 'var(--ink-muted)' }}
                                  >
                                    <PenLine className="h-3 w-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void onDeleteNote(note.id)}
                                    className="p-1 rounded cursor-pointer hover:opacity-80"
                                    style={{ color: 'var(--ink-muted)' }}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>

                              <p
                                dir={note.language === 'ar' ? 'rtl' : 'ltr'}
                                className="text-xs whitespace-pre-wrap leading-relaxed"
                                style={{ color: 'var(--ink-secondary)' }}
                              >
                                {note.contentMarkdown}
                              </p>

                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[10px]" style={{ color: 'var(--ink-muted)' }}>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span>{note.sourceType}</span>
                                  {note.tags?.map((t) => (
                                    <span
                                      key={t}
                                      className="px-1.5 py-0.5 rounded-full"
                                      style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--ink-secondary)' }}
                                    >
                                      #{t}
                                    </span>
                                  ))}
                                </div>
                                {note.chunkId && (
                                  <button
                                    type="button"
                                    onClick={() => onJumpToChunk(note.chunkId!)}
                                    className="font-mono-tech underline cursor-pointer"
                                    style={{ color: 'var(--accent)' }}
                                  >
                                    p.{note.sourcePageNumber ?? 1}
                                  </button>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </aside>
        </>
      )}
    </div>
  );
}
