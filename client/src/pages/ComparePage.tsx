import { useQuery } from "@tanstack/react-query";
import { ChevronRight, GitCompare } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { ConfidenceBadge, OutlookBadge } from "../components/StatusBadge";
import { researchApi } from "../services/api";
import type { ResearchSession } from "../types/research";

function CompareColumn({ title, session }: { title: string; session: ResearchSession }) {
  const b = session.finalBrief;
  if (!b) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-6 shadow-sm">
        <p className="text-sm text-slate-500 dark:text-sq-muted">{title}: No completed MarketBrief available.</p>
      </div>
    );
  }
  const sal = b.salary_statistics;
  const emp = b.employer_statistics;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-6 shadow-sm space-y-5">
      <div>
        <span className="text-[11px] font-semibold text-indigo-600 dark:text-sq-accent uppercase tracking-wider">
          {title}
        </span>
        <h2 className="text-lg font-semibold text-navy-900 dark:text-sq-primary mt-1">
          {b.role} — {b.location}
        </h2>
        <div className="flex flex-wrap gap-2 mt-2">
          <ConfidenceBadge level={b.overall_confidence} />
          <OutlookBadge label={b.hiring_outlook.label} />
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4 text-sm border-t border-slate-100 dark:border-sq-border pt-4">
        <div>
          <dt className="text-xs text-slate-500 dark:text-sq-muted">Relevant Postings</dt>
          <dd className="font-semibold text-navy-900 dark:text-sq-primary tabular-nums">{emp.relevant_postings}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-sq-muted">API Total Reported</dt>
          <dd className="font-semibold text-navy-900 dark:text-sq-primary tabular-nums">{emp.api_reported_total}</dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-sq-muted">Median Salary</dt>
          <dd className="font-semibold text-navy-900 dark:text-sq-primary tabular-nums">
            {!sal.insufficient_evidence && sal.median ? `${sal.currency} ${sal.median.toLocaleString()}` : "Insufficient"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-500 dark:text-sq-muted">Salary Disclosure</dt>
          <dd className="font-semibold text-navy-900 dark:text-sq-primary tabular-nums">{sal.disclosure_rate_pct}%</dd>
        </div>
      </dl>

      <div className="border-t border-slate-100 dark:border-sq-border pt-4">
        <h3 className="text-xs font-semibold text-slate-600 dark:text-sq-secondary uppercase mb-2">
          Top 5 Technical Skills
        </h3>
        <ul className="space-y-1.5 text-xs text-slate-700 dark:text-sq-secondary">
          {b.skill_statistics.top_technical_skills.slice(0, 5).map((s) => (
            <li key={s.skill} className="flex justify-between">
              <span>{s.skill}</span>
              <span className="font-mono text-slate-500 dark:text-sq-muted tabular-nums">{s.percentage}%</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="border-t border-slate-100 dark:border-sq-border pt-4">
        <h3 className="text-xs font-semibold text-slate-600 dark:text-sq-secondary uppercase mb-2">
          Top 5 Employers
        </h3>
        <ul className="space-y-1.5 text-xs text-slate-700 dark:text-sq-secondary">
          {emp.top_employers.slice(0, 5).map((e) => (
            <li key={e.company} className="flex justify-between">
              <span>{e.company}</span>
              <span className="font-mono text-slate-500 dark:text-sq-muted tabular-nums">{e.count}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="border-t border-slate-100 dark:border-sq-border pt-4">
        <h3 className="text-xs font-semibold text-slate-600 dark:text-sq-secondary uppercase mb-1.5">
          Recommendation
        </h3>
        <p className="text-xs text-slate-600 dark:text-sq-secondary leading-relaxed">{b.recommendations.rationale}</p>
      </div>
    </div>
  );
}

export function ComparePage() {
  const [params, setParams] = useSearchParams();
  const leftId = params.get("left") || "";
  const rightId = params.get("right") || "";

  const { data: completedList } = useQuery({
    queryKey: ["completed-reports-for-compare"],
    queryFn: () => researchApi.list({ status: "completed" }),
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ["compare", leftId, rightId],
    queryFn: () => researchApi.compare(leftId, rightId),
    enabled: Boolean(leftId && rightId),
  });

  const options = (completedList?.items ?? []).filter((i) => Boolean(i.finalBrief));

  const updateParam = (key: "left" | "right", val: string) => {
    const next = new URLSearchParams(params);
    if (val) next.set(key, val);
    else next.delete(key);
    setParams(next);
  };

  const leftSkills = new Set((data?.left.finalBrief?.skill_statistics.top_technical_skills ?? []).map((s) => s.skill));
  const rightSkills = new Set((data?.right.finalBrief?.skill_statistics.top_technical_skills ?? []).map((s) => s.skill));
  const sharedSkills = [...leftSkills].filter((s) => rightSkills.has(s));

  const leftEmps = new Set((data?.left.finalBrief?.employer_statistics.top_employers ?? []).map((e) => e.company));
  const rightEmps = new Set((data?.right.finalBrief?.employer_statistics.top_employers ?? []).map((e) => e.company));
  const sharedEmployers = [...leftEmps].filter((e) => rightEmps.has(e));

  const leftCurrency = data?.left.finalBrief?.salary_statistics.currency;
  const rightCurrency = data?.right.finalBrief?.salary_statistics.currency;
  const currencyMismatch = Boolean(leftCurrency && rightCurrency && leftCurrency !== rightCurrency);

  const selectCls =
    "w-full rounded-lg border border-slate-300 dark:border-sq-border px-3 py-2 text-sm bg-white dark:bg-sq-input text-slate-900 dark:text-sq-primary focus:border-indigo-500 dark:focus:border-sq-accent focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:focus:ring-sq-accent/20 transition-colors";

  return (
    <div className="space-y-6">
      <div>
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-sq-muted mb-2">
          <Link to="/" className="hover:text-navy-900 dark:hover:text-sq-primary transition-colors">
            Dashboard
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-navy-900 dark:text-sq-primary font-medium">Compare</span>
        </nav>
        <h1 className="text-2xl font-semibold text-navy-900 dark:text-sq-primary tracking-tight flex items-center gap-2">
          <GitCompare className="h-5 w-5 text-indigo-600 dark:text-sq-accent" />
          Role & Location Comparison
        </h1>
      </div>

      {/* Report Selectors */}
      <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-4 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-sq-secondary mb-1">Report A</label>
          <select value={leftId} onChange={(e) => updateParam("left", e.target.value)} className={selectCls}>
            <option value="">Select Report A...</option>
            {options.map((o) => (
              <option key={o._id} value={o._id}>
                {o.finalBrief?.role} — {o.finalBrief?.location} ({new Date(o.createdAt).toLocaleDateString()})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-sq-secondary mb-1">Report B</label>
          <select value={rightId} onChange={(e) => updateParam("right", e.target.value)} className={selectCls}>
            <option value="">Select Report B...</option>
            {options.map((o) => (
              <option key={o._id} value={o._id}>
                {o.finalBrief?.role} — {o.finalBrief?.location} ({new Date(o.createdAt).toLocaleDateString()})
              </option>
            ))}
          </select>
        </div>
      </div>

      {!leftId || !rightId ? (
        <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-10 text-center text-sm text-slate-600 dark:text-sq-secondary">
          Choose two completed reports above to compare salary benchmarks, skill overlap, employer demand, and hiring outlook.
        </div>
      ) : isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl bg-white dark:bg-sq-surface border border-slate-200 dark:border-sq-border animate-pulse" />
          <div className="h-72 rounded-xl bg-white dark:bg-sq-surface border border-slate-200 dark:border-sq-border animate-pulse" />
        </div>
      ) : isError || !data ? (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/12 p-6 text-sm text-rose-700 dark:text-sq-error">
          Failed to load comparison reports.
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-500/10 p-4 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="font-semibold text-navy-900 dark:text-sq-primary">
                  Shared Top Skills ({sharedSkills.length}):{" "}
                </span>
                <span className="text-slate-700 dark:text-sq-secondary">
                  {sharedSkills.length > 0 ? sharedSkills.join(", ") : "No overlap in top skills"}
                </span>
              </div>
              <div className="text-slate-600 dark:text-sq-secondary tabular-nums">
                Volume Delta:{" "}
                {(data.left.finalBrief?.employer_statistics.relevant_postings ?? 0) -
                  (data.right.finalBrief?.employer_statistics.relevant_postings ?? 0)}{" "}
                postings
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-4 text-slate-600 dark:text-sq-secondary">
              <span>
                <strong className="text-navy-900 dark:text-sq-primary">
                  Shared Employers ({sharedEmployers.length}):
                </strong>{" "}
                {sharedEmployers.length > 0 ? sharedEmployers.join(", ") : "None in top 10"}
              </span>
              {currencyMismatch && (
                <span className="text-amber-700 dark:text-sq-warning font-medium">
                  Currency difference ({leftCurrency} vs {rightCurrency}) — direct salary subtraction omitted.
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <CompareColumn title="Report A" session={data.left} />
            <CompareColumn title="Report B" session={data.right} />
          </div>
        </div>
      )}
    </div>
  );
}
