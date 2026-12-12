import type { ConfidenceLevel, OutlookLabel } from "../types/research";

export function ConfidenceBadge({ level }: { level: ConfidenceLevel }) {
  const styles: Record<ConfidenceLevel, string> = {
    High: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/12 dark:text-sq-success dark:border-emerald-500/30",
    Medium: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/12 dark:text-sq-warning dark:border-amber-500/30",
    Low: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/12 dark:text-sq-error dark:border-rose-500/30",
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[level]}`}>
      {level} Confidence
    </span>
  );
}

export function OutlookBadge({ label }: { label: OutlookLabel }) {
  const styles: Record<OutlookLabel, string> = {
    Favourable: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/12 dark:text-sq-success dark:border-emerald-500/30",
    Competitive: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-sq-accent dark:border-indigo-500/30",
    "Hard to fill": "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/12 dark:text-sq-error dark:border-rose-500/30",
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[label]}`}>
      {label}
    </span>
  );
}

export function SessionStatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    completed: {
      label: "Completed",
      cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/12 dark:text-sq-success dark:border-emerald-500/30",
    },
    running: {
      label: "Running",
      cls: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-sq-accent dark:border-indigo-500/30",
    },
    pending: {
      label: "Pending",
      cls: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-sq-elevated dark:text-sq-secondary dark:border-sq-border",
    },
    insufficient_data: {
      label: "Insufficient Data",
      cls: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/12 dark:text-sq-warning dark:border-amber-500/30",
    },
    waiting_clarification: {
      label: "Needs Clarification",
      cls: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-sq-accent dark:border-indigo-500/30",
    },
    waiting_plan_approval: {
      label: "Review Search Plan",
      cls: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-sq-accent dark:border-indigo-500/30",
    },
    failed: {
      label: "Failed",
      cls: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/12 dark:text-sq-error dark:border-rose-500/30",
    },
  };
  const cfg = map[status] ?? {
    label: status.replace(/_/g, " "),
    cls: "bg-slate-100 text-slate-700 border-slate-200 dark:bg-sq-elevated dark:text-sq-secondary dark:border-sq-border",
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${cfg.cls}`}>
      {cfg.label}
    </span>
  );
}
