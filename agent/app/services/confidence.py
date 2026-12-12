"""Transparent, configurable confidence scoring and hiring outlook heuristics."""

from app.config import get_settings
from app.schemas.models import (
    ConfidenceLevel,
    EmployerStatistics,
    HiringOutlook,
    SalaryStatistics,
)


def compute_overall_confidence(
    relevant_count: int,
    salary_stats: SalaryStatistics,
    warnings_count: int,
) -> tuple[ConfidenceLevel, str]:
    """
    Score confidence as High, Medium, or Low based on:
    1. Relevant unique posting sample size
    2. Salary disclosure rate
    3. Presence of data quality warnings (e.g. mixed currencies, search retries exhausted)
    """
    settings = get_settings()
    disclosure_ratio = salary_stats.disclosure_rate_pct / 100.0

    if (
        relevant_count >= settings.confidence_high_min_postings
        and disclosure_ratio >= settings.confidence_high_min_salary_disclosure
        and warnings_count <= 1
    ):
        return (
            "High",
            f"Based on {relevant_count} relevant unique postings with {salary_stats.disclosure_rate_pct}% salary disclosure and consistent evidence.",
        )

    if (
        relevant_count >= settings.confidence_medium_min_postings
        and (disclosure_ratio >= settings.confidence_medium_min_salary_disclosure or relevant_count >= 15)
    ):
        return (
            "Medium",
            f"Based on {relevant_count} relevant postings ({salary_stats.disclosure_rate_pct}% salary disclosure); moderate sample size or partial compensation visibility.",
        )

    return (
        "Low",
        f"Limited evidence ({relevant_count} relevant postings, {salary_stats.disclosure_rate_pct}% salary disclosure); treat directional findings with caution.",
    )


def compute_hiring_outlook(
    employer_stats: EmployerStatistics,
    salary_stats: SalaryStatistics,
) -> HiringOutlook:
    """
    Explainable heuristic for Hiring Outlook:
    - High posting volume + broad employer spread -> Competitive (many employers competing for talent)
    - Very low posting volume or high employer concentration -> Hard to fill or Favourable depending on demand density
    Always discloses that job postings measure employer demand, not candidate supply.
    """
    vol = employer_stats.relevant_postings
    api_total = employer_stats.api_reported_total
    recent_ratio = employer_stats.recently_published_7d / max(1, vol)
    concentration = employer_stats.employer_concentration_top3_pct

    demand_score = round(min(1.0, (vol / 50.0) * 0.5 + min(1.0, api_total / 200.0) * 0.3 + recent_ratio * 0.2), 2)

    if api_total >= 150 or (vol >= 25 and concentration < 45.0):
        return HiringOutlook(
            label="Competitive",
            reason=f"Strong active demand ({vol} relevant postings sampled; {api_total} total reported) distributed across multiple employers (top-3 share {concentration}%).",
            demand_score=demand_score,
        )

    if vol < 10 or (concentration >= 65.0 and salary_stats.disclosure_rate_pct < 25.0):
        return HiringOutlook(
            label="Hard to fill",
            reason=f"Niche or concentrated market ({vol} relevant postings, top-3 employer share {concentration}%, salary disclosure {salary_stats.disclosure_rate_pct}%).",
            demand_score=demand_score,
        )

    return HiringOutlook(
        label="Favourable",
        reason=f"Balanced hiring volume ({vol} relevant postings, {employer_stats.recently_published_7d} posted in last 7 days) without extreme employer concentration.",
        demand_score=demand_score,
    )
