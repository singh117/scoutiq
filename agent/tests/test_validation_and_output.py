"""Tests for invalid LLM output fallback, vague clarification, session isolation, and JSON/MD consistency."""

from unittest.mock import AsyncMock, MagicMock, patch
import pytest
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import Command

from app.graph.workflow import build_scoutiq_graph
from app.schemas.models import (
    BatchAnalysis,
    ClarityAssessment,
    MarketBrief,
    PostingSkillExtraction,
    SearchPlan,
)
from app.services.formatter import format_market_brief_markdown
from tests.test_graph_flow import _FakeChatModel


@pytest.mark.asyncio
async def test_invalid_llm_structured_output_falls_back_gracefully():
    clarity = ClarityAssessment(
        is_clear=True,
        extracted_role="Data Analyst",
        extracted_location="Bangalore",
        extracted_country="in",
        reasoning="Clear",
        questions=[],
    )
    plan = SearchPlan(primary_role="Data Analyst", location="Bangalore", country="in", min_relevant_threshold=1)
    fake_llm = _FakeChatModel(clarity, plan, brief_exc=ValueError("Invalid JSON from LLM"))

    fake_tool_result = {
        "api_reported_total": 5,
        "retrieved_count": 1,
        "postings": [
            {"posting_id": "p1", "title": "Data Analyst", "company": "Acme", "location": "Bangalore", "description": "SQL", "currency": "INR"}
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
        out = await graph.ainvoke({"thread_id": "t-fallback", "original_request": "Data Analyst, Bangalore"}, config={"configurable": {"thread_id": "t-fallback"}})
        assert out["status"] == "completed"
        brief = MarketBrief(**out["final_brief"])
        assert brief.role == "Data Analyst"
        assert "Data Analyst" in brief.markdown_report


@pytest.mark.asyncio
async def test_multiple_independent_sessions_isolated():
    clarity_a = ClarityAssessment(is_clear=True, extracted_role="Data Analyst", extracted_location="Bangalore", extracted_country="in", reasoning="Clear")
    clarity_b = ClarityAssessment(is_clear=False, extracted_role="Engineer", extracted_location="Texas", extracted_country="us", reasoning="Ambiguous", questions=["Which discipline?"])
    plan_a = SearchPlan(primary_role="Data Analyst", location="Bangalore", country="in", min_relevant_threshold=1)

    cp = MemorySaver()
    graph = build_scoutiq_graph(checkpointer=cp)

    fake_a = _FakeChatModel(clarity_a, plan_a)
    fake_b = _FakeChatModel(clarity_b, plan_a)

    with patch("app.nodes.intake.get_chat_model", return_value=fake_b):
        await graph.ainvoke({"thread_id": "session-b", "original_request": "Engineer, Texas"}, config={"configurable": {"thread_id": "session-b"}})
        snap_b = await graph.aget_state({"configurable": {"thread_id": "session-b"}})
        assert len(snap_b.tasks[0].interrupts) == 1

    with patch("app.nodes.intake.get_chat_model", return_value=fake_a), \
         patch("app.nodes.planning.get_chat_model", return_value=fake_a), \
         patch("app.nodes.search.get_chat_model", return_value=fake_a), \
         patch("app.nodes.analysis.get_chat_model", return_value=fake_a), \
         patch("app.nodes.reporting.get_chat_model", return_value=fake_a), \
         patch("app.nodes.search.search_adzuna_jobs") as mock_tool:
        mock_tool.ainvoke = AsyncMock(return_value={"api_reported_total": 1, "retrieved_count": 1, "postings": [{"posting_id": "p1", "title": "Data Analyst", "company": "Acme", "location": "Bangalore", "description": "SQL", "currency": "INR"}]})
        out_a = await graph.ainvoke({"thread_id": "session-a", "original_request": "Data Analyst, Bangalore"}, config={"configurable": {"thread_id": "session-a"}})
        assert out_a["status"] == "completed"

    # Verify session-b is still paused independently
    snap_b_after = await graph.aget_state({"configurable": {"thread_id": "session-b"}})
    assert len(snap_b_after.tasks[0].interrupts) == 1


def test_json_and_markdown_consistency():
    from app.schemas.models import EmployerStatistics, HiringOutlook, Recommendation, RunNotes, SalaryStatistics, SkillStatistics
    brief = MarketBrief(
        status="completed",
        role="Backend Developer",
        location="Bangalore",
        country="in",
        summary="Concise 2-sentence summary.",
        overall_confidence="Medium",
        confidence_reasoning="Sample of 12 postings.",
        insights=[],
        recommendations=Recommendation(
            suggested_job_title="Senior Backend Developer",
            recommended_salary_band="INR 2,000,000 - 3,000,000",
            salary_band_supported=True,
            top_skills_to_highlight=["Node.js", "AWS"],
            rationale="Based on top skills.",
        ),
        hiring_outlook=HiringOutlook(label="Competitive", reason="High demand.", demand_score=0.72),
        salary_statistics=SalaryStatistics(currency="INR", total_postings=12, postings_with_salary=6, disclosure_rate_pct=50.0, median=2500000.0, p25=2000000.0, p75=3000000.0, iqr_range="INR 2,000,000 - 3,000,000", insufficient_evidence=False),
        skill_statistics=SkillStatistics(total_postings_analysed=12),
        employer_statistics=EmployerStatistics(api_reported_total=120, retrieved_postings=15, unique_postings=12, relevant_postings=12, recently_published_7d=5),
        run_notes=RunNotes(thread_id="t-1", search_attempts=1, postings_analysed=12),
    )
    md = format_market_brief_markdown(brief)
    assert "Backend Developer (Bangalore)" in md
    assert "INR 2,500,000" in md
    assert "Competitive" in md
    assert "t-1" in md
