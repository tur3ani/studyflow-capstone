# Profile-Driven Study Workflow & Limitless Guided Suite — Design Spec

**Date:** 2026-12-26
**Branch:** `feat/profile-driven-study-workflow`
**Status:** Approved

---

## 1. Intent and Why

StudyFlow's current frontend has real strengths that the HTML brainstorm prototypes lack: side-by-side authenticated original PDF viewing at `#page=N`, Arabic/English RTL support, a `Pure Study` non-AI-first default, real quizzes, and a cohesive Black Velvet / Editorial Paper visual system. However, daily studying still suffers from five structural workflow gaps:

1. Reading, noting, and practicing are fragmented across tabs (`Study Reader`, `Notes`, `Techniques`), forcing students to lose passage context to practice or create cards.
2. Sessions have no continuity or durable review: opening a course resets to chunk 1, flashcard mastery disappears on tab switch (stored only in React `useState`), and `calendar_entries` has no API or UI.
3. Clicking **Ask AI** reveals a full answer immediately instead of nudging the student to think first.
4. Highlights save as separate notes without visually highlighting text inline in the Reader, and `NotesView` has no Markdown preview or tag filtering.
5. `ReaderView.tsx` has grown into a 1,771-line monolith that needs modular decomposition before adding richer workflows.

At the same time, forcing the full Limitless guided-session ceremony onto every user creates severe decision fatigue for students who just want to read slides quickly. Using our existing **Study Mode Profiles** solves both problems at once:

- **`Pure Study` (No AI)** and **`Guided Companion` (Lesser AI)** stay fast, document-first, and frictionless.
- **`Full AI Assist`** activates the full **Session-Guided Limitless Suite** (with a one-click escape hatch directly to the lecture).
- **`Custom Profile`** exposes `Guided Session Flow` as an independent fourth toggle so students can mix any combination of AI tools and session structure.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Differentiate Study Mode Profiles by actual study workflow (frictionless vs. session-guided), not just button visibility.
- Deliver the full Limitless session suite inside `Full AI Assist` (and `Custom` when toggled on): Session Start (aim/time + warm-up + pinned Reading Question), Stepped AI Help (attempt -> nudge -> clue -> full explanation), Explain to a Classmate probe, Turning Points, Park a Thought, "I'm Stuck" (3 paths), and Wrap-Up + Return Plan.
- Fix shared workflow gaps across **all** profiles: inline painted highlights (4 colors), collapsible Lecture Outline drawer, durable flashcard review with 1-tap confidence check and Memory Hooks on misses, Markdown preview + tags in `NotesView`, `Continue Studying` + due reviews on Home, and a **How I Learn** dashboard view.
- Persist all new workflow state cleanly in PostgreSQL via non-breaking additive schema upgrades and C# ASP.NET Core endpoints.
- Refactor `ReaderView.tsx` into maintainable modular components.
- Produce a clear, exact contract handoff in `docs/ai-service-contract.md` for the AI/RAG team.

### Non-Goals
- **No edits to `ai-service/` (Python/RAG).** Strict separation of concerns: the AI/RAG team owns `ai-service/`. Any desired RAG prompt or endpoint enhancements are documented in `docs/ai-service-contract.md` for them to implement independently.
- **No semantic PDF chunking overhaul or multi-workspace UI.** Current `DocumentChunk` extraction and single-workspace-per-user navigation stay as-is; the collapsible Lecture Outline groups chunks cleanly by page and heading.
- **No visual redesign from the HTML prototype.** The prototype's CSS is explicitly rejected.

### Anti-Goals
- Never copy CSS, color palettes, typography, or layout clutter from `StudyFlow-Phase1-Prototype.html` or `StudyFlow-Limitless-Prototype.html`.
- Never trap a user in a mandatory multi-step modal before reading; `Full AI Assist` always includes a 1-click **"Skip to lecture"** button.
- Never break teammates' existing local Docker PostgreSQL databases (no destructive migrations or table drops).
- Never let AI write directly to `study_notes` without explicit user confirmation ("Keep in Notes").
- Never frame activity points, streaks, or calibration metrics as formal proof of learning.

---

## 3. Hard Constraints

