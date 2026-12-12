import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bookmark, ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { ConfidenceBadge, OutlookBadge, SessionStatusBadge } from "../components/StatusBadge";
import { useToast } from "../components/Toast";
import { researchApi } from "../services/api";

export function SavedReportsPage() {
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["saved-reports"],
    queryFn: () => researchApi.list({ saved: true }),
  });

  const unsaveMutation = useMutation({
    mutationFn: (id: string) => researchApi.toggleSave(id, false),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["saved-reports"] });
      notify("Removed from Saved Reports.", "success");
    },
  });

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-sq-muted mb-2">
          <Link to="/" className="hover:text-navy-900 dark:hover:text-sq-primary transition-colors">
            Overview
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-navy-900 dark:text-sq-primary font-medium">Saved Reports</span>
        </nav>
        <h1 className="text-2xl font-semibold text-navy-900 dark:text-sq-primary tracking-tight flex items-center gap-2">
          <Bookmark className="h-5 w-5 text-indigo-600 dark:text-sq-accent" />
          Saved Reports
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-sq-secondary">
          Bookmarked market intelligence reports for quick executive review and comparison.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-14 rounded-lg bg-slate-100 dark:bg-sq-elevated animate-pulse" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-8 text-center text-sm text-rose-600 dark:text-sq-error">Unable to load saved reports.</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-navy-900 dark:text-sq-primary">No saved reports yet</p>
            <p className="text-xs text-slate-500 dark:text-sq-muted mt-1">
              Bookmark any report from the Dashboard, Library, or Report view to pin it here.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-sq-border">
            {items.map((item) => (
              <li
                key={item._id}
                className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-sq-elevated/60 transition-colors"
              >
                <Link to={`/research/${item._id}`} className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-navy-900 dark:text-sq-primary truncate">
                    {item.finalBrief?.role ? `${item.finalBrief.role} — ${item.finalBrief.location}` : item.originalRequest}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-sq-muted mt-0.5">
                    {new Date(item.createdAt).toLocaleString()} • {item.finalBrief?.employer_statistics.relevant_postings ?? 0} postings
                  </p>
                </Link>
                <div className="flex items-center gap-2 shrink-0">
                  {item.finalBrief ? (
                    <>
                      <ConfidenceBadge level={item.finalBrief.overall_confidence} />
                      <OutlookBadge label={item.finalBrief.hiring_outlook.label} />
                    </>
                  ) : (
                    <SessionStatusBadge status={item.status} />
                  )}
                  <button
                    type="button"
                    onClick={() => unsaveMutation.mutate(item._id)}
                    aria-label="Remove bookmark"
                    className="p-1.5 rounded-md text-indigo-600 dark:text-sq-accent hover:bg-slate-100 dark:hover:bg-sq-elevated transition-colors"
                  >
                    <Bookmark className="h-4 w-4" />
                  </button>
                  <Link
                    to={`/research/${item._id}`}
                    className="p-1.5 rounded-md text-slate-400 dark:text-sq-muted hover:text-navy-900 dark:hover:text-sq-primary hover:bg-slate-100 dark:hover:bg-sq-elevated transition-colors"
                  >
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
