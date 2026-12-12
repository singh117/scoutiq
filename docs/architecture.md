# ScoutIQ Architecture Overview

## System Components
1. **React + TypeScript Frontend (`client/`)**: SaaS dashboard, natural-language intake form, HITL clarification & search plan approval panels, live execution trace, and Recharts-powered Market Intelligence Report.
2. **Express + MongoDB Gateway (`server/`)**: Validates API payloads with Zod, manages persistent report history in MongoDB via Mongoose, preserves `threadId` across turns, and serves JSON/Markdown exports.
3. **Python FastAPI + LangGraph Agent (`agent/`)**: Executes a 16-node `StateGraph` with typed `AgentState`, checkpointer persistence (`MemorySaver` / `SqliteSaver`), `interrupt()` / `Command(resume=...)` HITL, real `@tool` calling against Adzuna Jobs API, parallel `Send` API batch analysis, deterministic Python statistics, and Pydantic structured outputs.

## LangGraph Workflow
- **Intake & Clarity**: `intake_request` -> `assess_clarity` -> conditional `route_after_clarity` -> either `clarify_request` (HITL `interrupt()`) or `create_search_plan`.
- **Optional Plan Approval**: `create_search_plan` -> conditional `route_after_plan` -> `approve_search_plan` (optional second `interrupt()`).
- **Search & Broadening Loop**: `select_and_call_jobs_tool` -> `deduplicate_postings` -> `filter_relevant_postings` -> `evaluate_posting_count` -> conditional `route_after_evaluation` -> up to 2 `broaden_search` retries (Retry 1: title variants; Retry 2: date range).
- **Analysis & Reporting**: `Send("analyse_batch", ...)` -> `merge_analysis` -> `calculate_statistics` -> `generate_market_brief` -> `validate_evidence` -> `finalize_report`.

## Checkpointer vs. LangGraph Store
- **Checkpointer**: Owns single-thread execution snapshots and HITL `interrupt()` / `Command(resume=...)` state.
- **LangGraph Store (`agent/app/graph/store.py`, `agent/app/services/memory.py`)**: Persistent `SqliteStore(BaseStore)` implementing `put()`, `get()`, `search()`, `delete()`, and `list_namespaces()` across runs.
- **Namespace Isolation**: Every record is stored under `("scoutiq", "v1", "users", user_id, category)` where `category` is `roles`, `preferences`, or `skills`. Separate users cannot read or delete each other's memories.
- **Retrieval & Update Flow**: `intake_request` retrieves compact memory context; `create_search_plan` treats stored preferences as advisory fallbacks (explicit request fields always override); `finalize_report` writes deduplicated summaries on completed runs with retention and per-namespace item caps.
