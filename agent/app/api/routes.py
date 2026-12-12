"""FastAPI routes for executing and resuming the ScoutIQ LangGraph agent."""

import hmac
import uuid
from typing import Any, Optional
from fastapi import APIRouter, Depends, Header, HTTPException
from langgraph.types import Command
from pydantic import BaseModel, Field

from app.config import get_settings
from app.graph.workflow import build_scoutiq_graph
from app.schemas.models import HiringRequest
from app.services.memory import clear_user_memories, list_user_memories
from app.utils.logging import get_logger

logger = get_logger(__name__)


def verify_internal_secret(x_internal_secret: Optional[str] = Header(default=None)) -> None:
    """Verify shared internal service secret when configured."""
    expected = get_settings().internal_service_secret
    if expected and not hmac.compare_digest(x_internal_secret or "", expected):
        raise HTTPException(status_code=401, detail="Unauthorized internal service request")


router = APIRouter(
    prefix="/internal/research",
    tags=["agent"],
    dependencies=[Depends(verify_internal_secret)],
)

# Singleton compiled graph with shared checkpointer for session continuity
_graph = build_scoutiq_graph()


def get_graph():
    return _graph


class StartResearchRequest(HiringRequest):
    thread_id: Optional[str] = Field(default=None, description="Optional stable thread ID")


class ResumeResearchRequest(BaseModel):
    answers: list[str] = Field(..., min_length=1, description="Answers to clarification questions")


class ApprovePlanRequest(BaseModel):
    search_plan: Optional[dict[str, Any]] = Field(default=None, description="Edited SearchPlan fields if modified")


def _extract_interrupt_payload(state_snapshot: Any) -> Optional[dict[str, Any]]:
    """Inspect LangGraph state snapshot for active interrupt payloads."""
    tasks = getattr(state_snapshot, "tasks", None) or []
    for task in tasks:
        interrupts = getattr(task, "interrupts", None) or []
        if interrupts:
            val = getattr(interrupts[0], "value", None)
            if isinstance(val, dict):
                return val
    return None


def _format_response(thread_id: str, state_values: dict[str, Any], interrupt_payload: Optional[dict[str, Any]]) -> dict[str, Any]:
    status = state_values.get("status", "started")
    if interrupt_payload:
        itype = interrupt_payload.get("type")
        status = "waiting_plan_approval" if itype == "plan_approval" else "waiting_clarification"

    return {
        "thread_id": thread_id,
        "status": status,
        "interrupt": interrupt_payload,
        "search_plan": state_values.get("search_plan"),
        "execution_events": state_values.get("execution_events") or [],
        "final_brief": state_values.get("final_brief"),
        "errors": state_values.get("errors") or [],
    }


@router.post("/start")
async def start_research(payload: StartResearchRequest) -> dict[str, Any]:
    """Start a new LangGraph research session on a stable thread_id."""
    thread_id = payload.thread_id or str(uuid.uuid4())
    config = {"configurable": {"thread_id": thread_id}}
    initial_state: dict[str, Any] = {
        "thread_id": thread_id,
        "user_id": payload.user_id,
        "original_request": payload.original_request,
        "role": payload.role,
        "location": payload.location,
        "country": payload.country,
        "seniority": payload.seniority,
        "work_mode": payload.work_mode,
        "currency": payload.currency,
        "require_plan_approval": payload.require_plan_approval,
        "status": "started",
    }

    graph = get_graph()
    try:
        await graph.ainvoke(initial_state, config=config)
        snapshot = await graph.aget_state(config)
        interrupt_payload = _extract_interrupt_payload(snapshot)
        return _format_response(thread_id, snapshot.values or {}, interrupt_payload)
    except Exception as exc:
        logger.exception("Error starting research for thread %s", thread_id)
        raise HTTPException(status_code=500, detail=f"Agent execution failed: {exc}") from exc


@router.post("/{thread_id}/resume")
async def resume_research(thread_id: str, payload: ResumeResearchRequest) -> dict[str, Any]:
    """Resume a paused LangGraph thread with clarification answers via Command(resume=...)."""
    config = {"configurable": {"thread_id": thread_id}}
    graph = get_graph()
    snapshot = await graph.aget_state(config)
    if not snapshot or not snapshot.values:
        raise HTTPException(status_code=404, detail=f"Thread '{thread_id}' not found.")

    try:
        await graph.ainvoke(Command(resume={"answers": payload.answers}), config=config)
        updated = await graph.aget_state(config)
        interrupt_payload = _extract_interrupt_payload(updated)
        return _format_response(thread_id, updated.values or {}, interrupt_payload)
    except Exception as exc:
        logger.exception("Error resuming research for thread %s", thread_id)
        raise HTTPException(status_code=500, detail=f"Agent resume failed: {exc}") from exc


@router.post("/{thread_id}/approve")
async def approve_plan(thread_id: str, payload: ApprovePlanRequest) -> dict[str, Any]:
    """Resume a paused LangGraph thread after search plan review/approval."""
    config = {"configurable": {"thread_id": thread_id}}
    graph = get_graph()
    snapshot = await graph.aget_state(config)
    if not snapshot or not snapshot.values:
        raise HTTPException(status_code=404, detail=f"Thread '{thread_id}' not found.")

    try:
        resume_val = {"search_plan": payload.search_plan} if payload.search_plan else {"approved": True}
        await graph.ainvoke(Command(resume=resume_val), config=config)
        updated = await graph.aget_state(config)
        interrupt_payload = _extract_interrupt_payload(updated)
        return _format_response(thread_id, updated.values or {}, interrupt_payload)
    except Exception as exc:
        logger.exception("Error approving plan for thread %s", thread_id)
        raise HTTPException(status_code=500, detail=f"Plan approval failed: {exc}") from exc


@router.get("/{thread_id}/status")
async def get_research_status(thread_id: str) -> dict[str, Any]:
    """Retrieve current LangGraph state, execution events, and interrupt/final brief."""
    config = {"configurable": {"thread_id": thread_id}}
    graph = get_graph()
    snapshot = await graph.aget_state(config)
    if not snapshot or not snapshot.values:
        raise HTTPException(status_code=404, detail=f"Thread '{thread_id}' not found.")
    interrupt_payload = _extract_interrupt_payload(snapshot)
    return _format_response(thread_id, snapshot.values or {}, interrupt_payload)


@router.get("/memory")
async def get_memories(user_id: Optional[str] = None) -> dict[str, Any]:
    """Inspect stored LangGraph Store memories for a specific user namespace."""
    graph = get_graph()
    return list_user_memories(getattr(graph, "store", None), user_id)


@router.delete("/memory")
async def delete_memories(user_id: Optional[str] = None) -> dict[str, Any]:
    """Clear stored LangGraph Store memories for a specific user namespace."""
    graph = get_graph()
    deleted = clear_user_memories(getattr(graph, "store", None), user_id)
    return {"deleted": deleted}
