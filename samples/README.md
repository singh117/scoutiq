# Live Sample Runs

To keep live evidence strictly authentic and never fabricated, sample reports are generated directly from real Adzuna Jobs API + LLM responses using `samples/generate_samples.py`.

## How to Generate Live Samples

1. Copy `.env.example` to `.env` and populate:
   - `GEMINI_API_KEY` (or `OPENAI_API_KEY`)
   - `ADZUNA_APP_ID` and `ADZUNA_APP_KEY`
2. Run from the repository root:
   ```bash
   python samples/generate_samples.py
   ```
3. This will populate:
   - `samples/clear-request/` (`request.json`, `clarification.json`, `report.json`, `report.md`, `run-notes.json`)
   - `samples/ambiguous-request/` (`request.json`, `clarification.json`, `report.json`, `report.md`, `run-notes.json`)

**Pending:** Live API credentials (`ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `GEMINI_API_KEY`/`OPENAI_API_KEY`) are not stored in this repository, so live sample outputs must be generated with your credentials before final submission.
