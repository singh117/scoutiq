"""Pydantic schemas for ScoutIQ structured inputs, intermediate state, and outputs."""

from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field


ConfidenceLevel = Literal["High", "Medium", "Low"]
OutlookLabel = Literal["Favourable", "Competitive", "Hard to fill"]


class HiringRequest(BaseModel):
    """Normalized representation of the user's hiring intelligence request."""

    original_request: str = Field(..., min_length=2, description="Raw natural language hiring query")
    user_id: Optional[str] = Field(default=None, description="Optional user/workspace ID for isolated long-term memory")
    role: Optional[str] = Field(default=None, description="Target job role or title")
    location: Optional[str] = Field(default=None, description="Target city, state, or region")
    country: Optional[str] = Field(default=None, description="ISO 3166-1 alpha-2 country code (e.g., in, us, gb)")
    seniority: Optional[str] = Field(default=None, description="Seniority level (e.g., Junior, Mid, Senior, Lead)")
    work_mode: Optional[str] = Field(default=None, description="Work mode (Remote, Hybrid, Onsite)")
    currency: Optional[str] = Field(default=None, description="Preferred currency code (e.g., INR, USD, GBP)")
    require_plan_approval: bool = Field(default=False, description="Whether to pause for search plan approval")


class ClarityAssessment(BaseModel):
    """Structured LLM output evaluating whether a hiring request is clear enough to search."""

    is_clear: bool = Field(..., description="True if role and location/country are sufficiently specific to run a targeted job search")
    extracted_role: Optional[str] = Field(default=None, description="Extracted or inferred job role")
    extracted_location: Optional[str] = Field(default=None, description="Extracted city, state, or region")
    extracted_country: Optional[str] = Field(default=None, description="Inferred 2-letter Adzuna country code: in, us, gb, ca, au, de, etc.")
    extracted_seniority: Optional[str] = Field(default=None, description="Extracted seniority if mentioned")
    extracted_work_mode: Optional[str] = Field(default=None, description="Extracted work mode if mentioned")
    extracted_currency: Optional[str] = Field(default=None, description="Inferred currency code based on country/request")
    reasoning: str = Field(..., description="Concise explanation of why the request is clear or ambiguous")
    questions: list[str] = Field(default_factory=list, max_length=3, description="1-3 targeted clarification questions if not clear")


class ClarificationRequest(BaseModel):
    """Payload surfaced to the human-in-the-loop UI when clarification is required."""

    questions: list[str] = Field(..., min_length=1, max_length=3)
    context_summary: str = Field(default="")
    round_number: int = Field(default=1, ge=1)


class SearchPlan(BaseModel):
    """Structured search strategy generated before calling the Jobs API."""

    primary_role: str = Field(..., description="Primary job title to query")
    alternative_titles: list[str] = Field(default_factory=list, description="Relevant title variants")
    location: str = Field(..., description="Normalized location string for search")
    country: str = Field(default="us", description="2-letter Adzuna country code")
    keywords: list[str] = Field(default_factory=list, description="Core technical/domain keywords")
    date_range_days: int = Field(default=30, ge=1, le=90, description="Lookback window in days")
    target_sample_size: int = Field(default=50, ge=10, le=250, description="Target postings to retrieve")
    min_relevant_threshold: int = Field(default=10, ge=1, description="Minimum relevant unique postings before broadening")
    reasoning: str = Field(default="", description="Rationale for the search plan")


class JobPosting(BaseModel):
    """Normalized job posting retrieved from Adzuna API."""

    posting_id: str = Field(..., description="Provider unique job ID")
    title: str
    company: str = Field(default="Undisclosed Employer")
    location: str = Field(default="Unspecified")
    country: str = Field(default="us")
    description: str = Field(default="")
    canonical_url: str = Field(default="")
    created_at: Optional[str] = Field(default=None, description="ISO timestamp of publication")
    salary_min: Optional[float] = Field(default=None)
    salary_max: Optional[float] = Field(default=None)
    salary_is_predicted: bool = Field(default=False, description="True if Adzuna estimated salary rather than employer-disclosed")
    salary_period: Literal["annual", "hourly", "monthly", "unknown"] = Field(default="annual")
    currency: str = Field(default="USD")
    contract_type: Optional[str] = Field(default=None)
    contract_time: Optional[str] = Field(default=None)
    work_mode: Literal["remote", "hybrid", "onsite", "unspecified"] = Field(default="unspecified")
    category: Optional[str] = Field(default=None)
    relevance_score: float = Field(default=1.0, ge=0.0, le=1.0)
    source: str = Field(default="adzuna")


class PostingSkillExtraction(BaseModel):
    """Skills extracted for a single job posting."""

    posting_id: str
    technical_skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    detected_work_mode: Literal["remote", "hybrid", "onsite", "unspecified"] = Field(default="unspecified")
    salary_period_hint: Literal["annual", "hourly", "monthly", "unknown"] = Field(default="unknown")


