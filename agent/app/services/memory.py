"""Cross-run long-term research memory helpers built on LangGraph BaseStore."""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Any

from langgraph.store.base import BaseStore

from app.config import get_settings

MEMORY_SCHEMA_VERSION = 1
_SAFE_ID_RE = re.compile(r"[^a-zA-Z0-9_-]")


def normalize_user_id(user_id: str | None) -> str:
    """Sanitize user/workspace identifier for strict namespace isolation."""
    raw = (user_id or "").strip()
    if not raw:
        return "default"
    cleaned = _SAFE_ID_RE.sub("_", raw)[:64]
    return cleaned or "default"


def _slug(value: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", value.lower().strip()).strip("-")
    return cleaned[:80] or "unknown"


def user_namespace(user_id: str | None, category: str) -> tuple[str, ...]:
    """Return versioned, user-isolated LangGraph Store namespace tuple."""
    return ("scoutiq", f"v{MEMORY_SCHEMA_VERSION}", "users", normalize_user_id(user_id), category)


def _is_expired(updated_at: datetime, retention_days: int) -> bool:
    if retention_days <= 0:
        return False
    cutoff = datetime.now(timezone.utc) - timedelta(days=retention_days)
    ts = updated_at if updated_at.tzinfo else updated_at.replace(tzinfo=timezone.utc)
    return ts < cutoff


def _prune_namespace(store: BaseStore, namespace: tuple[str, ...]) -> None:
    """Enforce retention days and max item cap per namespace."""
    settings = get_settings()
    items = store.search(namespace, limit=settings.store_max_items_per_namespace + 50)
    expired_keys = [it.key for it in items if _is_expired(it.updated_at, settings.store_retention_days)]
    for key in expired_keys:
        store.delete(namespace, key)

    remaining = [it for it in items if it.key not in set(expired_keys)]
    if len(remaining) > settings.store_max_items_per_namespace:
        remaining.sort(key=lambda it: it.updated_at, reverse=True)
        for overflow in remaining[settings.store_max_items_per_namespace :]:
            store.delete(namespace, overflow.key)


def retrieve_user_memory(
    store: BaseStore | None,
    user_id: str | None,
    query: str,
    role: str | None = None,
    location: str | None = None,
) -> dict[str, Any]:
    """
    Retrieve relevant cross-run memory for a user without leaking across namespaces.
    Returns compact advisory context (never raw job postings or secrets).
    """
    if store is None:
        return {"past_roles": [], "preferences": {}, "role_skills": []}

    settings = get_settings()
    retention = settings.store_retention_days
    uid = normalize_user_id(user_id)

    roles_ns = user_namespace(uid, "roles")
    prefs_ns = user_namespace(uid, "preferences")
    skills_ns = user_namespace(uid, "skills")

    search_q = " ".join(part for part in [role or "", location or "", query] if part).strip() or None
    role_items = store.search(roles_ns, query=search_q, limit=5)
    if not role_items:
        role_items = store.search(roles_ns, limit=3)

    past_roles = [
        {
            "role": it.value.get("role"),
            "location": it.value.get("location"),
            "country": it.value.get("country"),
            "currency": it.value.get("currency"),
            "overall_confidence": it.value.get("overall_confidence"),
            "hiring_outlook": it.value.get("hiring_outlook"),
        }
        for it in role_items
        if not _is_expired(it.updated_at, retention)
    ]

    pref_item = store.get(prefs_ns, "hiring_preferences")
    preferences: dict[str, Any] = {}
    if pref_item and not _is_expired(pref_item.updated_at, retention):
        preferences = {
            k: v
            for k, v in pref_item.value.items()
            if k in {"currency", "seniority", "work_mode", "date_range_days", "target_sample_size"} and v
        }

    role_skills: list[str] = []
    if role:
        sk_item = store.get(skills_ns, _slug(role))
        if sk_item and not _is_expired(sk_item.updated_at, retention):
            role_skills = list(sk_item.value.get("top_skills") or [])[:10]
    if not role_skills and search_q:
        sk_matches = store.search(skills_ns, query=role or search_q, limit=1)
        if sk_matches and not _is_expired(sk_matches[0].updated_at, retention):
            role_skills = list(sk_matches[0].value.get("top_skills") or [])[:10]

    return {
        "past_roles": past_roles,
        "preferences": preferences,
        "role_skills": role_skills,
    }


def save_research_memory(
    store: BaseStore | None,
    user_id: str | None,
    brief_dict: dict[str, Any],
    state: dict[str, Any],
) -> int:
    """
    Persist compact, safe cross-run research memory after a completed run.
    Returns number of memory records written.
    """
    if store is None or not brief_dict or brief_dict.get("status") != "completed":
        return 0

    uid = normalize_user_id(user_id)
    role = str(brief_dict.get("role") or "").strip()
    location = str(brief_dict.get("location") or "").strip()
    if not role:
        return 0

    written = 0
    now_iso = datetime.now(timezone.utc).isoformat()

    # 1. Remember researched role & location (deduplicated by role::location slug)
    roles_ns = user_namespace(uid, "roles")
    role_key = f"{_slug(role)}--{_slug(location or 'any')}"
    store.put(
        roles_ns,
        role_key,
        {
            "schema_version": MEMORY_SCHEMA_VERSION,
            "role": role,
            "location": location,
            "country": brief_dict.get("country"),
            "currency": (brief_dict.get("salary_statistics") or {}).get("currency"),
            "overall_confidence": brief_dict.get("overall_confidence"),
            "hiring_outlook": (brief_dict.get("hiring_outlook") or {}).get("label"),
            "updated_at": now_iso,
        },
    )
    _prune_namespace(store, roles_ns)
    written += 1

    # 2. Remember top technical skills for the role (names only, no full postings)
    top_skills = [
        str(s.get("skill"))
        for s in ((brief_dict.get("skill_statistics") or {}).get("top_technical_skills") or [])[:10]
        if s.get("skill")
    ]
    if top_skills:
        skills_ns = user_namespace(uid, "skills")
        store.put(
            skills_ns,
            _slug(role),
            {
                "schema_version": MEMORY_SCHEMA_VERSION,
                "role": role,
                "top_skills": top_skills,
                "updated_at": now_iso,
            },
        )
        _prune_namespace(store, skills_ns)
        written += 1

    # 3. Remember user-approved or explicit hiring preferences
    plan = state.get("search_plan") or {}
    pref_updates = {
        "schema_version": MEMORY_SCHEMA_VERSION,
        "currency": state.get("currency") or (brief_dict.get("salary_statistics") or {}).get("currency"),
        "seniority": state.get("seniority"),
        "work_mode": state.get("work_mode"),
        "date_range_days": plan.get("date_range_days"),
        "target_sample_size": plan.get("target_sample_size"),
        "updated_at": now_iso,
    }
    clean_prefs = {k: v for k, v in pref_updates.items() if v is not None and v != ""}
    if len(clean_prefs) > 2:
        prefs_ns = user_namespace(uid, "preferences")
        existing = store.get(prefs_ns, "hiring_preferences")
        merged = dict(existing.value) if existing else {}
        merged.update(clean_prefs)
        store.put(prefs_ns, "hiring_preferences", merged)
        written += 1

    return written


def list_user_memories(store: BaseStore | None, user_id: str | None) -> dict[str, Any]:
    """Inspect all stored memories for a single user namespace."""
    uid = normalize_user_id(user_id)
    if store is None:
        return {"user_id": uid, "roles": [], "preferences": None, "skills": []}

    roles = [
        {"key": it.key, "value": it.value, "updated_at": it.updated_at.isoformat()}
        for it in store.search(user_namespace(uid, "roles"), limit=50)
    ]
    pref_item = store.get(user_namespace(uid, "preferences"), "hiring_preferences")
    skills = [
        {"key": it.key, "value": it.value, "updated_at": it.updated_at.isoformat()}
        for it in store.search(user_namespace(uid, "skills"), limit=50)
    ]
    return {
        "user_id": uid,
        "roles": roles,
        "preferences": pref_item.value if pref_item else None,
        "skills": skills,
    }


def clear_user_memories(store: BaseStore | None, user_id: str | None) -> int:
    """Delete all stored memories for a single user without affecting other users."""
    if store is None:
        return 0
    uid = normalize_user_id(user_id)
    deleted = 0
    for category in ("roles", "preferences", "skills"):
        ns = user_namespace(uid, category)
        for item in store.search(ns, limit=200):
            store.delete(ns, item.key)
            deleted += 1
    return deleted
