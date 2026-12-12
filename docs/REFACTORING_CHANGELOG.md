# ScoutIQ — Refactoring Changelog

## 1. Dead Code Removal
- **Why:** Unused files and helpers create maintenance confusion and obscure the active execution path.
- **What Changed:**
  - Deleted `client/src/components/LiveProgressPanel.tsx` (49 lines), which had been superseded by `AgentExecutionTimeline.tsx`.
  - Removed unused `invoke_structured` helper from `agent/app/services/llm.py`.
- **Files Affected:** `client/src/components/LiveProgressPanel.tsx` (deleted), `agent/app/services/llm.py`.

## 2. Backend DRY Extraction
- **Why:** `createResearch` and `rerunResearch` duplicated identical `agentClient.startResearch` + MongoDB failure-persistence error handling.
- **What Changed:** Extracted `executeAgentStart(doc, payload)` in `server/src/controllers/researchController.ts`.
- **Files Affected:** `server/src/controllers/researchController.ts`.

## 3. Frontend Resilience & Component Modularity
- **Why:** Rendering errors in charts or malformed payloads lacked a React error boundary, and `MarketReportView.tsx` (525 lines) mixed evidence table rendering with report visualizations.
- **What Changed:**
  - Added `client/src/components/ErrorBoundary.tsx` and wrapped `<Routes>` in `client/src/App.tsx`.
  - Extracted `client/src/utils/format.ts` (`formatSalaryRange`) and `client/src/components/EvidencePostingsTable.tsx` with expandable row metadata (posting ID, publication timestamp, pay source).
- **Files Affected:** `client/src/components/ErrorBoundary.tsx`, `client/src/utils/format.ts`, `client/src/components/EvidencePostingsTable.tsx`, `client/src/components/MarketReportView.tsx`, `client/src/App.tsx`.
