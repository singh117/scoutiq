"""Tests for persistent LangGraph SqliteStore, cross-run memory, isolation, and HITL compatibility."""

from unittest.mock import AsyncMock, MagicMock, patch
import pytest
from fastapi.testclient import TestClient
from langgraph.checkpoint.memory import MemorySaver
from langgraph.types import Command

from app.graph.store import SqliteStore
from app.graph.workflow import build_scoutiq_graph
from app.main import app
from app.schemas.models import (
    BatchAnalysis,
    ClarityAssessment,
    MarketBriefLLM,
    MarketInsight,
    PostingSkillExtraction,
    SearchPlan,
)
from app.services.memory import clear_user_memories, list_user_memories, retrieve_user_memory, user_namespace


class _FakeStructuredLLM:
    def __init__(self, output):
        self._output = output

    async def ainvoke(self, *_args, **_kwargs):
        return self._output


class _FakeChatModel:
    def __init__(self, clarity: ClarityAssessment, plan: SearchPlan, skills: list[str] | None = None):
        self._clarity = clarity
        self._plan = plan
        self._skills = skills or ["SQL", "Python"]
        self.last_plan_prompt: str = ""

    def with_structured_output(self, schema):
        if schema is ClarityAssessment:
            return _FakeStructuredLLM(self._clarity)
        if schema is SearchPlan:
            parent = self

            class _CapturePlanLLM:
                async def ainvoke(self, messages, **_kwargs):
                    parent.last_plan_prompt = str(messages[-1].content)
                    return parent._plan

            return _CapturePlanLLM()
        if schema is BatchAnalysis:
            return _FakeStructuredLLM(
                BatchAnalysis(
                    batch_index=0,
                    posting_ids=["p1"],
                    extractions=[PostingSkillExtraction(posting_id="p1", technical_skills=self._skills)],
                )
            )
        if schema is MarketBriefLLM:
            return _FakeStructuredLLM(
                MarketBriefLLM(
                    summary="Market summary grounded in data.",
                    insights=[
                        MarketInsight(
                            title="Demand",
                            finding="Active hiring",
                            confidence="Medium",
                            supporting_posting_count=1,
                            evidence_references=["p1"],
                        )
                    ],
                    recommended_title=self._plan.primary_role,
                    recommendation_rationale="Matches market titles.",
                )
            )
        return _FakeStructuredLLM(None)

    def bind_tools(self, _tools):
        msg = MagicMock()
        msg.tool_calls = [
            {
                "name": "search_adzuna_jobs",
                "args": {"job_title": self._plan.primary_role, "country": self._plan.country},
            }
        ]
        mock = MagicMock()
        mock.ainvoke = AsyncMock(return_value=msg)
        return mock


def test_sqlite_store_put_get_search_delete(tmp_path):
    db_file = str(tmp_path / "store.sqlite")
    store = SqliteStore(db_file)
    ns = ("scoutiq", "v1", "users", "u1", "roles")

    store.put(ns, "data-analyst--bangalore", {"role": "Data Analyst", "location": "Bangalore"})
    item = store.get(ns, "data-analyst--bangalore")
    assert item is not None
    assert item.value["role"] == "Data Analyst"

    results = store.search(("scoutiq", "v1", "users", "u1"), query="Bangalore")
    assert len(results) == 1
    assert results[0].key == "data-analyst--bangalore"

    namespaces = store.list_namespaces()
    assert ns in namespaces

    store.delete(ns, "data-analyst--bangalore")
    assert store.get(ns, "data-analyst--bangalore") is None
    store.close()


def test_sqlite_store_survives_restart(tmp_path):
    db_file = str(tmp_path / "restart_store.sqlite")
    ns = user_namespace("alice", "roles")

    store1 = SqliteStore(db_file)
    store1.put(ns, "backend-engineer--austin", {"role": "Backend Engineer", "location": "Austin, TX"})
    store1.close()

    # Re-open a fresh SqliteStore instance simulating container/app restart
    store2 = SqliteStore(db_file)
    loaded = store2.get(ns, "backend-engineer--austin")
    assert loaded is not None
    assert loaded.value["location"] == "Austin, TX"
    found = store2.search(ns, query="Backend")
    assert len(found) == 1
    store2.close()


