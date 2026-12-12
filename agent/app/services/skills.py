"""Skill alias normalization and deterministic aggregation."""

from collections import Counter, defaultdict
from itertools import combinations
from typing import Any

from app.schemas.models import SkillCooccurrenceItem, SkillItem, SkillStatistics

SKILL_ALIASES: dict[str, str] = {
    "postgres": "PostgreSQL",
    "postgresql": "PostgreSQL",
    "psql": "PostgreSQL",
    "js": "JavaScript",
    "javascript": "JavaScript",
    "ecmascript": "JavaScript",
    "ts": "TypeScript",
    "typescript": "TypeScript",
    "node": "Node.js",
    "nodejs": "Node.js",
    "node.js": "Node.js",
    "react": "React.js",
    "reactjs": "React.js",
    "react.js": "React.js",
    "k8s": "Kubernetes",
    "kubernetes": "Kubernetes",
    "aws": "Amazon Web Services",
    "amazon web services": "Amazon Web Services",
    "gcp": "Google Cloud Platform",
    "google cloud": "Google Cloud Platform",
    "google cloud platform": "Google Cloud Platform",
    "azure": "Microsoft Azure",
    "microsoft azure": "Microsoft Azure",
    "py": "Python",
    "python": "Python",
    "py3": "Python",
    "sql": "SQL",
    "nosql": "NoSQL",
    "mongo": "MongoDB",
    "mongodb": "MongoDB",
    "docker": "Docker",
    "ci/cd": "CI/CD",
    "cicd": "CI/CD",
    "ml": "Machine Learning",
    "machine learning": "Machine Learning",
    "ai": "Artificial Intelligence",
    "llm": "Large Language Models",
    "llms": "Large Language Models",
    "powerbi": "Power BI",
    "power bi": "Power BI",
    "excel": "Microsoft Excel",
    "ms excel": "Microsoft Excel",
    "git": "Git",
    "github": "Git",
    "rest": "REST APIs",
    "rest api": "REST APIs",
    "rest apis": "REST APIs",
    "graphql": "GraphQL",
    "fastapi": "FastAPI",
    "express": "Express.js",
    "expressjs": "Express.js",
    "express.js": "Express.js",
    "next.js": "Next.js",
    "nextjs": "Next.js",
    "terraform": "Terraform",
    "spark": "Apache Spark",
    "pyspark": "Apache Spark",
    "tableau": "Tableau",
    "communication": "Communication",
    "stakeholder management": "Stakeholder Management",
    "problem solving": "Problem Solving",
    "problem-solving": "Problem Solving",
    "leadership": "Leadership",
    "collaboration": "Collaboration",
    "teamwork": "Collaboration",
    "agile": "Agile",
}


def normalize_skill_name(raw_skill: str) -> str:
    """Normalize known skill aliases while preserving distinct technologies."""
    cleaned = " ".join((raw_skill or "").strip().split())
    if not cleaned:
        return ""
    key = cleaned.lower()
    if key in SKILL_ALIASES:
        return SKILL_ALIASES[key]
    if len(cleaned) <= 4 and cleaned.isupper():
        return cleaned
    return cleaned.title() if cleaned.islower() else cleaned


def aggregate_skills(
    batch_results: list[dict[str, Any]],
    total_postings: int,
    top_n: int = 12,
) -> SkillStatistics:
    """
    Aggregate normalized technical and soft skills across batches.
    Enforces that each normalized skill is counted at most once per posting.
    """
    tech_postings: dict[str, set[str]] = defaultdict(set)
    soft_postings: dict[str, set[str]] = defaultdict(set)
    co_counts: Counter[tuple[str, str]] = Counter()

    for batch in batch_results:
        for ext in batch.get("extractions") or []:
            pid = str(ext.get("posting_id") or "")
            if not pid:
                continue

            seen_tech_in_posting: set[str] = set()
            for raw in ext.get("technical_skills") or []:
                norm = normalize_skill_name(str(raw))
                if norm and norm not in seen_tech_in_posting:
                    seen_tech_in_posting.add(norm)
                    tech_postings[norm].add(pid)

            if len(seen_tech_in_posting) >= 2:
                for a, b in combinations(sorted(seen_tech_in_posting), 2):
                    co_counts[(a, b)] += 1

            seen_soft_in_posting: set[str] = set()
            for raw in ext.get("soft_skills") or []:
                norm = normalize_skill_name(str(raw))
                if norm and norm not in seen_soft_in_posting:
                    seen_soft_in_posting.add(norm)
                    soft_postings[norm].add(pid)

    denom = max(1, total_postings)

    def _to_items(mapping: dict[str, set[str]], category: str) -> list[SkillItem]:
        sorted_items = sorted(mapping.items(), key=lambda kv: (-len(kv[1]), kv[0]))
        return [
            SkillItem(
                skill=name,
                category=category,  # type: ignore[arg-type]
                count=len(pids),
                percentage=round((len(pids) / denom) * 100, 1),
                supporting_posting_ids=sorted(pids),
            )
            for name, pids in sorted_items[:top_n]
        ]

    co_items = [
        SkillCooccurrenceItem(
            skill_a=a,
            skill_b=b,
            count=cnt,
            percentage=round((cnt / denom) * 100, 1),
        )
        for (a, b), cnt in co_counts.most_common(10)
        if cnt >= 1
    ]

    return SkillStatistics(
        total_postings_analysed=total_postings,
        top_technical_skills=_to_items(tech_postings, "technical"),
        top_soft_skills=_to_items(soft_postings, "soft"),
        co_occurring_skills=co_items,
    )
