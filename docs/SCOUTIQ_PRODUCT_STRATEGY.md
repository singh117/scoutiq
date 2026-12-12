# ScoutIQ — Product Strategy

## 1. Product Positioning
ScoutIQ is a B2B Talent Market Intelligence platform for recruiters, talent acquisition leads, and customer success teams. Unlike generic LLM chat tools that hallucinate market benchmarks, ScoutIQ grounds every figure in live job postings, deterministic Python statistics, and an auditable evidence trail.

## 2. Core User Workflows
1. **Executive Overview (`/`)**: Immediate visibility into completed reports, total postings analysed, recent market sample coverage, and quick comparison shortcuts.
2. **Guided Research Workspace (`/new`)**: Two-column intake with natural-language prompt, templates, structured overrides, optional Search Plan Approval HITL, and an explicit Workflow Blueprint.
3. **Research Library (`/library`) & Saved Reports (`/saved`)**: Searchable, filterable archive of historical market intelligence runs with bookmarking and one-click fresh re-runs.
4. **Evidence-First Report (`/research/:id`)**: Decision document separating Observed Facts, Deterministic Calculations, LLM Interpretation, and Hiring Recommendations, with interactive skill-to-posting drilldown.
5. **Market Comparisons (`/compare`)**: Side-by-side comparison of two roles, locations, or historical snapshots with explicit sample-compatibility disclosures.
6. **Settings & Data Sources (`/settings`)**: Transparent view of active data providers (Adzuna), LLM configuration status (without exposing secrets), confidence thresholds, and methodology defaults.

## 3. Product Differentiators
- **Zero-Fabrication Guarantee**: Every count, percentile, and skill frequency is computed in Python and traced to real `posting_id`s.
- **Genuine Human-in-the-Loop**: LangGraph `interrupt()` + `Command(resume=...)` pauses ambiguous requests (`"Engineer, Texas"`) and resumes on the exact `thread_id`.
- **Honest Limitations**: Explicitly discloses that job postings measure employer demand rather than candidate supply, and never mixes currencies without conversion rates.
