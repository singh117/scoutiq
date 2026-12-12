"""Generate Markdown report directly from validated MarketBrief structured object."""

from app.schemas.models import MarketBrief


def format_market_brief_markdown(brief: MarketBrief) -> str:
    """Render a deterministic Markdown report from a validated MarketBrief."""
    lines: list[str] = [
        f"# ScoutIQ Talent Market Intelligence Report: {brief.role} ({brief.location})",
        "",
        f"**Status:** `{brief.status}` | **Overall Confidence:** `{brief.overall_confidence}` | **Hiring Outlook:** `{brief.hiring_outlook.label}`",
        "",
        "## Executive Summary",
        brief.summary,
        "",
        "## Hiring Outlook",
        f"- **Classification:** {brief.hiring_outlook.label}",
        f"- **Reason:** {brief.hiring_outlook.reason}",
        f"- **Limitation:** {brief.hiring_outlook.limitation_disclosure}",
        "",
        "## Key Market Metrics",
        f"- **API-Reported Total Results:** {brief.employer_statistics.api_reported_total}",
        f"- **Retrieved Postings:** {brief.employer_statistics.retrieved_postings}",
        f"- **Unique Postings:** {brief.employer_statistics.unique_postings}",
        f"- **Relevant Postings Analysed:** {brief.employer_statistics.relevant_postings}",
        f"- **Published in Last 7 Days:** {brief.employer_statistics.recently_published_7d}",
    ]

    sal = brief.salary_statistics
    if not sal.insufficient_evidence and sal.median is not None:
        lines.extend([
            f"- **Median Annual Salary:** {sal.currency} {sal.median:,.0f}",
            f"- **Middle 50% (IQR):** {sal.iqr_range}",
            f"- **Salary Disclosure Rate:** {sal.disclosure_rate_pct}% ({sal.postings_with_salary}/{sal.total_postings} postings; {sal.employer_disclosed_count} employer-disclosed, {sal.provider_estimated_count} provider-estimated)",
        ])
    else:
        lines.append(
            f"- **Salary:** Insufficient evidence ({sal.postings_with_salary}/{sal.total_postings} postings with salary data)"
        )

    lines.extend(["", "## Key Insights"])
    for idx, ins in enumerate(brief.insights, start=1):
        lines.append(f"{idx}. **{ins.title}** *(Confidence: {ins.confidence}, Supporting Postings: {ins.supporting_posting_count})*")
        lines.append(f"   {ins.finding}")
        if ins.caveat:
            lines.append(f"   *Caveat:* {ins.caveat}")

    lines.extend([
        "",
        "## Recommendations",
        f"- **Suggested Job Title:** {brief.recommendations.suggested_job_title}",
        f"- **Recommended Salary Band:** {brief.recommendations.recommended_salary_band}",
        f"- **Top Skills to Highlight:** {', '.join(brief.recommendations.top_skills_to_highlight) or 'N/A'}",
        f"- **Rationale:** {brief.recommendations.rationale}",
        "",
        "## Top Requested Technical Skills",
    ])
    for sk in brief.skill_statistics.top_technical_skills[:10]:
        lines.append(f"- **{sk.skill}:** {sk.count} postings ({sk.percentage}%)")

    lines.extend(["", "## Top Hiring Employers"])
    for emp in brief.employer_statistics.top_employers[:10]:
        lines.append(f"- **{emp.company}:** {emp.count} postings ({emp.share_pct}%)")

    rn = brief.run_notes
    lines.extend([
        "",
        "## Run Notes, Assumptions & Limitations",
        f"- **Thread ID:** `{rn.thread_id}`",
        f"- **Search Attempts:** {rn.search_attempts}",
        f"- **Confidence Reasoning:** {brief.confidence_reasoning}",
    ])
    if rn.assumptions:
        lines.append("- **Assumptions:** " + "; ".join(rn.assumptions))
    if rn.limitations:
        lines.append("- **Limitations:** " + "; ".join(rn.limitations))
    if rn.data_quality_warnings:
        lines.append("- **Data Quality Warnings:** " + "; ".join(rn.data_quality_warnings))

    return "\n".join(lines)
