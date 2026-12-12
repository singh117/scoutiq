import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bookmark, ChevronRight, FolderKanban, RefreshCw, Search } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ConfidenceBadge, OutlookBadge, SessionStatusBadge } from "../components/StatusBadge";
import { useToast } from "../components/Toast";
import { researchApi } from "../services/api";

export function LibraryPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["research-library", searchQuery, statusFilter],
    queryFn: () => researchApi.list({ q: searchQuery.trim() || undefined, status: statusFilter }),
  });

  const saveMutation = useMutation({
    mutationFn: (id: string) => researchApi.toggleSave(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["research-library"] });
      notify("Updated bookmark.", "success");
    },
  });

  const rerunMutation = useMutation({
    mutationFn: (id: string) => researchApi.rerun(id),
    onSuccess: (created) => {
      notify("Re-run started with fresh postings.", "success");
      navigate(`/research/${created._id}`);
    },
    onError: () => notify("Failed to re-run research.", "error"),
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
          <span className="text-navy-900 dark:text-sq-primary font-medium">Research Library</span>
        </nav>
        <h1 className="text-2xl font-semibold text-navy-900 dark:text-sq-primary tracking-tight flex items-center gap-2">
          <FolderKanban className="h-5 w-5 text-indigo-600 dark:text-sq-accent" />
          Research Library
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-sq-secondary">
          Search, filter, bookmark, or re-run any historical talent market intelligence session.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-4 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 dark:text-sq-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by role, location, or prompt..."
            className="w-full rounded-lg border border-slate-300 dark:border-sq-border bg-white dark:bg-sq-input pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-sq-primary placeholder:text-slate-400 dark:placeholder:text-sq-muted focus:border-indigo-500 dark:focus:border-sq-accent focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:focus:ring-sq-accent/20 transition-colors"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-lg border border-slate-300 dark:border-sq-border px-3 py-2 text-sm bg-white dark:bg-sq-input text-slate-900 dark:text-sq-primary focus:border-indigo-500 dark:focus:border-sq-accent focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:focus:ring-sq-accent/20 transition-colors"
        >
          <option value="all">All Statuses</option>
          <option value="completed">Completed</option>
          <option value="waiting_clarification">Needs Clarification</option>
          <option value="insufficient_data">Insufficient Data</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 rounded-lg bg-slate-100 dark:bg-sq-elevated animate-pulse" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-8 text-center text-sm text-rose-600 dark:text-sq-error">
            Failed to load research library.
          </div>
        ) : items.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-sq-muted">
            No research sessions match your filter.
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-sq-border">
            {items.map((item) => (
              <li
                key={item._id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-sq-elevated/60 transition-colors"
              >
                <Link to={`/research/${item._id}`} className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-navy-900 dark:text-sq-primary truncate">
                    {item.finalBrief?.role ? `${item.finalBrief.role} — ${item.finalBrief.location}` : item.originalRequest}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-sq-muted mt-0.5">
                    {new Date(item.createdAt).toLocaleString()} • Thread {item.threadId.slice(0, 8)}
                  </p>
                </Link>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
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
                    onClick={() => rerunMutation.mutate(item._id)}
                    aria-label="Re-run with fresh postings"
                    title="Re-run with fresh postings"
                    className="p-1.5 rounded-md text-slate-500 dark:text-sq-muted hover:text-indigo-600 dark:hover:text-sq-accent hover:bg-slate-100 dark:hover:bg-sq-elevated transition-colors"
                  >
                    <RefreshCw className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => saveMutation.mutate(item._id)}
                    aria-label="Toggle bookmark"
                    className={`p-1.5 rounded-md hover:bg-slate-100 dark:hover:bg-sq-elevated transition-colors ${
                      item.isSaved ? "text-indigo-600 dark:text-sq-accent" : "text-slate-400 dark:text-sq-muted"
                    }`}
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
