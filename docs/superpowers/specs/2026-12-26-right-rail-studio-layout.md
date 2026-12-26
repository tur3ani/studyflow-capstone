# Right Studio Rail & Calm Reading Desk — Design Spec

**Date:** 2026-12-26
**Branch:** `feat/profile-driven-study-workflow`
**Approved Option:** Option 1 — Slim Right Icon Rail (`48px`) + Expandable Right Tool Drawer with `⤢` expand toggle (Obsidian / Readwise pattern).

## 1. Layout Architecture (Inside a Course)
- **Top Bar (`h-12`, single row):** Sidebar expand toggle (when tucked) + `Home / Course · Lecture` breadcrumb + page selector (only when >1 page) on the left; compact `Focus` status/wrap-up chip (only in `Full AI Assist` / custom guided mode) + `Zen` toggle on the right. Removes the 3 center course tabs (`Study Reader | Notes | Techniques`) and the separate Reader sub-toolbar row completely.
- **Left Sidebar (`w-64`):** Courses & Lecture Sources + Study Mode Picker + Theme/Profile. Automatically tucks away when a right tool drawer opens on viewports `< 1360px` so the lecture column stays generous and readable.
- **Center Canvas:** Pure calm reading stream when reading, or full-width `NotesView` / `ActiveRecall` / `Flashcards` / `Quizzes` / `MindMap` / `GuidedSessionWrapUp` when selected from the Right Rail.
- **Right Studio Rail (`w-12`, hidden on Home Dashboard, Settings, and Zen Mode):**
  - **Reader Anchor:** `Study Reader` (`BookOpen`) — always one click back to reading.
  - **Reading Tools (open in resizable Right Drawer beside the lecture):**
    - `Outline` (`ListTree`) — Lecture headings and study markers.
    - `Notes` (`NotebookPen`, badge = lecture note count) — Compact Split Notes drawer beside the lecture with an **Expand (`⤢`)** button to open the full-canvas `NotesView`.
    - `Original Source` (`FileSearch`) — Original PDF at `#page=N` or clean `.txt`/`.md` source text.
    - `Focus & Stuck Helper` (`LifeBuoy`, shown ONLY when `canUseGuidedSessions` is enabled) — Houses focus session setup/reading question, `Park thought`, and the 3-path `I'm stuck` drawer (never covering the top of the lecture).
  - **Practice Techniques (open clean center studio with the rail docked on the right):**
    - `Active Recall` (`Brain`) — Closed-book 3-step recall (source hidden).
    - `Flashcards` (`Layers`, live green due-count badge) — Spaced review with confidence calibration and memory hooks.
    - `Quizzes` (`HelpCircle`) — Self-authored + optional AI draft quizzes.
    - `Mind Map` (`GitBranch`) — Structural concept map.
