"""Market brief generation, evidence validation, and finalization nodes."""

import json
from typing import Any
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.store.base import BaseStore

from app.graph.state import AgentState
from app.prompts.templates import MARKET_BRIEF_SYSTEM_PROMPT
from app.schemas.models import (
    EmployerStatistics,
    MarketBrief,
    MarketBriefLLM,
    MarketInsight,
    Recommendation,
    RunNotes,
    SalaryStatistics,
    SkillStatistics,
)
from app.services.confidence import compute_hiring_outlook, compute_overall_confidence
from app.services.formatter import format_market_brief_markdown
from app.services.llm import get_chat_model
from app.services.memory import save_research_memory
from app.utils.logging import get_logger, make_event

logger = get_logger(__name__)


async def generate_market_brief(state: AgentState) -> dict[str, Any]:
    """
    Generate the structured MarketBrief grounded in deterministic Python statistics.
    Handles zero usable postings gracefully with 'insufficient_data' status.
    """
    relevant = state.get("relevant_postings") or []
    salary_stats = SalaryStatistics(**(state.get("salary_statistics") or {}))
    skill_stats = SkillStatistics(**(state.get("skill_statistics") or {}))
    employer_stats = EmployerStatistics(**(state.get("employer_statistics") or {}))
    warnings = list(state.get("data_quality_warnings") or [])
    limitations = list(state.get("limitations") or [])
    assumptions = list(state.get("assumptions") or [])

    role = state.get("role") or (state.get("search_plan") or {}).get("primary_role") or state.get("original_request", "Target Role")
    location = state.get("location") or (state.get("search_plan") or {}).get("location") or "Unspecified"
    country = (state.get("country") or (state.get("search_plan") or {}).get("country") or "us").lower()

    overall_conf, conf_reason = compute_overall_confidence(len(relevant), salary_stats, len(warnings))
    outlook = compute_hiring_outlook(employer_stats, salary_stats)

    run_notes = RunNotes(
        thread_id=state.get("thread_id", "unknown"),
        questions_asked=list(state.get("clarification_questions") or []),
        answers_received=list(state.get("clarification_answers") or []),
        search_attempts=int(state.get("search_attempts") or 0),
        search_queries_executed=[
            str(h.get("query") or "") for h in (state.get("search_history") or []) if h.get("query")
        ],
        api_reported_total=employer_stats.api_reported_total,
        retrieved_postings=employer_stats.retrieved_postings,
        unique_postings=employer_stats.unique_postings,
        postings_analysed=len(relevant),
        assumptions=assumptions + salary_stats.normalization_notes,
        limitations=limitations + [outlook.limitation_disclosure],
        data_quality_warnings=warnings,
    )

    if len(relevant) == 0:
        brief = MarketBrief(
            status="insufficient_data",
            role=role,
            location=location,
            country=country,
            summary=(
                f"Insufficient real job posting data was found for '{role}' in '{location}' "
                f"after {run_notes.search_attempts} search attempt(s). No market metrics were fabricated."
            ),
            overall_confidence="Low",
            confidence_reasoning="Zero relevant unique postings were retrieved.",
            insights=[
                MarketInsight(
                    title="Insufficient Market Data",
                    finding=f"0 relevant job postings matched '{role}' in '{location}'.",
                    confidence="Low",
                    supporting_posting_count=0,
                    evidence_references=[],
                    caveat="Try broadening the role title or expanding the geographic region.",
                )
            ],
            recommendations=Recommendation(
                suggested_job_title=role,
                recommended_salary_band="Insufficient salary evidence",
                salary_band_supported=False,
                top_skills_to_highlight=[],
                rationale="Cannot recommend compensation or skills without real posting evidence.",
            ),
            hiring_outlook=outlook,
            salary_statistics=salary_stats,
            skill_statistics=skill_stats,
            employer_statistics=employer_stats,
            run_notes=run_notes,
            evidence_postings=[],
        )
        return {
            "final_brief": brief.model_dump(),
            "status": "validating_evidence",
            "execution_events": [
                make_event("generating_brief", "Generated insufficient-data brief (0 relevant postings).")
            ],
        }

    stats_payload = {
        "role": role,
        "location": location,
        "country": country,
        "overall_confidence": overall_conf,
        "hiring_outlook": outlook.model_dump(),
        "employer_statistics": employer_stats.model_dump(),
        "salary_statistics": salary_stats.model_dump(),
        "top_technical_skills": [s.model_dump() for s in skill_stats.top_technical_skills[:8]],
        "top_soft_skills": [s.model_dump() for s in skill_stats.top_soft_skills[:5]],
        "sample_posting_ids": [str(p.get("posting_id")) for p in relevant[:15]],
    }

    try:
        llm = get_chat_model(temperature=0.0).with_structured_output(MarketBriefLLM)
        llm_brief: MarketBriefLLM | None = await llm.ainvoke([
            SystemMessage(content=MARKET_BRIEF_SYSTEM_PROMPT),
            HumanMessage(content=f"Verified Market Statistics JSON:\n{json.dumps(stats_payload, indent=2)}"),
        ])
        if llm_brief is None:
            raise ValueError("MarketBriefLLM structured output returned None")
        summary = llm_brief.summary
        insights = llm_brief.insights
        rec_title = llm_brief.recommended_title
        rec_rationale = llm_brief.recommendation_rationale
    except Exception as exc:
        logger.warning("LLM MarketBrief generation failed, using deterministic fallback: %s", exc)
        summary = (
            f"Analysis of {len(relevant)} relevant job postings for {role} in {location} "
            f"shows {employer_stats.api_reported_total} total reported openings across {len(employer_stats.top_employers)} top employers."
        )
        insights = [
            MarketInsight(
                title="Active Hiring Demand",
                finding=f"Identified {len(relevant)} relevant unique postings with {employer_stats.recently_published_7d} published in the last 7 days.",
                confidence=overall_conf,
                supporting_posting_count=len(relevant),
                evidence_references=[str(p.get("posting_id")) for p in relevant[:5]],
            )
        ]
        rec_title = role
        rec_rationale = "Grounded directly in retrieved posting titles and deterministic market statistics."

    sal_band = (
        f"{salary_stats.currency} {salary_stats.p25:,.0f} - {salary_stats.p75:,.0f} (Median: {salary_stats.currency} {salary_stats.median:,.0f})"
        if not salary_stats.insufficient_evidence and salary_stats.p25 is not None and salary_stats.p75 is not None and salary_stats.median is not None
        else "Insufficient salary evidence"
    )

    brief = MarketBrief(
        status="completed",
        role=role,
        location=location,
        country=country,
        summary=summary,
        overall_confidence=overall_conf,
        confidence_reasoning=conf_reason,
        insights=insights,
        recommendations=Recommendation(
            suggested_job_title=rec_title,
            recommended_salary_band=sal_band,
            salary_band_supported=not salary_stats.insufficient_evidence,
            top_skills_to_highlight=[s.skill for s in skill_stats.top_technical_skills[:6]],
            rationale=rec_rationale,
        ),
        hiring_outlook=outlook,
        salary_statistics=salary_stats,
        skill_statistics=skill_stats,
        employer_statistics=employer_stats,
        run_notes=run_notes,
        evidence_postings=state.get("evidence") or [],
    )

    return {
        "final_brief": brief.model_dump(),
        "confidence_levels": {"overall": overall_conf},
        "status": "validating_evidence",
        "execution_events": [
            make_event("generating_brief", "Generated structured MarketBrief from verified statistics.")
        ],
    }


