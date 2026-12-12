# ScoutIQ — Implementation Roadmap

| Phase | Scope | Key Files | Verification |
|---|---|---|---|
| **Phase A–B** | Audit, Product Strategy, Architecture Review & Roadmap | `SCOUTIQ_PRODUCT_STRATEGY.md`, `SCOUTIQ_ARCHITECTURE_REVIEW.md`, `SCOUTIQ_IMPLEMENTATION_ROADMAP.md` | Inspection complete |
| **Phase C** | Enterprise Shell: `Overview`, `New Research`, `Research Library`, `Market Comparisons`, `Saved Reports`, `Settings & Data Sources` | `client/src/layouts/AppLayout.tsx`, `client/src/pages/LibraryPage.tsx`, `client/src/pages/SavedReportsPage.tsx`, `client/src/pages/SettingsPage.tsx`, `client/src/App.tsx` | `tsc -b && vite build`, route checks |
| **Phase D–E** | Evidence-first skill drilldown (`supporting_posting_ids` -> postings modal/drawer) & rich `ComparePage` (employer overlap, currency/sample warnings, work-mode/seniority) | `client/src/components/MarketReportView.tsx`, `client/src/pages/ComparePage.tsx` | `tsc -b && vite build`, live data check |
| **Phase F** | Backend reliability: bounded rate-limiter map pruning, `SIGTERM`/`SIGINT` graceful shutdown, `/api/system/info` (secret-free), Docker healthchecks | `server/src/middleware/security.ts`, `server/src/index.ts`, `server/src/app.ts`, `docker-compose.yml` | `tsc`, Vitest, `docker ps` |
| **Phase G–H** | Expanded Vitest tests (rate limiter, system info, compare, save, filter), Pytest (`15/15`), final build & health verification | `server/tests/research.test.ts`, `agent/tests/*.py` | All suites green |
