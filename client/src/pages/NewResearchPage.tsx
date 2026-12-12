import { useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ChevronRight,
  Cpu,
  Database,
  Lightbulb,
  MapPin,
  Scale,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ConfidenceBadge, OutlookBadge, SessionStatusBadge } from "../components/StatusBadge";
import { useToast } from "../components/Toast";
import { researchApi } from "../services/api";

const TEMPLATES = [
  {
    title: "Data Analyst — Bangalore",
    tag: "Clear Path",
    request: "Data Analyst, Bangalore",
    role: "Data Analyst",
    location: "Bangalore",
    currency: "INR",
  },
  {
    title: "Engineer — Texas",
    tag: "Clarification",
    request: "Engineer, Texas",
    role: "",
    location: "",
    currency: "USD",
  },
  {
    title: "Senior Backend (Node.js + AWS)",
    tag: "Detailed Spec",
    request: "Find the talent market for a Senior Backend Developer with Node.js and AWS in Bangalore.",
    role: "Senior Backend Developer",
    location: "Bangalore",
    currency: "INR",
  },
  {
    title: "Product Manager — London",
    tag: "UK Market",
    request: "Product Manager, London",
    role: "Product Manager",
    location: "London",
    currency: "GBP",
  },
];

const ASSISTANT_SUGGESTIONS = [
  {
    title: "Explore hiring demand by location",
    description: "Measure active openings, top employers, and posting recency in a target city.",
    prompt: "Senior Backend Developer, Bangalore",
    role: "Senior Backend Developer",
    location: "Bangalore",
    currency: "INR",
    icon: MapPin,
  },
  {
    title: "Discover in-demand technical skills",
    description: "Identify normalized technical skills and co-occurring tool stacks across postings.",
    prompt: "Data Scientist with Python and Machine Learning, London",
    role: "Data Scientist",
    location: "London",
    currency: "GBP",
    icon: Cpu,
  },
  {
    title: "Compare salary benchmarks across roles",
    description: "Inspect median, 25th–75th percentile pay bands, and employer disclosure rates.",
    prompt: "Product Manager, Austin, TX",
    role: "Product Manager",
    location: "Austin, TX",
    currency: "USD",
    icon: Scale,
  },
];

const TIPS = [
  "Include both a specific role title and a city or state for immediate search execution.",
  "Mention must-have technologies (e.g., Node.js, PostgreSQL, AWS) to improve relevance filtering.",
  "Enable Search Plan Approval when you want to refine title variants before querying live postings.",
];