1. **Git workflow:** Work strictly on branch `feat/profile-driven-study-workflow` branched from `main`. Never commit or push to `main`.
2. **Scope boundary:** Modify only `frontend/`, `backend/`, PostgreSQL startup schema updates in `backend/StudyApp.Api/Program.cs`, and `docs/`. Do not modify any file in `ai-service/`.
3. **Visual system:** Keep Black Velvet dark theme (`#000000` canvas, `#ffffff` Bone White, `#8052ff` Electric Iris pills, `#ffb829` Saffron Spark accents, `#15846e` Deep Verdant mastery) and Editorial Paper light theme (`frontend/src/index.css`), adding only minimal harmonized CSS tokens (inline highlight tints and spacing polish).
4. **Bilingual support:** All new composers, prompts, highlights, notes, cards, and session panels preserve `dir="auto"` / `dir="rtl"` for mixed Arabic and English lectures.
5. **Backward compatibility with live RAG:** All AI requests continue calling existing `POST /api/chunks/{chunkId}/explain` -> `POST /v1/ai/explain-chunk` using existing JSON fields (`mode`, `question`, `scope`, `passages`).

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
| :--- | :--- | :--- | :--- |
| **A: Frontend-Only Layer** | Keep backend and DB untouched; store session, review, highlight offsets, and tags in `localStorage`. | Zero DB/backend diff, but review schedules, turning points, and return plans don't persist across browsers or feed real dashboard SQL. | Rejected |
| **B: Hybrid Full-Stack (Backend + DB + Frontend, no `ai-service/` edits)** | Wire up `CalendarEntry`, add idempotent `ADD COLUMN IF NOT EXISTS` columns on `study_notes` and `study_sessions`, refactor frontend into profile-driven modular components, and document optional RAG mode additions in `docs/ai-service-contract.md`. | Real PostgreSQL persistence end-to-end, zero Docker DB breakage for teammates, clean separation of concerns from `ai-service/`, and immediately gives the AI team an exact contract to build against. | **Selected** |
| **C: Full Schema Overhaul (10-Activity / Semantic Passages)** | Replace `DocumentChunk` with semantic passage tables and dedicated tables/routes for every prototype activity. | Too high a blast radius while RAG and requirements are actively evolving; risks major merge conflicts. | Rejected |

---

## 5. Architecture & Detailed Design

### 5.1 Study Mode Profiles (`AiPreferencesContext.tsx` & `StudyModePicker.tsx`)

Extend `AiPreferences` with a fourth boolean feature: `guidedSessions` (persisted under `studyflow_mode_profiles_v3`, migrating cleanly from `v2`).

| Profile | `explanations` | `quizDrafts` | `recallHints` | `guidedSessions` | Reader Entry & AI Behavior |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Pure Study** *(default)* | `false` | `false` | `false` | `false` | Frictionless: lands straight on lecture + split PDF/Notes. Zero AI UI. |
| **Guided Companion** | `true` | `false` | `true` | `false` | Frictionless: lands straight on lecture. On-demand Stepped AI Help (Attempt -> Nudge -> Clue -> Full) when clicked. |
| **Full AI Assist** | `true` | `true` | `true` | `true` | Session-Guided: opens compact Limitless Session Start (with "Skip to lecture"), pinned Session Bar, Stepped AI + Explain to a Classmate, "I'm stuck", Thought Parking, Turning Points, and Wrap-Up + Return Plan. |
| **Custom Profile** | User toggle | User toggle | User toggle | User toggle | Mix-and-match: `explanations` gates Ask AI, `recallHints` gates stepped nudges/clues before full explanation (turning it off skips straight to full explanation), `guidedSessions` gates Session Start/Bar/Wrap-Up, and `explanations && guidedSessions` gates Explain to a Classmate. |

*Call made (profile gating):* Wiring the existing `recallHints` toggle in `AiPreferencesContext.tsx` to control stepped nudges/clues eliminates a dead toggle in `Custom Profile`, and gating **Explain to a Classmate** on `canUseAiExplain && canUseGuidedSessions` keeps `Guided Companion` uncluttered while keeping the full suite in `Full AI Assist`.

### 5.2 Database Schema Changes (Strictly Additive & Idempotent)

Applied via `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` on startup in `backend/StudyApp.Api/Program.cs` (matching the existing `DailyGoalPoints` startup pattern) plus matching EF Core entity properties and `AppDbContext` configuration.

