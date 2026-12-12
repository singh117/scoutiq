"""Jobs tool calling, deduplication, relevance filtering, and search broadening nodes."""

from typing import Any
from langchain_core.messages import HumanMessage, SystemMessage

from app.config import get_settings
from app.graph.state import AgentState
from app.prompts.templates import TOOL_CALL_SYSTEM_PROMPT
from app.services.deduplication import deduplicate_job_postings, filter_relevant_job_postings
from app.services.llm import get_chat_model
from app.tools.adzuna import AdzunaError, search_adzuna_jobs
from app.utils.logging import get_logger, make_event

logger = get_logger(__name__)


async def select_and_call_jobs_tool(state: AgentState) -> dict[str, Any]:
    """
    Bind search_adzuna_jobs to the LLM, let the model generate tool call arguments
    from the SearchPlan, validate them, and execute the Adzuna Jobs API tool.
    """
    plan = state.get("search_plan") or {}
    attempt = state.get("search_attempts", 0) + 1
    existing_raw = list(state.get("raw_postings") or [])

    llm = get_chat_model(temperature=0.0).bind_tools([search_adzuna_jobs])
    prompt = (
        f"Execute job search attempt #{attempt} using this SearchPlan:\n"
        f"- job_title: {plan.get('primary_role', state.get('role', ''))}\n"
        f"- title_variants: {plan.get('alternative_titles', [])}\n"
        f"- location: {plan.get('location', state.get('location', ''))}\n"
        f"- country: {plan.get('country', state.get('country', 'us'))}\n"
        f"- date_range_days: {plan.get('date_range_days', 30)}\n"
        f"- target_postings: {plan.get('target_sample_size', 50)}\n"
        f"- page: 1\n"
    )

    tool_args: dict[str, Any] = {
        "job_title": plan.get("primary_role") or state.get("role") or "",
        "title_variants": plan.get("alternative_titles") or [],
        "location": plan.get("location") or state.get("location") or "",
        "country": (plan.get("country") or state.get("country") or "us").lower(),
        "date_range_days": int(plan.get("date_range_days") or 30),
        "page": 1,
        "target_postings": int(plan.get("target_sample_size") or 50),
    }

    try:
        ai_msg = await llm.ainvoke([
            SystemMessage(content=TOOL_CALL_SYSTEM_PROMPT),
            HumanMessage(content=prompt),
        ])
        if getattr(ai_msg, "tool_calls", None):
            call = ai_msg.tool_calls[0]
            if call.get("name") == "search_adzuna_jobs" and isinstance(call.get("args"), dict):
                tool_args.update(call["args"])
    except Exception as exc:
        logger.warning("LLM tool-call generation fallback used: %s", exc)

    try:
        result = await search_adzuna_jobs.ainvoke(tool_args)
        fetched = result.get("postings") or []
        api_total = max(int(state.get("api_reported_total", 0)), int(result.get("api_reported_total", 0)))
        combined_raw = existing_raw + fetched
        history_entry = {
            "attempt": attempt,
            "query": tool_args.get("job_title"),
            "variants": tool_args.get("title_variants", []),
            "location": tool_args.get("location"),
            "date_range_days": tool_args.get("date_range_days"),
            "retrieved_count": len(fetched),
            "api_reported_total": result.get("api_reported_total", 0),
        }
        return {
            "raw_postings": combined_raw,
            "api_reported_total": api_total,
            "search_attempts": attempt,
            "search_history": [history_entry],
            "status": "deduplicating",
            "execution_events": [
                make_event(
                    "fetching_jobs",
                    f"Search attempt #{attempt} retrieved {len(fetched)} postings (API reported {result.get('api_reported_total', 0)} total).",
                    history_entry,
                )
            ],
        }
    except AdzunaError as exc:
        logger.error("AdzunaError on attempt %d: %s", attempt, exc)
        return {
            "search_attempts": attempt,
            "errors": [str(exc)],
            "data_quality_warnings": [f"Jobs API error on attempt #{attempt}: {exc}"],
            "status": "deduplicating",
            "execution_events": [
                make_event("fetching_jobs_error", f"Jobs API error: {exc}", {"code": exc.code})
            ],
        }
    except Exception as exc:
        logger.error("Unexpected tool execution error on attempt %d: %s", attempt, exc)
        return {
            "search_attempts": attempt,
            "errors": [f"Tool execution error: {exc}"],
            "data_quality_warnings": [f"Unexpected search error on attempt #{attempt}: {exc}"],
            "status": "deduplicating",
        }


