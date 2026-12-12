"""
Runnable script to generate live sample reports for:
  Sample 1: "Data Analyst, Bangalore" (clear request, no clarification)
  Sample 2: "Engineer, Texas" (ambiguous request -> HITL clarification -> resume)

Requires valid LLM_PROVIDER credentials (GEMINI_API_KEY or OPENAI_API_KEY)
and Adzuna API credentials (ADZUNA_APP_ID, ADZUNA_APP_KEY) in .env.
"""

import asyncio
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "agent"))

from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

from langgraph.types import Command
from app.graph.workflow import build_scoutiq_graph


def _write_sample_artifacts(out_dir: Path, request_payload: dict, clarification_payload: dict, brief: dict) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "request.json").write_text(json.dumps(request_payload, indent=2), encoding="utf-8")
    (out_dir / "clarification.json").write_text(json.dumps(clarification_payload, indent=2), encoding="utf-8")
    (out_dir / "report.json").write_text(json.dumps(brief, indent=2), encoding="utf-8")
    (out_dir / "report.md").write_text(brief.get("markdown_report", ""), encoding="utf-8")
    (out_dir / "run-notes.json").write_text(json.dumps(brief.get("run_notes", {}), indent=2), encoding="utf-8")


async def run_samples() -> None:
    if not os.getenv("ADZUNA_APP_ID") or not os.getenv("ADZUNA_APP_KEY"):
        raise RuntimeError("Missing ADZUNA_APP_ID or ADZUNA_APP_KEY in .env. Cannot generate live samples.")

    graph = build_scoutiq_graph()
    base_dir = Path(__file__).resolve().parent

    # Sample 1: Clear Request
    req1 = {"thread_id": "sample-clear-1", "original_request": "Data Analyst, Bangalore"}
    out1 = await graph.ainvoke(req1, config={"configurable": {"thread_id": "sample-clear-1"}})
    _write_sample_artifacts(
        base_dir / "clear-request",
        req1,
        {"clarification_triggered": False, "questions": [], "answers": []},
        out1["final_brief"],
    )
    print("Generated samples/clear-request/")

    # Sample 2: Ambiguous Request -> Interrupt -> Resume
    req2 = {"thread_id": "sample-ambig-2", "original_request": "Engineer, Texas"}
    cfg2 = {"configurable": {"thread_id": "sample-ambig-2"}}
    await graph.ainvoke(req2, config=cfg2)
    snap2 = await graph.aget_state(cfg2)
    questions = snap2.tasks[0].interrupts[0].value.get("questions", [])
    answers = [
        "Backend Software Engineer",
        "Austin, Texas",
        "Senior level (5+ years)",
    ]
    out2 = await graph.ainvoke(Command(resume={"answers": answers}), config=cfg2)
    _write_sample_artifacts(
        base_dir / "ambiguous-request",
        req2,
        {"clarification_triggered": True, "questions": questions, "answers": answers},
        out2["final_brief"],
    )
    print("Generated samples/ambiguous-request/")


if __name__ == "__main__":
    asyncio.run(run_samples())