def test_namespace_isolation_and_no_cross_user_leakage(tmp_path):
    store = SqliteStore(str(tmp_path / "iso_store.sqlite"))
    store.put(user_namespace("alice", "roles"), "da--blr", {"role": "Data Analyst", "location": "Bangalore"})
    store.put(user_namespace("bob", "roles"), "pm--ldn", {"role": "Product Manager", "location": "London"})

    alice_mem = retrieve_user_memory(store, "alice", "Data Analyst")
    bob_mem = retrieve_user_memory(store, "bob", "Data Analyst")

    assert len(alice_mem["past_roles"]) == 1
    assert alice_mem["past_roles"][0]["role"] == "Data Analyst"
    assert all(r["role"] != "Data Analyst" for r in bob_mem["past_roles"])

    # Clearing Alice must never delete Bob's memories
    deleted = clear_user_memories(store, "alice")
    assert deleted == 1
    assert list_user_memories(store, "alice")["roles"] == []
    assert len(list_user_memories(store, "bob")["roles"]) == 1
    store.close()


@pytest.mark.asyncio
async def test_cross_run_memory_retrieval_and_explicit_override(tmp_path):
    db_file = str(tmp_path / "cross_run.sqlite")
    clarity1 = ClarityAssessment(
        is_clear=True,
        extracted_role="Data Analyst",
        extracted_location="Bangalore",
        extracted_country="in",
        extracted_seniority="Mid",
        extracted_currency="INR",
        reasoning="Specific request.",
        questions=[],
    )
    plan1 = SearchPlan(primary_role="Data Analyst", location="Bangalore", country="in", min_relevant_threshold=1)
    fake_llm1 = _FakeChatModel(clarity1, plan1, skills=["SQL", "Tableau"])

    fake_tool_result = {
        "api_reported_total": 10,
        "retrieved_count": 1,
        "postings": [
            {
                "posting_id": "p1",
                "title": "Data Analyst",
                "company": "Acme",
                "location": "Bangalore",
                "description": "SQL Tableau",
                "currency": "INR",
                "salary_min": 900000,
                "salary_max": 1200000,
                "salary_period": "annual",
            }
        ],
    }

    store1 = SqliteStore(db_file)
    graph1 = build_scoutiq_graph(checkpointer=MemorySaver(), store=store1)
    with patch("app.nodes.intake.get_chat_model", return_value=fake_llm1), \
         patch("app.nodes.planning.get_chat_model", return_value=fake_llm1), \
         patch("app.nodes.search.get_chat_model", return_value=fake_llm1), \
         patch("app.nodes.analysis.get_chat_model", return_value=fake_llm1), \
         patch("app.nodes.reporting.get_chat_model", return_value=fake_llm1), \
         patch("app.tools.adzuna.AdzunaClient.search", new=AsyncMock(return_value=fake_tool_result)):
        out1 = await graph1.ainvoke(
            {"thread_id": "run-1", "user_id": "alice", "original_request": "Data Analyst, Bangalore", "seniority": "Mid", "currency": "INR"},
            config={"configurable": {"thread_id": "run-1"}},
        )
    assert out1["status"] == "completed"
    store1.close()

    # Run 2 after Store restart, on a new thread_id, with explicit seniority override ("Senior")
    store2 = SqliteStore(db_file)
    clarity2 = ClarityAssessment(
        is_clear=True,
        extracted_role="Data Analyst",
        extracted_location="Austin, TX",
        extracted_country="us",
        extracted_seniority="Senior",
        extracted_currency="USD",
        reasoning="Specific request.",
        questions=[],
    )
    plan2 = SearchPlan(primary_role="Data Analyst", location="Austin, TX", country="us", min_relevant_threshold=1)
    fake_llm2 = _FakeChatModel(clarity2, plan2, skills=["SQL", "Python"])
    graph2 = build_scoutiq_graph(checkpointer=MemorySaver(), store=store2)
    with patch("app.nodes.intake.get_chat_model", return_value=fake_llm2), \
         patch("app.nodes.planning.get_chat_model", return_value=fake_llm2), \
         patch("app.nodes.search.get_chat_model", return_value=fake_llm2), \
         patch("app.nodes.analysis.get_chat_model", return_value=fake_llm2), \
         patch("app.nodes.reporting.get_chat_model", return_value=fake_llm2), \
         patch("app.tools.adzuna.AdzunaClient.search", new=AsyncMock(return_value=fake_tool_result)):
        out2 = await graph2.ainvoke(
            {"thread_id": "run-2", "user_id": "alice", "original_request": "Senior Data Analyst, Austin TX", "seniority": "Senior", "currency": "USD"},
            config={"configurable": {"thread_id": "run-2"}},
        )
    assert out2["status"] == "completed"
    # Memory context from Run 1 was retrieved in Run 2
    assert len(out2["memory_context"]["past_roles"]) >= 1
    assert "Tableau" in out2["memory_context"]["role_skills"]
    # Explicit Seniority override was respected, not overwritten by Run 1's "Mid"
    assert "Seniority: Senior" in fake_llm2.last_plan_prompt
    store2.close()


