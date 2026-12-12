import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import { Fragment, useState } from "react";
import type { EvidencePosting } from "../types/research";
import { formatSalaryRange } from "../utils/format";

export function EvidencePostingsTable({ postings }: { postings: EvidencePosting[] }) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const visible = postings.slice(0, 20);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">
          Evidence & Sources ({postings.length} sampled postings)
        </h2>
        <span className="text-xs text-slate-500 dark:text-sq-muted">Click any row to inspect posting metadata</span>
      </div>

      {visible.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-sq-muted">No source postings retained.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-transparent dark:border-sq-border">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-sq-border text-xs">
            <thead className="bg-slate-50 dark:bg-sq-elevated text-slate-600 dark:text-sq-secondary">
              <tr>
                <th className="px-3 py-2.5 text-left font-medium w-8" />
                <th className="px-3 py-2.5 text-left font-medium">Title</th>
                <th className="px-3 py-2.5 text-left font-medium">Company</th>
                <th className="px-3 py-2.5 text-left font-medium">Location</th>
                <th className="px-3 py-2.5 text-left font-medium">Salary</th>
                <th className="px-3 py-2.5 text-left font-medium">Link</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-sq-border">
              {visible.map((p) => {
                const isOpen = expandedId === p.posting_id;
                return (
                  <Fragment key={p.posting_id}>
                    <tr
                      onClick={() => setExpandedId(isOpen ? null : p.posting_id)}
                      className="hover:bg-slate-50 dark:hover:bg-sq-elevated/60 cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-2.5 text-slate-400 dark:text-sq-muted">
                        {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900 dark:text-sq-primary">{p.title}</td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-sq-secondary">{p.company}</td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-sq-secondary">{p.location}</td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-sq-secondary tabular-nums">
                        {formatSalaryRange(p.currency, p.salary_min, p.salary_max, p.salary_is_predicted)}
                      </td>
                      <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                        {p.canonical_url ? (
                          <a
                            href={p.canonical_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-indigo-600 dark:text-sq-accent hover:underline"
                          >
                            View <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="bg-slate-50/80 dark:bg-sq-elevated/80">
                        <td colSpan={6} className="px-6 py-3 text-xs text-slate-600 dark:text-sq-secondary">
                          <div className="flex flex-wrap gap-x-6 gap-y-1">
                            <span>
                              <strong className="text-slate-800 dark:text-sq-primary">Posting ID:</strong>{" "}
                              <code className="font-mono">{p.posting_id}</code>
                            </span>
                            <span>
                              <strong className="text-slate-800 dark:text-sq-primary">Published:</strong>{" "}
                              {p.created_at ? new Date(p.created_at).toLocaleString() : "Unknown"}
                            </span>
                            <span>
                              <strong className="text-slate-800 dark:text-sq-primary">Pay Source:</strong>{" "}
                              {p.salary_min || p.salary_max
                                ? p.salary_is_predicted
                                  ? "Adzuna Estimated"
                                  : "Employer Disclosed"
                                : "Undisclosed"}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
