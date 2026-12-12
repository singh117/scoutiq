"""Deterministic Python calculations for compensation, demand, and recency."""

import re
from collections import Counter
from datetime import datetime, timezone
from statistics import median
from typing import Any, Optional

from app.config import get_settings
from app.schemas.models import DateBucket, EmployerItem, EmployerStatistics, SalaryStatistics


def _percentile(sorted_vals: list[float], pct: float) -> float:
    """Linear interpolation percentile on a pre-sorted non-empty list."""
    if len(sorted_vals) == 1:
        return sorted_vals[0]
    k = (len(sorted_vals) - 1) * pct
    f = int(k)
    c = min(f + 1, len(sorted_vals) - 1)
    if f == c:
        return sorted_vals[f]
    return sorted_vals[f] + (sorted_vals[c] - sorted_vals[f]) * (k - f)


def calculate_salary_statistics(
    postings: list[dict[str, Any]],
    preferred_currency: Optional[str] = None,
) -> SalaryStatistics:
    """
    Compute deterministic salary statistics from real postings.
    - Uses midpoint (salary_min + salary_max) / 2 when both bounds exist, or the available bound.
    - Normalizes hourly salaries to annual using HOURLY_TO_ANNUAL_HOURS (default 2080).
    - Never mixes currencies without conversion; isolates dominant currency and warns if mixed.
    - Distinguishes employer-disclosed pay from provider-estimated pay.
    """
    settings = get_settings()
    total = len(postings)
    if total == 0:
        return SalaryStatistics(total_postings=0, insufficient_evidence=True)

    currencies_seen = sorted({str(p.get("currency") or "USD").upper() for p in postings if p.get("salary_min") or p.get("salary_max")})
    mixed_currencies = len(currencies_seen) > 1

    target_currency = (preferred_currency or "").upper() or None
    if not target_currency and currencies_seen:
        counts = Counter(
            str(p.get("currency") or "USD").upper()
            for p in postings
            if p.get("salary_min") is not None or p.get("salary_max") is not None
        )
        target_currency = counts.most_common(1)[0][0]

    midpoints: list[float] = []
    supporting_ids: list[str] = []
    employer_disclosed = 0
    provider_estimated = 0
    hourly_converted = 0
    notes: list[str] = [
        "Salary midpoints computed as (salary_min + salary_max) / 2 when both bounds are provided; otherwise single bound is used."
    ]

    for p in postings:
        s_min = p.get("salary_min")
        s_max = p.get("salary_max")
        if s_min is None and s_max is None:
            continue

        cur = str(p.get("currency") or "USD").upper()
        if target_currency and cur != target_currency:
            continue

        if s_min is not None and s_max is not None:
            val = (float(s_min) + float(s_max)) / 2.0
        else:
            val = float(s_min if s_min is not None else s_max)

        if val <= 0 or val > 50_000_000:
            continue

        period = str(p.get("salary_period") or "annual").lower()
        if period == "hourly":
            val = val * settings.hourly_to_annual_hours
            hourly_converted += 1
        elif period == "monthly":
            val = val * 12.0

        midpoints.append(round(val, 2))
        supporting_ids.append(str(p.get("posting_id") or ""))
        if p.get("salary_is_predicted"):
            provider_estimated += 1
        else:
            employer_disclosed += 1

    if hourly_converted > 0:
        notes.append(
            f"Converted {hourly_converted} hourly posting(s) to annualized equivalents assuming {settings.hourly_to_annual_hours} hours/year."
        )
    if mixed_currencies:
        notes.append(
            f"Multiple currencies detected ({', '.join(currencies_seen)}). Isolated statistics to {target_currency} to avoid invalid currency mixing."
        )

    with_salary = len(midpoints)
    disclosure_pct = round((with_salary / total) * 100, 1)

    if with_salary < 3:
        notes.append("Fewer than 3 postings reported usable salary data; marked as insufficient salary evidence.")
        return SalaryStatistics(
            currency=target_currency,
            mixed_currencies_detected=mixed_currencies,
            currencies_seen=currencies_seen,
            total_postings=total,
            postings_with_salary=with_salary,
            employer_disclosed_count=employer_disclosed,
            provider_estimated_count=provider_estimated,
            disclosure_rate_pct=disclosure_pct,
            hourly_converted_count=hourly_converted,
            normalization_notes=notes,
            insufficient_evidence=True,
            supporting_posting_ids=supporting_ids,
        )

    sorted_vals = sorted(midpoints)
    p25 = round(_percentile(sorted_vals, 0.25), 2)
    med = round(float(median(sorted_vals)), 2)
    p75 = round(_percentile(sorted_vals, 0.75), 2)

    return SalaryStatistics(
        currency=target_currency,
        mixed_currencies_detected=mixed_currencies,
        currencies_seen=currencies_seen,
        total_postings=total,
        postings_with_salary=with_salary,
        employer_disclosed_count=employer_disclosed,
        provider_estimated_count=provider_estimated,
        disclosure_rate_pct=disclosure_pct,
        median=med,
        p25=p25,
        p75=p75,
        min_salary=round(sorted_vals[0], 2),
        max_salary=round(sorted_vals[-1], 2),
        iqr_range=f"{target_currency} {p25:,.0f} - {p75:,.0f}",
        hourly_converted_count=hourly_converted,
        normalization_notes=notes,
        insufficient_evidence=False,
        supporting_posting_ids=supporting_ids,
    )


