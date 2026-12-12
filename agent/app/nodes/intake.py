"""Intake, clarity assessment, and human-in-the-loop clarification nodes."""

from typing import Any
from langchain_core.messages import HumanMessage, SystemMessage
from langgraph.store.base import BaseStore
from langgraph.types import interrupt

from app.config import get_settings
from app.graph.state import AgentState
from app.prompts.templates import CLARITY_SYSTEM_PROMPT
from app.schemas.models import ClarityAssessment
from app.services.llm import get_chat_model
from app.services.memory import retrieve_user_memory
from app.utils.logging import get_logger, make_event

logger = get_logger(__name__)


async def intake_request(state: AgentState, *, store: BaseStore) -> dict[str, Any]:
    """Initialize state defaults, retrieve isolated cross-run memory, and record intake."""
    request_text = (state.get("original_request") or "").strip()
    memory_context = retrieve_user_memory(
        store,
        state.get("user_id"),
        request_text,
        role=state.get("role"),
        location=state.get("location"),
    )
    mem_count = len(memory_context.get("past_roles") or []) + (1 if memory_context.get("preferences") else 0)
    return {
        "original_request": request_text,
        "memory_context": memory_context,
        "clarification_count": state.get("clarification_count", 0),
        "search_attempts": state.get("search_attempts", 0),
        "status": "assessing_clarity",
        "execution_events": [
            make_event(
                "understanding_request",
                "Received hiring intelligence request",
                {"request": request_text, "memory_hits": mem_count},
            )
        ],
    }


async def assess_clarity(state: AgentState) -> dict[str, Any]:
    """Evaluate whether the hiring request is specific enough to plan a job search."""
    original = state.get("original_request", "")
    answers = state.get("clarification_answers") or []
    questions = state.get("clarification_questions") or []
    clarification_count = state.get("clarification_count", 0)
    settings = get_settings()

    context_parts = [f"Original request: {original}"]
    if state.get("role"):
        context_parts.append(f"Explicit role field: {state['role']}")
    if state.get("location"):
        context_parts.append(f"Explicit location field: {state['location']}")
    if state.get("seniority"):
        context_parts.append(f"Explicit seniority: {state['seniority']}")
    if state.get("work_mode"):
        context_parts.append(f"Explicit work mode: {state['work_mode']}")
    if answers:
        qa_pairs = []
        for idx, ans in enumerate(answers):
            q = questions[idx] if idx < len(questions) else f"Clarification {idx + 1}"
            qa_pairs.append(f"Q: {q} | A: {ans}")
        context_parts.append("User clarifications:\n" + "\n".join(qa_pairs))

    llm = get_chat_model(temperature=0.0).with_structured_output(ClarityAssessment)
    assessment: ClarityAssessment | None = await llm.ainvoke([
        SystemMessage(content=CLARITY_SYSTEM_PROMPT),
        HumanMessage(content="\n".join(context_parts)),
    ])
    if assessment is None:
        has_role = bool(state.get("role"))
        has_loc = bool(state.get("location") or state.get("country"))
        assessment = ClarityAssessment(
            is_clear=has_role and has_loc,
            extracted_role=state.get("role"),
            extracted_location=state.get("location"),
            extracted_country=state.get("country") or "us",
            reasoning="Fallback clarity evaluation.",
            questions=[] if (has_role and has_loc) else ["What specific job role are you hiring for?", "Which city or region should we search?"],
        )

    is_clear = assessment.is_clear
    assumptions: list[str] = []

    # Guard against infinite clarification loops
    if not is_clear and clarification_count >= settings.max_clarification_rounds:
        if assessment.extracted_role and (assessment.extracted_location or assessment.extracted_country):
            is_clear = True
            assumptions.append(
                f"Proceeded after {clarification_count} clarification round(s) using best available interpretation: "
                f"role='{assessment.extracted_role}', location='{assessment.extracted_location or assessment.extracted_country}'."
            )

    updates: dict[str, Any] = {
        "is_clear": is_clear,
        "clarity_reasoning": assessment.reasoning,
        "role": assessment.extracted_role or state.get("role"),
        "location": assessment.extracted_location or state.get("location"),
        "country": (assessment.extracted_country or state.get("country") or "us").lower(),
        "seniority": assessment.extracted_seniority or state.get("seniority"),
        "work_mode": assessment.extracted_work_mode or state.get("work_mode"),
        "currency": assessment.extracted_currency or state.get("currency"),
        "clarification_questions": assessment.questions if not is_clear else state.get("clarification_questions", []),
        "assumptions": assumptions,
        "status": "planning_search" if is_clear else "waiting_clarification",
        "execution_events": [
            make_event(
                "assess_clarity",
                "Request is clear; proceeding to search planning." if is_clear else "Request needs clarification.",
                {"is_clear": is_clear, "questions_count": len(assessment.questions)},
            )
        ],
    }
    return updates


async def clarify_request(state: AgentState) -> dict[str, Any]:
    """
    Pause execution via LangGraph interrupt() to collect targeted user clarification.
    Idempotent on resume: LangGraph replays this node and interrupt() returns the resume payload.
    """
    questions = state.get("clarification_questions") or [
        "What specific job role or specialization are you hiring for?",
        "Which city, state, or country should the search target?",
    ]
    round_num = state.get("clarification_count", 0) + 1

    # LangGraph interrupt pauses here and returns the resume value when Command(resume=...) is invoked.
    human_response = interrupt({
        "type": "clarification",
        "round": round_num,
        "questions": questions,
        "reasoning": state.get("clarity_reasoning", ""),
    })

    if isinstance(human_response, dict):
        raw_answers = human_response.get("answers") or [str(human_response)]
    elif isinstance(human_response, list):
        raw_answers = [str(a) for a in human_response]
    else:
        raw_answers = [str(human_response)]

    cleaned_answers = [a.strip() for a in raw_answers if str(a).strip()]
    if not cleaned_answers:
        cleaned_answers = ["No specific preference provided."]

    return {
        "clarification_answers": cleaned_answers,
        "clarification_count": round_num,
        "status": "assessing_clarity",
        "execution_events": [
            make_event(
                "clarification_received",
                f"Received clarification round {round_num} from user.",
                {"answers_count": len(cleaned_answers)},
            )
        ],
    }
