"""Job posting deduplication and relevance filtering."""

import re
from typing import Any
from urllib.parse import urlparse, urlunparse


def _norm_text(value: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", (value or "").lower())).strip()


def _canonicalize_url(url: str) -> str:
    if not url:
        return ""
    parsed = urlparse(url.strip())
    return urlunparse((parsed.scheme.lower(), parsed.netloc.lower(), parsed.path.rstrip("/"), "", "", ""))


def deduplicate_job_postings(postings: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], int]:
    """
    Deduplicate postings by provider ID, canonical URL, and normalized (title, company, location).
    Returns (unique_postings, duplicates_removed_count).
    """
    seen_ids: set[str] = set()
    seen_urls: set[str] = set()
    seen_tuples: set[tuple[str, str, str]] = set()
    unique: list[dict[str, Any]] = []
    removed = 0

    for posting in postings:
        pid = str(posting.get("posting_id") or "").strip()
        url = _canonicalize_url(str(posting.get("canonical_url") or ""))
        sig = (
            _norm_text(str(posting.get("title") or "")),
            _norm_text(str(posting.get("company") or "")),
            _norm_text(str(posting.get("location") or "")),
        )

        if pid and pid in seen_ids:
            removed += 1
            continue
        if url and url in seen_urls:
            removed += 1
            continue
        if sig[0] and sig[1] and sig in seen_tuples:
            removed += 1
            continue

        if pid:
            seen_ids.add(pid)
        if url:
            seen_urls.add(url)
        if sig[0] and sig[1]:
            seen_tuples.add(sig)
        unique.append(posting)

    return unique, removed


def filter_relevant_job_postings(
    postings: list[dict[str, Any]],
    primary_role: str,
    alternative_titles: list[str] | None = None,
    keywords: list[str] | None = None,
    seniority: str | None = None,
) -> list[dict[str, Any]]:
    """
    Filter unique postings for relevance to the requested role and optional seniority.
    Preserves postings that match core role tokens or alternative titles.
    """
    titles = [primary_role] + (alternative_titles or [])
    role_tokens = set()
    for t in titles:
        for tok in _norm_text(t).split():
            if len(tok) > 2 and tok not in {"and", "the", "for", "with", "engineer", "developer"}:
                role_tokens.add(tok)
    if not role_tokens:
        role_tokens = set(_norm_text(primary_role).split())

    kw_tokens = {_norm_text(k) for k in (keywords or []) if k}
    seniority_norm = _norm_text(seniority or "")

    relevant: list[dict[str, Any]] = []
    for posting in postings:
        title_norm = _norm_text(str(posting.get("title") or ""))
        desc_norm = _norm_text(str(posting.get("description") or ""))
        combined = f"{title_norm} {desc_norm}"

        title_match = any(tok in title_norm for tok in role_tokens) if role_tokens else True
        full_phrase_match = any(_norm_text(t) in title_norm for t in titles if t)
        kw_match = any(k in combined for k in kw_tokens) if kw_tokens else False

        if not (full_phrase_match or title_match or kw_match):
            continue

        score = 0.5
        if full_phrase_match:
            score += 0.35
        elif title_match:
            score += 0.2
        if kw_match:
            score += 0.15
        if seniority_norm and seniority_norm in combined:
            score = min(1.0, score + 0.1)

        enriched = dict(posting)
        enriched["relevance_score"] = round(min(1.0, score), 2)
        relevant.append(enriched)

    return relevant
