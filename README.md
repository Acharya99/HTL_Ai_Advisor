# HTL Co. India — AI Solution Advisor & Intelligent Sales Agent

Production-quality AI-powered B2B Solution Advisor, Technical Requirement Engineer, RAG Knowledge Assistant, and Sales Qualification platform for **HTL Co. India Pvt. Ltd.** (`https://htlco.co.in`).

## Architecture

- **Frontend (`frontend/`)**: Next.js (App Router, TypeScript, Tailwind CSS, Lucide Icons)
  - `/` — Main AI Solution Advisor (`"How can HTL help you?"`, 6 quick-start pathways, progressive chat discovery, split-pane requirement profile, product cards with real HTL images, Limitation Engine, comparison matrix, consulting/software briefs, and sales handoff/call request).
  - `/catalog` — Browse verified HTL hardware products, software & AI capabilities, services (Distribution, AMC, PCM), training & education, case studies, and global offices.
  - `/admin` — Authenticated Admin Dashboard with analytics, Knowledge Gap Report, feedback tracking, live `htlco.co.in` crawl/staging review, document/PDF/JSON ingestion, and product management.
- **Backend (`backend/`)**: Python FastAPI + SQLite + Hybrid RAG + Configurable `AIProvider`
  - `app/seed_data.py` — Verified catalogue extracted from `https://htlco.co.in` (34 hardware product lines, 6 software/AI divisions, 5 services/training programs, 8 case studies, company profile).
  - `app/llm/provider.py` — Provider abstraction (`deterministic`, `openai`, `anthropic`, `gemini`, `local`).
  - `app/rag/` — Hybrid retrieval (metadata filtering + BM25-style keyword scoring + vector similarity) and live WordPress/HTML crawler with staging review so verified product data is never overwritten automatically.
  - `app/engine/` — Progressive requirement extractor, vague-requirement clarification, configurable weighted product matcher (30/25/15/10/10/5/5), Limitation Engine (Verified / Inferred / Unknown), Combined Solution builder, and Comparison Matrix.
  - `app/services/handoff.py` — Sales team routing, structured sales email generator, CRM JSON export, optional SMTP/Resend/webhook integration, and call request handling.

## Running Locally

### 1. Backend (FastAPI)

```bash
cd backend
cp .env.example .env
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend (Next.js)

```bash
cd frontend
npm run dev
```

Open `http://localhost:3000`.

### 3. Running Tests

```bash
cd backend
.venv/bin/pytest -v
```
