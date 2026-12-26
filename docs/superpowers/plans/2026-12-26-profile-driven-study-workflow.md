# Profile-Driven Study Workflow & Limitless Guided Suite Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement profile-driven study workflows (`Pure Study` and `Guided Companion` frictionless; `Full AI Assist` with the full Limitless guided session suite; `Custom` with an independent `Guided Session Flow` toggle), modular Reader refactoring with inline highlights and stepped AI help, durable flashcard review with confidence calibration and memory hooks, return plans on PostgreSQL `calendar_entries`, and a calm **How I Learn** dashboard view.

**Architecture:** Additive C# ASP.NET Core (.NET 10) + PostgreSQL schema extensions (idempotent `ADD COLUMN IF NOT EXISTS` in `Program.cs` + new `CalendarController`, extended `NotesController`, `SessionsController`, `DashboardController`, and `MockAiServiceClient`) paired with a refactored, modular React 19 + TypeScript frontend keeping our Black Velvet / Editorial Paper CSS tokens intact. Zero edits to `ai-service/` — new AI modes pass through existing `POST /api/chunks/{chunkId}/explain` -> `POST /v1/ai/explain-chunk` and are handed off via `docs/ai-service-contract.md`.

**Tech Stack:** C# / ASP.NET Core (.NET 10), Entity Framework Core + Npgsql (PostgreSQL 16), React 19 + TypeScript + Vite + Tailwind CSS v4, Lucide Icons, Node 24 native test runner (`node --test`).