#### A. `study_notes` (new nullable/defaulted columns)
- `"TagsJson" jsonb NOT NULL DEFAULT '[]'` — string array of lowercase tags (e.g., `["exam", "trees"]`).
- `"HighlightColor" varchar(24) NULL` — `'iris' | 'spark' | 'verdant' | 'rose'` (for `SourceType = Highlight`).
- `"HighlightQuote" text NULL` — exact highlighted substring for inline painting inside `PassageBlock`.
- `"HighlightStart" integer NULL`, `"HighlightEnd" integer NULL` — character offsets within `DocumentChunk.Content` (with substring fallback if offsets are null/shifted).
- `"ReviewCount" integer NOT NULL DEFAULT 0` — total flashcard reviews completed.
- `"ReviewIntervalDays" integer NOT NULL DEFAULT 0` — current spaced-review interval in days.
- `"NextReviewAt" timestamptz NULL` — due timestamp for the Review Queue (`null` means due immediately for `GlossaryTerm` / cards, or unscheduled for general notes until reviewed or opted in).
- `"LastConfidence" varchar(16) NULL` — `'sure' | 'shaky' | 'guessing'`.
- `"LastRecallCorrect" boolean NULL` — outcome of most recent review (feeds confidence calibration).
- `"MemoryHook" text NULL` — student-authored mnemonic/analogy/visual cue attached after a missed card.
- `"InReviewQueue" boolean NOT NULL DEFAULT false` — explicit opt-in flag so non-`GlossaryTerm` notes (`Manual`, `Highlight`, `AiExplanationEdited`) enter the spaced Review Queue only when the student clicks **"Add to Flashcards"** (while `GlossaryTerm` cards are always eligible by default).

#### B. `study_sessions` (new nullable/defaulted columns)
- **Session `Mode` isolation *(call made)*:** `study_sessions.Mode` distinguishes four lifecycles so existing flows never collide:
  - `"guided"` — Limitless Guided Reader sessions (`GuidedSessionStart` / `GuidedSessionBar` / `GuidedSessionWrapUp`).
  - `"reader_assist"` — Silent background session auto-created per document only when a student in `Guided Companion` (or after clicking "Skip to lecture") uses Stepped AI Help or saves a Turning Point. Feeds `HowILearn.HelpLevels` and `RecentTurningPoints` without triggering `GuidedSessionStart` or appearing in `ActiveRecallView`.
  - `"3_steps"` — Existing `ActiveRecallView` sessions (resumed in `ActiveRecallView`, counted as `none` / Independent in `HowILearn.HelpLevels`).
  - `"quiz"` / `"manual_quiz"` — Existing quiz container sessions (excluded from `ContinueStudying`, `GuidedSessionStart`, `ActiveRecallView`, and `HowILearn.HelpLevels`).
- `"PlannedMinutes" integer NULL` — chosen time block (e.g., 15, 25, 45).
- `"ReadingQuestion" text NULL` — student's pre-reading focus question.
- `"ReadingQuestionAnswer" text NULL` — student's answer captured during or at wrap-up (unanswered questions carry forward as "Open Questions").
- `"WarmupChunkId" uuid NULL` — chunk ID used for the opening warm-up recall.
- `"WarmupRecallText" text NULL` — student's warm-up answer.
- `"ParkedThoughtsJson" jsonb NOT NULL DEFAULT '[]'` — array of `{ id, text, createdAt, resolved }`.
- `"TurningPointsJson" jsonb NOT NULL DEFAULT '[]'` — array of `{ id, chunkId, pageNumber, beforeText, afterText, createdAt }`.
- `"HelpLevelUsed" varchar(24) NOT NULL DEFAULT 'none'` — highest AI step opened during the session (`'none' | 'nudge' | 'clue' | 'full'`).
- `"LastChunkId" uuid NULL` — last focused chunk for "Continue Studying".

#### C. `calendar_entries` (existing table + 3 additive columns)
- Existing: `Id`, `UserId`, `ProjectId`, `SessionId`, `Title`, `ScheduledDate`, `Status` (`'planned' | 'completed' | 'dismissed'`), `CreatedAt`.
- Additive:
  - `"DocumentId" uuid NULL` — target lecture for one-click jump.
  - `"ChunkId" uuid NULL` — optional target passage.
  - `"CueText" varchar(240) NULL` — student's trigger cue (e.g., *"after Tuesday morning lecture"*).