@pytest.mark.asyncio
async def test_hitl_pause_resume_with_store_enabled(tmp_path):
    store = SqliteStore(str(tmp_path / "hitl_store.sqlite"))
    graph = build_scoutiq_graph(checkpointer=MemorySaver(), store=store)

    ambiguous = ClarityAssessment(
        is_clear=False,
        reasoning="Discipline and city missing.",
        questions=["Which engineering role?", "Which city in Texas?"],
    )
    clear = ClarityAssessment(
        is_clear=True,
        extracted_role="Backend Software Engineer",
        extracted_location="Austin, TX",
        extracted_country="us",
        reasoning="Clarified.",
        questions=[],
    )
    plan = SearchPlan(primary_role="Backend Software Engineer", location="Austin, TX", country="us", min_relevant_threshold=1)

    class _TwoStepLLM(_FakeChatModel):
        def __init__(self):
            super().__init__(ambiguous, plan)
            self.calls = 0

        def with_structured_output(self, schema):
            if schema is ClarityAssessment:
                parent = self

                class _ClarityStep:
                    async def ainvoke(self, *_a, **_kw):
                        parent.calls += 1
                        return ambiguous if parent.calls == 1 else clear

                return _ClarityStep()
            return super().with_structured_output(schema)

    fake_llm = _TwoStepLLM()
    fake_tool_result = {
        "api_reported_total": 5,
        "retrieved_count": 1,
        "postings": [{"posting_id": "p1", "title": "Backend Software Engineer", "company": "Co", "location": "Austin, TX", "description": "Python"}],
    }
    cfg = {"configurable": {"thread_id": "hitl-store-thread"}}

    with patch("app.nodes.intake.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.planning.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.search.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.analysis.get_chat_model", return_value=fake_llm), \
         patch("app.nodes.reporting.get_chat_model", return_value=fake_llm), \
         patch("app.tools.adzuna.AdzunaClient.search", new=AsyncMock(return_value=fake_tool_result)):
        await graph.ainvoke({"thread_id": "hitl-store-thread", "user_id": "alice", "original_request": "Engineer, Texas"}, config=cfg)
        paused = await graph.aget_state(cfg)
        assert paused.tasks and paused.tasks[0].interrupts

        await graph.ainvoke(Command(resume={"answers": ["Backend Software Engineer", "Austin, TX"]}), config=cfg)
        resumed = await graph.aget_state(cfg)
        assert resumed.values["status"] == "completed"
        assert resumed.values["final_brief"]["role"] == "Backend Software Engineer"

    mem = list_user_memories(store, "alice")
    assert len(mem["roles"]) == 1
    assert mem["roles"][0]["value"]["role"] == "Backend Software Engineer"
    store.close()


def test_memory_api_routes_and_internal_secret_guard(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_SECRET", "test-secret-123")
    from app.config import get_settings

    get_settings.cache_clear()
    client = TestClient(app)

    unauth = client.get("/internal/research/memory?user_id=testuser")
    assert unauth.status_code == 401

    ok = client.get("/internal/research/memory?user_id=testuser", headers={"x-internal-secret": "test-secret-123"})
    assert ok.status_code == 200
    assert ok.json()["user_id"] == "testuser"

    cleared = client.delete("/internal/research/memory?user_id=testuser", headers={"x-internal-secret": "test-secret-123"})
    assert cleared.status_code == 200
    get_settings.cache_clear()
