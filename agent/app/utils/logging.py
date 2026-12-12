"""Structured logging and execution event helpers."""

import logging
from datetime import datetime
from typing import Any

from app.config import get_settings


def get_logger(name: str) -> logging.Logger:
    """Create or retrieve a configured logger without exposing secrets."""
    settings = get_settings()
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter(
            "%(asctime)s | %(levelname)s | %(name)s | %(message)s"
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)
    logger.setLevel(getattr(logging, settings.agent_log_level.upper(), logging.INFO))
    return logger


def make_event(
    stage: str,
    message: str,
    detail: dict[str, Any] | None = None,
    node: str | None = None,
    status: str = "completed",
    duration_ms: int | None = None,
) -> dict[str, Any]:
    """Create a timestamped execution event for live agent observability."""
    return {
        "stage": stage,
        "node": node or stage,
        "status": status,
        "duration_ms": duration_ms,
        "message": message,
        "detail": detail or {},
        "timestamp": datetime.utcnow().isoformat() + "Z",
    }