### 5.3 C# Backend API Additions

All endpoints enforce `[Authorize]` and verify `Workspace.OwnerId == userId` / `UserId == userId`.

1. **Notes & Flashcard Review (`NotesController.cs`)**
   - Extend `CreateNoteRequest`, `UpdateNoteRequest`, and `StudyNoteDto` with optional `Tags`, `HighlightColor`, `HighlightQuote`, `HighlightStart`, `HighlightEnd`, `MemoryHook`, and read-only review metadata (`ReviewCount`, `ReviewIntervalDays`, `NextReviewAt`, `LastConfidence`, `LastRecallCorrect`).
   - Add `POST /api/notes/{noteId:guid}/review`:
     - Body: `{ confidence: "sure" | "shaky" | "guessing", wasCorrect: boolean, memoryHook?: string }`.
     - Computes next interval cleanly server-side:
       - If `!wasCorrect`: `ReviewIntervalDays = 1`, `NextReviewAt = now + 12h` (or due next day; keeps missed card returning soon).
       - If `wasCorrect`: `sure` -> `max(3, prev * 2)` days; `shaky` -> `max(1, round(prev * 1.3))` days; `guessing` -> `1` day.
     - Updates `ReviewCount`, `LastConfidence`, `LastRecallCorrect`, optional `MemoryHook`, and returns updated `StudyNoteDto`.
   - Add `GET /api/notes/review-queue` (optional `projectId`, optional `documentId`): returns all `GlossaryTerm` notes plus any note with `InReviewQueue = true` or `ReviewCount > 0`, ordered overdue/due-first (`NextReviewAt == null || NextReviewAt <= now`), alongside upcoming scheduled count. Non-note lecture chunk fallbacks remain practice-only in `TechniquesView` (never auto-creating `StudyNote` rows) with an explicit **"Save as Card"** button if the student wants to persist and schedule one. *(Call made: preserves the explicit-save invariant.)*

2. **Guided Sessions (`SessionsController.cs`)**
   - Extend `CreateStudySessionRequest` and `StudySessionDto` with `PlannedMinutes`, `ReadingQuestion`, `WarmupChunkId`, `LastChunkId`, and full guided metadata fields.
   - Add `PATCH /api/sessions/{sessionId:guid}`: partial update supporting `CurrentStep`, `Status` (`Active` / `Paused` / `Completed`), `Goal`, `ReadingQuestion`, `ReadingQuestionAnswer`, `WarmupRecallText`, `RecallText`, `ParkedThoughts`, `TurningPoints`, `HelpLevelUsed`, and `LastChunkId`. Sets `CompletedAt = DateTimeOffset.UtcNow` when transitioning to `Completed`.
   - Keep `PUT /api/sessions/{sessionId:guid}/recall` intact for backward compatibility.

3. **Return Plans & Calendar (`CalendarController.cs` — new)**
   - `GET /api/calendar` — returns the authenticated student's upcoming/due `planned` entries (and recent completed ones) with course/document titles for quick jump.
   - `POST /api/calendar` — creates a return plan (`projectId`, `documentId?`, `chunkId?`, `sessionId?`, `title`, `scheduledDate`, `cueText?`). Validates project ownership.
   - `PATCH /api/calendar/{entryId:guid}` — updates `status` (`planned` / `completed` / `dismissed`), `scheduledDate`, or `cueText`.
   - `DELETE /api/calendar/{entryId:guid}` — removes an entry owned by the student.

