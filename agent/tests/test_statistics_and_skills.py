"""Tests for deduplication, salary normalization, mixed currencies, and skill aliases."""

from app.services.deduplication import deduplicate_job_postings, filter_relevant_job_postings
from app.services.skills import aggregate_skills, normalize_skill_name
from app.services.statistics import calculate_salary_statistics


def test_duplicate_job_postings_removed():
    postings = [
        {"posting_id": "1", "title": "Data Analyst", "company": "Acme", "location": "Bangalore", "canonical_url": "https://x.com/1?utm=a"},
        {"posting_id": "1", "title": "Data Analyst", "company": "Acme", "location": "Bangalore", "canonical_url": "https://x.com/1?utm=b"},
        {"posting_id": "2", "title": "Data Analyst", "company": "Acme", "location": "Bangalore", "canonical_url": "https://x.com/1"},
        {"posting_id": "3", "title": "Data Analyst", "company": "Acme", "location": "Bangalore", "canonical_url": "https://other.com/3"},
        {"posting_id": "4", "title": "Senior Data Analyst", "company": "Beta", "location": "Bangalore", "canonical_url": "https://other.com/4"},
    ]
    unique, removed = deduplicate_job_postings(postings)
    assert len(unique) == 2
    assert removed == 3


def test_hourly_and_annual_salary_normalization():
    postings = [
        {"posting_id": "1", "salary_min": 50.0, "salary_max": 60.0, "salary_period": "hourly", "currency": "USD", "salary_is_predicted": False},
        {"posting_id": "2", "salary_min": 100000.0, "salary_max": 120000.0, "salary_period": "annual", "currency": "USD", "salary_is_predicted": False},
        {"posting_id": "3", "salary_min": 120000.0, "salary_max": 140000.0, "salary_period": "annual", "currency": "USD", "salary_is_predicted": True},
    ]
    stats = calculate_salary_statistics(postings, preferred_currency="USD")
    assert stats.insufficient_evidence is False
    assert stats.hourly_converted_count == 1
    # 55 * 2080 = 114,400; midpoints = [110000, 114400, 130000] -> median = 114400
    assert stats.median == 114400.0
    assert stats.employer_disclosed_count == 2
    assert stats.provider_estimated_count == 1


def test_missing_salary_information():
    postings = [
        {"posting_id": "1", "salary_min": None, "salary_max": None, "currency": "USD"},
        {"posting_id": "2", "salary_min": 90000.0, "salary_max": 110000.0, "currency": "USD", "salary_period": "annual"},
    ]
    stats = calculate_salary_statistics(postings)
    assert stats.insufficient_evidence is True
    assert stats.postings_with_salary == 1
    assert stats.disclosure_rate_pct == 50.0


def test_mixed_currencies_not_mixed():
    postings = [
        {"posting_id": "1", "salary_min": 100000, "salary_max": 120000, "currency": "USD", "salary_period": "annual"},
        {"posting_id": "2", "salary_min": 110000, "salary_max": 130000, "currency": "USD", "salary_period": "annual"},
        {"posting_id": "3", "salary_min": 120000, "salary_max": 140000, "currency": "USD", "salary_period": "annual"},
        {"posting_id": "4", "salary_min": 2500000, "salary_max": 3000000, "currency": "INR", "salary_period": "annual"},
    ]
    stats = calculate_salary_statistics(postings)
    assert stats.mixed_currencies_detected is True
    assert stats.currency == "USD"
    assert stats.postings_with_salary == 3


def test_skill_alias_normalization_and_single_count_per_posting():
    assert normalize_skill_name("Postgres") == "PostgreSQL"
    assert normalize_skill_name("JS") == "JavaScript"
    assert normalize_skill_name("NodeJS") == "Node.js"
    assert normalize_skill_name("ReactJS") == "React.js"
    assert normalize_skill_name("K8s") == "Kubernetes"
    assert normalize_skill_name("AWS") == "Amazon Web Services"

    batches = [
        {
            "batch_index": 0,
            "extractions": [
                {
                    "posting_id": "p1",
                    "technical_skills": ["Postgres", "PostgreSQL", "AWS", "Amazon Web Services", "NodeJS"],
                    "soft_skills": ["Communication", "communication"],
                },
                {
                    "posting_id": "p2",
                    "technical_skills": ["Node.js", "K8s"],
                    "soft_skills": [],
                },
            ],
        }
    ]
    stats = aggregate_skills(batches, total_postings=2)
    tech_map = {s.skill: s for s in stats.top_technical_skills}
    assert tech_map["PostgreSQL"].count == 1
    assert tech_map["Amazon Web Services"].count == 1
    assert tech_map["Node.js"].count == 2
    assert tech_map["Node.js"].percentage == 100.0
    soft_map = {s.skill: s for s in stats.top_soft_skills}
    assert soft_map["Communication"].count == 1


def test_relevance_filtering_preserves_matching_roles(synthetic_postings):
    relevant = filter_relevant_job_postings(
        synthetic_postings,
        primary_role="Backend Developer",
        alternative_titles=["Backend Engineer"],
        keywords=["Node.js"],
    )
    ids = {p["posting_id"] for p in relevant}
    assert {"syn-101", "syn-102", "syn-103"}.issubset(ids)
    assert "syn-104" not in ids


def test_skill_cooccurrence_and_employer_normalization_and_segmentation():
    from app.services.statistics import calculate_employer_statistics, normalize_employer_name

    assert normalize_employer_name("Acme Cloud, Inc.") == "Acme Cloud"
    assert normalize_employer_name("Beta Tech Pvt. Ltd.") == "Beta Tech"

    batches = [
        {
            "batch_index": 0,
            "extractions": [
                {"posting_id": "1", "technical_skills": ["Python", "SQL", "AWS"], "soft_skills": []},
                {"posting_id": "2", "technical_skills": ["Python", "SQL"], "soft_skills": []},
            ],
        }
    ]
    sk_stats = aggregate_skills(batches, total_postings=2)
    pair_map = {(c.skill_a, c.skill_b): c.count for c in sk_stats.co_occurring_skills}
    assert pair_map[("Python", "SQL")] == 2

    emp_stats = calculate_employer_statistics(
        [
            {"posting_id": "1", "title": "Senior Data Analyst", "company": "Acme Inc.", "description": "Requires 5+ years of SQL", "work_mode": "hybrid"},
            {"posting_id": "2", "title": "Junior Analyst", "company": "Acme", "description": "0-2 years experience", "work_mode": "remote"},
        ],
        api_reported_total=10,
        retrieved_count=2,
        unique_count=2,
    )
    assert emp_stats.top_employers[0].company == "Acme"
    assert emp_stats.top_employers[0].count == 2
    assert emp_stats.seniority_distribution["Senior"] == 1
    assert emp_stats.seniority_distribution["Junior / Entry"] == 1
    assert emp_stats.experience_distribution["3-5 yrs"] == 1
    assert emp_stats.experience_distribution["0-2 yrs"] == 1