async def validate_evidence(state: AgentState) -> dict[str, Any]:
    """
    Validate that every insight's supporting_posting_count does not exceed
    actual relevant postings analysed, and attach warnings if needed.
    """
    brief_dict = dict(state.get("final_brief") or {})
    relevant_count = len(state.get("relevant_postings") or [])
    valid_ids = {str(p.get("posting_id")) for p in (state.get("relevant_postings") or [])}
    warnings: list[str] = []

    insights = brief_dict.get("insights") or []
    for ins in insights:
        cnt = int(ins.get("supporting_posting_count") or 0)
        if cnt > relevant_count:
            ins["supporting_posting_count"] = relevant_count
            warnings.append(f"Clamped insight '{ins.get('title')}' supporting count from {cnt} to {relevant_count}.")
        refs = ins.get("evidence_references") or []
        if not refs and relevant_count > 0:
            ins["evidence_references"] = sorted(valid_ids)[:3]

    brief_dict["insights"] = insights
    if warnings:
        rn = brief_dict.get("run_notes") or {}
        rn_warnings = list(rn.get("data_quality_warnings") or []) + warnings
        rn["data_quality_warnings"] = rn_warnings
        brief_dict["run_notes"] = rn

    return {
        "final_brief": brief_dict,
        "data_quality_warnings": warnings,
        "execution_events": [
            make_event("validating_evidence", "Validated evidence counts and posting references.", {"warnings": len(warnings)})
        ],
    }


async def finalize_report(state: AgentState, *, store: BaseStore) -> dict[str, Any]:
    """Render Markdown from the validated MarketBrief object, save cross-run memory, and mark complete."""
    brief = MarketBrief(**(state.get("final_brief") or {}))
    brief.markdown_report = format_market_brief_markdown(brief)
    final_status = "insufficient_data" if brief.status == "insufficient_data" else "completed"
    brief_dict = brief.model_dump()
    saved_count = save_research_memory(store, state.get("user_id"), brief_dict, state)

    return {
        "final_brief": brief_dict,
        "status": final_status,
        "execution_events": [
            make_event(
                "completed",
                f"Report finalized with status '{final_status}'.",
                {"memory_records_saved": saved_count},
            )
        ],
    }