_CORP_SUFFIX_RE = re.compile(
    r",?\s+\b(inc\.?|llc\.?|ltd\.?|pvt\.?\s*ltd\.?|corp\.?|corporation|limited|gmbh|plc)\s*$",
    re.IGNORECASE,
)
_EXP_YEARS_RE = re.compile(r"\b(\d{1,2})\s*(?:\+|-\s*\d{1,2})?\s*(?:years?|yrs?)\b", re.IGNORECASE)


def normalize_employer_name(name: str) -> str:
    """Normalize employer name by trimming whitespace and trailing corporate suffixes."""
    cleaned = " ".join((name or "Undisclosed Employer").strip().split())
    stripped = _CORP_SUFFIX_RE.sub("", cleaned).strip(" ,.-")
    return stripped or cleaned


def _classify_seniority(title: str, description: str) -> str:
    t = (title or "").lower()
    if any(k in t for k in ("principal", "staff", "lead", "architect", "head", "director")):
        return "Lead / Principal"
    if any(k in t for k in ("senior", "sr.", "sr ", "iii", "iv")):
        return "Senior"
    if any(k in t for k in ("junior", "jr.", "jr ", "entry", "intern", "associate", "graduate", "fresher")):
        return "Junior / Entry"
    if any(k in t for k in ("mid", "ii", "intermediate")) or "2-4 years" in (description or "").lower():
        return "Mid-Level"
    return "Unspecified"


def _classify_experience_band(description: str) -> str:
    matches = _EXP_YEARS_RE.findall(description or "")
    if not matches:
        return "Not Specified"
    yrs = max(int(m) for m in matches if int(m) <= 30) if any(int(m) <= 30 for m in matches) else None
    if yrs is None:
        return "Not Specified"
    if yrs <= 2:
        return "0-2 yrs"
    if yrs <= 5:
        return "3-5 yrs"
    if yrs <= 9:
        return "6-9 yrs"
    return "10+ yrs"


def calculate_employer_statistics(
    postings: list[dict[str, Any]],
    api_reported_total: int,
    retrieved_count: int,
    unique_count: int,
) -> EmployerStatistics:
    """Compute employer concentration, publication recency, work mode, seniority, and experience segmentation."""
    relevant_count = len(postings)
    if relevant_count == 0:
        return EmployerStatistics(
            api_reported_total=api_reported_total,
            retrieved_postings=retrieved_count,
            unique_postings=unique_count,
            relevant_postings=0,
        )

    company_counts = Counter(normalize_employer_name(str(p.get("company") or "")) for p in postings)
    top_employers = [
        EmployerItem(
            company=comp,
            count=cnt,
            share_pct=round((cnt / relevant_count) * 100, 1),
        )
        for comp, cnt in company_counts.most_common(10)
    ]
    top3_sum = sum(item.count for item in top_employers[:3])
    concentration = round((top3_sum / relevant_count) * 100, 1)

    now = datetime.now(timezone.utc)
    buckets = {"0-7 days": 0, "8-14 days": 0, "15-30 days": 0, "31+ days": 0, "Unknown": 0}
    recent_7d = 0

    for p in postings:
        created = p.get("created_at")
        if not created:
            buckets["Unknown"] += 1
            continue
        try:
            dt = datetime.fromisoformat(str(created).replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            age_days = max(0, (now - dt).days)
            if age_days <= 7:
                buckets["0-7 days"] += 1
                recent_7d += 1
            elif age_days <= 14:
                buckets["8-14 days"] += 1
            elif age_days <= 30:
                buckets["15-30 days"] += 1
            else:
                buckets["31+ days"] += 1
        except ValueError:
            buckets["Unknown"] += 1

    work_modes = Counter(str(p.get("work_mode") or "unspecified").lower() for p in postings)
    seniority_dist = Counter(
        _classify_seniority(str(p.get("title") or ""), str(p.get("description") or ""))
        for p in postings
    )
    experience_dist = Counter(
        _classify_experience_band(str(p.get("description") or ""))
        for p in postings
    )

    return EmployerStatistics(
        api_reported_total=api_reported_total,
        retrieved_postings=retrieved_count,
        unique_postings=unique_count,
        relevant_postings=relevant_count,
        recently_published_7d=recent_7d,
        top_employers=top_employers,
        employer_concentration_top3_pct=concentration,
        date_distribution=[DateBucket(bucket=k, count=v) for k, v in buckets.items() if v > 0],
        work_mode_distribution=dict(work_modes),
        seniority_distribution=dict(seniority_dist),
        experience_distribution=dict(experience_dist),
    )
