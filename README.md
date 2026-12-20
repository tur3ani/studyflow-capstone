# StudyFlow — Bilingual AI Study Workspace (Capstone)

Full-stack study studio built with **React + TypeScript (Vite + Tailwind CSS)**, **C# ASP.NET Core Web API (.NET 10)**, and **PostgreSQL 16 + pgvector (Docker)** — with a clean HTTP/JSON contract ready for the AI team's **Python FastAPI** service.

## Architecture Overview

```text
React + TypeScript (Vite, :5173)
        │  REST + JWT Auth
        ▼
C# ASP.NET Core Web API (:5080) ──► Private File Storage (App_Data/private-files)
   │                    │
   │ EF Core + Npgsql   │ JSON / Multipart HTTP (or Mock Dev Mode)
   ▼                    ▼
PostgreSQL 16 +     Python FastAPI AI Service (:8000)
pgvector (:5432)    (Built by AI team — see docs/ai-service-contract.md)
```

## Implemented Features

- **Human-First Non-AI Study Pipeline (AI Completely Optional):** Every core workflow — PDF reading, highlights, margin notes, 1-line summaries, personal glossaries, active recall, self-authored quizzes, manual flashcards, mind maps, and analytics — works **100% without AI**. Students default to **Pure Study** mode and can opt in/out globally or per feature (`Paragraph & Term Explanations`, `AI Quiz Drafts`, `Recall Hints`) from the top-right mode switcher without affecting UX.
- **Main Student Dashboard (`/api/dashboard`):** Profile summary, 12-week study consistency heatmap, Independence Index, and real PostgreSQL-backed **Strong Points** & **Weak Points / Review Queue** with one-click jump to any passage.
- **Study Reader:**
  - Private PDF upload & page-by-page chunking with UTF-8 sanitization and OCR detection flags.
  - Warm Paper Light & Warm Obsidian Dark themes, `Ctrl+K` Command Palette, persisted personal Glossary Ribbon, and 1-click Zen Focus Mode.
  - Floating text-selection toolbar (**Highlight**, **Add Note**, **Define Term**, **Copy**, plus optional **Ask AI** when enabled) and inline manual note / 1-line summary / glossary composers.
  - Resizable 3-way split view: **Single** | **Split Notes** (live side-by-side notebook with All / Highlights / Glossary filters) | **Split Original PDF** opening directly at the exact clicked page (`#page=N`).
- **Source-Linked Notebook (`Notes`):** Master-detail Markdown editor with RTL/LTR support, optimistic version concurrency, and clickable source citation chips that pulse and scroll to the exact passage or PDF page.
- **Techniques Hub:**
  - **Active Recall** (3-step closed-book recall board persisted via `/api/sessions`)
  - **Quizzes** (self-authored MCQ & written questions via `/api/documents/{id}/quiz/questions`, plus optional AI drafts, feeding directly into Dashboard Strong/Weak Points)
  - **Mind Map** (interactive page-branched concept map with node inspector)
  - **Flashcards** (manual card creator + interactive flip-deck built from glossary terms, highlights, and notes)

---

## Quick Start

### 1. Start PostgreSQL (with `pgvector`)
```powershell
docker compose up -d
```

### 2. Run the C# Backend API (`http://localhost:5080`)
```powershell
cd backend/StudyApp.Api
dotnet run
```
- Interactive OpenAPI docs (Scalar): `http://localhost:5080/scalar/v1`
- Health check: `http://localhost:5080/api/health`

### 3. Run the React Frontend (`http://localhost:5173`)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## Connecting the AI Team's Python FastAPI Service

By default, `backend/StudyApp.Api/appsettings.Development.json` uses `"UseMock": true`, which extracts real text from uploaded PDFs via PdfPig and generates bilingual mock explanations so you can develop and demo immediately.

### Hosted Gemini on Render

From the repository root, run these PowerShell commands once per developer. Enter the team's HTTPS Render service URL and the internal token shared privately by the service owner. The token must match Render's `AI_INTERNAL_API_KEY`. Only Render needs the Gemini key.

```powershell
$project = 'backend/StudyApp.Api'
dotnet user-secrets set 'AiService:BaseUrl' (Read-Host 'Render service URL including https://') --project $project
$token = Read-Host 'Render internal token' -AsSecureString
@{ 'AiService:InternalApiKey' = [System.Net.NetworkCredential]::new('', $token).Password } | ConvertTo-Json -Compress | dotnet user-secrets set --project $project
dotnet user-secrets set 'AiService:UseMock' true --project $project
dotnet user-secrets set 'AiService:MockExplanation' false --project $project
dotnet run --project $project --launch-profile http
```

The Development profile loads these settings from your user account. Existing `AiService__...` environment variables override them. Keep `UseMock=true` for local PDF extraction because the Reader Python app only implements Explain. A service implementing both extraction and Explain can use `dotnet user-secrets set 'AiService:UseMock' false --project backend/StudyApp.Api`.

With PostgreSQL and the frontend running, open a document in Reader, enable **Guided Companion**, and choose **Ask AI → Explain this paragraph**. In browser developer tools, confirm the Explain POST returns HTTP 200, a populated `explanation`, and `providerMode` equal to `python-fastapi`. For lecture scope, ask a question answered in the document and follow a supporting page reference. If Explain returns 503, check the Render request logs. A Python 403 means the internal tokens differ or the header is missing.

### Local Python or mock explanations

For local Python, start the service from the repository root (install dependencies once):

```powershell
py -3 -m venv ai-service/.venv
.\ai-service\.venv\Scripts\python.exe -m pip install -r ai-service/requirements.txt
.\ai-service\.venv\Scripts\python.exe -m uvicorn app:app --app-dir ai-service --host 127.0.0.1 --port 8000
```

Set the Windows user environment variable `GEMINI_API_KEY` before opening the Python terminal. The first lecture search downloads `intfloat/multilingual-e5-small` from Hugging Face. Gemini receives the selected passage and, in lecture scope, the retrieved passages.

In a second PowerShell terminal at the repository root:

```powershell
$env:AiService__UseMock = "true"
$env:AiService__MockExplanation = "false"
$env:AiService__BaseUrl = "http://127.0.0.1:8000"
dotnet run --project backend/StudyApp.Api
```

To run in mock mode, set `$env:AiService__MockExplanation = "true"` and `$env:AiService__UseMock = "true"` in the backend terminal and restart the backend. Closing that terminal clears the session overrides. See [the AI contract](docs/ai-service-contract.md).
