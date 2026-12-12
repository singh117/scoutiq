"""LangGraph StateGraph definition for ScoutIQ with HITL, broadening retries, and Send API."""

from typing import Any, Literal, Union
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, START, StateGraph
from langgraph.store.base import BaseStore
from langgraph.types import Send

from app.config import get_settings
from app.graph.state import AgentState
from app.graph.store import create_store
from app.nodes.analysis import analyse_batch, calculate_statistics, merge_analysis
from app.nodes.intake import assess_clarity, clarify_request, intake_request
from app.nodes.planning import approve_search_plan, create_search_plan
from app.nodes.reporting import finalize_report, generate_market_brief, validate_evidence
from app.nodes.search import (
    broaden_search,
    deduplicate_postings,
    evaluate_posting_count,
    filter_relevant_postings,
    select_and_call_jobs_tool,
)


def route_after_clarity(state: AgentState) -> Literal["create_search_plan", "clarify_request"]:
    """Decision 1: Is the hiring request sufficiently clear?"""
    if state.get("is_clear", False):
        return "create_search_plan"
    return "clarify_request"


def route_after_plan(state: AgentState) -> Literal["approve_search_plan", "select_and_call_jobs_tool"]:
    """Optional second HITL interrupt for reviewing/editing the SearchPlan."""
    settings = get_settings()
    if state.get("require_plan_approval", settings.require_plan_approval):
        return "approve_search_plan"
    return "select_and_call_jobs_tool"


def route_after_evaluation(
    state: AgentState,
) -> Union[Literal["broaden_search", "calculate_statistics"], list[Send]]:
    """
    Decision 2: Are there enough relevant unique job postings?
    - If below threshold and retries remain (< 2 retries after initial): broaden_search.
    - If 0 relevant postings after retries: skip batch LLM analysis -> calculate_statistics.
    - Otherwise: fan out context-safe batches via LangGraph Send API.
    """
    settings = get_settings()
    plan = state.get("search_plan") or {}
    relevant = state.get("relevant_postings") or []
    threshold = int(plan.get("min_relevant_threshold") or settings.min_relevant_postings)
    attempts = int(state.get("search_attempts") or 0)
    max_total_attempts = 1 + settings.max_search_retries

    errors = " ".join(state.get("errors") or []).lower()
    fatal_auth = "credentials" in errors or "unauthorized" in errors

    if len(relevant) < threshold and attempts < max_total_attempts and not fatal_auth:
        return "broaden_search"

    if len(relevant) == 0:
        return "calculate_statistics"

    batch_size = max(1, settings.batch_size)
    sends: list[Send] = []
    for idx in range(0, len(relevant), batch_size):
        chunk = relevant[idx : idx + batch_size]
        sends.append(
            Send(
                "analyse_batch",
                {
                    "batch_index": idx // batch_size,
                    "batch_postings": chunk,
                },
            )
        )
    return sends


def create_checkpointer() -> Any:
    """Create configured LangGraph checkpointer (MemorySaver or SqliteSaver)."""
    settings = get_settings()
    if settings.checkpointer_backend == "sqlite":
        import os
        import sqlite3
        from langgraph.checkpoint.sqlite import SqliteSaver

        os.makedirs(os.path.dirname(settings.checkpointer_sqlite_path) or ".", exist_ok=True)
        conn = sqlite3.connect(settings.checkpointer_sqlite_path, check_same_thread=False)
        return SqliteSaver(conn)
    return MemorySaver()


def build_scoutiq_graph(checkpointer: Any | None = None, store: BaseStore | None = None):
    """Build and compile the complete 16-node ScoutIQ StateGraph."""
    builder = StateGraph(AgentState)

    # 1-3: Intake & HITL Clarification
    builder.add_node("intake_request", intake_request)
    builder.add_node("assess_clarity", assess_clarity)
    builder.add_node("clarify_request", clarify_request)

    # 4-5: Search Planning & Optional Approval
    builder.add_node("create_search_plan", create_search_plan)
    builder.add_node("approve_search_plan", approve_search_plan)

    # 6-10: Tool Calling, Deduplication, Filtering & Broadening Loop
    builder.add_node("select_and_call_jobs_tool", select_and_call_jobs_tool)
    builder.add_node("deduplicate_postings", deduplicate_postings)
    builder.add_node("filter_relevant_postings", filter_relevant_postings)
    builder.add_node("evaluate_posting_count", evaluate_posting_count)
    builder.add_node("broaden_search", broaden_search)

    # 11-13: Parallel Batch Analysis & Deterministic Statistics
    builder.add_node("analyse_batch", analyse_batch)
    builder.add_node("merge_analysis", merge_analysis)
    builder.add_node("calculate_statistics", calculate_statistics)

    # 14-16: Brief Generation, Evidence Validation & Finalization
    builder.add_node("generate_market_brief", generate_market_brief)
    builder.add_node("validate_evidence", validate_evidence)
    builder.add_node("finalize_report", finalize_report)

    # Edges
    builder.add_edge(START, "intake_request")
    builder.add_edge("intake_request", "assess_clarity")
    builder.add_conditional_edges(
        "assess_clarity",
        route_after_clarity,
        {
            "create_search_plan": "create_search_plan",
            "clarify_request": "clarify_request",
        },
    )
    builder.add_edge("clarify_request", "assess_clarity")

    builder.add_conditional_edges(
        "create_search_plan",
        route_after_plan,
        {
            "approve_search_plan": "approve_search_plan",
            "select_and_call_jobs_tool": "select_and_call_jobs_tool",
        },
    )
    builder.add_edge("approve_search_plan", "select_and_call_jobs_tool")

    builder.add_edge("select_and_call_jobs_tool", "deduplicate_postings")
    builder.add_edge("deduplicate_postings", "filter_relevant_postings")
    builder.add_edge("filter_relevant_postings", "evaluate_posting_count")

    builder.add_conditional_edges(
        "evaluate_posting_count",
        route_after_evaluation,
        ["broaden_search", "calculate_statistics", "analyse_batch"],
    )
    builder.add_edge("broaden_search", "select_and_call_jobs_tool")

    builder.add_edge("analyse_batch", "merge_analysis")
    builder.add_edge("merge_analysis", "calculate_statistics")
    builder.add_edge("calculate_statistics", "generate_market_brief")
    builder.add_edge("generate_market_brief", "validate_evidence")
    builder.add_edge("validate_evidence", "finalize_report")
    builder.add_edge("finalize_report", END)

    cp = checkpointer if checkpointer is not None else create_checkpointer()
    st = store if store is not None else create_store()
    return builder.compile(checkpointer=cp, store=st)
