"""Search planning and optional human-in-the-loop plan approval nodes."""

from typing import Any
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.store.base import BaseStore
from langgraph.types import interrupt

from app.config import get_settings
from app.graph.state import AgentState
from app.prompts.templates import SEARCH_PLAN_SYSTEM_PROMPT
from app.schemas.models import SearchPlan
from app.services.llm import get_chat_model
from app.services.memory import retrieve_user_memory
from app.utils.logging import make_event


async def create_search_plan(state: AgentState, *, store: BaseStore) -> dict[str, Any]:
    """Generate a structured SearchPlan from the clarified hiring request."""
    settings = get_settings()
    role = state.get("role") or state.get("original_request", "")
    location = state.get("location") or ""
    country = (state.get("country") or "us").lower()
    seniority = state.get("seniority") or ""
    work_mode = state.get("work_mode") or ""

    memory_ctx = state.get("memory_context") or retrieve_user_memory(
        store, state.get("user_id"), state.get("original_request", ""), role=role, location=location
    )
    prefs = memory_ctx.get("preferences") or {}
    # Explicit new request fields always override stored preferences
    effective_seniority = seniority or str(prefs.get("seniority") or "")
    effective_work_mode = work_mode or str(prefs.get("work_mode") or "")
    known_skills = list(memory_ctx.get("role_skills") or [])[:6]
    past_roles = [
        f"{r.get('role')} ({r.get('location')})"
        for r in (memory_ctx.get("past_roles") or [])[:3]
        if r.get("role")
    ]

    prompt = (
        f"Role: {role}\n"
        f"Location: {location}\n"
        f"Country Code: {country}\n"
        f"Seniority: {effective_seniority or 'Not specified'}\n"
        f"Work Mode: {effective_work_mode or 'Not specified'}\n"
        f"Default Target Sample Size: {prefs.get('target_sample_size') or settings.default_target_postings}\n"
        f"Min Relevant Threshold: {settings.min_relevant_postings}\n"
    )
    if known_skills:
        prompt += f"Previously observed relevant skills for this role (advisory only): {', '.join(known_skills)}\n"
    if past_roles:
        prompt += f"Related past research context (advisory only, never override current request): {', '.join(past_roles)}\n"

    llm = get_chat_model(temperature=0.0).with_structured_output(SearchPlan)
    plan: SearchPlan | None = await llm.ainvoke([
        SystemMessage(content=SEARCH_PLAN_SYSTEM_PROMPT),
        HumanMessage(content=prompt),
    ])

    if plan is None:
        plan = SearchPlan(
            primary_role=role,
            alternative_titles=[],
            location=location,
            country=country,
            keywords=[w for w in role.split() if len(w) > 2][:4],
            date_range_days=30,
            target_sample_size=settings.default_target_postings,
            min_relevant_threshold=settings.min_relevant_postings,
            reasoning="Deterministic fallback search plan constructed from clarified request.",
        )

    plan_dict = plan.model_dump()
    if not plan_dict.get("country"):
        plan_dict["country"] = country

    next_status = "waiting_plan_approval" if state.get("require_plan_approval", settings.require_plan_approval) else "searching_jobs"
    return {
        "search_plan": plan_dict,
        "status": next_status,
        "execution_events": [
            make_event(
                "planning_search",
                f"Created search plan for '{plan.primary_role}' in '{plan.location or plan.country}'.",
                {"alternative_titles": plan.alternative_titles, "target": plan.target_sample_size},
            )
        ],
    }


async def approve_search_plan(state: AgentState) -> dict[str, Any]:
    """
    Optional second HITL interrupt allowing the user to review and edit the SearchPlan
    before calling the Adzuna Jobs API.
    """
    plan = dict(state.get("search_plan") or {})
    if not state.get("require_plan_approval", False):
        return {"plan_approved": True, "status": "searching_jobs"}

    decision = interrupt({
        "type": "plan_approval",
        "search_plan": plan,
    })

    if isinstance(decision, dict) and isinstance(decision.get("search_plan"), dict):
        plan.update(decision["search_plan"])

    return {
        "search_plan": plan,
        "plan_approved": True,
        "status": "searching_jobs",
        "execution_events": [
            make_event("plan_approved", "User approved search plan.", {"primary_role": plan.get("primary_role")})
        ],
    }