4. **Dashboard & "How I Learn" (`DashboardController.cs`)**
   - Extend `DashboardResponse` additively (preserving all existing fields so nothing breaks):
     - `ContinueStudying`: most recent active/paused `StudySession` (or latest edited note/document), including `ProjectId`, `CourseName`, `DocumentId`, `DocumentTitle`, `ChunkId`, `PageNumber`, `SessionId`, `ReadingQuestion`, `UpdatedAt`.
     - `UpcomingPlans`: up to 5 due/upcoming `CalendarEntryDto` items.
     - `DueFlashcardsCount`: count of review-eligible cards due now.
     - `HowILearn`:
       - `Calibration`: `{ sureAndRight, sureAndMissed, uncertainAndRight, uncertainAndMissed }` computed from reviewed notes (`LastConfidence` + `LastRecallCorrect`).
       - `HelpLevels`: `{ none, nudge, clue, full }` counted from `study_sessions.HelpLevelUsed`.
       - `TurningPointsCount`: total turning points saved across `study_sessions`.
       - `RecentTurningPoints`: up to 5 recent `{ sessionId, documentId, documentTitle, chunkId, pageNumber, beforeText, afterText, createdAt }`.
       - `OpenQuestions`: up to 5 sessions with non-empty `ReadingQuestion` and empty `ReadingQuestionAnswer`, each with `ProjectId`, `DocumentId`, `DocumentTitle`, `ChunkId`, `PageNumber`, `Question`.

5. **AI Contract Boundary (`MockAiServiceClient.cs` & `docs/ai-service-contract.md` — NO changes to `ai-service/`)**
   - `ChunksController.cs` already forwards `request.Mode` and `request.Question` directly to `IAiServiceClient.ExplainChunkAsync`.
   - Add mock handling in `MockAiServiceClient.cs` for four new `mode` values so everything works out-of-the-box locally even before the RAG team updates `ai-service/app.py`:
     - `hint_nudge`: short 1–2 sentence pointer toward the gap in the student's draft (`question`) without giving the answer.
     - `hint_clue`: tighter clue naming key terms/mechanism from the passage while still stopping short of a full explanation.
     - `classmate_probe`: responds as a curious peer asking one targeted follow-up question about the student's self-explanation in `question`, never lecturing.
     - `stuck_reframe`: breaks the passage into one smallest concrete first question/step when the student picks *"I don't see how"* in the "I'm stuck" drawer.
   - Document these four `mode` values (input expectations, system prompt behavior, and expected JSON schema — identical to existing `Answer` schema!) in `docs/ai-service-contract.md` as a ready-to-share handoff for the AI/RAG team.

---

### 5.4 Frontend Component Architecture & UX Details

All UI uses existing CSS variables (`--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--border-subtle`, `--ink-primary`, `--ink-secondary`, `--ink-muted`, `--accent`, `--warm`, `--sage`, `.btn-iris`, `.eyebrow-spark`, `.font-editorial`, `.text-airy`). Zero CSS is imported or copied from the HTML prototypes.

#### Minor CSS Polish (`frontend/src/index.css`)
- Add 4 theme-harmonized inline highlight tokens (both dark Black Velvet and light Editorial Paper):
  - `--hl-iris` / `--hl-iris-border` (violet tint)
  - `--hl-spark` / `--hl-spark-border` (amber tint)
  - `--hl-verdant` / `--hl-verdant-border` (emerald tint)
  - `--hl-rose` / `--hl-rose-border` (soft rose tint for tricky concepts / mistakes)
- Keep generous reading spacing (`leading-relaxed`) and clean flat surfaces without heavy drop shadows.

