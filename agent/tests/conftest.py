"""Clearly identified synthetic fixtures for automated Pytest unit & graph tests."""

import pytest


@pytest.fixture
def synthetic_postings() -> list[dict]:
    """Synthetic job postings fixture (used strictly for automated testing)."""
    return [
        {
            "posting_id": "syn-101",
            "title": "Senior Backend Developer",
            "company": "Acme Cloud",
            "location": "Bangalore, Karnataka",
            "country": "in",
            "description": "Looking for NodeJS, PostgreSQL, K8s, and AWS experience.",
            "canonical_url": "https://example.com/jobs/101",
            "created_at": "2026-12-10T10:00:00Z",
            "salary_min": 2400000.0,
            "salary_max": 3200000.0,
            "salary_is_predicted": False,
            "salary_period": "annual",
            "currency": "INR",
            "work_mode": "hybrid",
        },
        {
            "posting_id": "syn-102",
            "title": "Backend Engineer (Node.js)",
            "company": "Beta FinTech",
            "location": "Bangalore, Karnataka",
            "country": "in",
            "description": "Build scalable REST APIs with Node.js, Postgres, Docker, and Amazon Web Services.",
            "canonical_url": "https://example.com/jobs/102",
            "created_at": "2026-12-08T10:00:00Z",
            "salary_min": 2000000.0,
            "salary_max": 2800000.0,
            "salary_is_predicted": False,
            "salary_period": "annual",
            "currency": "INR",
            "work_mode": "remote",
        },
        {
            "posting_id": "syn-103",
            "title": "Backend Software Engineer",
            "company": "Gamma AI",
            "location": "Bangalore, Karnataka",
            "country": "in",
            "description": "TypeScript, Node.js, MongoDB, Kubernetes, and CI/CD pipelines.",
            "canonical_url": "https://example.com/jobs/103",
            "created_at": "2026-12-01T10:00:00Z",
            "salary_min": 1800000.0,
            "salary_max": 2400000.0,
            "salary_is_predicted": True,
            "salary_period": "annual",
            "currency": "INR",
            "work_mode": "onsite",
        },
        {
            "posting_id": "syn-104",
            "title": "Data Analyst",
            "company": "Delta Retail",
            "location": "Bangalore, Karnataka",
            "country": "in",
            "description": "SQL, Power BI, and Excel reporting.",
            "canonical_url": "https://example.com/jobs/104",
            "created_at": "2026-12-05T10:00:00Z",
            "salary_min": None,
            "salary_max": None,
            "salary_is_predicted": False,
            "salary_period": "unknown",
            "currency": "INR",
            "work_mode": "hybrid",
        },
    ]
