"""Typed LangGraph AgentState and reducers for ScoutIQ."""

from typing import Annotated, Any, Literal, Optional
from typing_extensions import TypedDict


def append_unique_str(existing: list[str] | None, new: list[str] | None) -> list[str]:
    """Append strings while preserving order and avoiding exact duplicates."""
    base = list(existing or [])
    for item in new or []:
        if item and item not in base:
            base.append(item)
    return base


def append_items(existing: list[Any] | None, new: list[Any] | None) -> list[Any]:
    """Append list items sequentially."""
    base = list(existing or [])
    base.extend(new or [])
    return base


def merge_batch_results(
    existing: list[dict[str, Any]] | None,
    new: list[dict[str, Any]] | None,
) -> list[dict[str, Any]]:
    """
    Merge parallel batch analysis results deterministically by batch_index.
    Prevents double counting or lost updates when Send API fans out batches.
    """
    by_index: dict[int, dict[str, Any]] = {}
    for item in existing or []:
        idx = int(item.get("batch_index", len(by_index)))
        by_index[idx] = item
    for item in new or []:
        idx = int(item.get("batch_index", len(by_index)))
        by_index[idx] = item
    return [by_index[idx] for idx in sorted(by_index.keys())]


AgentStatus = Literal[
    "started",
    "assessing_clarity",
    "waiting_clarification",
    "planning_search",
    "waiting_plan_approval",
    "searching_jobs",
    "deduplicating",
    "filtering",
    "broadening_search",
    "analysing_batches",
    "calculating_statistics",
    "generating_brief",
    "validating_evidence",
    "completed",
    "insufficient_data",
    "failed",
]


class AgentState(TypedDict, total=False):
    """Typed state shared across all LangGraph nodes."""

    # Identity & Request
    thread_id: str
    user_id: Optional[str]
    original_request: str
    role: Optional[str]
    location: Optional[str]
    country: Optional[str]
    seniority: Optional[str]
    work_mode: Optional[str]
    currency: Optional[str]
    memory_context: dict[str, Any]

    # Clarity & HITL
    is_clear: bool
    clarity_reasoning: str
    clarification_questions: list[str]
    clarification_answers: Annotated[list[str], append_items]
    clarification_count: int
    require_plan_approval: bool
    plan_approved: bool

    # Search & Retrieval
    search_plan: Optional[dict[str, Any]]
    search_attempts: int
    search_history: Annotated[list[dict[str, Any]], append_items]
    api_reported_total: int
    raw_postings: list[dict[str, Any]]
    unique_postings: list[dict[str, Any]]
    relevant_postings: list[dict[str, Any]]

    # Parallel Batch Analysis (Send API compatible)
    batch_results: Annotated[list[dict[str, Any]], merge_batch_results]

    # Deterministic Statistics
    salary_statistics: Optional[dict[str, Any]]
    skill_statistics: Optional[dict[str, Any]]
    employer_statistics: Optional[dict[str, Any]]

    # Evidence, Confidence & Audit Trail
    evidence: list[dict[str, Any]]
    confidence_levels: dict[str, str]
    assumptions: Annotated[list[str], append_unique_str]
    limitations: Annotated[list[str], append_unique_str]
    data_quality_warnings: Annotated[list[str], append_unique_str]
    errors: Annotated[list[str], append_unique_str]
    execution_events: Annotated[list[dict[str, Any]], append_items]

    # Final Output
    final_brief: Optional[dict[str, Any]]
    status: AgentStatus
