"""Adzuna Jobs API client and LangChain @tool with bounded transport retries."""

import asyncio
from typing import Any, Literal, Optional
import httpx
from langchain_core.tools import tool
from pydantic import BaseModel, Field, field_validator

from app.config import get_settings
from app.schemas.models import JobPosting
from app.utils.logging import get_logger

logger = get_logger(__name__)

COUNTRY_DEFAULT_CURRENCY: dict[str, str] = {
    "in": "INR",
    "us": "USD",
    "gb": "GBP",
    "ca": "CAD",
    "au": "AUD",
    "de": "EUR",
    "fr": "EUR",
    "nl": "EUR",
    "sg": "SGD",
    "nz": "NZD",
}

SUPPORTED_COUNTRIES = set(COUNTRY_DEFAULT_CURRENCY.keys()) | {"at", "be", "br", "ch", "es", "it", "mx", "pl", "za"}


class AdzunaError(Exception):
    """Base exception for Adzuna API errors."""

    def __init__(self, message: str, retryable: bool = False, code: str = "adzuna_error"):
        super().__init__(message)
        self.retryable = retryable
        self.code = code


class AdzunaSearchInput(BaseModel):
    """Validated input arguments for the Adzuna Jobs search tool."""

    job_title: str = Field(..., min_length=2, description="Primary job title to search")
    title_variants: list[str] = Field(default_factory=list, description="Optional alternative job titles")
    location: str = Field(default="", description="City, state, or region (e.g., Bangalore, Austin TX)")
    country: str = Field(default="us", description="2-letter Adzuna country code (e.g., in, us, gb)")
    date_range_days: int = Field(default=30, ge=1, le=90, description="Maximum posting age in days")
    page: int = Field(default=1, ge=1, le=10, description="Starting page number")
    target_postings: int = Field(default=50, ge=1, le=250, description="Target number of postings to fetch")

    @field_validator("country")
    @classmethod
    def validate_country(cls, v: str) -> str:
        code = v.strip().lower()
        if code not in SUPPORTED_COUNTRIES:
            raise ValueError(f"Unsupported Adzuna country code '{v}'. Supported: {sorted(SUPPORTED_COUNTRIES)}")
        return code


def _infer_work_mode(title: str, description: str, location: str) -> Literal["remote", "hybrid", "onsite", "unspecified"]:
    text = f"{title} {description} {location}".lower()
    if "hybrid" in text:
        return "hybrid"
    if "remote" in text or "work from home" in text or "wfh" in text:
        return "remote"
    if "on-site" in text or "onsite" in text or "in-office" in text:
        return "onsite"
    return "unspecified"


def _infer_salary_period(raw: dict[str, Any], s_min: Optional[float], s_max: Optional[float]) -> Literal["annual", "hourly", "monthly", "unknown"]:
    desc = str(raw.get("description") or "").lower()
    title = str(raw.get("title") or "").lower()
    text = f"{title} {desc}"
    if any(tok in text for tok in ("per hour", "/hr", "/hour", "hourly")):
        if s_min is not None and s_min < 500:
            return "hourly"
    if s_min is not None and 0 < s_min < 300:
        return "hourly"
    if s_min is not None and s_min >= 1000:
        return "annual"
    return "unknown"


def normalize_adzuna_posting(raw: dict[str, Any], country: str) -> JobPosting:
    """Convert raw Adzuna JSON item into a validated JobPosting schema."""
    company_obj = raw.get("company") or {}
    company_name = company_obj.get("display_name") if isinstance(company_obj, dict) else str(company_obj)
    loc_obj = raw.get("location") or {}
    loc_name = loc_obj.get("display_name") if isinstance(loc_obj, dict) else str(loc_obj)
    cat_obj = raw.get("category") or {}
    cat_label = cat_obj.get("label") if isinstance(cat_obj, dict) else None

    s_min = raw.get("salary_min")
    s_max = raw.get("salary_max")
    s_min_f = float(s_min) if s_min is not None else None
    s_max_f = float(s_max) if s_max is not None else None
    is_predicted = str(raw.get("salary_is_predicted", "0")).strip() in ("1", "true", "True")

    title = str(raw.get("title") or "Untitled Role").strip()
    description = str(raw.get("description") or "").strip()

    return JobPosting(
        posting_id=str(raw.get("id") or ""),
        title=title,
        company=(company_name or "Undisclosed Employer").strip(),
        location=(loc_name or "Unspecified").strip(),
        country=country.lower(),
        description=description,
        canonical_url=str(raw.get("redirect_url") or "").strip(),
        created_at=raw.get("created"),
        salary_min=s_min_f,
        salary_max=s_max_f,
        salary_is_predicted=is_predicted,
        salary_period=_infer_salary_period(raw, s_min_f, s_max_f),
        currency=COUNTRY_DEFAULT_CURRENCY.get(country.lower(), "USD"),
        contract_type=raw.get("contract_type"),
        contract_time=raw.get("contract_time"),
        work_mode=_infer_work_mode(title, description, loc_name or ""),
        category=cat_label,
        source="adzuna",
    )