**Spec:** [2026-12-26-profile-driven-study-workflow-design.md](file:///c:/Users/Mohammad%20Turani/Desktop/capstone/docs/superpowers/specs/2026-12-26-profile-driven-study-workflow-design.md)

## Global Constraints

- Work strictly on branch `feat/profile-driven-study-workflow` (never commit or push to `main`).
- Modify ONLY `frontend/`, `backend/`, and `docs/`. **Zero modifications to `ai-service/`.**
- Keep Black Velvet dark theme (`#000000`, `#ffffff`, `#8052ff`, `#ffb829`, `#15846e`) and Editorial Paper light theme (`frontend/src/index.css`); never copy CSS from the HTML prototypes.
- Preserve `dir="auto"` / `dir="rtl"` for mixed Arabic and English text across every new component.
- Preserve explicit note saving: AI responses and lecture-fallback flashcard previews never auto-create `StudyNote` rows.
- Keep all PostgreSQL schema updates strictly additive via idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` on startup so teammates' existing Docker volumes never break.
- Every Guided Session entry screen must offer a 1-click **"Skip to lecture"** escape hatch.

## Review Focus

1. **Overlapping, stale, or out-of-bounds highlight offsets** on `PassageBlock`: `buildHighlightSegments` must clamp/resolve overlapping spans and fallback safely to `HighlightQuote` without losing or duplicating text (pinned in Task 3 unit tests).
2. **Legacy `localStorage` preferences (`studyflow_mode_profiles_v2`) or malformed JSON**: `loadMigratedPreferences` must migrate `v2` profiles cleanly, enable `guidedSessions` only for `full`, and fall back to `pure` on invalid JSON without crashing (pinned in Task 3 unit tests).
3. **Raw HTML / script tags in Markdown preview (`NotesView.tsx`)**: `parseSafeMarkdownBlocks` must render pure structured tokens as React elements (never `dangerouslySetInnerHTML`) so `<script>` or `<img onerror=...>` renders harmlessly as literal text (pinned in Task 3 unit tests).
4. **Live RAG compatibility & 503 fallback on stepped AI modes**: requests must clamp `question` to `<= 1000` chars, never create notes on AI response, and degrade gracefully in `SteppedAiPanel` if the Python service is unavailable (pinned in Task 1 & Task 4).
5. **Session `Mode` isolation & idempotent startup SQL**: `quiz` and `manual_quiz` containers must never leak into `ContinueStudying`, `GuidedSessionStart`, `ActiveRecallView`, or `HowILearn.HelpLevels`; `"reader_assist"` must feed `HowILearn` without triggering `GuidedSessionStart` or appearing in `ActiveRecallView`; startup SQL must succeed across repeated restarts (pinned in Task 1 & Task 2).

---

## File Structure

### Backend (`backend/StudyApp.Api/`)
- Modify: `Domain/Entities/StudyNote.cs`, `Domain/Entities/StudySession.cs`, `Domain/Entities/CalendarEntry.cs` — additive columns per spec §5.2.
- Modify: `Data/AppDbContext.cs` — EF Core column type & length configurations for new properties.
- Modify: `Program.cs` — idempotent startup `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements.
- Create: `Services/ReviewScheduler.cs` — pure deterministic spaced-review interval calculator (`ComputeNextReview`).
- Modify: `Services/MockAiServiceClient.cs` — mock handlers for `hint_nudge`, `hint_clue`, `classmate_probe`, `stuck_reframe`.
- Modify: `Contracts/NoteDtos.cs`, `Contracts/SessionDtos.cs`, `Contracts/DashboardDtos.cs` — additive DTO fields.
- Create: `Contracts/CalendarDtos.cs` — request/response DTOs for Return Plans.
- Modify: `Controllers/NotesController.cs` — tags/highlights/opt-in fields, `POST /api/notes/{noteId}/review`, `GET /api/notes/review-queue`.
- Modify: `Controllers/SessionsController.cs` — guided session fields, `PATCH /api/sessions/{sessionId}`, `Mode` isolation.
- Create: `Controllers/CalendarController.cs` — `GET/POST/PATCH/DELETE /api/calendar`.
- Modify: `Controllers/DashboardController.cs` — `ContinueStudying`, `UpcomingPlans`, `DueFlashcardsCount`, `HowILearn`.
- Modify: `docs/ai-service-contract.md` — AI/RAG team handoff section for the 4 new `mode` values.

### Frontend (`frontend/src/`)
- Modify: `index.css` — add `--hl-iris`, `--hl-spark`, `--hl-verdant`, `--hl-rose` highlight tokens (light + dark) and minor spacing polish.
- Modify: `types/models.ts`, `api/client.ts` — typed interfaces & client methods for review queue, note review, session patch, calendar CRUD, and extended dashboard/AI modes.
- Create: `utils/profileMigration.ts`, `utils/highlightSegments.ts`, `utils/markdownPreview.ts` — pure unit-tested helpers.
- Create: `utils/*.test.ts` — Node 24 native unit tests covering all Review Focus edge cases.
- Modify: `context/AiPreferencesContext.tsx`, `components/StudyModePicker.tsx`, `components/SettingsView.tsx` — add `guidedSessions` 4th toggle, wire `recallHints` description to stepped hints, expose `canUseGuidedSessions` and `canUseClassmateProbe`.
- Create: `components/reader/PassageBlock.tsx` — chunk rendering with inline 4-color highlights, hover actions, quiet passage status dot.
- Create: `components/reader/LectureOutlineDrawer.tsx` — collapsible page + heading outline with passage status indicators.
- Create: `components/reader/SteppedAiPanel.tsx` — Think First -> Nudge -> Clue -> Full RAG Explanation, Classmate tab, Turning Point capture.
- Create: `components/reader/GuidedSessionStart.tsx` — compact session setup card + warm-up + reading question + "Skip to lecture".
- Create: `components/reader/GuidedSessionBar.tsx` — pinned Reading Question, Park a Thought popover, "I'm stuck" 3-path drawer, Wrap Up CTA.
- Create: `components/reader/GuidedSessionWrapUp.tsx` — closed-book recall, reading question resolution, parked thoughts review, Return Plan (`CalendarEntry`) creation.
- Modify: `components/ReaderView.tsx` — refactor from 1,771-line monolith into clean orchestrator composing `components/reader/*` while preserving split PDF `#page=N`, split Notes, and Zen mode.
- Modify: `components/NotesView.tsx` — Edit/Preview toggle, tag pills + filter, highlight color dot, explicit **"In Flashcards"** toggle.
- Modify: `components/TechniquesView.tsx` — durable Course Due Review Queue (with *"Active lecture only"* toggle), 1-tap Confidence Check (`Sure`/`Shaky`/`Guessing`), Memory Hook prompt on miss & cue before flip, practice-only fallback cards with explicit "Save as Card".
- Modify: `components/ActiveRecallView.tsx` — resume `Active`/`Paused` `"3_steps"` sessions + optional Turning Point save.
- Modify: `components/DashboardHome.tsx` & `App.tsx` — **Continue Studying** + **Due Review / Upcoming Plans** strip, **Overview | How I Learn** 2-tab switcher, and top-level wiring for sessions, calendar, and cross-course review jump.

---

### Task 1: Backend Additive Schema, Review Scheduler, Mock AI Modes & AI Contract Handoff

**Files:**
- Modify: `backend/StudyApp.Api/Domain/Entities/StudyNote.cs`
- Modify: `backend/StudyApp.Api/Domain/Entities/StudySession.cs`
- Modify: `backend/StudyApp.Api/Domain/Entities/CalendarEntry.cs`
- Modify: `backend/StudyApp.Api/Data/AppDbContext.cs`
- Modify: `backend/StudyApp.Api/Program.cs`
- Create: `backend/StudyApp.Api/Services/ReviewScheduler.cs`
- Modify: `backend/StudyApp.Api/Services/MockAiServiceClient.cs`
- Modify: `docs/ai-service-contract.md`

**Interfaces:**
- Consumes: existing EF Core `AppDbContext`, `IAiServiceClient`, `PythonExplainChunkRequest`.
- Produces:
  - Entity properties on `StudyNote` (`TagsJson`, `HighlightColor`, `HighlightQuote`, `HighlightStart`, `HighlightEnd`, `InReviewQueue`, `ReviewCount`, `ReviewIntervalDays`, `NextReviewAt`, `LastConfidence`, `LastRecallCorrect`, `MemoryHook`), `StudySession` (`PlannedMinutes`, `ReadingQuestion`, `ReadingQuestionAnswer`, `WarmupChunkId`, `WarmupRecallText`, `ParkedThoughtsJson`, `TurningPointsJson`, `HelpLevelUsed`, `LastChunkId`), and `CalendarEntry` (`DocumentId`, `ChunkId`, `CueText`).
  - `ReviewScheduler.ComputeNextReview(int currentIntervalDays, string confidence, bool wasCorrect, DateTimeOffset nowUtc) -> (int NextIntervalDays, DateTimeOffset NextReviewAt, string NormalizedConfidence)`.
  - `MockAiServiceClient.ExplainChunkAsync` handling `hint_nudge`, `hint_clue`, `classmate_probe`, `stuck_reframe`.

- [ ] **Step 1: Add additive properties to `StudyNote`, `StudySession`, and `CalendarEntry` entities**
  Add the exact properties listed in spec §5.2 with safe defaults (`TagsJson = "[]"`, `InReviewQueue = false`, `ParkedThoughtsJson = "[]"`, `TurningPointsJson = "[]"`, `HelpLevelUsed = "none"`).

- [ ] **Step 2: Configure new columns in `AppDbContext.cs` and idempotent startup SQL in `Program.cs`**
  Configure `jsonb` columns (`TagsJson`, `ParkedThoughtsJson`, `TurningPointsJson`) and string lengths (`HighlightColor`: 24, `LastConfidence`: 16, `HelpLevelUsed`: 24, `CueText`: 240) in `AppDbContext.OnModelCreating`. Add idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements in `Program.cs` for `study_notes`, `study_sessions`, and `calendar_entries` right next to the existing `users."DailyGoalPoints"` line.

- [ ] **Step 3: Implement `ReviewScheduler.cs`**
  Implement `public static (int NextIntervalDays, DateTimeOffset NextReviewAt, string NormalizedConfidence) ComputeNextReview(int currentIntervalDays, string confidence, bool wasCorrect, DateTimeOffset nowUtc)`:
  - Normalize confidence to `"sure"`, `"shaky"`, or `"guessing"` (default `"shaky"`).
  - If `!wasCorrect`: return `(1, nowUtc.AddHours(12), norm)`.
  - If `wasCorrect`:
    - `"sure"` -> `days = Math.Max(3, currentIntervalDays <= 0 ? 3 : currentIntervalDays * 2)`
    - `"shaky"` -> `days = Math.Max(1, currentIntervalDays <= 0 ? 1 : (int)Math.Round(currentIntervalDays * 1.3))`
    - `"guessing"` -> `days = 1`
    - return `(days, nowUtc.AddDays(days), norm)`.

- [ ] **Step 4: Extend `MockAiServiceClient.cs` and append AI/RAG Team Handoff to `docs/ai-service-contract.md`**
  Add Arabic and English mock responses in `MockAiServiceClient.ExplainChunkAsync` for `hint_nudge`, `hint_clue`, `classmate_probe`, and `stuck_reframe` (referencing `request.Question` when supplied without revealing the full answer on nudges/clues/probes). Document the exact 4 new `mode` contracts in `docs/ai-service-contract.md` (zero edits to `ai-service/`).

- [ ] **Step 5: Verify backend compiles cleanly and `ai-service/` is untouched**
  Run: `dotnet build backend/StudyApp.sln; git diff main -- ai-service/`
  Expected: Build succeeded (`0 Error(s)`), empty diff on `ai-service/`.

- [ ] **Step 6: Commit Task 1**
  Commit entity/schema upgrades, `ReviewScheduler`, mock AI modes, and `docs/ai-service-contract.md`.

---

### Task 2: Backend Controllers — Notes Review Queue, Guided Sessions PATCH, Calendar CRUD & Dashboard "How I Learn"

**Files:**
- Modify: `backend/StudyApp.Api/Contracts/NoteDtos.cs`
- Modify: `backend/StudyApp.Api/Controllers/NotesController.cs`
- Modify: `backend/StudyApp.Api/Contracts/SessionDtos.cs`
- Modify: `backend/StudyApp.Api/Controllers/SessionsController.cs`
- Create: `backend/StudyApp.Api/Contracts/CalendarDtos.cs`
- Create: `backend/StudyApp.Api/Controllers/CalendarController.cs`
- Modify: `backend/StudyApp.Api/Contracts/DashboardDtos.cs`
- Modify: `backend/StudyApp.Api/Controllers/DashboardController.cs`

**Interfaces:**
- Consumes: Task 1 entity fields and `ReviewScheduler.ComputeNextReview`.
- Produces REST endpoints (all `[Authorize]`, ownership-checked):
  - `GET /api/notes` (extended `StudyNoteDto` with `tags`, `highlightColor`, `highlightQuote`, `highlightStart`, `highlightEnd`, `inReviewQueue`, `reviewCount`, `reviewIntervalDays`, `nextReviewAt`, `lastConfidence`, `lastRecallCorrect`, `memoryHook`)
  - `POST /api/notes` & `PUT /api/notes/{noteId}` (accept optional `tags`, `highlightColor`, `highlightQuote`, `highlightStart`, `highlightEnd`, `inReviewQueue`, `memoryHook`)
  - `POST /api/notes/{noteId}/review` (`{ confidence, wasCorrect, memoryHook? }` -> `StudyNoteDto`)
  - `GET /api/notes/review-queue?projectId=&documentId=` -> `ReviewQueueResponse { dueCards, totalEligibleCount, dueCount }`
  - `POST /api/sessions` & `PATCH /api/sessions/{sessionId}` (guided metadata, `parkedThoughts`, `turningPoints`, `helpLevelUsed`, `lastChunkId`, `status`)
  - `GET /api/calendar`, `POST /api/calendar`, `PATCH /api/calendar/{entryId}`, `DELETE /api/calendar/{entryId}`
  - `GET /api/dashboard` (adds `continueStudying`, `upcomingPlans`, `dueFlashcardsCount`, `howILearn`).

- [ ] **Step 1: Extend `NoteDtos.cs` and `NotesController.cs`**
  Add optional fields on `CreateNoteRequest` and `UpdateNoteRequest`, full fields on `StudyNoteDto`, `ReviewNoteRequest`, and `ReviewQueueResponse`. Sanitize tags (trim, lowercase, distinct, max 12 tags, max 32 chars each). Implement `POST /api/notes/{noteId:guid}/review` calling `ReviewScheduler.ComputeNextReview` and `GET /api/notes/review-queue` filtering `(n.SourceType == NoteSourceType.GlossaryTerm || n.InReviewQueue || n.ReviewCount > 0)` ordered by `NextReviewAt == null` / earliest due first.

- [ ] **Step 2: Extend `SessionDtos.cs` and `SessionsController.cs`**
  Add `ParkedThoughtDto`, `TurningPointDto`, extended `CreateStudySessionRequest`, `PatchStudySessionRequest`, and extended `StudySessionDto`. Implement `PATCH /api/sessions/{sessionId:guid}` updating only supplied fields, preserving `HelpLevelUsed` monotonicity (`none < nudge < clue < full`), and setting `CompletedAt` when `Status == "Completed"`. Filter `ListByProject` to exclude `quiz` and `manual_quiz` containers (or preserve existing compatibility while tagging modes cleanly).

- [ ] **Step 3: Create `CalendarDtos.cs` and `CalendarController.cs`**
  Implement `GET /api/calendar` (returns upcoming/due planned items + recent completed items joined with `Project` and `Document` titles), `POST /api/calendar` (validates project & optional document ownership), `PATCH /api/calendar/{entryId:guid}`, and `DELETE /api/calendar/{entryId:guid}`.

- [ ] **Step 4: Extend `DashboardDtos.cs` and `DashboardController.cs`**
  Add `ContinueStudyingDto`, `ConfidenceCalibrationDto`, `HelpLevelBreakdownDto`, `TurningPointSummaryDto`, `OpenQuestionDto`, and `HowILearnDto`.
  - Compute `ContinueStudying` from latest active/paused `"guided"` or `"3_steps"` session (excluding `"quiz"`, `"manual_quiz"`, `"reader_assist"`), falling back to latest updated note/document if no active session exists.
  - Compute `UpcomingPlans` from `calendar_entries` (`Status == "planned"`, ordered by `ScheduledDate`).
  - Compute `DueFlashcardsCount` across all eligible cards (`GlossaryTerm || InReviewQueue || ReviewCount > 0`) where `NextReviewAt == null || NextReviewAt <= now`.
  - Compute `HowILearn`: calibration counts from reviewed `study_notes`, `HelpLevels` from `"guided"`, `"reader_assist"`, and `"3_steps"` sessions only (never `"quiz"` / `"manual_quiz"`), `RecentTurningPoints` parsed from `TurningPointsJson`, and `OpenQuestions` from `"guided"` sessions where `ReadingQuestion` is set and `ReadingQuestionAnswer` is blank.

- [ ] **Step 5: Build backend and verify zero compiler warnings/errors**
  Run: `dotnet build backend/StudyApp.sln`
  Expected: `Build succeeded.` (`0 Error(s)`).

- [ ] **Step 6: Commit Task 2**
  Commit controllers and DTOs on `feat/profile-driven-study-workflow`.

---

### Task 3: Frontend Contracts, Profile Context (`guidedSessions`), CSS Tokens & Unit-Tested Pure Utilities

**Files:**
- Modify: `frontend/src/index.css`
- Modify: `frontend/src/types/models.ts`
- Modify: `frontend/src/api/client.ts`
- Create: `frontend/src/utils/profileMigration.ts`
- Create: `frontend/src/utils/highlightSegments.ts`
- Create: `frontend/src/utils/markdownPreview.ts`
- Create: `frontend/src/utils/workflowUtils.test.ts`
- Modify: `frontend/src/context/AiPreferencesContext.tsx`
- Modify: `frontend/src/components/StudyModePicker.tsx`
- Modify: `frontend/src/components/SettingsView.tsx`

**Interfaces:**
- Consumes: Task 2 REST API JSON contracts.
- Produces:
  - `useAiPreferences()` with `canUseAiExplain`, `canUseAiQuiz`, `canUseAiHints`, `canUseGuidedSessions`, `canUseClassmateProbe`, `toggleCustomFeature('guidedSessions')`.
  - `api.reviewNote`, `api.getReviewQueue`, `api.patchSession`, `api.listCalendar`, `api.createCalendarEntry`, `api.patchCalendarEntry`, `api.deleteCalendarEntry`.
  - `buildHighlightSegments(content: string, highlights: InlineHighlightInput[]) -> TextSegment[]`.
  - `parseSafeMarkdownBlocks(markdown: string) -> MarkdownBlock[]`.
  - `loadMigratedPreferences(readStorage: (key: string) => string | null) -> AiPreferences`.

- [ ] **Step 1: Write failing unit tests in `frontend/src/utils/workflowUtils.test.ts` covering Review Focus #1, #2, and #3**
  Assert:
  - `buildHighlightSegments` handles overlapping highlights, out-of-bounds `end > content.length`, null offsets falling back to `quote` match, duplicate quotes, and preserves every character of `content` verbatim (Arabic RTL and English LTR).
  - `loadMigratedPreferences` migrates `studyflow_mode_profiles_v2` (`full` -> `guidedSessions: true`, `balanced` -> `guidedSessions: false`, `pure` -> all false), respects `v3` when present, and falls back to `pure` on corrupt JSON.
  - `parseSafeMarkdownBlocks` parses headings, bullet lists, blockquotes, bold/italic/inline-code spans, and keeps raw `<script>alert(1)</script>` and `<img onerror=x>` as escaped plain text tokens (never HTML).

- [ ] **Step 2: Run tests to verify they fail**
  Run: `node --test frontend/src/utils/workflowUtils.test.ts`
  Expected: FAIL (modules do not exist yet).

- [ ] **Step 3: Implement `profileMigration.ts`, `highlightSegments.ts`, and `markdownPreview.ts`**
  Keep all three zero-dependency, pure TypeScript functions so Node 24 executes them directly.

- [ ] **Step 4: Run unit tests to verify they pass**
  Run: `node --test frontend/src/utils/workflowUtils.test.ts`
  Expected: PASS (all assertions green).

- [ ] **Step 5: Update `index.css`, `types/models.ts`, `api/client.ts`, `AiPreferencesContext.tsx`, `StudyModePicker.tsx`, and `SettingsView.tsx`**
  - Add `--hl-iris`, `--hl-spark`, `--hl-verdant`, `--hl-rose` (and matching `-border` tokens) to `:root` and `.dark` in `index.css` — zero prototype CSS copied.
  - Update `types/models.ts` and `api/client.ts` with all Task 2 endpoints and extended `ExplainChunkRequest.mode` union (`hint_nudge`, `hint_clue`, `classmate_probe`, `stuck_reframe`).
  - Update `AiPreferencesContext.tsx` to use `loadMigratedPreferences`, add `guidedSessions`, expose `canUseGuidedSessions` and `canUseClassmateProbe = canUseAiExplain && canUseGuidedSessions`.
  - Update `StudyModePicker.tsx` and `SettingsView.tsx` to describe frictionless (`Pure Study`, `Guided Companion`) vs. Session-Guided (`Full AI Assist`), add the 4th `Guided Session Flow` toggle in `Custom Profile`, and clarify `recallHints` as "Stepped Nudges & Clues Before Full Answer".

- [ ] **Step 6: Verify TypeScript build + unit tests**
  Run: `node --test frontend/src/utils/workflowUtils.test.ts; npm --prefix frontend run build`
  Expected: Tests PASS and Vite build succeeds with 0 TS errors.

- [ ] **Step 7: Commit Task 3**
  Commit utilities, tests, API client, profile context, and CSS tokens.

---

### Task 4: Modular Reader Refactor — Inline 4-Color Highlights, Lecture Outline Drawer & Stepped AI / Classmate / Turning Points

**Files:**
- Create: `frontend/src/components/reader/PassageBlock.tsx`
- Create: `frontend/src/components/reader/LectureOutlineDrawer.tsx`
- Create: `frontend/src/components/reader/SteppedAiPanel.tsx`
- Modify: `frontend/src/components/ReaderView.tsx`
- Modify: `frontend/src/App.tsx` (pass extended `onSaveNote` options: `tags`, `highlightColor`, `highlightQuote`, `highlightStart`, `highlightEnd`, `inReviewQueue`, plus silent `"reader_assist"` session helper for Turning Points / HelpLevel logging)

**Interfaces:**
- Consumes: `buildHighlightSegments`, `useAiPreferences`, `api.explainChunk`, `api.createSession`, `api.patchSession`.
- Produces: Modular `ReaderView` accepting optional `activeGuidedSession` and guided-session slot props (wired in Task 5), while keeping Split Notes, Split PDF `#page=N`, Zen Mode, hover/selection actions, inline highlights, outline drawer, and stepped AI fully functional.

- [ ] **Step 1: Build `PassageBlock.tsx` with inline painted highlights**
  Render chunk content via `buildHighlightSegments`, painting saved highlights using `--hl-iris` / `--hl-spark` / `--hl-verdant` / `--hl-rose`. Clicking a painted highlight opens Split Notes focused on that note. Show quiet status dot per passage (untouched / noted / recalled) and clean hover bar (`Add Note`, 4-color `Highlight` dots, `p.N`, plus `Ask AI` when `canUseAiExplain`, and `Classmate` when `canUseClassmateProbe`).

- [ ] **Step 2: Build `LectureOutlineDrawer.tsx`**
  Collapsible left-side drawer inside Reader grouping chunks by page & heading, showing quiet passage dots and note counts, with 1-click smooth jump to any passage (replaces needing to leave the Reader just to see lecture structure).

- [ ] **Step 3: Build `SteppedAiPanel.tsx`**
  - When `canUseAiHints` is true, start at Step 0 (Think First input + 1-click *"Skip to explanation"*), progressing `hint_nudge` -> `hint_clue` -> full `explain_concept`/`example`/`explain_term` (both `paragraph` and `lecture` RAG scope, clamping `question` to 1000 chars). When `canUseAiHints` is false, open directly at Full Explanation.
  - When `canUseClassmateProbe` is true, expose **Ask AI** | **Explain to Classmate** pill toggle (`mode="classmate_probe"`).
  - Track highest `helpLevelUsed` (`nudge` / `clue` / `full`) via callback to the active `"guided"` session or lazily created `"reader_assist"` session.
  - Detect draft revision -> show **"Save Turning Point"** chip storing `{ beforeText, afterText, chunkId, pageNumber }` on the session; keep **Keep in Notes** strictly explicit.
  - Handle 503/offline gracefully without blocking manual note-taking.

- [ ] **Step 4: Refactor `ReaderView.tsx` and wire `App.tsx`**
  Replace the inline monolithic chunk/AI JSX in `ReaderView.tsx` with `PassageBlock`, `LectureOutlineDrawer`, and `SteppedAiPanel`. Upgrade the floating selection toolbar to offer 4-color inline `Highlight`, `Quote to Note` (prefills *"What I make of it:"* / *"I could use this when:"* template), `Make Card` (opens quick card save as `GlossaryTerm`), `Copy`, and optional `Ask AI`. Preserve exact Split PDF (`#page=N&view=FitH`), resizable Split Notes, and Zen Mode.

- [ ] **Step 5: Verify build & check `ReaderView.tsx` modularity**
  Run: `npm --prefix frontend run build`
  Expected: Build succeeds with 0 TypeScript errors.

- [ ] **Step 6: Commit Task 4**
  Commit modular Reader refactor and stepped AI panel.

---

### Task 5: Full AI Assist Guided Session Suite (`Start`, `Session Bar`, `I'm Stuck`, `Park a Thought`, `Wrap-Up & Return Plan`)

**Files:**
- Create: `frontend/src/components/reader/GuidedSessionStart.tsx`
- Create: `frontend/src/components/reader/GuidedSessionBar.tsx`
- Create: `frontend/src/components/reader/GuidedSessionWrapUp.tsx`
- Modify: `frontend/src/components/ReaderView.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `api.createSession`, `api.patchSession`, `api.createCalendarEntry`, `api.explainChunk` (`stuck_reframe`), `dashboard` history facts (for "I don't think I can" path), and `useAiPreferences().canUseGuidedSessions`.
- Produces: Complete opt-in Guided Session lifecycle active ONLY when `canUseGuidedSessions` is true (never rendered in `Pure Study` or `Guided Companion`), with 1-click **"Skip to lecture"** escape hatch and full PostgreSQL persistence.

- [ ] **Step 1: Build `GuidedSessionStart.tsx`**
  Compact Black Velvet / Editorial Paper card at top of Course Reader (when `canUseGuidedSessions` is true and no active `"guided"` session exists for the document):
  - Time block pills (`15m`, `25m`, `45m`) and plain-language aim selector (*"Understand the core idea"*, *"Prepare for quiz"*, *"Review weak spots"*, or custom).
  - Optional 1-card **Warm-up** from a previous note/chunk in the same course (skippable).
  - Optional **Reading Question** input pinned for the session.
  - Primary Electric Iris pill **`Start Session`** (creates `"guided"` session in PostgreSQL) + ghost **`Skip to lecture`** link (dismisses for this document visit without blocking).

- [ ] **Step 2: Build `GuidedSessionBar.tsx`**
  Slim bar beneath the Reader header while a `"guided"` session is active:
  - Displays pinned **Reading Question** (click to answer or edit inline).
  - **`Park thought`** popover: adds/lists thoughts stored in `session.parkedThoughts` (`PATCH /api/sessions/{id}`) with badge count.
  - **`I'm stuck`** 3-path popover/drawer:
    1. *I don't see how* -> calls `stuck_reframe` on current chunk (if `canUseAiExplain`) or gives a structured 1-sentence breakdown prompt.
    2. *I can't get started* -> starts a gentle 2-minute micro-step prompt (pick 1 passage, mark 1 phrase).
    3. *I don't think I can* -> shows real evidence from the student's own stats (`totalRecallSessions`, `turningPointsCount`, `strongPoints` from `dashboard`).
  - **`Wrap up`** button -> switches into `GuidedSessionWrapUp`.

- [ ] **Step 3: Build `GuidedSessionWrapUp.tsx`**
  Distraction-free closing card with lecture passages hidden:
  1. Closed-book recall box (`RecallText`).
  2. Resolve or carry forward the session's `ReadingQuestion` (`ReadingQuestionAnswer`).
  3. Review and check off `ParkedThoughts`.
  4. **Return Plan:** quick date chips (`Tomorrow`, `+3 days`, `+7 days`, custom date) + optional `CueText` -> calls `POST /api/calendar` and `PATCH /api/sessions/{id}` (`Status: "Completed"`), refreshes dashboard, and returns cleanly to Reader.

- [ ] **Step 4: Wire Guided Session state in `App.tsx` and `ReaderView.tsx`**
  Restore any active `"guided"` session when opening a lecture (or jumping from Home's `Continue Studying`), track `lastChunkId` quietly on chunk interaction, and keep `Pure Study` / `Guided Companion` 100% free of Guided Session UI.

- [ ] **Step 5: Verify build**
  Run: `npm --prefix frontend run build`
  Expected: Build succeeds with 0 TypeScript errors.

- [ ] **Step 6: Commit Task 5**
  Commit Guided Session Start, Bar, Wrap-Up, and App/Reader integration.

---

### Task 6: Upgraded NotesView (Markdown Preview, Tags, In-Flashcards) & Techniques (Durable Course Flashcard Review, Confidence Check, Memory Hooks, Session Resume)

**Files:**
- Modify: `frontend/src/components/NotesView.tsx`
- Modify: `frontend/src/components/TechniquesView.tsx`
- Modify: `frontend/src/components/ActiveRecallView.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: `parseSafeMarkdownBlocks`, `api.updateNote` (with `tags`, `inReviewQueue`), `api.getReviewQueue`, `api.reviewNote`, `api.patchSession`.
- Produces: Rich Notes editing/previewing with tags and explicit flashcard opt-in; durable spaced flashcard queue with confidence calibration & memory hooks; resumable Active Recall sessions with Turning Point capture.

- [ ] **Step 1: Upgrade `NotesView.tsx`**
  - Add **Edit / Preview** segmented toggle using `parseSafeMarkdownBlocks` (safe React rendering, zero `dangerouslySetInnerHTML`, full `dir="auto"` / RTL support).
  - Add tag pills and `+ tag` inline input on the active note, plus tag filter chips in the left master list alongside the search bar and active-lecture checkbox.
  - Display highlight color swatch if `highlightColor` is present.
  - Add explicit **`In Flashcards`** toggle button (`inReviewQueue`) on non-`GlossaryTerm` notes (calls `PUT /api/notes/{id}` preserving optimistic `version`).

- [ ] **Step 2: Upgrade Flashcards in `TechniquesView.tsx`**
  - Load course due queue via `api.getReviewQueue(projectId, onlyCurrentLecture ? doc?.id : undefined)` with a clean toggle between **Course Due Queue** (default) and **Active lecture only**.
  - Show any saved **Memory Hook** subtly on the front of the card (or as a 1-click "Show my memory hook" hint) before revealing the answer.
  - Replace local `masteredCardIds` state with a 2-step calm review flow:
    1. Reveal answer by clicking your confidence: **`Sure`** | **`Shaky`** | **`Guessing`** (zero extra clicks — confidence IS the reveal trigger!).
    2. Mark outcome: **`Got it`** | **`Missed it`** -> calls `POST /api/notes/{id}/review`.
    3. On **`Missed it`**, expand a compact optional **Memory Hook** input (*"Add an analogy, image, or cue for next time"*) saved via `reviewNote` / `updateNote`.
  - Keep lecture-chunk fallback cards explicitly labeled **Practice Preview** with a 1-click **`Save as Card`** button (never auto-writing notes).

- [ ] **Step 3: Upgrade `ActiveRecallView.tsx`**
  - Filter displayed past sessions to `"3_steps"` only.
  - Add a **"Resume"** button on any `Active`/`Paused` `"3_steps"` session so students pick up right at Step 2 or Step 3 with their saved `selectedChunkIds` and `recallText`.
  - On Step 3 (Compare Source), add an optional **"Save Turning Point"** card when a student spots a misconception and writes their corrected takeaway (`PATCH /api/sessions/{id}`).

- [ ] **Step 4: Verify build**
  Run: `npm --prefix frontend run build`
  Expected: Build succeeds with 0 TypeScript errors.

- [ ] **Step 5: Commit Task 6**
  Commit upgraded NotesView, TechniquesView, and ActiveRecallView.

---

### Task 7: Upgraded Home Dashboard (`Continue Studying`, `Upcoming Plans`, `Due Review`, `How I Learn` Tab) & End-to-End Verification

**Files:**
- Modify: `frontend/src/components/DashboardHome.tsx`
- Modify: `frontend/src/App.tsx`

**Interfaces:**
- Consumes: Extended `DashboardResponse` (`continueStudying`, `upcomingPlans`, `dueFlashcardsCount`, `howILearn`), `api.patchCalendarEntry`, `api.getReviewQueue`.
- Produces: Complete Home Dashboard experience with 1-click session resume, return-plan actions, cross-course due review jump, and **Overview | How I Learn** analytics tabs — preserving Black Velvet / Editorial Paper CSS and sidebar cleanliness.

- [ ] **Step 1: Add Continue Studying & Return Plans / Due Review strip to `DashboardHome.tsx`**
  Right below the existing Constellation Velvet Hero Banner:
  - **Continue Studying card** (when `dashboard.continueStudying` exists): shows course, lecture, page, open reading question (if any), and an Electric Iris **`Resume`** button jumping straight to that course, lecture, and chunk.
  - **Due Review & Return Plans card**: shows `dueFlashcardsCount` cards due (clicking **`Review due cards`** opens the most-overdue course directly on `Techniques -> Flashcards`) plus up to 3 upcoming `CalendarEntry` return plans with their date, cue text, jump link, and quick Done / Dismiss checkmarks (`PATCH /api/calendar/{id}`).

- [ ] **Step 2: Add `Overview | How I Learn` tab switcher to `DashboardHome.tsx`**
  - **Overview** tab: keeps our existing 4 metric tiles, 12-week goal-scaled Heatmap, General Weak Points + Show More course breakdown, and Strong Points untouched.
  - **How I Learn** tab:
    - **Confidence Calibration (2×2 calm grid):** `Sure & Right`, `Sure & Missed (Confident Mistakes)`, `Uncertain & Right`, `Uncertain & Missed` — with a plain factual note (*"Shows patterns to guide review, not grades"*).
    - **AI Help Levels Used:** horizontal proportion bars for `Independent`, `Nudge`, `Clue`, and `Full Explanation`.
    - **Turning Points:** list of `Before -> After` conceptual corrections with source page jump links.
    - **Open Reading Questions:** unanswered session questions with 1-click jump back to the lecture.

- [ ] **Step 3: Wire Home Dashboard actions in `App.tsx`**
  Implement `handleResumeContinueStudying`, `handleOpenDueReview` (fetches due queue, opens the most-overdue card's course on `Techniques -> Flashcards`), `handleJumpToCalendarEntry`, `handleUpdateCalendarEntry`, and `handleJumpToOpenQuestion` / `handleJumpToTurningPoint`.

- [ ] **Step 4: Run full verification suite**
  Run:
  - `dotnet build backend/StudyApp.sln`
  - `node --test frontend/src/utils/workflowUtils.test.ts`
  - `npm --prefix frontend run build`
  - `git status -sb; git diff main --stat -- ai-service/`
  Expected:
  - Backend builds with `0 Error(s)`.
  - All Node unit tests PASS.
  - Frontend TypeScript + Vite production build succeeds with 0 errors.
  - `ai-service/` has ZERO changes (`git diff main --stat -- ai-service/` is empty), and we are cleanly on `feat/profile-driven-study-workflow`.

- [ ] **Step 5: Final commit & branch status check**
  Commit Task 7 changes cleanly on `feat/profile-driven-study-workflow` (push only when verified / ready for PR review).