async def deduplicate_postings(state: AgentState) -> dict[str, Any]:
    """Remove duplicate postings by provider ID, canonical URL, and normalized tuple."""
    raw = state.get("raw_postings") or []
    unique, removed = deduplicate_job_postings(raw)
    return {
        "unique_postings": unique,
        "status": "filtering",
        "execution_events": [
            make_event(
                "removing_duplicates",
                f"Retained {len(unique)} unique postings ({removed} duplicates removed).",
                {"unique": len(unique), "removed": removed},
            )
        ],
    }


async def filter_relevant_postings(state: AgentState) -> dict[str, Any]:
    """Filter unique postings for relevance to the user's role, keywords, and seniority."""
    unique = state.get("unique_postings") or []
    plan = state.get("search_plan") or {}
    relevant = filter_relevant_job_postings(
        unique,
        primary_role=plan.get("primary_role") or state.get("role") or "",
        alternative_titles=plan.get("alternative_titles") or [],
        keywords=plan.get("keywords") or [],
        seniority=state.get("seniority"),
    )
    return {
        "relevant_postings": relevant,
        "status": "filtering",
        "execution_events": [
            make_event(
                "filtering_relevant",
                f"Identified {len(relevant)} relevant postings out of {len(unique)} unique postings.",
                {"relevant": len(relevant)},
            )
        ],
    }


async def evaluate_posting_count(state: AgentState) -> dict[str, Any]:
    """Evaluate whether enough relevant postings were found or if broadening is needed."""
    settings = get_settings()
    plan = state.get("search_plan") or {}
    relevant = state.get("relevant_postings") or []
    threshold = int(plan.get("min_relevant_threshold") or settings.min_relevant_postings)
    attempts = int(state.get("search_attempts") or 0)
    max_total_attempts = 1 + settings.max_search_retries

    limitations: list[str] = []
    if len(relevant) < threshold and attempts >= max_total_attempts:
        limitations.append(
            f"Search broadening exhausted after {attempts} attempts; proceeding with {len(relevant)} relevant postings (below target threshold of {threshold})."
        )

    return {
        "limitations": limitations,
        "execution_events": [
            make_event(
                "evaluate_count",
                f"Evaluated {len(relevant)} relevant postings (threshold={threshold}, attempt={attempts}/{max_total_attempts}).",
                {"relevant": len(relevant), "threshold": threshold, "attempts": attempts},
            )
        ],
    }


async def broaden_search(state: AgentState) -> dict[str, Any]:
    """
    Broaden search parameters safely without violating user constraints:
    - Retry 1 (after initial search): expand title variants.
    - Retry 2: expand date range window (e.g. 30 -> 60 days).
    """
    plan = dict(state.get("search_plan") or {})
    attempts = int(state.get("search_attempts") or 1)
    assumptions: list[str] = []

    if attempts == 1:
        primary = plan.get("primary_role") or state.get("role") or ""
        variants = list(plan.get("alternative_titles") or [])
        extra = [f"{primary} Specialist", f"Associate {primary}", f"{primary} Lead"]
        for v in extra:
            if v not in variants and v.lower() != primary.lower():
                variants.append(v)
        plan["alternative_titles"] = variants[:5]
        assumptions.append(f"Retry 1: Expanded title variants to {plan['alternative_titles']} while preserving location and role.")
        msg = "Broadening search (Retry 1): expanding job title variants."
    else:
        current_days = int(plan.get("date_range_days") or 30)
        new_days = min(90, current_days + 30)
        plan["date_range_days"] = new_days
        assumptions.append(f"Retry 2: Expanded lookback window from {current_days} to {new_days} days.")
        msg = f"Broadening search (Retry 2): expanding date range to {new_days} days."

    return {
        "search_plan": plan,
        "assumptions": assumptions,
        "status": "broadening_search",
        "execution_events": [make_event("broadening_search", msg, {"attempt_next": attempts + 1})],
    }
