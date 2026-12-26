import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Home,
  LifeBuoy,
  Maximize2,
  Moon,
  PanelLeftOpen,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { api } from './api/client';
import { AuthPage } from './components/AuthPage';
import { CommandPalette } from './components/CommandPalette';
import { DashboardHome } from './components/DashboardHome';
import { NotesView } from './components/NotesView';
import { ReaderView, type SaveNotePayload } from './components/ReaderView';
import { RightStudioRail, type RightToolKind } from './components/RightStudioRail';
import { FocusToolPanel } from './components/reader/FocusToolPanel';
import { GuidedSessionWrapUp } from './components/reader/GuidedSessionWrapUp';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TechniquesView, type TechniqueKind } from './components/TechniquesView';
import { useAiPreferences } from './context/AiPreferencesContext';
import { useAuth } from './context/AuthContext';
import { useTheme } from './context/ThemeContext';
import { resolveProjectLoadTarget, type PendingDeepLink } from './utils/deepLink';
import type {
  CalendarEntryDto,
  ContinueStudyingDto,
  DashboardResponse,
  DocumentDetailDto,
  DocumentSummaryDto,
  HealthResponse,
  HelpLevel,
  InsightPointDto,
  OpenQuestionDto,
  ParkedThoughtDto,
  ProjectSummaryDto,
  StudyNoteDto,
  StudySessionDto,
  TurningPointDto,
  TurningPointSummaryDto,
  UpdateProfileRequest,
} from './types/models';

type AppView = 'dashboard' | 'settings' | 'course';
type LectureTab = 'reader' | 'notes' | 'techniques';

