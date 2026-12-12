# ScoutIQ — AI Talent Market Intelligence Agent

**Live Application:** https://scoutiq-client-production.up.railway.app

ScoutIQ is a human-in-the-loop AI agent that converts a natural-language hiring request into an **evidence-backed Talent Market Intelligence Report** using real job postings from the Adzuna Jobs API. Every numerical claim, salary percentile, employer count, and skill frequency is traceable to real job data—never fabricated.

---

## Problem Statement
Recruiters and customer success managers need fast, reliable answers before launching a hiring campaign:
- How many relevant job postings are active?
- Which employers are actively hiring?
- What salary range is the market offering?
- Which technical and soft skills are most in demand?
- How competitive is the market, and what job title and salary band should be recommended?

Manual job-board research is slow and inconsistent, while naive single-prompt LLMs hallucinate statistics. ScoutIQ solves this by combining **LangGraph stateful orchestration**, **human-in-the-loop clarification**, **real tool calling**, and **deterministic Python analytics** inside a clean **MERN + Python** monorepo.

---

## Key Features
- **16-Node LangGraph `StateGraph`**: Explicit typed `AgentState`, custom reducers, conditional edges, and checkpointing (`MemorySaver` / `SqliteSaver`).
- **Cross-Run Long-Term Memory (LangGraph Store)**: Persistent `SqliteStore(BaseStore)` (`put`/`get`/`search`/`delete`) storing user-isolated roles, approved hiring preferences, and observed role skills across `thread_id`s without ever overriding explicit new requests.
- **Genuine Human-in-the-Loop (HITL)**: Uses LangGraph `interrupt()` and `Command(resume=...)` with a stable `thread_id` for clarification (`"Engineer, Texas"`) and optional search-plan approval.
- **Real Tool Calling**: Adzuna Jobs API implemented as a LangChain `@tool` (`search_adzuna_jobs`) bound via `bind_tools()`, with Pydantic argument validation and bounded exponential-backoff transport retries.
- **Bounded Search Broadening**: Automatically broadens title variants (Retry 1) and date range (Retry 2) if relevant postings fall below threshold—capped at 2 retries.
- **Context-Safe Parallel Batching**: Uses LangGraph's `Send` API to fan out batches (>200 postings mandatory) and merges results deterministically via `merge_batch_results`.
- **Deterministic Market Analytics**: Python-computed median, p25, p75, IQR, disclosure %, hourly-to-annual normalization (`2080 hrs/yr`), currency isolation, and normalized skill counts (counted once per posting).
- **Explainable Confidence & Hiring Outlook**: Configurable `High`/`Medium`/`Low` confidence and `Favourable`/`Competitive`/`Hard to fill` heuristic with explicit demand-vs-supply disclosure.
- **Enterprise SaaS Frontend**: React + TypeScript + Tailwind CSS + Recharts dashboard with live execution trace, HITL clarification UI, and JSON/Markdown/PDF exports.

---

## System Architecture

```mermaid
flowchart LR
    U[Recruiter / User] --> FE[React + Vite + TypeScript UI]
    FE -->|REST API| EX[Express + TypeScript + Zod Gateway]
    EX <-->|Reports & History| DB[(MongoDB)]
    EX -->|HTTP /internal/research/*| FA[FastAPI + LangGraph Agent]
    FA <-->|State Checkpoints| CP[(LangGraph Checkpointer)]
    FA -->|Tool Calling| LLM[Gemini / OpenAI]
    FA -->|@tool search_adzuna_jobs| AZ[Adzuna Jobs API]
```

---

## LangGraph Workflow

```mermaid
flowchart TD
    START((START)) --> intake_request --> assess_clarity
    assess_clarity -->|Clear| create_search_plan
    assess_clarity -->|Ambiguous| clarify_request
    clarify_request -->|Command resume| assess_clarity

    create_search_plan -->|Approval Off| select_and_call_jobs_tool
    create_search_plan -->|Approval On| approve_search_plan
    approve_search_plan -->|Command resume| select_and_call_jobs_tool

    select_and_call_jobs_tool --> deduplicate_postings --> filter_relevant_postings --> evaluate_posting_count
    evaluate_posting_count -->|Below threshold & retries < 2| broaden_search --> select_and_call_jobs_tool
    evaluate_posting_count -->|Enough postings: Send API| analyse_batch --> merge_analysis --> calculate_statistics
    evaluate_posting_count -->|0 postings after retries| calculate_statistics

    calculate_statistics --> generate_market_brief --> validate_evidence --> finalize_report --> END((END))
```

---

## Typed State (`AgentState`)
Defined in [`agent/app/graph/state.py`](agent/app/graph/state.py):
- **Identity & Request**: `thread_id`, `original_request`, `role`, `location`, `country`, `seniority`, `work_mode`, `currency`
- **HITL**: `is_clear`, `clarity_reasoning`, `clarification_questions`, `clarification_answers` (`append_items`), `clarification_count`, `require_plan_approval`, `plan_approved`
- **Search**: `search_plan`, `search_attempts`, `search_history` (`append_items`), `api_reported_total`, `raw_postings`, `unique_postings`, `relevant_postings`
- **Parallel Batches**: `batch_results` (`merge_batch_results` keyed by `batch_index` to prevent double counting)
- **Analytics & Audit**: `salary_statistics`, `skill_statistics`, `employer_statistics`, `evidence`, `confidence_levels`, `assumptions`, `limitations`, `data_quality_warnings`, `errors`, `execution_events`
- **Output**: `final_brief`, `status`

