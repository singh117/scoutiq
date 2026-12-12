"""Tests for LangGraph HITL, routing, retry caps, >200 postings batching, and session isolation."""

from unittest.mock import AsyncMock, MagicMock, patch
import pytest
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import Command

from app.graph.workflow import build_scoutiq_graph, route_after_evaluation
from app.schemas.models import (
    BatchAnalysis,
    ClarityAssessment,
    MarketBriefLLM,
    MarketInsight,
    PostingSkillExtraction,
    SearchPlan,
)


class _FakeStructuredLLM:
    def __init__(self, output):
        self._output = output

    async def ainvoke(self, *_args, **_kwargs):
        if isinstance(self._output, Exception):
            raise self._output
        return self._output


class _FakeChatModel:
    def __init__(self, clarity: ClarityAssessment, plan: SearchPlan, brief_exc: Exception | None = None):
        self._clarity = clarity
        self._plan = plan
        self._brief_exc = brief_exc

    def with_structured_output(self, schema):
        if schema is ClarityAssessment:
            return _FakeStructuredLLM(self._clarity)
        if schema is SearchPlan:
            return _FakeStructuredLLM(self._plan)
        if schema is BatchAnalysis:
            return _FakeStructuredLLM(
                BatchAnalysis(batch_index=0, posting_ids=["p1"], extractions=[PostingSkillExtraction(posting_id="p1", technical_skills=["SQL"])])
            )
        if schema is MarketBriefLLM:
            if self._brief_exc:
                return _FakeStructuredLLM(self._brief_exc)
            return _FakeStructuredLLM(
                MarketBriefLLM(
                    summary="Market summary grounded in data.",
                    insights=[MarketInsight(title="Demand", finding="Active hiring", confidence="Medium", supporting_posting_count=999, evidence_references=[])],
                    recommended_title="Data Analyst",
                    recommendation_rationale="Matches market titles.",
                )
            )
        return _FakeStructuredLLM(None)

    def bind_tools(self, _tools):
        msg = MagicMock()
        msg.tool_calls = [{"name": "search_adzuna_jobs", "args": {"job_title": self._plan.primary_role, "country": self._plan.country}}]
        mock = MagicMock()
        mock.ainvoke = AsyncMock(return_value=msg)
        return mock


@pytest.mark.asyncio
async def test_clear_request_skips_clarification():
    clarity = ClarityAssessment(
        is_clear=True,
        extracted_role="Data Analyst",
        extracted_location="Bangalore",
        extracted_country="in",
        reasoning="Role and city are specific.",
        questions=[],
    )
    plan = SearchPlan(primary_role="Data Analyst", location="Bangalore", country="in", min_relevant_threshold=1)
    fake_llm = _FakeChatModel(clarity, plan)

    fake_tool_result = {
        "api_reported_total": 15,
        "retrieved_count": 2,
        "postings": [
            {"posting_id": "p1", "title": "Data Analyst", "company": "Acme", "location": "Bangalore", "description": "SQL Python", "currency": "INR", "salary_min": 800000, "salary_max": 1200000, "salary_period": "annual"},
            {"posting_id": "p2", "title": "Senior Data Analyst", "company": "Beta", "location": "Bangalore", "description": "SQL Tableau", "currency": "INR", "salary_min": 1200000, "salary_max": 1600000, "salary_period": "annual"},
        ],
    }

    with patch("app.nodes.intake.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.planning.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.search.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.analysis.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.reporting.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.search.search_adzuna_jobs") as mock_tool:
        mock_tool.ainvoke = AsyncMock(return_value=fake_tool_result)
        graph = build_scoutiq_graph(checkpointer=MemorySaver())
        config = {"configurable": {"thread_id": "t-clear-1"}}
        out = await graph.ainvoke({"thread_id": "t-clear-1", "original_request": "Data Analyst, Bangalore"}, config=config)

        assert out["status"] == "completed"
        assert out["clarification_count"] == 0
        # Evidence validation clamped 999 -> 2
        assert out["final_brief"]["insights"][0]["supporting_posting_count"] == 2
        assert out["final_brief"]["markdown_report"].startswith("# ScoutIQ Talent Market Intelligence Report")


@pytest.mark.asyncio
async def test_ambiguous_request_triggers_interrupt_and_resume_preserves_state():
    ambiguous = ClarityAssessment(
        is_clear=False,
        extracted_role="Engineer",
        extracted_location="Texas",
        extracted_country="us",
        reasoning="Engineering discipline and city in Texas are unclear.",
        questions=["What type of engineering role?", "Which city in Texas?"],
    )
    clarified = ClarityAssessment(
        is_clear=True,
        extracted_role="Backend Software Engineer",
        extracted_location="Austin, TX",
        extracted_country="us",
        reasoning="Clarified by user.",
        questions=[],
    )
    plan = SearchPlan(primary_role="Backend Software Engineer", location="Austin, TX", country="us", min_relevant_threshold=1)

    call_count = {"n": 0}
    def _intake_llm(**_kwargs):
        call_count["n"] += 1
        return _FakeChatModel(ambiguous if call_count["n"] == 1 else clarified, plan)

    fake_llm = _FakeChatModel(clarified, plan)

    with patch("app.nodes.intake.get_chat_model", side_effect=_intake_llm), \
         patch("app.nodes.planning.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.search.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.analysis.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.reporting.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.search.search_adzuna_jobs") as mock_tool:
        mock_tool.ainvoke = AsyncMock(return_value={"api_reported_total": 0, "retrieved_count": 0, "postings": []})
        graph = build_scoutiq_graph(checkpointer=MemorySaver())
        config = {"configurable": {"thread_id": "t-ambig-1"}}

        # Initial run pauses at interrupt()
        await graph.ainvoke({"thread_id": "t-ambig-1", "original_request": "Engineer, Texas"}, config=config)
        snap = await graph.aget_state(config)
        assert len(snap.tasks) > 0 and len(snap.tasks[0].interrupts) == 1

        # Resume on the exact same thread_id
        out = await graph.ainvoke(Command(resume={"answers": ["Backend Software Engineer", "Austin, TX"]}), config=config)
        assert out["clarification_count"] == 1
        assert out["status"] == "insufficient_data"
        # Stopped after 1 initial + 2 retries = 3 total attempts
        assert out["search_attempts"] == 3


def test_more_than_200_postings_creates_multiple_send_batches():
    postings = [{"posting_id": f"p-{i}"} for i in range(210)]
    state = {
        "relevant_postings": postings,
        "search_plan": {"min_relevant_threshold": 10},
        "search_attempts": 1,
    }
    res = route_after_evaluation(state)
    assert isinstance(res, list)
    assert len(res) > 1
    total_sent = sum(len(s.arg["batch_postings"]) for s in res)
    assert total_sent == 210
