# ScoutIQ — Engineering Write-Up

## 1. Architecture & Design Decisions
ScoutIQ uses a decoupled **MERN + Python AI Agent** architecture. The Express + MongoDB gateway handles REST validation (Zod), report persistence, and client-facing exports, while the dedicated FastAPI service runs LangGraph natively in Python—giving first-class access to `StateGraph`, `interrupt()`, `Command(resume=...)`, `Send` API, and Pydantic structured outputs without sacrificing MERN stack ergonomics.

## 2. State Management & Long-Term Memory
Execution state and cross-run memory are cleanly separated:
- **LangGraph Checkpointer (`AgentState`)**: Owns single-thread workflow state, `clarification_count`, `search_attempts`, `raw_postings`, and parallel `batch_results` (merged deterministically via a `batch_index`-keyed reducer `merge_batch_results`).
- **LangGraph Store (`SqliteStore(BaseStore)`)**: Implements persistent cross-run memory (`put`, `get`, `search`, `delete`) in SQLite (WAL mode) under isolated namespaces `("scoutiq", "v1", "users", user_id, "roles"|"preferences"|"skills")`. `intake_request` retrieves relevant past roles/skills, `create_search_plan` applies stored preferences only when unspecified (explicit requests always override), and `finalize_report` persists compact summaries (never raw postings or secrets).
- **MongoDB (`ResearchReport`)**: Stores session metadata, execution trace events, and the final validated `MarketBrief` for fast dashboard queries and exports, linked via UUID `threadId`.

## 3. Human-in-the-Loop Approach
When `assess_clarity` detects an ambiguous request (e.g., `"Engineer, Texas"`), `clarify_request` invokes LangGraph `interrupt()` with 1–3 targeted questions. The graph checkpoints and returns `waiting_clarification` to the UI. When the user submits answers, Express forwards them to FastAPI, which resumes the exact `thread_id` via `Command(resume={"answers": ...})`. Clarity is re-evaluated without restarting the graph, and `max_clarification_rounds` prevents infinite loops. An optional second `interrupt()` (`approve_search_plan`) lets recruiters review/edit the `SearchPlan` before querying Adzuna.

## 4. Failure Modes & Mitigations
- **API Transients**: `AdzunaClient` isolates transport retries (exponential backoff on 429/5xx/timeouts) from the graph's max-2 search-broadening retries.
- **Zero / Low Postings**: After 2 broadening retries, the graph proceeds with available evidence and discloses the limitation; 0 postings return a graceful `insufficient_data` report rather than fabricating metrics.
- **Prompt Injection & LLM Formatting**: Job descriptions are explicitly marked as untrusted data; all numerical statistics (median, p25, p75, disclosure %, skill counts) are computed deterministically in Python, and `validate_evidence` clamps any hallucinated support counts.

## 5. Honest Limitations & Future Improvements
- **Demand vs. Supply**: Job postings measure employer demand, not candidate supply; Hiring Outlook explicitly discloses this.
- **Salary Coverage**: Many postings omit salary or provide Adzuna estimates; ScoutIQ reports disclosure rates and separates employer-disclosed vs. estimated pay.
- **Future Work**: Add Redis/Postgres checkpointer for multi-instance horizontal scaling, SSE streaming from FastAPI to React, and multi-source job board aggregation.