---

## Human-in-the-Loop & Tool Calling
- **HITL**: `clarify_request` calls `interrupt({"type": "clarification", "questions": ...})`. Express persists `waiting_clarification` and returns the questions to React. Submitting answers calls `POST /api/research/:id/resume`, which invokes `graph.ainvoke(Command(resume={"answers": ...}), config={"configurable": {"thread_id": thread_id}})`. The graph resumes from its checkpoint without restarting.
- **Tool Calling**: `select_and_call_jobs_tool` binds `search_adzuna_jobs` to the configured LLM (`gemini` or `openai`) via `bind_tools()`, validates arguments with `AdzunaSearchInput`, and executes `AdzunaClient.search()` with bounded exponential backoff on `429`, `5xx`, and timeouts.

---

## Confidence Scoring & Salary Methodology
- **Confidence (`High` / `Medium` / `Low`)**: Configured via `CONFIDENCE_HIGH_MIN_POSTINGS` (25), `CONFIDENCE_MEDIUM_MIN_POSTINGS` (10), `CONFIDENCE_HIGH_MIN_SALARY_DISCLOSURE` (0.40), and `CONFIDENCE_MEDIUM_MIN_SALARY_DISCLOSURE` (0.20), plus data-quality warning count.
- **Salary Normalization**:
  - Midpoint: `(salary_min + salary_max) / 2` when both bounds exist; single bound otherwise.
  - Hourly-to-Annual: `hourly * HOURLY_TO_ANNUAL_HOURS` (default `2080`).
  - Currency Isolation: Never mixes currencies; isolates dominant/preferred currency and emits a warning if mixed currencies appear.
  - Disclosure Distinction: Tracks `employer_disclosed_count` vs `provider_estimated_count` (`salary_is_predicted`).
  - Insufficient Evidence: Marks `insufficient_evidence=True` if `< 3` postings report usable salary data.

---

## Installation & Running

### 1. Environment Variables
Copy `.env.example` to `.env` and fill in your keys:
- `LLM_PROVIDER` (`gemini` or `openai`)
- `GEMINI_API_KEY` / `OPENAI_API_KEY`
- `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`
- `MONGODB_URI` (default `mongodb://localhost:27017/scoutiq`)

### 2. Local Development
```bash
# Terminal 1: Python Agent Service
cd agent
python -m venv .venv
.venv\Scripts\activate  # or source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Terminal 2: Express Backend
cd server
npm install
npm run dev

# Terminal 3: React Frontend
cd client
npm install
npm run dev
```

### 3. Docker Compose
```bash
docker compose up --build
```
Services: Frontend (`http://localhost:5173`), Express (`http://localhost:5000`), FastAPI (`http://localhost:8000`), MongoDB (`27017`).

---

## API Documentation
| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/research` | Start a new research session |
| `GET` | `/api/research` | List recent research reports |
| `GET` | `/api/research/:id` | Get full research session & report |
| `GET` | `/api/research/:id/status` | Poll live agent status & execution events |
| `POST` | `/api/research/:id/resume` | Submit clarification answers (`Command(resume=...)`) |
| `POST` | `/api/research/:id/approve` | Approve/edit SearchPlan (`Command(resume=...)`) |
| `GET` | `/api/research/:id/export/json` | Download validated JSON brief |
| `GET` | `/api/research/:id/export/markdown` | Download rendered Markdown report |
| `GET` | `/api/memory` | Inspect stored LangGraph Store memories for a `user_id` |
| `DELETE` | `/api/memory` | Clear stored LangGraph Store memories for a `user_id` |

---

## Testing
```bash
# Python Agent Tests (Pytest)
cd agent
pytest -v

# Express Backend Tests (Vitest)
cd server
npm test
```

---

## Checkpointer vs. LangGraph Store (Long-Term Memory)
- **Checkpointer (`MemorySaver`)**: Scoped to a single `thread_id` for workflow state and HITL `interrupt()` / `Command(resume=...)`.
- **LangGraph Store (`SqliteStore(BaseStore)`)**: Persistent SQLite-backed store (`./data/store.sqlite` or `/app/data/store.sqlite` on a Railway volume) scoped by versioned user namespaces `("scoutiq", "v1", "users", <user_id>, <category>)` (`roles`, `preferences`, `skills`).
- **Flow**: `intake_request` retrieves relevant past research and preferences; `create_search_plan` uses them as non-overriding advisory context (explicit request fields always win); `finalize_report` persists compact summaries (no raw job postings or secrets) with 90-day retention and item caps.

---

## Known Limitations, Trade-offs & Future Improvements
- **Employer Demand Only**: Job postings reflect employer demand, not candidate supply.
- **No Live FX Conversion**: Mixed currencies are isolated rather than converted without a live FX source.
- **Trade-off (MERN + Python)**: Running a dedicated FastAPI service adds one extra container, but gives native access to Python LangGraph (`Send`, `interrupt`, Pydantic) while keeping MERN clean.
- **Future Improvements**: Postgres/Redis LangGraph checkpointer for horizontal scaling, SSE streaming to the React UI, and multi-board aggregation.