#### Modular Reader (`frontend/src/components/reader/`)
Refactor `ReaderView.tsx` into focused modules:
1. **`ReaderView.tsx`:** Coordinates lecture header, page filter, collapsible **Lecture Outline (Bird's-eye)** drawer (grouped by page + heading with quiet status dots: untouched / noted / recalled), resizable right split pane (`Split Notes` or `Split PDF` at `#page=N`), Zen mode, and active Guided Session chrome (only when `canUseGuidedSessions` is true).
2. **`PassageBlock.tsx`:** Renders each chunk with:
   - Inline painted highlights (splitting chunk text cleanly around saved `HighlightStart`/`HighlightEnd` or matching `HighlightQuote`, preserving `dir="auto"`). Clicking a painted highlight opens/focuses that highlight in the Notes pane.
   - Hover action bar (`Add Note`, `Highlight` with 4-dot color picker, `p.N` PDF jump, plus `Ask AI` when `canUseAiExplain` is enabled, and `Classmate` when `canUseAiExplain && canUseGuidedSessions` is enabled).
   - Floating text-selection popover: `Highlight (4 colors)`, `Quote to Note` (prefills structured response prompt *"What I make of it"* / *"When I'd use it"*), `Make Card`, `Copy`, plus `Ask AI` if enabled.
3. **`SteppedAiPanel.tsx`:** Replaces the instant answer dump whenever `canUseAiExplain` is enabled:
   - When `canUseAiHints` (`recallHints`) is `true` (`Guided Companion`, `Full AI Assist`, or `Custom`), starts at **Step 0 (Think First)** prompting for a short guess/draft (with a 1-click *"Skip straight to explanation"* option for quick term lookups), then progresses **Step 1 (`hint_nudge`)** -> **Step 2 (`hint_clue`)** -> **Step 3 (Full Explanation)**. When `canUseAiHints` is `false` in `Custom`, opens directly at Step 3 (Full Explanation).
   - **Classmate Tab (`classmate_probe`):** Shown when `canUseAiExplain && canUseGuidedSessions` (`Full AI Assist` or `Custom`), letting the student explain the passage in their own words and receive a single probing peer question back.
   - **Turning Point Capture:** If the student revises their initial draft after a nudge/explanation, offers a 1-click **"Save Turning Point"** chip storing `{ beforeText, afterText, chunkId, pageNumber }` on the active `"guided"` session (or lazily creating a silent `"reader_assist"` session when outside a guided session), and optionally saves the corrected text to Notes explicitly via **Keep in Notes**.
4. **`GuidedSessionStart.tsx`** *(only when `canUseGuidedSessions` is true and no active session is running for the lecture)*:
   - Compact inline card at the top of the Course Studio (never an inescapable full-screen blocker), styled in Black Velvet / Editorial Paper:
     - Pick time block (`15m` / `25m` / `45m`) and plain-language aim (*"Understand the main idea"*, *"Prepare for quiz"*, *"Review weak spots"*, or custom).
     - Optional **Warm-up** card: pulls 1 recent chunk/note from the same course so the student tries recalling it in 1 line before diving in (skippable).
     - Optional **Reading Question** input: *"One question you want answered before you finish"*.
     - Primary Electric Iris pill **`Start Session`** + Ghost link **`Skip to lecture`** (goes straight to the frictionless Reader).
5. **`GuidedSessionBar.tsx`** *(only while a Guided Session is active)*:
   - Single calm slim bar directly under the Reader header:
     - Shows pinned **Reading Question** (clickable to mark answered inline).
     - **`Park thought`** button -> minimal popover to jot a distraction and get back to reading (shows badge count; waits until wrap-up).
     - **`I'm stuck`** button -> calm 3-path drawer:
       1. *I don't see how* -> breaks current passage into 1 smallest next question (`stuck_reframe` if AI on, or manual "restate 1 sentence" prompt if AI off).
       2. *I can't get started* -> switches to a 2-minute micro-step (pick just 1 chunk and highlight 1 phrase) + starts a subtle non-nagging focus countdown.
       3. *I don't think I can* -> surfaces 2 real facts from the student's own DB history (e.g., past recalls completed, turning points overcome, strong lectures in this course).
     - **`Wrap up`** button -> opens `GuidedSessionWrapUp`.
6. **`GuidedSessionWrapUp.tsx`**:
   - Clean 1-page closing view with lecture text hidden:
     1. **Closed-book recall:** Write what you want to remember (saves to `session.RecallText`).
     2. **Open reading question:** Answer it now or keep it open for next time.
     3. **Parked thoughts:** Review and check off or copy any thoughts parked during the session.
     4. **Return plan:** Pick a date (Tomorrow / +3 days / +7 days / custom) + optional cue (*"after Thursday lab"*) -> creates a real `CalendarEntry` and marks the session `Completed`.

#### Upgraded Notes (`NotesView.tsx`)
- Add **Edit / Preview** toggle (lightweight safe Markdown renderer for headings, bold/italic, lists, code, blockquotes, and RTL support).
- Add **Tag pills** on every note, inline tag editor (`+ tag`), and tag filter chips in the left master list.
- Show **Highlight color dot** and structured quote prompts cleanly.
- Preserve existing optimistic concurrency (`version` / HTTP 409) and bi-directional **Jump to Passage** / **Open PDF** chips.

#### Upgraded Techniques (`TechniquesView.tsx` & `ActiveRecallView.tsx`)
- **Flashcards & Due Review:**
  - Inside a course (`Techniques -> Flashcards`), defaults to **Course Due Queue** (`GET /api/notes/review-queue?projectId=...`, with a toggle for *"Active lecture only"*) so every due card in that course is drained cleanly without switching lectures manually, plus a manual card creator and practice-only lecture fallback cards (with explicit **"Save as Card"**).
  - Clicking **Due Review** on the Home Dashboard jumps straight into the course with the most overdue card on `Techniques -> Flashcards` (keeping the top-level shell clean with no extra sidebar tab). *(Call made: keeps Home/Settings/Courses navigation minimal.)*
  - Replace the volatile `Set<string>` mastery button with a **1-tap Confidence Check** before/on reveal: **`Sure`** / **`Shaky`** / **`Guessing`**, followed by **`Got it`** / **`Missed it`** -> calls `POST /api/notes/{id}/review`.
  - When **`Missed it`** is clicked, smoothly reveal an optional **Memory Hook** input (*"Add an analogy, image, or mental cue to see before the answer next time"*) saved on the card and shown as a hint before flipping on future reviews.
  - `NotesView` also includes a compact **"In Flashcards"** toggle button on any note so students can opt any `Manual`, `Highlight`, or `AiExplanationEdited` note into the spaced review queue explicitly.
- **Active Recall (`ActiveRecallView.tsx`):**
  - Allow resuming an existing `Active`/`Paused` session from the session history list instead of always resetting to Step 1.
  - Add optional **Turning Point** save when comparing Step 2 recall against Step 3 source passages.

#### Upgraded Home Dashboard (`DashboardHome.tsx`)
- Keep the existing hero banner (`ConstellationBrain`), metric strip, 12-week goal-scaled heatmap, General Weak Points + Show More course breakdown, and Strong Points.
- Add a clean **Continue Studying + Due Review** strip right below the hero when a recent session/lecture, upcoming `CalendarEntry` return plan, or due flashcards exist — each with a 1-click jump straight into the exact course, lecture, and chunk.
- Add a 2-tab pill switcher above the analytics section: **Overview** (existing heatmap + strong/weak points) | **How I Learn**:
  - **Confidence Calibration** 2×2 grid (`Sure & Right`, `Sure & Missed — Confident Mistakes`, `Uncertain & Right`, `Uncertain & Missed`).
  - **AI Help Levels Used** breakdown (`Independent`, `Nudge`, `Clue`, `Full Explanation`) — factual, zero nagging or scores.
  - **Turning Points** feed (old idea -> revised understanding, with source jump).
  - **Open Reading Questions** carried forward from recent sessions (clicking jumps right to the passage).

---

## 6. AI/RAG Team Handoff (Zero Edits to `ai-service/`)

We will append a clear section in `docs/ai-service-contract.md` specifying the 4 new `mode` values the frontend/C# backend will send over the existing `POST /v1/ai/explain-chunk` endpoint (with the student's draft in `question`):

| `mode` value | Expected `question` payload | Desired RAG / Gemini behavior |
| :--- | :--- | :--- |
| `hint_nudge` | Student's initial draft or guess | Point at the specific gap or misconception in 1–2 sentences using only lecture evidence; do **not** reveal the full answer. |
| `hint_clue` | Student's draft after nudge | Give a stronger clue referencing key terms or mechanism from the passage/evidence; still stop short of writing a full summary. |
| `classmate_probe` | Student's self-explanation | Act as a classmate listening to the student's explanation and ask one concise follow-up question targeting an unclear or missing link; never lecture. |
| `stuck_reframe` | Optional note on what feels confusing | Break the passage down into one smallest concrete starting question grounded in the first key concept of the passage. |

Because `ai-service/app.py` already accepts `mode: str` and `question: str | None`, the current hosted Render service will accept these calls without HTTP 422 errors, and once the AI team adds those four mode instructions to `generate()`, responses will upgrade automatically with zero C# or React changes.

---

## 7. Left to the Builder

- Exact component prop types, helper utility decomposition (e.g., lightweight Markdown previewer and inline highlight span splitter without heavy dependencies), and unit/build verification steps.
- Exact CSS spacing adjustments on `ReaderView`, `DashboardHome`, and `StudyModePicker` while staying strictly within the Black Velvet and Editorial Paper CSS custom properties.
- Exact `CalendarEntry` DTO field naming and startup SQL idempotency checks in `Program.cs`.
