"""Tests for Adzuna tool retries, rate limiting, timeouts, and validation."""

import httpx
import pytest
import respx

from app.tools.adzuna import AdzunaClient, AdzunaError, AdzunaSearchInput


@pytest.mark.asyncio
async def test_adzuna_timeout_raises_after_retries(monkeypatch):
    monkeypatch.setenv("ADZUNA_APP_ID", "test-id")
    monkeypatch.setenv("ADZUNA_APP_KEY", "test-key")
    from app.config import get_settings
    get_settings.cache_clear()

    with respx.mock(assert_all_called=False) as mock:
        mock.get(url__startswith="https://api.adzuna.com/").mock(side_effect=httpx.ReadTimeout("timeout"))
        client = AdzunaClient()
        client.settings.adzuna_max_transport_retries = 1
        with pytest.raises(AdzunaError) as exc_info:
            await client.search(AdzunaSearchInput(job_title="Data Analyst", country="in", target_postings=10))
        assert exc_info.value.code == "timeout"


@pytest.mark.asyncio
async def test_adzuna_rate_limit_retries_and_recovers(monkeypatch):
    monkeypatch.setenv("ADZUNA_APP_ID", "test-id")
    monkeypatch.setenv("ADZUNA_APP_KEY", "test-key")
    from app.config import get_settings
    get_settings.cache_clear()

    with respx.mock(assert_all_called=False) as mock:
        route = mock.get(url__startswith="https://api.adzuna.com/")
        route.side_effect = [
            httpx.Response(429, json={"error": "rate limit"}),
            httpx.Response(200, json={"count": 1, "results": [{"id": "1", "title": "Data Analyst", "company": {"display_name": "Acme"}, "location": {"display_name": "Bangalore"}, "description": "SQL"}]}),
        ]
        client = AdzunaClient()
        client.settings.adzuna_max_transport_retries = 2
        res = await client.search(AdzunaSearchInput(job_title="Data Analyst", country="in", target_postings=10))
        assert res["retrieved_count"] == 1
        assert res["api_reported_total"] == 1