class AdzunaClient:
    """Async HTTP client for Adzuna Jobs API with bounded exponential backoff."""

    def __init__(self) -> None:
        self.settings = get_settings()

    async def _fetch_page(
        self,
        client: httpx.AsyncClient,
        country: str,
        page: int,
        params: dict[str, Any],
    ) -> dict[str, Any]:
        url = f"{self.settings.adzuna_base_url}/{country}/search/{page}"
        max_retries = self.settings.adzuna_max_transport_retries

        for attempt in range(max_retries + 1):
            try:
                resp = await client.get(url, params=params, timeout=self.settings.adzuna_timeout_seconds)

                if resp.status_code == 401 or resp.status_code == 403:
                    raise AdzunaError("Adzuna API credentials are invalid or unauthorized.", retryable=False, code="invalid_credentials")
                if resp.status_code == 404:
                    raise AdzunaError(f"Unsupported Adzuna endpoint or country '{country}'.", retryable=False, code="unsupported_location")
                if resp.status_code == 429:
                    if attempt < max_retries:
                        delay = 1.0 * (2 ** attempt)
                        logger.warning("Adzuna rate limit (429). Retrying in %.1fs", delay)
                        await asyncio.sleep(delay)
                        continue
                    raise AdzunaError("Adzuna API rate limit exceeded after retries.", retryable=True, code="rate_limited")
                if resp.status_code >= 500:
                    if attempt < max_retries:
                        delay = 0.8 * (2 ** attempt)
                        await asyncio.sleep(delay)
                        continue
                    raise AdzunaError(f"Adzuna server error ({resp.status_code}).", retryable=True, code="server_error")

                resp.raise_for_status()
                data = resp.json()
                if not isinstance(data, dict) or "results" not in data:
                    raise AdzunaError("Malformed Adzuna API response: missing 'results' field.", retryable=False, code="malformed_response")
                return data

            except httpx.TimeoutException as exc:
                if attempt < max_retries:
                    delay = 0.8 * (2 ** attempt)
                    logger.warning("Adzuna timeout on attempt %d. Retrying in %.1fs", attempt + 1, delay)
                    await asyncio.sleep(delay)
                    continue
                raise AdzunaError("Adzuna API request timed out.", retryable=True, code="timeout") from exc
            except httpx.RequestError as exc:
                if attempt < max_retries:
                    delay = 0.8 * (2 ** attempt)
                    await asyncio.sleep(delay)
                    continue
                raise AdzunaError(f"Network error contacting Adzuna API: {type(exc).__name__}", retryable=True, code="network_error") from exc
            except ValueError as exc:
                raise AdzunaError("Malformed JSON returned by Adzuna API.", retryable=False, code="malformed_json") from exc

        raise AdzunaError("Adzuna request failed after bounded retries.", retryable=True, code="retry_exhausted")

    async def search(self, args: AdzunaSearchInput) -> dict[str, Any]:
        """Execute paginated search across primary title and optional variants."""
        if not self.settings.adzuna_app_id or not self.settings.adzuna_app_key:
            raise AdzunaError(
                "ADZUNA_APP_ID and ADZUNA_APP_KEY must be configured.",
                retryable=False,
                code="missing_credentials",
            )

        results_per_page = min(50, max(10, args.target_postings))
        pages_needed = max(1, (args.target_postings + results_per_page - 1) // results_per_page)
        pages_needed = min(pages_needed, 5)

        queries = [args.job_title] + [v for v in args.title_variants if v and v.lower() != args.job_title.lower()]
        all_postings: list[dict[str, Any]] = []
        api_reported_total = 0

        async with httpx.AsyncClient() as client:
            for query in queries[:3]:
                for page_offset in range(pages_needed):
                    page_num = args.page + page_offset
                    params: dict[str, Any] = {
                        "app_id": self.settings.adzuna_app_id,
                        "app_key": self.settings.adzuna_app_key,
                        "what": query,
                        "results_per_page": results_per_page,
                        "max_days_old": args.date_range_days,
                    }
                    if args.location.strip():
                        params["where"] = args.location.strip()

                    data = await self._fetch_page(client, args.country, page_num, params)
                    count = int(data.get("count") or 0)
                    api_reported_total = max(api_reported_total, count)
                    raw_results = data.get("results") or []
                    for item in raw_results:
                        if isinstance(item, dict) and item.get("id"):
                            posting = normalize_adzuna_posting(item, args.country)
                            all_postings.append(posting.model_dump())
                    if len(raw_results) < results_per_page or len(all_postings) >= args.target_postings * 2:
                        break

        return {
            "api_reported_total": api_reported_total,
            "retrieved_count": len(all_postings),
            "postings": all_postings,
            "queries_executed": queries[:3],
            "country": args.country,
            "location": args.location,
            "date_range_days": args.date_range_days,
        }


@tool(args_schema=AdzunaSearchInput)
async def search_adzuna_jobs(
    job_title: str,
    title_variants: list[str] | None = None,
    location: str = "",
    country: str = "us",
    date_range_days: int = 30,
    page: int = 1,
    target_postings: int = 50,
) -> dict[str, Any]:
    """
    Search real job postings using the official Adzuna Jobs API.
    Supports title variants, location, 2-letter country code, date range, pagination, and target sample size.
    """
    validated = AdzunaSearchInput(
        job_title=job_title,
        title_variants=title_variants or [],
        location=location,
        country=country,
        date_range_days=date_range_days,
        page=page,
        target_postings=target_postings,
    )
    client = AdzunaClient()
    return await client.search(validated)
