import { AlertCircle, CheckCircle2, Clock, PauseCircle } from "lucide-react";
import type { ExecutionEvent } from "../types/research";

const GRAPH_STAGES = [
  { key: "understanding_request", label: "Intake & Request Parsing" },
  { key: "assess_clarity", label: "Clarity Assessment" },
  { key: "planning_search", label: "Search Plan Generation" },
  { key: "fetching_jobs", label: "Adzuna Jobs Tool Call" },
  { key: "removing_duplicates", label: "Deduplication" },
  { key: "filtering_relevant", label: "Relevance Filtering" },
  { key: "extracting_skills", label: "Parallel Batch Extraction" },
  { key: "analysing_salaries", label: "Deterministic Statistics" },
  { key: "generating_brief", label: "Market Brief Synthesis" },
  { key: "validating_evidence", label: "Evidence Validation" },
  { key: "completed", label: "Report Finalized" },
];

export function AgentExecutionTimeline({
  events,
  status,
}: {
  events: ExecutionEvent[];
  status: string;
}) {
  const seenStages = new Set(events.map((e) => e.stage));
  const isWaiting = status === "waiting_clarification" || status === "waiting_plan_approval";

  return (
    <div className="rounded-lg border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">Agent Execution Timeline</h3>
          <p className="text-xs text-slate-500 dark:text-sq-muted">
            Live LangGraph node progression, retries, and HITL checkpoints
          </p>
        </div>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-slate-100 dark:bg-sq-elevated text-slate-700 dark:text-sq-secondary border border-transparent dark:border-sq-border capitalize">
          {status.replace(/_/g, " ")}
        </span>
      </div>

      {/* Stage Pill Strip */}
      <div className="flex flex-wrap gap-1.5 mb-5 pb-4 border-b border-slate-100 dark:border-sq-border">
        {GRAPH_STAGES.map((st) => {
          const done = seenStages.has(st.key);
          return (
            <span
              key={st.key}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium border ${
                done
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/12 dark:text-sq-success dark:border-emerald-500/30"
                  : "bg-slate-50 text-slate-400 border-slate-200 dark:bg-sq-elevated/60 dark:text-sq-muted dark:border-sq-border"
              }`}
            >
              {done && <CheckCircle2 className="h-3 w-3" />}
              {st.label}
            </span>
          );
        })}
      </div>

      {/* Event Stream */}
      {events.length === 0 ? (
        <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-sq-secondary py-2">
          <Clock className="h-4 w-4 animate-pulse text-indigo-600 dark:text-sq-accent" />
          Initializing LangGraph StateGraph...
        </div>
      ) : (
        <ol className="space-y-3">
          {events.map((ev, idx) => {
            const isError = ev.stage.includes("error") || ev.status === "failed";
            const isPause = isWaiting && idx === events.length - 1;
            return (
              <li key={idx} className="flex items-start gap-3 text-sm">
                {isError ? (
                  <AlertCircle className="h-4 w-4 mt-0.5 text-rose-600 dark:text-sq-error shrink-0" />
                ) : isPause ? (
                  <PauseCircle className="h-4 w-4 mt-0.5 text-indigo-600 dark:text-sq-accent shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 mt-0.5 text-emerald-600 dark:text-sq-success shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-slate-800 dark:text-sq-primary font-medium">{ev.message}</p>
                    <div className="flex items-center gap-2 text-[11px] text-slate-400 dark:text-sq-muted">
                      {typeof ev.duration_ms === "number" && (
                        <span className="font-mono">{ev.duration_ms}ms</span>
                      )}
                      {ev.timestamp && <span>{new Date(ev.timestamp).toLocaleTimeString()}</span>}
                    </div>
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 dark:text-sq-muted">{ev.node || ev.stage}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
