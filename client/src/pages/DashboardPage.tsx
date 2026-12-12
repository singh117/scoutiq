import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BarChart3,
  Bookmark,
  CheckCircle2,
  Database,
  GitCompare,
  Plus,
  Search,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ConfidenceBadge, OutlookBadge, SessionStatusBadge } from "../components/StatusBadge";
import { useToast } from "../components/Toast";
import { researchApi } from "../services/api";
import { getChartTheme } from "../utils/chartTheme";
import { useIsDark } from "../utils/preferences";

export function DashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();
  const isDark = useIsDark();
  const chart = getChartTheme(isDark);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [savedOnly, setSavedOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["research-list", searchQuery, statusFilter, savedOnly],
    queryFn: () =>
      researchApi.list({
        q: searchQuery.trim() || undefined,
        status: statusFilter,
        saved: savedOnly,
      }),
  });

  const saveMutation = useMutation({
    mutationFn: (id: string) => researchApi.toggleSave(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["research-list"] });
      notify("Updated saved bookmark.", "success");
    },
  });

  const items = data?.items ?? [];
  const completedItems = items.filter((i) => i.status === "completed");
  const savedCount = items.filter((i) => i.isSaved).length;
  const totalPostingsAnalysed = items.reduce(
    (sum, i) => sum + (i.finalBrief?.employer_statistics?.relevant_postings ?? 0),
    0
  );

  const chartData = completedItems.slice(0, 6).map((item) => ({
    name: item.finalBrief?.role
      ? `${item.finalBrief.role.slice(0, 16)} (${item.finalBrief.location.slice(0, 10)})`
      : item.originalRequest.slice(0, 18),
    relevant: item.finalBrief?.employer_statistics?.relevant_postings ?? 0,
    disclosure: item.finalBrief?.salary_statistics?.disclosure_rate_pct ?? 0,
  }));

  const toggleCompare = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const kpiCardCls =
    "rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-5 shadow-sm transition-colors dark:hover:border-sq-border-hover";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-navy-900 dark:text-sq-primary tracking-tight">
            Talent Market Intelligence
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-sq-secondary">
            Executive overview of real-time hiring intelligence reports and active research threads.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {selectedIds.length === 2 && (
            <button
              type="button"
              onClick={() => navigate(`/compare?left=${selectedIds[0]}&right=${selectedIds[1]}`)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 dark:border-indigo-500/40 bg-indigo-50 dark:bg-indigo-500/15 px-3.5 py-2 text-sm font-medium text-indigo-700 dark:text-sq-accent hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors"
            >
              <GitCompare className="h-4 w-4" />
              Compare Selected (2)
            </button>
          )}
          <Link
            to="/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 dark:bg-sq-accent-hover px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 dark:hover:bg-sq-accent transition-colors"
          >
            <Plus className="h-4 w-4" />
            New Market Research
          </Link>
        </div>
      </div>

      {/* Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={kpiCardCls}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-sq-muted uppercase tracking-wider">
            <span>Sessions</span>
            <BarChart3 className="h-4 w-4 text-slate-400 dark:text-sq-muted" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-navy-900 dark:text-sq-primary tabular-nums">{items.length}</p>
        </div>
        <div className={kpiCardCls}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-sq-muted uppercase tracking-wider">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-500 dark:text-sq-success" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-navy-900 dark:text-sq-primary tabular-nums">
            {completedItems.length}
          </p>
        </div>
        <div className={kpiCardCls}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-sq-muted uppercase tracking-wider">
            <span>Postings Analysed</span>
            <Database className="h-4 w-4 text-indigo-500 dark:text-sq-accent" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-navy-900 dark:text-sq-primary tabular-nums">
            {totalPostingsAnalysed}
          </p>
        </div>
        <div className={kpiCardCls}>
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 dark:text-sq-muted uppercase tracking-wider">
            <span>Saved Reports</span>
            <Bookmark className="h-4 w-4 text-indigo-500 dark:text-sq-accent" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-navy-900 dark:text-sq-primary tabular-nums">{savedCount}</p>
        </div>
      </div>

      {/* Real Data Coverage Visualization */}
      {chartData.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">
                Recent Market Sample Coverage
              </h2>
              <p className="text-xs text-slate-500 dark:text-sq-muted">
                Relevant unique job postings analysed per completed report
              </p>
            </div>
          </div>
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 16, left: 0, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: chart.tickFill }} stroke={chart.axisStroke} />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: chart.tickFill }}
                  stroke={chart.axisStroke}
                />
                <Tooltip
                  contentStyle={chart.tooltipContentStyle}
                  labelStyle={chart.tooltipLabelStyle}
                  itemStyle={chart.tooltipItemStyle}
                  cursor={chart.tooltipCursor}
                />
                <Bar dataKey="relevant" name="Relevant Postings" fill={chart.barPrimary} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 dark:text-sq-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by role, location, or natural-language request..."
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
        <button
          type="button"
          onClick={() => setSavedOnly((v) => !v)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors ${
            savedOnly
              ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-sq-accent"
              : "border-slate-300 dark:border-sq-border bg-white dark:bg-sq-elevated text-slate-700 dark:text-sq-secondary hover:bg-slate-50 dark:hover:text-sq-primary dark:hover:border-sq-border-hover"
          }`}
        >
          <Bookmark className="h-4 w-4" />
          Saved Only
        </button>
      </div>

      {/* Research History List */}
      <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-sq-border flex items-center justify-between bg-slate-50/60 dark:bg-sq-elevated/70">
          <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">Research Activity</h2>
          <span className="text-xs text-slate-500 dark:text-sq-muted">Check any 2 completed reports to compare</span>
        </div>

        {isLoading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-14 rounded-lg bg-slate-100 dark:bg-sq-elevated animate-pulse" />
            ))}
          </div>
        ) : isError ? (
          <div className="p-8 text-center text-sm text-rose-600 dark:text-sq-error">
            Unable to load research history. Ensure the Express API server is running.
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <div className="mx-auto h-10 w-10 rounded-full bg-slate-100 dark:bg-sq-elevated text-slate-500 dark:text-sq-muted flex items-center justify-center mb-3">
              <Search className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">No matching market research</h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-sq-muted max-w-sm mx-auto">
              Adjust your filters or launch a new natural-language hiring request.
            </p>
            <Link
              to="/new"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 dark:bg-sq-accent-hover px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-700 dark:hover:bg-sq-accent transition-colors"
            >
              Launch First Analysis
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200 dark:divide-sq-border">
            {items.map((item) => {
              const isSelected = selectedIds.includes(item._id);
              const brief = item.finalBrief;
              return (
                <li
                  key={item._id}
                  className="hover:bg-slate-50/80 dark:hover:bg-sq-elevated/60 transition-colors px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                    {brief && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleCompare(item._id)}
                        aria-label={`Select ${item.originalRequest} for comparison`}
                        className="mt-1 sm:mt-0 h-4 w-4 rounded border-slate-300 dark:border-sq-border bg-white dark:bg-sq-input text-indigo-600 dark:accent-sq-accent-hover focus:ring-indigo-500 dark:focus:ring-sq-accent"
                      />
                    )}
                    <Link to={`/research/${item._id}`} className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-navy-900 dark:text-sq-primary truncate">
                        {brief?.role ? `${brief.role} — ${brief.location}` : item.originalRequest}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-sq-muted flex flex-wrap items-center gap-2">
                        <span>{new Date(item.createdAt).toLocaleString()}</span>
                        <span>•</span>
                        <span className="font-mono">Thread {item.threadId.slice(0, 8)}</span>
                        {brief && (
                          <>
                            <span>•</span>
                            <span className="tabular-nums">{brief.employer_statistics.relevant_postings} postings</span>
                          </>
                        )}
                      </p>
                    </Link>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {brief && (
                      <>
                        <ConfidenceBadge level={brief.overall_confidence} />
                        <OutlookBadge label={brief.hiring_outlook.label} />
                      </>
                    )}
                    {!brief && <SessionStatusBadge status={item.status} />}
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
                      aria-label="Open research session"
                      className="p-1.5 rounded-md text-slate-400 dark:text-sq-muted hover:text-navy-900 dark:hover:text-sq-primary hover:bg-slate-100 dark:hover:bg-sq-elevated transition-colors"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
