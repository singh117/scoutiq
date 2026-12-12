"""FastAPI entrypoint for ScoutIQ AI Agent Service."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router as research_router
from app.config import get_settings

settings = get_settings()

app = FastAPI(
    title="ScoutIQ AI Agent Service",
    description="LangGraph-powered Talent Market Intelligence Agent",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(research_router)


@app.get("/health")
async def health_check() -> dict[str, str]:
    """Liveness probe."""
    return {"status": "ok", "service": "scoutiq-agent", "provider": settings.llm_provider}