export function NewResearchPage() {
  const navigate = useNavigate();
  const { notify } = useToast();

  const [originalRequest, setOriginalRequest] = useState("");
  const [role, setRole] = useState("");
  const [location, setLocation] = useState("");
  const [seniority, setSeniority] = useState("");
  const [workMode, setWorkMode] = useState("");
  const [currency, setCurrency] = useState("");
  const [requirePlanApproval, setRequirePlanApproval] = useState(false);

  const { data: recentData } = useQuery({
    queryKey: ["research-recent-preview"],
    queryFn: () => researchApi.list(),
  });

  const mutation = useMutation({
    mutationFn: researchApi.start,
    onSuccess: (session) => {
      notify("Research session started.", "success");
      navigate(`/research/${session._id}`);
    },
    onError: (err: Error) => {
      notify(err.message || "Failed to start analysis.", "error");
    },
  });

  const populateInput = (prompt: string, nextRole: string, nextLocation: string, nextCurrency: string) => {
    setOriginalRequest(prompt);
    setRole(nextRole);
    setLocation(nextLocation);
    if (nextCurrency) setCurrency(nextCurrency);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!originalRequest.trim()) return;
    mutation.mutate({
      original_request: originalRequest.trim(),
      role: role.trim() || undefined,
      location: location.trim() || undefined,
      seniority: seniority || undefined,
      work_mode: workMode || undefined,
      currency: currency || undefined,
      require_plan_approval: requirePlanApproval,
    });
  };

  const recentItems = (recentData?.items ?? []).slice(0, 4);

  const fieldCls =
    "w-full rounded-lg border border-slate-300 dark:border-sq-border bg-white dark:bg-sq-input px-3 py-2 text-sm text-slate-900 dark:text-sq-primary placeholder:text-slate-400 dark:placeholder:text-sq-muted focus:border-indigo-500 dark:focus:border-sq-accent focus:outline-none focus:ring-2 focus:ring-indigo-500/15 dark:focus:ring-sq-accent/20 transition-colors";

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="border-b border-slate-200 dark:border-sq-border pb-5">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-sq-muted mb-2">
          <Link to="/" className="hover:text-navy-900 dark:hover:text-sq-primary transition-colors">
            Overview
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-navy-900 dark:text-sq-primary font-medium">New Research</span>
        </nav>
        <h1 className="text-2xl sm:text-3xl font-semibold text-navy-900 dark:text-sq-primary tracking-tight">
          New Talent Market Research
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-sq-secondary max-w-2xl">
          Turn a hiring requirement into an evidence-backed market brief with real salary benchmarks, hiring employers, and skill demand.
        </p>
      </div>

      {/* Two-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Research Composer */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface shadow-sm overflow-hidden"
        >
          <div className="p-6 space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="hiring-request" className="text-sm font-semibold text-navy-900 dark:text-sq-primary">
                  Hiring Request <span className="text-rose-500 dark:text-sq-error">*</span>
                </label>
                <span className="text-xs text-slate-400 dark:text-sq-muted tabular-nums">
                  {originalRequest.trim().length > 0 ? `${originalRequest.trim().length} characters` : "Required"}
                </span>
              </div>
              <textarea
                id="hiring-request"
                rows={4}
                value={originalRequest}
                onChange={(e) => setOriginalRequest(e.target.value)}
                placeholder="e.g. Find the talent market for a Senior Backend Developer with Node.js and AWS in Bangalore."
                className="w-full rounded-lg border border-slate-300 dark:border-sq-border bg-white dark:bg-sq-input px-4 py-3 text-[15px] leading-relaxed text-slate-900 dark:text-sq-primary placeholder:text-slate-400 dark:placeholder:text-sq-muted focus:border-indigo-500 dark:focus:border-sq-accent focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:focus:ring-sq-accent/20 transition-colors"
                required
              />
            </div>

            {/* Templates */}
            <div>
              <p className="text-xs font-semibold text-slate-500 dark:text-sq-muted uppercase tracking-wider mb-2.5">
                Quick-Start Templates
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {TEMPLATES.map((tpl) => {
                  const isSelected = originalRequest === tpl.request;
                  return (
                    <button
                      key={tpl.title}
                      type="button"
                      onClick={() => populateInput(tpl.request, tpl.role, tpl.location, tpl.currency)}
                      className={`text-left rounded-lg border px-3.5 py-3 transition-all ${
                        isSelected
                          ? "border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500/20 dark:border-sq-accent dark:bg-sq-elevated dark:ring-sq-accent/30"
                          : "border-slate-200 dark:border-sq-border bg-slate-50/70 dark:bg-sq-surface hover:bg-white dark:hover:bg-sq-elevated hover:border-indigo-300 dark:hover:border-sq-border-hover hover:shadow-sm"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-navy-900 dark:text-sq-primary truncate">
                          {tpl.title}
                        </span>
                        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white dark:bg-[#25304A] border border-slate-200 dark:border-[#334563] text-slate-600 dark:text-[#C7D2FE] shrink-0">
                          {tpl.tag}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-sq-secondary truncate">{tpl.request}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search Scope & Targeting */}
            <div className="rounded-lg border border-slate-200 dark:border-sq-border bg-slate-50/70 dark:bg-sq-surface p-4 space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-sq-primary">
                Search Scope & Targeting (Optional Overrides)
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="role-input" className="block text-xs font-medium text-slate-700 dark:text-sq-secondary mb-1">
                    Role Title
                  </label>
                  <input
                    id="role-input"
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g. Data Analyst"
                    className={fieldCls}
                  />
                </div>
                <div>
                  <label htmlFor="location-input" className="block text-xs font-medium text-slate-700 dark:text-sq-secondary mb-1">
                    Location
                  </label>
                  <input
                    id="location-input"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g. Bangalore, Austin TX"
                    className={fieldCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="seniority-select" className="block text-xs font-medium text-slate-700 dark:text-sq-secondary mb-1">
                    Seniority
                  </label>
                  <select
                    id="seniority-select"
                    value={seniority}
                    onChange={(e) => setSeniority(e.target.value)}
                    className={fieldCls}
                  >
                    <option value="">Auto-detect</option>
                    <option value="Junior">Junior / Entry</option>
                    <option value="Mid">Mid-Level</option>
                    <option value="Senior">Senior</option>
                    <option value="Lead">Lead / Principal</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="workmode-select" className="block text-xs font-medium text-slate-700 dark:text-sq-secondary mb-1">
                    Work Mode
                  </label>
                  <select
                    id="workmode-select"
                    value={workMode}
                    onChange={(e) => setWorkMode(e.target.value)}
                    className={fieldCls}
                  >
                    <option value="">Any</option>
                    <option value="Remote">Remote</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="Onsite">Onsite</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="currency-select" className="block text-xs font-medium text-slate-700 dark:text-sq-secondary mb-1">
                    Currency
                  </label>
                  <select
                    id="currency-select"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className={fieldCls}
                  >
                    <option value="">Auto-detect</option>
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="CAD">CAD ($)</option>
                    <option value="AUD">AUD ($)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Search Plan Approval Toggle */}
            <div className="rounded-lg border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface px-4 py-3">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={requirePlanApproval}
                  onChange={(e) => setRequirePlanApproval(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-sq-border bg-white dark:bg-sq-input text-indigo-600 dark:accent-[#818CF8] focus:ring-indigo-500 dark:focus:ring-sq-accent"
                />
                <div className="text-xs">
                  <span className="font-semibold text-navy-900 dark:text-sq-primary block">
                    Review Search Plan Before Fetching
                  </span>
                  <span className="text-slate-500 dark:text-sq-secondary">
                    Pause to review and edit generated title variants and date window before querying live postings.
                  </span>
                </div>
              </label>
            </div>

            {mutation.isError && (
              <div className="rounded-lg bg-rose-50 dark:bg-rose-500/12 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-sq-error">
                {(mutation.error as Error)?.message || "Failed to start research session."}
              </div>
            )}
          </div>

          <div className="px-6 py-4 bg-slate-50 dark:bg-sq-nav border-t border-slate-200 dark:border-sq-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-sq-secondary">
              All statistics are computed deterministically from real job postings.
            </p>
            <button
              type="submit"
              disabled={mutation.isPending}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 dark:bg-sq-accent-hover px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 dark:hover:bg-sq-accent disabled:opacity-50 transition-colors shrink-0"
            >
              <Sparkles className="h-4 w-4" />
              {mutation.isPending ? "Starting Analysis..." : "Start Research"}
            </button>
          </div>
        </form>

        {/* RIGHT COLUMN: Research Assistant + Recent Sessions */}
        <div className="lg:col-span-5 space-y-5">
          {/* Research Assistant Panel */}
          <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-6 shadow-sm space-y-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-sq-accent mb-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Research Assistant
              </div>
              <h2 className="text-base font-semibold text-navy-900 dark:text-sq-primary">
                Your Talent Market Research Assistant
              </h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-sq-secondary leading-relaxed">
                ScoutIQ analyses live job postings to surface employer demand, compensation ranges, and in-demand skills for any target role.
              </p>
            </div>

            <div className="space-y-2.5">
              {ASSISTANT_SUGGESTIONS.map(({ title, description, prompt, role: r, location: loc, currency: cur, icon: Icon }) => (
                <button
                  key={title}
                  type="button"
                  onClick={() => populateInput(prompt, r, loc, cur)}
                  className="w-full text-left rounded-lg border border-slate-200 dark:border-sq-border bg-slate-50/70 dark:bg-sq-elevated hover:bg-indigo-50/50 dark:hover:bg-[#1E293B] hover:border-indigo-300 dark:hover:border-sq-accent/50 p-3.5 transition-all group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:focus-visible:outline-sq-accent"
                >
                  <div className="flex items-start gap-3">
                    <div className="h-8 w-8 rounded-md bg-white dark:bg-indigo-500/15 border border-slate-200 dark:border-indigo-500/30 text-indigo-600 dark:text-sq-accent flex items-center justify-center shrink-0 group-hover:border-indigo-200 dark:group-hover:border-sq-accent/50">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-navy-900 dark:text-sq-primary group-hover:text-indigo-700 dark:group-hover:text-sq-accent transition-colors">
                        {title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-sq-secondary leading-relaxed">
                        {description}
                      </p>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-4 border-t border-slate-100 dark:border-sq-border">
              <h3 className="text-xs font-semibold text-navy-900 dark:text-sq-primary flex items-center gap-1.5 mb-2">
                <Lightbulb className="h-3.5 w-3.5 text-amber-500 dark:text-sq-warning" />
                How to get better results
              </h3>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-sq-secondary list-disc pl-4">
                {TIPS.map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Recent Sessions */}
          <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary flex items-center gap-1.5">
                <Database className="h-4 w-4 text-indigo-600 dark:text-sq-accent" />
                Recent Sessions
              </h2>
              <Link to="/library" className="text-xs font-medium text-indigo-600 dark:text-sq-accent hover:underline">
                Open Library
              </Link>
            </div>
            {recentItems.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-sq-muted py-3">
                No previous sessions yet. Your completed reports will appear here.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-sq-border">
                {recentItems.map((item) => (
                  <li key={item._id} className="py-3 flex items-start justify-between gap-3">
                    <Link to={`/research/${item._id}`} className="min-w-0 flex-1 group">
                      <p className="text-xs font-semibold text-navy-900 dark:text-sq-primary group-hover:text-indigo-600 dark:group-hover:text-sq-accent truncate transition-colors">
                        {item.finalBrief?.role
                          ? `${item.finalBrief.role} — ${item.finalBrief.location}`
                          : item.originalRequest}
                      </p>
                      <p className="text-[11px] text-slate-400 dark:text-sq-muted mt-0.5">
                        {new Date(item.createdAt).toLocaleString()}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {item.finalBrief ? (
                          <>
                            <ConfidenceBadge level={item.finalBrief.overall_confidence} />
                            <OutlookBadge label={item.finalBrief.hiring_outlook.label} />
                          </>
                        ) : (
                          <SessionStatusBadge status={item.status} />
                        )}
                      </div>
                    </Link>
                    <Link
                      to={`/research/${item._id}`}
                      aria-label="Open report"
                      className="p-1.5 rounded-md text-slate-400 dark:text-sq-muted hover:text-navy-900 dark:hover:text-sq-primary hover:bg-slate-100 dark:hover:bg-sq-elevated shrink-0 transition-colors"
                    >
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
