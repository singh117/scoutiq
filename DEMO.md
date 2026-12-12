# ScoutIQ — 2–3 Minute Demo Walkthrough Script

**0:00 – 0:25 | Problem Statement**
"Recruiters and customer success managers often spend hours manually scanning job boards to answer basic market questions: how many roles are open, who's hiring, what salaries are offered, and which skills matter. ScoutIQ converts a natural-language hiring request into an evidence-backed Talent Market Intelligence Report using real job postings—never fabricating a single number."

**0:25 – 0:55 | Application & Clear Request Demo**
"Here is the ScoutIQ SaaS dashboard built with React, TypeScript, Tailwind, and Recharts, backed by Express, MongoDB, and a Python LangGraph service. First, let's run a clear request: `Data Analyst, Bangalore`. Because both role and city are specific, the `assess_clarity` node routes straight to `create_search_plan`, calls the Adzuna Jobs API via a LangChain `@tool`, deduplicates postings, extracts skills in parallel batches, and renders a grounded Market Intelligence Report with JSON and Markdown exports."

**0:55 – 1:40 | Human-in-the-Loop Clarification (`Engineer, Texas`)**
"Now let's test an ambiguous request: `Engineer, Texas`. `assess_clarity` detects that both the engineering discipline and Texas city are underspecified. Instead of guessing, the `clarify_request` node calls LangGraph's `interrupt()`, checkpoints the state under a stable `thread_id`, and pauses. In the UI, the recruiter sees targeted questions, answers 'Backend Software Engineer in Austin, TX', and clicks Resume Analysis. The backend invokes `Command(resume=...)` on the exact same `thread_id`—resuming from the checkpoint without restarting."

**1:40 – 2:15 | LangGraph Architecture, Store Memory & Real Tool Calling**
"Under the hood, ScoutIQ is a 16-node LangGraph `StateGraph` with typed `AgentState` and custom reducers. The LLM decides tool arguments for `search_adzuna_jobs` using `bind_tools`, while transport retries are isolated from the graph's max-2 search-broadening retries. For cross-run intelligence, a persistent SQLite-backed LangGraph `BaseStore` remembers researched roles, approved preferences, and observed skills in user-isolated namespaces—without ever overriding an explicit new request. All salary percentiles and skill counts are calculated deterministically in Python."

**2:15 – 2:45 | Trade-offs & Closing**
"Key trade-offs: we paired MERN with a Python agent service to leverage native LangGraph features, and we isolate currencies rather than mixing them without live FX rates. Every report includes confidence scoring, an explainable Hiring Outlook, and full Run Notes disclosing limitations. Thank you!"
