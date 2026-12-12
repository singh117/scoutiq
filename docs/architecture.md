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
