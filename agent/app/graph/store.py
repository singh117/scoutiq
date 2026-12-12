"""Persistent LangGraph BaseStore implementation backed by SQLite."""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from typing import Any, Iterable

from langgraph.store.base import (
    BaseStore,
    GetOp,
    Item,
    ListNamespacesOp,
    MatchCondition,
    Op,
    PutOp,
    Result,
    SearchItem,
    SearchOp,
)
from langgraph.store.memory import InMemoryStore

from app.config import get_settings

STORE_SCHEMA_VERSION = 1


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _parse_dt(raw: str) -> datetime:
    dt = datetime.fromisoformat(raw)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _matches_filter(value: dict[str, Any], flt: dict[str, Any] | None) -> bool:
    if not flt:
        return True
    for k, expected in flt.items():
        if value.get(k) != expected:
            return False
    return True


def _matches_query(key: str, value: dict[str, Any], query: str | None) -> tuple[bool, float]:
    if not query:
        return True, 1.0
    terms = [t.strip().lower() for t in query.split() if t.strip()]
    if not terms:
        return True, 1.0
    haystack = f"{key} {json.dumps(value, default=str)}".lower()
    hits = sum(1 for t in terms if t in haystack)
    if hits == 0:
        return False, 0.0
    return True, round(hits / len(terms), 4)


def _matches_condition(ns: tuple[str, ...], cond: MatchCondition) -> bool:
    path = cond.path
    if cond.match_type == "prefix":
        if len(ns) < len(path):
            return False
        return all(p == "*" or ns[i] == p for i, p in enumerate(path))
    if cond.match_type == "suffix":
        if len(ns) < len(path):
            return False
        offset = len(ns) - len(path)
        return all(p == "*" or ns[offset + i] == p for i, p in enumerate(path))
    return True


class SqliteStore(BaseStore):
    """
    Persistent LangGraph BaseStore backed by SQLite (WAL mode).
    Supports put, get, search, delete, and list_namespaces across restarts.
    """

    def __init__(self, db_path: str) -> None:
        self.db_path = db_path
        parent = os.path.dirname(db_path)
        if parent:
            os.makedirs(parent, exist_ok=True)
        self._lock = threading.RLock()
        self._conn = sqlite3.connect(db_path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.execute("PRAGMA journal_mode=WAL;")
            self._conn.execute("PRAGMA synchronous=NORMAL;")
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS store_meta (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                )
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS store_items (
                    namespace_json TEXT NOT NULL,
                    item_key TEXT NOT NULL,
                    value_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    PRIMARY KEY (namespace_json, item_key)
                )
                """
            )
            self._conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_store_ns ON store_items(namespace_json, updated_at)"
            )
            self._conn.execute(
                "INSERT OR REPLACE INTO store_meta (key, value) VALUES ('schema_version', ?)",
                (str(STORE_SCHEMA_VERSION),),
            )
            self._conn.commit()

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def batch(self, ops: Iterable[Op]) -> list[Result]:
        results: list[Result] = []
        with self._lock:
            for op in ops:
                if isinstance(op, GetOp):
                    results.append(self._handle_get(op))
                elif isinstance(op, PutOp):
                    self._handle_put(op)
                    results.append(None)
                elif isinstance(op, SearchOp):
                    results.append(self._handle_search(op))
                elif isinstance(op, ListNamespacesOp):
                    results.append(self._handle_list_namespaces(op))
                else:
                    raise TypeError(f"Unsupported store op: {type(op)}")
            self._conn.commit()
        return results

    async def abatch(self, ops: Iterable[Op]) -> list[Result]:
        return self.batch(ops)

    def _handle_get(self, op: GetOp) -> Item | None:
        ns_json = json.dumps(list(op.namespace))
        row = self._conn.execute(
            """
            SELECT value_json, created_at, updated_at
            FROM store_items
            WHERE namespace_json = ? AND item_key = ?
            """,
            (ns_json, op.key),
        ).fetchone()
        if not row:
            return None
        return Item(
            namespace=op.namespace,
            key=op.key,
            value=json.loads(row["value_json"]),
            created_at=_parse_dt(row["created_at"]),
            updated_at=_parse_dt(row["updated_at"]),
        )

    def _handle_put(self, op: PutOp) -> None:
        ns_json = json.dumps(list(op.namespace))
        if op.value is None:
            self._conn.execute(
                "DELETE FROM store_items WHERE namespace_json = ? AND item_key = ?",
                (ns_json, op.key),
            )
            return

        now_iso = _utc_now().isoformat()
        existing = self._conn.execute(
            "SELECT created_at FROM store_items WHERE namespace_json = ? AND item_key = ?",
            (ns_json, op.key),
        ).fetchone()
        created_iso = existing["created_at"] if existing else now_iso
        val_json = json.dumps(op.value, default=str)
        self._conn.execute(
            """
            INSERT OR REPLACE INTO store_items (namespace_json, item_key, value_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (ns_json, op.key, val_json, created_iso, now_iso),
        )

    def _handle_search(self, op: SearchOp) -> list[SearchItem]:
        rows = self._conn.execute(
            "SELECT namespace_json, item_key, value_json, created_at, updated_at FROM store_items ORDER BY updated_at DESC"
        ).fetchall()
        prefix = op.namespace_prefix
        matched: list[SearchItem] = []
        for row in rows:
            ns = tuple(json.loads(row["namespace_json"]))
            if len(ns) < len(prefix) or ns[: len(prefix)] != prefix:
                continue
            val = json.loads(row["value_json"])
            if not _matches_filter(val, op.filter):
                continue
            ok, score = _matches_query(row["item_key"], val, op.query)
            if not ok:
                continue
            matched.append(
                SearchItem(
                    namespace=ns,
                    key=row["item_key"],
                    value=val,
                    created_at=_parse_dt(row["created_at"]),
                    updated_at=_parse_dt(row["updated_at"]),
                    score=score if op.query else None,
                )
            )
        if op.query:
            matched.sort(key=lambda item: (item.score or 0.0, item.updated_at), reverse=True)
        return matched[op.offset : op.offset + op.limit]

    def _handle_list_namespaces(self, op: ListNamespacesOp) -> list[tuple[str, ...]]:
        rows = self._conn.execute("SELECT DISTINCT namespace_json FROM store_items").fetchall()
        seen: set[tuple[str, ...]] = set()
        for row in rows:
            ns = tuple(json.loads(row["namespace_json"]))
            if op.match_conditions and not all(_matches_condition(ns, cond) for cond in op.match_conditions):
                continue
            if op.max_depth is not None:
                ns = ns[: op.max_depth]
            seen.add(ns)
        ordered = sorted(seen)
        return ordered[op.offset : op.offset + op.limit]


def create_store() -> BaseStore:
    """Create configured LangGraph Store (persistent SqliteStore or InMemoryStore)."""
    settings = get_settings()
    if settings.store_backend == "sqlite":
        return SqliteStore(settings.store_sqlite_path)
    return InMemoryStore()
