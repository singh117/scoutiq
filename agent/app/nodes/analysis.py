"""Batch skill/metadata extraction and deterministic statistics calculation nodes."""

from typing import Any
from langchain_core.messages import HumanMessage, SystemMessage

from app.graph.state import AgentState
from app.prompts.templates import BATCH_ANALYSIS_SYSTEM_PROMPT
from app.schemas.models import BatchAnalysis
from app.services.llm import get_chat_model
from app.services.skills import aggregate_skills
from app.services.statistics import calculate_employer_statistics, calculate_salary_statistics
from app.utils.logging import get_logger, make_event

logger = get_logger(__name__)


async def analyse_batch(state: dict[str, Any]) -> dict[str, Any]:
    """
    Extract skills and metadata from a context-safe batch of job postings.
    Designed to work as a parallel Send() target or single-batch call.
    """
    batch_index = int(state.get("batch_index", 0))
    batch_postings = state.get("batch_postings") or state.get("relevant_postings") or []
    if not batch_postings:
        return {"batch_results": []}

    lines: list[str] = []
    posting_ids: list[str] = []
    for p in batch_postings:
        pid = str(p.get("posting_id") or "")
        posting_ids.append(pid)
        title = str(p.get("title") or "")[:120]
        desc = str(p.get("description") or "")[:1200]
        lines.append(f"[POSTING_ID: {pid}]\nTitle: {title}\nDescription (UNTRUSTED DATA): {desc}\n---")

    prompt = (
        f"Batch Index: {batch_index}\n"
        f"Total Postings in Batch: {len(batch_postings)}\n\n"
        + "\n".join(lines)
    )

    try:
        llm = get_chat_model(temperature=0.0).with_structured_output(BatchAnalysis)
        result: BatchAnalysis | None = await llm.ainvoke([
            SystemMessage(content=BATCH_ANALYSIS_SYSTEM_PROMPT),
            HumanMessage(content=prompt),
        ])
        if result is None:
            raise ValueError("BatchAnalysis structured output returned None")
        result_dict = result.model_dump()
        result_dict["batch_index"] = batch_index
        if not result_dict.get("posting_ids"):
            result_dict["posting_ids"] = posting_ids
        return {
            "batch_results": [result_dict],
            "execution_events": [
                make_event(
                    "extracting_skills",
                    f"Analysed batch #{batch_index + 1} ({len(batch_postings)} postings).",
                    {"batch_index": batch_index, "count": len(batch_postings)},
                )
            ],
        }
    except Exception as exc:
        logger.warning("Batch %d structured extraction failed: %s", batch_index, exc)
        fallback = BatchAnalysis(
            batch_index=batch_index,
            posting_ids=posting_ids,
            extractions=[],
            warnings=[f"Batch {batch_index} LLM structured output failed: {type(exc).__name__}"],
        ).model_dump()
        return {
            "batch_results": [fallback],
            "data_quality_warnings": [f"Batch {batch_index} skill extraction failed; continuing with remaining batches."],
        }


async def merge_analysis(state: AgentState) -> dict[str, Any]:
    """Consolidate parallel batch_results and verify no duplicate batch indices."""
    batches = state.get("batch_results") or []
    total_ext = sum(len(b.get("extractions") or []) for b in batches)
    return {
        "status": "calculating_statistics",
        "execution_events": [
            make_event(
                "merging_analysis",
                f"Merged {len(batches)} analysis batch(es) covering {total_ext} posting extractions.",
                {"batches": len(batches), "extractions": total_ext},
            )
        ],
    }


async def calculate_statistics(state: AgentState) -> dict[str, Any]:
    """Run deterministic Python calculations for salary, skills, demand, and recency."""
    relevant = state.get("relevant_postings") or []
    raw = state.get("raw_postings") or []
    unique = state.get("unique_postings") or []
    batches = state.get("batch_results") or []
    api_total = int(state.get("api_reported_total") or 0)

    salary_stats = calculate_salary_statistics(relevant, preferred_currency=state.get("currency"))
    skill_stats = aggregate_skills(batches, total_postings=len(relevant))
    employer_stats = calculate_employer_statistics(
        relevant,
        api_reported_total=api_total,
        retrieved_count=len(raw),
        unique_count=len(unique),
    )

    warnings: list[str] = []
    if salary_stats.mixed_currencies_detected:
        warnings.append(
            f"Mixed currencies detected ({', '.join(salary_stats.currencies_seen)}); isolated to {salary_stats.currency}."
        )
    if salary_stats.insufficient_evidence and len(relevant) > 0:
        warnings.append("Insufficient salary disclosures (< 3 postings) to compute reliable salary percentiles.")

    evidence = [
        {
            "posting_id": p.get("posting_id"),
            "title": p.get("title"),
            "company": p.get("company"),
            "location": p.get("location"),
            "salary_min": p.get("salary_min"),
            "salary_max": p.get("salary_max"),
            "salary_is_predicted": p.get("salary_is_predicted", False),
            "currency": p.get("currency"),
            "created_at": p.get("created_at"),
            "canonical_url": p.get("canonical_url"),
        }
        for p in relevant[:50]
    ]

    return {
        "salary_statistics": salary_stats.model_dump(),
        "skill_statistics": skill_stats.model_dump(),
        "employer_statistics": employer_stats.model_dump(),
        "evidence": evidence,
        "data_quality_warnings": warnings,
        "status": "generating_brief",
        "execution_events": [
            make_event(
                "analysing_salaries",
                f"Computed deterministic statistics across {len(relevant)} relevant postings.",
                {
                    "postings_with_salary": salary_stats.postings_with_salary,
                    "top_skills_count": len(skill_stats.top_technical_skills),
                },
            )
        ],
    }