export default function App() {
  const { user, loading: authLoading, updateProfile, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { canUseGuidedSessions, canUseAiExplain } = useAiPreferences();

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);

  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const [documents, setDocuments] = useState<DocumentSummaryDto[]>([]);
  const [selectedDocument, setSelectedDocument] = useState<DocumentDetailDto | null>(null);
  const [uploading, setUploading] = useState(false);

  const [notes, setNotes] = useState<StudyNoteDto[]>([]);
  const [sessions, setSessions] = useState<StudySessionDto[]>([]);

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [lectureTab, setLectureTab] = useState<LectureTab>('reader');
  const [initialTechnique, setInitialTechnique] = useState<TechniqueKind>('recall');

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [zenMode, setZenMode] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  const [selectedChunkId, setSelectedChunkId] = useState<string | null>(null);
  const [highlightedChunkId, setHighlightedChunkId] = useState<string | null>(null);
  const [splitMode, setSplitMode] = useState<RightToolKind>('none');
  const [pdfViewPage, setPdfViewPage] = useState<number>(1);
  const [focusedNoteId, setFocusedNoteId] = useState<string | null>(null);
  const [wrapUpSession, setWrapUpSession] = useState<StudySessionDto | null>(null);
  const [returnContextBanner, setReturnContextBanner] = useState<{ label: string; detail?: string } | null>(null);
  const [preselectedRecallChunkIds, setPreselectedRecallChunkIds] = useState<string[]>([]);

  const [toast, setToast] = useState<{ text: string; tone: 'info' | 'error' } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingDeepLinkRef = useRef<PendingDeepLink | null>(null);
  const trackingSessionPromisesRef = useRef<Map<string, Promise<StudySessionDto | null>>>(new Map());
  const chunkPatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((text: string, tone: 'info' | 'error' = 'info') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  // Global keyboard shortcuts: Ctrl/Cmd+K for Command Palette, Escape for Zen Mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === 'Escape' && !paletteOpen && zenMode) {
        setZenMode(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paletteOpen, zenMode]);

  useEffect(() => {
    api.health().then(setHealth).catch(() => {});
  }, []);

  const refreshDashboard = useCallback(async () => {
    try {
      const data = await api.getDashboard();
      setDashboard(data);
    } catch {
      // Ignore silent refresh failures
    }
  }, []);

  const refreshProjects = useCallback(async () => {
    const list = await api.listProjects();
    setProjects(list);
    setSelectedProjectId((current) => {
      if (current && list.some((p) => p.id === current)) return current;
      return list[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    if (!user) {
      setDashboard(null);
      setProjects([]);
      setSelectedProjectId(null);
      setDocuments([]);
      setSelectedDocument(null);
      setNotes([]);
      setSessions([]);
      return;
    }

    refreshProjects().catch((err) =>
      notify(err instanceof Error ? err.message : 'Failed to load courses.', 'error')
    );
    void refreshDashboard();
  }, [user, refreshProjects, refreshDashboard, notify]);

  const loadProjectData = useCallback(async (projectId: string) => {
    const [docs, projectNotes, projectSessions] = await Promise.all([
      api.listDocuments(projectId),
      api.listNotes(projectId),
      api.listSessions(projectId),
    ]);
    setDocuments(docs);
    setNotes(projectNotes);
    setSessions(projectSessions);

    const target = resolveProjectLoadTarget(projectId, docs, pendingDeepLinkRef.current);
    if (target.consumedPending) {
      pendingDeepLinkRef.current = null;
    }

    if (target.documentId) {
      const detail = await api.getDocument(target.documentId);
      setSelectedDocument(detail);
      const resolvedChunk =
        target.chunkId && detail.chunks.some((c) => c.id === target.chunkId)
          ? target.chunkId
          : (detail.chunks[0]?.id ?? null);
      setSelectedChunkId(resolvedChunk);
      setHighlightedChunkId(target.consumedPending ? resolvedChunk : null);
      setPdfViewPage(target.pageNumber);
    } else {
      setSelectedDocument(null);
      setSelectedChunkId(null);
      setHighlightedChunkId(null);
      setPdfViewPage(1);
    }
    setSplitMode('none');
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;
    loadProjectData(selectedProjectId).catch((err) =>
      notify(err instanceof Error ? err.message : 'Failed to load course data.', 'error')
    );
  }, [selectedProjectId, loadProjectData, notify]);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId]
  );

  if (authLoading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center text-sm"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-muted)' }}
      >
        Opening your study studio...
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const handleSaveProfile = async (payload: UpdateProfileRequest) => {
    await updateProfile(payload);
    await refreshDashboard();
    notify('Profile & daily goal saved');
  };

  const handleUpdateDailyGoal = async (goalPoints: number) => {
    await updateProfile({
      displayName: user.displayName,
      preferredLanguage: user.preferredLanguage,
      dailyGoalPoints: goalPoints,
    });
    await refreshDashboard();
    notify(`Daily study goal updated to ${goalPoints} pts/day`);
  };

  const handleCreateProject = async (name: string, courseCode: string) => {
    const created = await api.createProject({ name, courseCode: courseCode || undefined });
    setProjects((prev) => [created, ...prev]);
    setSelectedProjectId(created.id);
    setActiveView('course');
    setLectureTab('reader');
    await refreshDashboard();
    notify(`Created course "${created.name}"`);
  };

  const handleUploadFile = async (file: File) => {
    if (!selectedProjectId) return;
    setUploading(true);
    try {
      const detail = await api.uploadDocument(selectedProjectId, file);
      const updatedDocs = await api.listDocuments(selectedProjectId);
      setDocuments(updatedDocs);
      setSelectedDocument(detail);
      setSelectedChunkId(detail.chunks[0]?.id ?? null);
      setSplitMode('none');
      setPdfViewPage(1);
      setActiveView('course');
      setLectureTab('reader');
      await Promise.all([refreshProjects(), refreshDashboard()]);
      notify(`Imported "${detail.title}" (${detail.chunks.length} passages)`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSelectDocument = async (documentId: string) => {
    try {
      setWrapUpSession(null);
      const detail = await api.getDocument(documentId);
      setSelectedDocument(detail);
      setSelectedChunkId(detail.chunks[0]?.id ?? null);
      setHighlightedChunkId(null);
      setSplitMode('none');
      setPdfViewPage(1);
      setActiveView('course');
      setLectureTab('reader');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not open lecture.', 'error');
    }
  };

  const handleReprocessDocument = async (documentId: string) => {
    if (!selectedProjectId) return;
    try {
      const detail = await api.reprocessDocument(documentId);
      setDocuments(await api.listDocuments(selectedProjectId));
      setSelectedDocument(detail);
      setSelectedChunkId(detail.chunks[0]?.id ?? null);
      await refreshDashboard();
      notify(`Reprocessed "${detail.title}"`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reprocessing failed.', 'error');
    }
  };

  const handleDeleteDocument = async (documentId: string) => {
    if (!selectedProjectId) return;
    await api.deleteDocument(documentId);
    const updatedDocs = await api.listDocuments(selectedProjectId);
    setDocuments(updatedDocs);
    if (selectedDocument?.id === documentId) {
      if (updatedDocs.length > 0) {
        const nextDetail = await api.getDocument(updatedDocs[0].id);
        setSelectedDocument(nextDetail);
        setSelectedChunkId(nextDetail.chunks[0]?.id ?? null);
      } else {
        setSelectedDocument(null);
        setSelectedChunkId(null);
      }
      setSplitMode('none');
    }
    await Promise.all([refreshProjects(), refreshDashboard()]);
    notify('Lecture removed');
  };

  const handleSaveNote = async (payload: SaveNotePayload) => {
    if (!selectedProjectId) return;
    const created = await api.createNote({
      projectId: selectedProjectId,
      documentId: payload.chunk.documentId,
      chunkId: payload.chunk.id,
      title: payload.title,
      contentMarkdown: payload.contentMarkdown,
      sourcePageNumber: payload.sourcePageNumber,
      language: payload.language,
      sourceType: payload.sourceType ?? 'Manual',
      tags: payload.tags,
      highlightColor: payload.highlightColor,
      highlightQuote: payload.highlightQuote,
      highlightStart: payload.highlightStart,
      highlightEnd: payload.highlightEnd,
      inReviewQueue: payload.inReviewQueue,
    });
    setNotes((prev) => [created, ...prev]);
    await Promise.all([refreshProjects(), refreshDashboard()]);
    const label =
      payload.sourceType === 'Highlight'
        ? `Highlighted on Page ${payload.sourcePageNumber}`
        : payload.sourceType === 'GlossaryTerm'
          ? `Added "${created.title}" to Glossary & Flashcards`
          : `Saved "${created.title}" (Page ${payload.sourcePageNumber})`;
    notify(label);
  };

  const handleUpdateNote = async (
    noteId: string,
    title: string,
    contentMarkdown: string,
    expectedVersion: number,
    extra?: { tags?: string[]; inReviewQueue?: boolean; memoryHook?: string | null }
  ) => {
    const updated = await api.updateNote(noteId, {
      title,
      contentMarkdown,
      expectedVersion,
      tags: extra?.tags,
      inReviewQueue: extra?.inReviewQueue,
      memoryHook: extra?.memoryHook,
    });
    setNotes((prev) => prev.map((n) => (n.id === noteId ? updated : n)));
    await refreshDashboard();
    notify('Note saved');
  };

  const handleDeleteNote = async (noteId: string) => {
    await api.deleteNote(noteId);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    await Promise.all([refreshProjects(), refreshDashboard()]);
    notify('Note deleted');
  };

  const handleJumpToNoteSource = async (note: StudyNoteDto, openPdf: boolean) => {
    if (!note.documentId) return;

    let targetDoc = selectedDocument;
    if (!targetDoc || targetDoc.id !== note.documentId) {
      targetDoc = await api.getDocument(note.documentId);
      setSelectedDocument(targetDoc);
    }

    if (note.chunkId) {
      setSelectedChunkId(note.chunkId);
      setHighlightedChunkId(note.chunkId);
    }

    if (openPdf) {
      setPdfViewPage(note.sourcePageNumber ?? 1);
      setSplitMode('pdf');
    }

    setActiveView('course');
    setLectureTab('reader');
  };

  const jumpToCourseDocument = async (
    projectId: string,
    documentId?: string | null,
    chunkId?: string | null,
    pageNumber?: number | null,
    targetTab: LectureTab = 'reader',
    targetTechnique: TechniqueKind = 'recall'
  ) => {
    setWrapUpSession(null);
    setInitialTechnique(targetTechnique);
    setActiveView('course');
    setLectureTab(targetTab);

    if (projectId !== selectedProjectId) {
      pendingDeepLinkRef.current = { projectId, documentId, chunkId, pageNumber };
      setSelectedProjectId(projectId);
      return;
    }

    if (documentId) {
      const detail =
        selectedDocument?.id === documentId
          ? selectedDocument
          : await api.getDocument(documentId);
      setSelectedDocument(detail);
      const targetChunk = chunkId ?? detail.chunks[0]?.id ?? null;
      setSelectedChunkId(targetChunk);
      setHighlightedChunkId(targetChunk);
      setPdfViewPage(pageNumber ?? 1);
    }
  };

  const handleJumpToInsight = async (insight: InsightPointDto) => {
    await jumpToCourseDocument(
      insight.projectId,
      insight.documentId,
      insight.chunkId,
      insight.pageNumber,
      'reader'
    );
  };

  const handleContinueStudying = async (item: ContinueStudyingDto) => {
    setReturnContextBanner(
      item.readingQuestion
        ? { label: 'Open reading question from your last session', detail: item.readingQuestion }
        : null
    );
    await jumpToCourseDocument(
      item.projectId,
      item.documentId,
      item.chunkId,
      item.pageNumber,
      'reader'
    );
  };

  const handleOpenDueReview = async (projectId: string) => {
    await jumpToCourseDocument(projectId, null, null, null, 'techniques', 'flashcards');
  };

  const handleJumpToCalendarEntry = async (entry: CalendarEntryDto) => {
    setReturnContextBanner({
      label: `Return Plan · ${entry.scheduledDate}`,
      detail: entry.cueText || entry.title,
    });
    await jumpToCourseDocument(
      entry.projectId,
      entry.documentId,
      entry.chunkId,
      1,
      'reader'
    );
  };

  const handleUpdateCalendarStatus = async (entryId: string, status: 'completed' | 'dismissed') => {
    await api.patchCalendarEntry(entryId, { status });
    await refreshDashboard();
    notify(status === 'completed' ? 'Return plan marked complete' : 'Return plan dismissed');
  };

  const handleJumpToOpenQuestion = async (oq: OpenQuestionDto) => {
    setReturnContextBanner({
      label: `Open Reading Question · Page ${oq.pageNumber}`,
      detail: oq.question,
    });
    await jumpToCourseDocument(oq.projectId, oq.documentId, oq.chunkId, oq.pageNumber, 'reader');
  };

  const handleJumpToTurningPoint = async (tp: TurningPointSummaryDto) => {
    setReturnContextBanner({
      label: 'Revisiting your Turning Point',
      detail: `${tp.beforeText} → ${tp.afterText}`,
    });
    await jumpToCourseDocument(tp.projectId, tp.documentId, tp.chunkId, tp.pageNumber, 'reader');
  };

  const handleCreateStandaloneNote = async (title: string, content: string): Promise<StudyNoteDto | null> => {
    if (!selectedProjectId) return null;
    const created = await api.createNote({
      projectId: selectedProjectId,
      documentId: selectedDocument?.id ?? null,
      chunkId: selectedChunkId ?? selectedDocument?.chunks[0]?.id ?? null,
      title,
      contentMarkdown: content,
      sourcePageNumber: selectedDocument?.chunks.find((c) => c.id === selectedChunkId)?.pageNumber ?? 1,
      language: user?.preferredLanguage === 'ar' ? 'ar' : 'en',
      sourceType: 'Manual',
    });
    setNotes((prev) => [created, ...prev]);
    await refreshDashboard();
    notify('Note created');
    return created;
  };

  const handleCreateSession = async (goal: string, selectedChunkIds: string[]) => {
    if (!selectedProjectId || !selectedDocument) {
      throw new Error('Select a lecture first.');
    }
    const created = await api.createSession({
      projectId: selectedProjectId,
      documentId: selectedDocument.id,
      mode: '3_steps',
      goal,
      selectedChunkIds,
    });
    setSessions((prev) => [created, ...prev]);
    await refreshDashboard();
    return created;
  };

  const handleSaveRecall = async (sessionId: string, recallText: string) => {
    const updated = await api.saveSessionRecall(sessionId, recallText);
    setSessions((prev) => prev.map((s) => (s.id === sessionId ? updated : s)));
    await refreshDashboard();
    notify('Independent recall saved (+3 heatmap pts)');
    return updated;
  };

  const ensureTrackingSessionForDoc = async (docId: string): Promise<StudySessionDto | null> => {
    if (!selectedProjectId) return null;
    const activeGuided = sessions.find(
      (s) => s.documentId === docId && s.mode === 'guided' && s.status !== 'Completed'
    );
    if (activeGuided) return activeGuided;

    const existingAssist = sessions.find(
      (s) => s.documentId === docId && s.mode === 'reader_assist' && s.status !== 'Completed'
    );
    if (existingAssist) return existingAssist;

    const inFlight = trackingSessionPromisesRef.current.get(docId);
    if (inFlight) return inFlight;

    const promise = api
      .createSession({
        projectId: selectedProjectId,
        documentId: docId,
        mode: 'reader_assist',
        goal: 'Reader stepped AI assistance',
        lastChunkId: selectedChunkId ?? undefined,
      })
      .then((created) => {
        setSessions((prev) => (prev.some((s) => s.id === created.id) ? prev : [created, ...prev]));
        return created;
      })
      .finally(() => {
        trackingSessionPromisesRef.current.delete(docId);
      });

    trackingSessionPromisesRef.current.set(docId, promise);
    return promise;
  };

  const handleHelpLevelUsed = (level: HelpLevel) => {
    if (!selectedDocument) return;
    void (async () => {
      try {
        const target = await ensureTrackingSessionForDoc(selectedDocument.id);
        if (!target) return;
        const updated = await api.patchSession(target.id, {
          helpLevelUsed: level,
          lastChunkId: selectedChunkId ?? undefined,
        });
        setSessions((prev) =>
          prev.map((s) =>
            s.id === updated.id
              ? { ...s, helpLevelUsed: updated.helpLevelUsed, lastChunkId: updated.lastChunkId }
              : s
          )
        );
        await refreshDashboard();
      } catch {
        // Non-blocking background metric update
      }
    })();
  };

  const handleSaveTurningPoint = async (payload: {
    chunkId: string;
    pageNumber: number;
    beforeText: string;
    afterText: string;
    sessionId?: string;
  }) => {
    if (!selectedDocument) return;
    const explicitSession = payload.sessionId
      ? sessions.find((s) => s.id === payload.sessionId) ?? null
      : null;
    const target = explicitSession ?? (await ensureTrackingSessionForDoc(selectedDocument.id));
    if (!target) return;
    const nextEntry: TurningPointDto = {
      id: `tp_${Date.now()}`,
      chunkId: payload.chunkId,
      pageNumber: payload.pageNumber,
      beforeText: payload.beforeText,
      afterText: payload.afterText,
      createdAt: new Date().toISOString(),
    };
    const updated = await api.patchSession(target.id, {
      turningPoints: [...(target.turningPoints ?? []), nextEntry],
      lastChunkId: payload.chunkId,
    });
    setSessions((prev) =>
      prev.map((s) =>
        s.id === updated.id
          ? { ...s, turningPoints: updated.turningPoints, lastChunkId: updated.lastChunkId }
          : s
      )
    );
    await refreshDashboard();
    notify('Turning point saved to How I Learn');
  };

  const activeGuidedSession = selectedDocument
    ? (sessions.find(
        (s) => s.documentId === selectedDocument.id && s.mode === 'guided' && s.status !== 'Completed'
      ) ?? null)
    : null;

  const warmupPromptNote = selectedDocument
    ? (notes.find(
        (n) =>
          n.documentId !== selectedDocument.id &&
          (n.sourceType === 'GlossaryTerm' ||
            n.sourceType === 'Manual' ||
            n.sourceType === 'AiExplanationEdited')
      ) ??
      notes.find((n) => n.documentId === selectedDocument.id && n.sourceType !== 'Highlight') ??
      null)
    : null;

  const handleStartGuidedSession = async (payload: {
    plannedMinutes: number;
    goal: string;
    readingQuestion?: string;
    warmupChunkId?: string;
    warmupRecallText?: string;
  }) => {
    if (!selectedProjectId || !selectedDocument) return;
    const created = await api.createSession({
      projectId: selectedProjectId,
      documentId: selectedDocument.id,
      mode: 'guided',
      goal: payload.goal,
      plannedMinutes: payload.plannedMinutes,
      readingQuestion: payload.readingQuestion,
      warmupChunkId: payload.warmupChunkId,
      warmupRecallText: payload.warmupRecallText,
      lastChunkId: selectedChunkId ?? selectedDocument.chunks[0]?.id,
    });
    setSessions((prev) => [created, ...prev]);
    setWrapUpSession(null);
    await refreshDashboard();
    notify(`Started ${payload.plannedMinutes}m focus session`);
  };

  const handleUpdateGuidedSession = async (patch: {
    readingQuestion?: string;
    readingQuestionAnswer?: string;
    parkedThoughts?: ParkedThoughtDto[];
  }) => {
    if (!activeGuidedSession) return;
    const updated = await api.patchSession(activeGuidedSession.id, {
      ...patch,
      lastChunkId: selectedChunkId ?? undefined,
    });
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    await refreshDashboard();
  };

  const handleCompleteGuidedSession = async (payload: {
    recallText: string;
    readingQuestionAnswer?: string;
    parkedThoughts: ParkedThoughtDto[];
    returnDate?: string;
    returnCue?: string;
  }) => {
    const targetSession = wrapUpSession ?? activeGuidedSession;
    if (!targetSession || !selectedProjectId || !selectedDocument) return;
    const updated = await api.patchSession(targetSession.id, {
      recallText: payload.recallText || undefined,
      readingQuestionAnswer: payload.readingQuestionAnswer,
      parkedThoughts: payload.parkedThoughts,
      lastChunkId: selectedChunkId ?? undefined,
      status: 'Completed',
    });
    setSessions((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));

    if (payload.returnDate) {
      await api.createCalendarEntry({
        projectId: selectedProjectId,
        documentId: selectedDocument.id,
        chunkId: selectedChunkId ?? selectedDocument.chunks[0]?.id,
        sessionId: updated.id,
        title: `Review ${selectedDocument.title}`,
        scheduledDate: payload.returnDate,
        cueText: payload.returnCue,
      });
    }

    await refreshDashboard();
    notify(
      payload.returnDate
        ? `Session locked in — return plan set for ${payload.returnDate}`
        : 'Focus session locked in'
    );
  };

  // Smart drawer helper: auto-tucks the left sidebar on laptop widths (< 1360px) so the lecture never gets squeezed
  const setRightTool = (nextTool: RightToolKind) => {
    setSplitMode(nextTool);
    if (nextTool !== 'none' && window.innerWidth < 1360) {
      setSidebarOpen(false);
    }
  };

  const openPdfAtPage = (page: number) => {
    setPdfViewPage(Math.max(1, page));
    setRightTool('pdf');
  };

  const handleToggleRightTool = (tool: Exclude<RightToolKind, 'none'>) => {
    setWrapUpSession(null);
    if (lectureTab !== 'reader') {
      setLectureTab('reader');
      if (tool === 'pdf') {
        const activeChunk = selectedDocument?.chunks.find((c) => c.id === selectedChunkId);
        openPdfAtPage(activeChunk?.pageNumber ?? 1);
      } else {
        setRightTool(tool);
      }
      return;
    }

    if (splitMode === tool) {
      setSplitMode('none');
    } else if (tool === 'pdf') {
      const activeChunk = selectedDocument?.chunks.find((c) => c.id === selectedChunkId);
      openPdfAtPage(activeChunk?.pageNumber ?? 1);
    } else {
      setRightTool(tool);
    }
  };

  const dueFlashcardsCount = dashboard?.dueFlashcardsCount ?? 0;
  const activeDocNotesCount = selectedDocument
    ? notes.filter((n) => n.documentId === selectedDocument.id).length
    : notes.length;
  const unresolvedParkedThoughtsCount = (activeGuidedSession?.parkedThoughts ?? []).filter(
    (t) => !t.resolved
  ).length;
  const isPdfSelectedDoc = Boolean(selectedDocument?.originalFileName.toLowerCase().endsWith('.pdf'));

  return (
    <div
      className="h-screen w-screen overflow-hidden flex relative"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--ink-primary)' }}
    >
      {/* Always-mounted file input so upload works from anywhere */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.md"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            void handleUploadFile(file);
            e.target.value = '';
          }
        }}
      />

      {/* Calm Velvet / Paper Toast Notification (offset from Right Studio Rail) */}
      {toast && (
        <div
          className="fixed bottom-5 right-16 z-50 rounded-2xl border px-4 py-2.5 text-xs font-medium shadow-xl flex items-center gap-2.5"
          style={
            toast.tone === 'error'
              ? {
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--danger)',
                  color: 'var(--danger)',
                }
              : {
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent-border)',
                  color: 'var(--ink-primary)',
                }
          }
        >
          <span
            className="h-2 w-2 rounded-full shrink-0"
            style={{ backgroundColor: toast.tone === 'error' ? 'var(--danger)' : 'var(--sage)' }}
          />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Command Palette (Ctrl+K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        theme={theme}
        zenMode={zenMode}
        projects={projects}
        documents={documents}
        activeDocument={selectedDocument}
        notes={notes}
        onToggleTheme={toggleTheme}
        onToggleZen={() => {
          setActiveView('course');
          setLectureTab('reader');
          setZenMode((v) => !v);
        }}
        onToggleSplitNotes={() => {
          setActiveView('course');
          setLectureTab('reader');
          setRightTool(splitMode === 'notes' ? 'none' : 'notes');
        }}
        onToggleSplitPdf={() => {
          setActiveView('course');
          setLectureTab('reader');
          if (splitMode === 'pdf') {
            setSplitMode('none');
          } else {
            const activeChunk = selectedDocument?.chunks.find((c) => c.id === selectedChunkId);
            openPdfAtPage(activeChunk?.pageNumber ?? 1);
          }
        }}
        onOpenDashboard={() => {
          setZenMode(false);
          setActiveView('dashboard');
          void refreshDashboard();
        }}
        onSwitchMode={(tab) => {
          setActiveView('course');
          setLectureTab(tab);
        }}
        onTriggerUpload={() => fileInputRef.current?.click()}
        onSelectProject={(id) => {
          setSelectedProjectId(id);
          setActiveView('course');
          setLectureTab('reader');
        }}
        onSelectDocument={(id) => void handleSelectDocument(id)}
        onJumpToChunk={(chunkId) => {
          setActiveView('course');
          setLectureTab('reader');
          setSelectedChunkId(chunkId);
          setHighlightedChunkId(chunkId);
        }}
        onOpenNote={(note) => {
          setFocusedNoteId(note.id);
          setActiveView('course');
          setLectureTab('notes');
        }}
      />

      {/* Collapsible Sidebar (Courses ONLY on Home Dashboard / Settings; Lecture Sources appear inside a Course) */}
      {sidebarOpen && !zenMode && (
        <Sidebar
          user={user}
          health={health}
          activeView={activeView}
          projects={projects}
          selectedProjectId={selectedProjectId}
          documents={documents}
          selectedDocumentId={activeView === 'course' ? (selectedDocument?.id ?? null) : null}
          uploading={uploading}
          onOpenDashboard={() => {
            setActiveView('dashboard');
            void refreshDashboard();
          }}
          onOpenSettings={() => setActiveView('settings')}
          onTriggerUpload={() => fileInputRef.current?.click()}
          onCollapse={() => setSidebarOpen(false)}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onSelectProject={(id) => {
            setSelectedProjectId(id);
            setInitialTechnique('recall');
            setActiveView('course');
            setLectureTab('reader');
          }}
          onCreateProject={handleCreateProject}
          onUploadFile={handleUploadFile}
          onSelectDocument={(id) => void handleSelectDocument(id)}
          onReprocessDocument={handleReprocessDocument}
          onDeleteDocument={handleDeleteDocument}
          onLogout={logout}
        />
      )}

      {/* Main Studio Shell */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        {!zenMode && (
          <header
            className="h-12 shrink-0 px-4 border-b flex items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {/* Left: Sidebar expand + Clean Context Breadcrumb */}
            <div className="flex items-center gap-2 min-w-0">
              {!sidebarOpen && (
                <button
                  type="button"
                  onClick={() => {
                    setSidebarOpen(true);
                    if (window.innerWidth < 1360 && splitMode !== 'none') {
                      setSplitMode('none');
                    }
                  }}
                  title="Open courses sidebar"
                  className="p-1.5 rounded-lg border transition cursor-pointer shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-secondary)',
                  }}
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              )}

              {activeView === 'dashboard' && (
                <span className="inline-flex items-center gap-2 text-xs font-semibold">
                  <Home className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  Home Dashboard
                </span>
              )}

              {activeView === 'settings' && (
                <span className="inline-flex items-center gap-2 text-xs font-semibold">
                  <Settings className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  Settings
                </span>
              )}

              {activeView === 'course' && (
                <div className="flex items-center gap-1.5 text-xs min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('dashboard');
                      void refreshDashboard();
                    }}
                    className="hover:underline cursor-pointer shrink-0"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    Home
                  </button>
                  <span style={{ color: 'var(--ink-muted)' }}>/</span>
                  <span className="font-medium truncate" style={{ color: 'var(--ink-secondary)' }}>
                    {activeProject?.courseCode ? `${activeProject.courseCode} · ` : ''}
                    {activeProject?.name ?? 'Course'}
                  </span>
                  {selectedDocument && (
                    <>
                      <span className="hidden sm:inline" style={{ color: 'var(--ink-muted)' }}>/</span>
                      <span
                        className="truncate hidden sm:inline max-w-[240px]"
                        dir="auto"
                        style={{ color: 'var(--ink-primary)' }}
                      >
                        {selectedDocument.title}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right: Quiet Course Focus Pill (Full AI Assist only) + Zen + Collapsed Search/Theme */}
            <div className="flex items-center gap-1.5 shrink-0">
              {activeView === 'course' && selectedDocument && canUseGuidedSessions && !wrapUpSession && (
                activeGuidedSession ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleToggleRightTool('focus')}
                      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: splitMode === 'focus' ? 'var(--warm-soft)' : 'var(--bg-surface)',
                        borderColor: splitMode === 'focus' ? 'var(--warm-border)' : 'var(--border-subtle)',
                        color: 'var(--warm)',
                      }}
                    >
                      <LifeBuoy className="h-3 w-3" />
                      <span>Focus · {activeGuidedSession.plannedMinutes ?? 25}m</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLectureTab('reader');
                        setWrapUpSession(activeGuidedSession);
                      }}
                      className="btn-iris inline-flex items-center gap-1 px-3 py-1 text-[11px] cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      <span>Wrap up</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleToggleRightTool('focus')}
                    className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] cursor-pointer whitespace-nowrap hover:opacity-90"
                    style={{
                      backgroundColor: splitMode === 'focus' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor: splitMode === 'focus' ? 'var(--accent-border)' : 'var(--border-subtle)',
                      color: splitMode === 'focus' ? 'var(--accent)' : 'var(--ink-secondary)',
                    }}
                  >
                    <LifeBuoy className="h-3 w-3" />
                    <span>Focus</span>
                  </button>
                )
              )}

              {activeView === 'course' && lectureTab === 'reader' && selectedDocument && (
                <button
                  type="button"
                  onClick={() => setZenMode(true)}
                  title="Zen reading desk"
                  className="p-1.5 rounded-lg border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--ink-muted)',
                  }}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
              )}

              {!sidebarOpen && (
                <>
                  <button
                    type="button"
                    onClick={() => setPaletteOpen(true)}
                    title="Command Palette (Ctrl+K)"
                    className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs transition cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--ink-muted)',
                    }}
                  >
                    <Search className="h-3.5 w-3.5" />
                    <kbd className="font-mono-tech text-[10px] hidden sm:inline">Ctrl K</kbd>
                  </button>

                  <button
                    type="button"
                    onClick={toggleTheme}
                    title="Toggle theme"
                    className="p-1.5 rounded-lg border cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--ink-secondary)',
                    }}
                  >
                    {theme === 'light' ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                  </button>
                </>
              )}
            </div>
          </header>
        )}

        {/* Active Viewport */}
        {activeView === 'dashboard' && (
          <DashboardHome
            dashboard={dashboard}
            firstProject={projects[0] ?? null}
            onOpenFirstCourse={
              projects[0]
                ? () => {
                    setSelectedProjectId(projects[0].id);
                    setActiveView('course');
                    setLectureTab('reader');
                  }
                : undefined
            }
            onTriggerQuickImport={
              projects[0]
                ? () => {
                    if (!selectedProjectId) setSelectedProjectId(projects[0].id);
                    fileInputRef.current?.click();
                  }
                : undefined
            }
            onUpdateDailyGoal={handleUpdateDailyGoal}
            onOpenSettings={() => setActiveView('settings')}
            onJumpToInsight={handleJumpToInsight}
            onContinueStudying={handleContinueStudying}
            onOpenDueReview={handleOpenDueReview}
            onJumpToCalendarEntry={handleJumpToCalendarEntry}
            onUpdateCalendarStatus={handleUpdateCalendarStatus}
            onJumpToOpenQuestion={handleJumpToOpenQuestion}
            onJumpToTurningPoint={handleJumpToTurningPoint}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView user={user} onSaveProfile={handleSaveProfile} />
        )}

        {activeView === 'course' && (
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
              {lectureTab === 'reader' && (
                <ReaderView
                  document={selectedDocument}
                  notes={notes}
                  sessions={sessions}
                  defaultLanguage={user.preferredLanguage === 'ar' ? 'ar' : 'en'}
                  selectedChunkId={selectedChunkId}
                  highlightedChunkId={highlightedChunkId}
                  splitMode={splitMode}
                  pdfViewPage={pdfViewPage}
                  zenMode={zenMode}
                  returnContextBanner={returnContextBanner}
                  onDismissReturnBanner={() => setReturnContextBanner(null)}
                  hasActiveGuidedSession={Boolean(canUseGuidedSessions && activeGuidedSession)}
                  dueFlashcardsCount={dueFlashcardsCount}
                  onExpandNotesFull={() => {
                    setSplitMode('none');
                    setLectureTab('notes');
                  }}
                  onOpenWrapUp={() => {
                    if (activeGuidedSession) setWrapUpSession(activeGuidedSession);
                  }}
                  onStartRecallFromReader={(chunkIds) => {
                    setPreselectedRecallChunkIds(chunkIds);
                    setInitialTechnique('recall');
                    setLectureTab('techniques');
                  }}
                  onOpenFlashcardsFromReader={() => {
                    setInitialTechnique('flashcards');
                    setLectureTab('techniques');
                  }}
                  onOpenMindMapFromReader={() => {
                    setInitialTechnique('mindmap');
                    setLectureTab('techniques');
                  }}
                  focusDrawerSlot={
                    canUseGuidedSessions && selectedDocument ? (
                      <FocusToolPanel
                        document={selectedDocument}
                        session={activeGuidedSession}
                        warmupPromptNote={warmupPromptNote}
                        activeChunk={
                          selectedDocument.chunks.find((c) => c.id === selectedChunkId) ??
                          selectedDocument.chunks[0] ??
                          null
                        }
                        defaultLanguage={user.preferredLanguage === 'ar' ? 'ar' : 'en'}
                        canUseAiExplain={canUseAiExplain}
                        dashboard={dashboard}
                        onStartSession={handleStartGuidedSession}
                        onUpdateSession={handleUpdateGuidedSession}
                        onSaveNote={handleSaveNote}
                        onHelpLevelUsed={handleHelpLevelUsed}
                        onOpenWrapUp={() => {
                          if (activeGuidedSession) setWrapUpSession(activeGuidedSession);
                        }}
                        onClose={() => setSplitMode('none')}
                      />
                    ) : null
                  }
                  guidedOverlaySlot={
                    wrapUpSession && selectedDocument ? (
                      <GuidedSessionWrapUp
                        session={wrapUpSession}
                        document={selectedDocument}
                        dueFlashcardsCount={dueFlashcardsCount}
                        onComplete={handleCompleteGuidedSession}
                        onOpenFlashcards={() => {
                          setWrapUpSession(null);
                          setInitialTechnique('flashcards');
                          setLectureTab('techniques');
                        }}
                        onOpenHome={() => {
                          setWrapUpSession(null);
                          setActiveView('dashboard');
                          void refreshDashboard();
                        }}
                        onFinishToReader={() => setWrapUpSession(null)}
                        onCancel={() => setWrapUpSession(null)}
                      />
                    ) : null
                  }
                  onToggleZen={() => setZenMode((v) => !v)}
                  onSelectChunk={(chunk) => {
                    setSelectedChunkId(chunk.id);
                    setHighlightedChunkId(null);
                    if (activeGuidedSession && activeGuidedSession.lastChunkId !== chunk.id) {
                      const sessionId = activeGuidedSession.id;
                      if (chunkPatchTimerRef.current) clearTimeout(chunkPatchTimerRef.current);
                      chunkPatchTimerRef.current = setTimeout(() => {
                        void api
                          .patchSession(sessionId, { lastChunkId: chunk.id })
                          .then((u) =>
                            setSessions((prev) =>
                              prev.map((s) => (s.id === u.id ? { ...s, lastChunkId: u.lastChunkId } : s))
                            )
                          )
                          .catch(() => {});
                      }, 450);
                    }
                  }}
                  onChangeSplitMode={(nextMode, page) => {
                    if (page) setPdfViewPage(page);
                    setRightTool(nextMode);
                  }}
                  onOpenPdfAtPage={openPdfAtPage}
                  onTriggerUpload={() => fileInputRef.current?.click()}
                  onSaveNote={handleSaveNote}
                  onUpdateNote={handleUpdateNote}
                  onDeleteNote={handleDeleteNote}
                  onJumpToChunk={(chunkId, openPdfPage) => {
                    setSelectedChunkId(chunkId);
                    setHighlightedChunkId(chunkId);
                    if (openPdfPage) openPdfAtPage(openPdfPage);
                  }}
                  onHelpLevelUsed={handleHelpLevelUsed}
                  onSaveTurningPoint={handleSaveTurningPoint}
                  onNotify={(msg) => notify(msg)}
                />
              )}

              {lectureTab === 'notes' && (
                <NotesView
                  notes={notes}
                  activeDocumentId={selectedDocument?.id ?? null}
                  initialSelectedNoteId={focusedNoteId}
                  onCreateStandaloneNote={handleCreateStandaloneNote}
                  onUpdateNote={handleUpdateNote}
                  onDeleteNote={handleDeleteNote}
                  onJumpToSource={handleJumpToNoteSource}
                  onOpenSplitWithReader={() => {
                    setLectureTab('reader');
                    setRightTool('notes');
                  }}
                  onOpenFlashcards={() => {
                    setInitialTechnique('flashcards');
                    setLectureTab('techniques');
                  }}
                />
              )}

              {lectureTab === 'techniques' && (
                <TechniquesView
                  projectId={selectedProjectId}
                  document={selectedDocument}
                  notes={notes}
                  sessions={sessions}
                  initialTechnique={initialTechnique}
                  preselectedRecallChunkIds={preselectedRecallChunkIds}
                  onChangeTechnique={(tech) => setInitialTechnique(tech)}
                  onCreateSession={handleCreateSession}
                  onSaveRecall={handleSaveRecall}
                  onSaveTurningPoint={handleSaveTurningPoint}
                  onSaveManualFlashcard={({ chunk, front, back }) =>
                    handleSaveNote({
                      chunk,
                      title: front,
                      contentMarkdown: back,
                      sourcePageNumber: chunk.pageNumber,
                      language: /[\u0600-\u06FF]/.test(back) ? 'ar' : 'en',
                      sourceType: 'GlossaryTerm',
                      inReviewQueue: true,
                    })
                  }
                  onJumpToChunkInReader={(chunkId, pageNumber) => {
                    setSelectedChunkId(chunkId);
                    setHighlightedChunkId(chunkId);
                    if (pageNumber) openPdfAtPage(pageNumber);
                    setLectureTab('reader');
                  }}
                  onQuizAttemptSaved={() => void refreshDashboard()}
                  onReviewCompleted={(updatedNote) => {
                    if (updatedNote) {
                      setNotes((prev) => prev.map((n) => (n.id === updatedNote.id ? updatedNote : n)));
                    }
                    void refreshDashboard();
                  }}
                />
              )}
            </div>

            {/* Slim Obsidian-style Right Studio Rail housing Reading Tools & Practice Techniques */}
            {!zenMode && (
              <RightStudioRail
                centerMode={lectureTab}
                activeTechnique={initialTechnique}
                rightTool={splitMode}
                hasDocument={Boolean(selectedDocument)}
                isPdfDoc={isPdfSelectedDoc}
                docNotesCount={activeDocNotesCount}
                dueFlashcardsCount={dueFlashcardsCount}
                canUseGuidedSessions={canUseGuidedSessions}
                hasActiveGuidedSession={Boolean(activeGuidedSession)}
                parkedThoughtsCount={unresolvedParkedThoughtsCount}
                onSelectReader={() => {
                  setWrapUpSession(null);
                  setLectureTab('reader');
                  setSplitMode('none');
                }}
                onToggleRightTool={handleToggleRightTool}
                onSelectTechnique={(tech) => {
                  setWrapUpSession(null);
                  setInitialTechnique(tech);
                  setLectureTab('techniques');
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
