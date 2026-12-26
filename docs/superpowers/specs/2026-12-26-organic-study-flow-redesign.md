# Organic Progressive Study Flow & Full-App QA Redesign

**Date:** 2026-12-26
**Branch:** `feat/profile-driven-study-workflow`
**Boundary:** `frontend/`, `backend/`, `docs/` only — **zero edits to `ai-service/`**, **Black Velvet / Editorial Paper CSS preserved**.

## 1. Core UX Problem Observed in Live QA
Live end-to-end QA across all pages at `1280x800` and `862x722` showed why the current study flow feels overwhelming instead of calm and natural:
1. **Viewport & Chrome Stacking:** The Home Dashboard hero canvas pushed primary actions below the 800px fold; inside `Full AI Assist`, up to 4 sticky header rows plus inline `GuidedSessionStart` (~350px) and `I'm stuck` (~48–75% viewport height) buried the lecture text; opening `Outline` alongside `Split Notes`/`Original PDF` crushed the reading column to ~70px.
2. **Disconnected Dead Ends:** Saving a note or highlight closed the drawer silently without surfacing it inline or bridging to Flashcards; finishing a lecture had no organic next-step bridge; completing Wrap-Up dropped the student back into an open AI drawer; toggling `Add to Flashcards` in Notes required a manual second Save with no link to practice; Active Recall Step 3 did not connect gaps into Flashcards or Quiz.
3. **Content & Logic Bugs:** `.txt`/`.md` uploads repeated the lecture title on every chunk instead of extracting section headings (`1.1`–`1.4`), Mind Map nodes rendered blank/squeezed, Quiz AI drafts used obvious boilerplate distractors, missed flashcards vanished into "All caught up" instead of re-queuing in-session, `Independence %` contradicted `How I Learn`, `Original PDF` threw a red error on `.txt` files, new accounts defaulted to Arabic in an English UI, and internal developer jargon leaked into student copy.

## 2. Chosen Approach — Calm Desk + Contextual Bridges (No Linear "Next" Wizard)
Rather than forcing a rigid Step 1 → Next → Step 2 wizard (which breaks non-linear university studying) or showing every tool at full volume at once, StudyFlow adopts **Progressive Disclosure with Organic Contextual Bridges**:
- **Above-the-fold calm focus:** Compact Home hero with one clear action; 1-row `GuidedSessionStart` focus ribbon (expandable for time/aim/warm-up); floating overlay drawers for `Park thought` and `I'm stuck`; mutually exclusive side drawers on standard laptop screens so reading width never collapses.
- **Earned contextual bridges:**
  - Saving a note/highlight displays a compact chip directly under the passage with a 1-click `+ Flashcard` toggle.
  - Reaching the bottom of a lecture shows an adaptive bridge (**Wrap up session**, **Recall the N passages you noted**, or **Review due flashcards**).
  - Completing Wrap-Up displays a calm **Session Recap** bridging to due flashcards, Home, or continued reading.
  - Toggling `In Flashcards` in Notes saves immediately and reveals `Practice now →`.
  - Missing a flashcard re-queues it at the end of the current round so the student immediately tests their new Memory Hook.
  - Spotting a mistake in Active Recall Step 3 offers 1-click `Turn into Flashcard` and `Test in Quiz`.
  - Clicking a Return Plan or Open Question from Home carries its reminder cue into a dismissible context strip in the Reader.