class BatchAnalysis(BaseModel):
    """Structured LLM extraction result for a batch of job postings."""

    batch_index: int = Field(..., ge=0)
    posting_ids: list[str] = Field(default_factory=list)
    extractions: list[PostingSkillExtraction] = Field(default_factory=list)
    batch_observations: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class SalaryStatistics(BaseModel):
    """Deterministic compensation statistics computed in Python."""

    currency: Optional[str] = None
    mixed_currencies_detected: bool = False
    currencies_seen: list[str] = Field(default_factory=list)
    total_postings: int = 0
    postings_with_salary: int = 0
    employer_disclosed_count: int = 0
    provider_estimated_count: int = 0
    disclosure_rate_pct: float = 0.0
    median: Optional[float] = None
    p25: Optional[float] = None
    p75: Optional[float] = None
    min_salary: Optional[float] = None
    max_salary: Optional[float] = None
    iqr_range: Optional[str] = None
    hourly_converted_count: int = 0
    normalization_notes: list[str] = Field(default_factory=list)
    insufficient_evidence: bool = True
    supporting_posting_ids: list[str] = Field(default_factory=list)


class SkillItem(BaseModel):
    """Aggregated statistics for a single normalized skill."""

    skill: str
    category: Literal["technical", "soft"] = "technical"
    count: int
    percentage: float
    supporting_posting_ids: list[str] = Field(default_factory=list)


class SkillCooccurrenceItem(BaseModel):
    """Pair of normalized technical skills appearing together in the same posting."""

    skill_a: str
    skill_b: str
    count: int
    percentage: float


class SkillStatistics(BaseModel):
    """Aggregated skills demand and co-occurrence statistics."""

    total_postings_analysed: int = 0
    top_technical_skills: list[SkillItem] = Field(default_factory=list)
    top_soft_skills: list[SkillItem] = Field(default_factory=list)
    co_occurring_skills: list[SkillCooccurrenceItem] = Field(default_factory=list)


class EmployerItem(BaseModel):
    """Hiring volume for a single employer."""

    company: str
    count: int
    share_pct: float


class DateBucket(BaseModel):
    """Publication date distribution bucket."""

    bucket: str
    count: int


class EmployerStatistics(BaseModel):
    """Demand, employer concentration, recency, and work mode stats."""

    api_reported_total: int = 0
    retrieved_postings: int = 0
    unique_postings: int = 0
    relevant_postings: int = 0
    recently_published_7d: int = 0
    top_employers: list[EmployerItem] = Field(default_factory=list)
    employer_concentration_top3_pct: float = 0.0
    date_distribution: list[DateBucket] = Field(default_factory=list)
    work_mode_distribution: dict[str, int] = Field(default_factory=dict)
    seniority_distribution: dict[str, int] = Field(default_factory=dict)
    experience_distribution: dict[str, int] = Field(default_factory=dict)


class MarketInsight(BaseModel):
    """Evidence-backed market insight."""

    title: str
    finding: str
    confidence: ConfidenceLevel
    supporting_posting_count: int = Field(ge=0)
    evidence_references: list[str] = Field(default_factory=list)
    caveat: Optional[str] = None


class Recommendation(BaseModel):
    """Actionable hiring recommendation grounded in market data."""

    suggested_job_title: str
    recommended_salary_band: str
    salary_band_supported: bool = True
    top_skills_to_highlight: list[str] = Field(default_factory=list)
    rationale: str


class HiringOutlook(BaseModel):
    """Explainable hiring outlook classification."""

    label: OutlookLabel
    reason: str
    demand_score: float = Field(ge=0.0, le=1.0)
    limitation_disclosure: str = (
        "Job postings measure employer hiring demand and do not directly measure candidate supply."
    )


class RunNotes(BaseModel):
    """Full audit trail of the agent execution."""

    thread_id: str
    questions_asked: list[str] = Field(default_factory=list)
    answers_received: list[str] = Field(default_factory=list)
    search_attempts: int = 0
    search_queries_executed: list[str] = Field(default_factory=list)
    api_reported_total: int = 0
    retrieved_postings: int = 0
    unique_postings: int = 0
    postings_analysed: int = 0
    assumptions: list[str] = Field(default_factory=list)
    limitations: list[str] = Field(default_factory=list)
    data_quality_warnings: list[str] = Field(default_factory=list)
    generated_at: str = Field(default_factory=lambda: datetime.utcnow().isoformat() + "Z")


class MarketBriefLLM(BaseModel):
    """Structured LLM output for executive summary, insights, and recommendations."""

    summary: str = Field(..., description="Concise 2-3 sentence executive summary strictly grounded in stats")
    insights: list[MarketInsight] = Field(default_factory=list, min_length=1, max_length=6)
    recommended_title: str
    recommendation_rationale: str


class MarketBrief(BaseModel):
    """Complete, validated talent market intelligence report."""

    status: Literal["completed", "insufficient_data"] = "completed"
    role: str
    location: str
    country: str
    summary: str
    overall_confidence: ConfidenceLevel
    confidence_reasoning: str
    insights: list[MarketInsight] = Field(default_factory=list)
    recommendations: Recommendation
    hiring_outlook: HiringOutlook
    salary_statistics: SalaryStatistics
    skill_statistics: SkillStatistics
    employer_statistics: EmployerStatistics
    run_notes: RunNotes
    evidence_postings: list[dict] = Field(default_factory=list, description="Traceable sample of retained postings")
    markdown_report: str = Field(default="")
