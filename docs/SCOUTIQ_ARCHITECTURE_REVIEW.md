# ScoutIQ — Architecture Review

## 1. Current Architecture (Preserved)
- **Frontend**: React 18 + Vite + TypeScript + Tailwind CSS + TanStack Query + Recharts (`client/`)
- **API Gateway**: Express + TypeScript + Zod + Mongoose (`server/`)
- **AI Agent Service**: Python 3.11 + FastAPI + LangGraph (`StateGraph`, `MemorySaver`/`SqliteSaver`, `Send` API, `interrupt`/`Command`) + LangChain (`@tool`, `with_structured_output`) (`agent/`)
- **Database**: MongoDB 7 (`scoutiq-mongodb`, persistent volume `jveo_mongo_data`)

## 2. Strengths Identified
- Clean separation of deterministic Python analytics (`statistics.py`, `skills.py`, `deduplication.py`) from LLM synthesis (`reporting.py`).
- Parallel `Send("analyse_batch", ...)` with `merge_batch_results` reducer keyed by `batch_index` prevents double counting.
- `executeAgentStart` helper in `researchController.ts` eliminates duplicate agent-start/error persistence logic.
- React `ErrorBoundary`, `ToastProvider`, and `EvidencePostingsTable` are modular and typed.

## 3. Architectural Gaps Targeted in This Transformation
1. **Navigation Completeness**: Current shell has `Dashboard`, `New Research`, `Compare`. Adding functional `Research Library`, `Saved Reports`, and `Settings & Data Sources` views creates a cohesive B2B navigation structure without adding nonfunctional items.
2. **Interactive Evidence Drilldown**: `SkillItem.supporting_posting_ids` is already computed and stored in `MarketBrief.skill_statistics`, but the UI does not yet let a recruiter click a skill (e.g., `"SQL — 31 of 49 postings"`) to inspect the exact supporting postings!
3. **Comparison Depth**: `ComparePage` currently compares top-line numbers and shared top skills; adding **Employer Overlap**, **Work-Mode & Seniority comparison**, **Sample Compatibility warnings** (e.g., when comparing different currencies or small samples), and **Relative/Absolute deltas** makes comparison genuinely decision-ready.
4. **Backend Production Reliability**:
   - `server/src/middleware/security.ts`: `_hits` rate-limiter `Map` can grow unboundedly over long uptime without periodic pruning.
   - `server/src/index.ts`: Missing `SIGTERM` / `SIGINT` graceful shutdown handler to close HTTP server and MongoDB connection cleanly.
   - `server/src/app.ts` / `routes`: Expose a safe, secret-free `/api/system/config` (non-secret runtime metadata: `agentConnected`, `llmProvider`, `dataSource: "Adzuna Jobs API"`) for the Settings & Data Sources page.
   - `docker-compose.yml`: Add `healthcheck` to `agent` and `server` services for full container observability.
