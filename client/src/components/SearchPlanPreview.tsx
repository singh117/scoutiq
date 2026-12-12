import { CheckCircle2, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import type { SearchPlan } from "../types/research";

interface SearchPlanPreviewProps {
  plan: SearchPlan;
  isSubmitting: boolean;
  onApprove: (updatedPlan: SearchPlan) => void;
}

export function SearchPlanPreview({ plan, isSubmitting, onApprove }: SearchPlanPreviewProps) {
  const [primaryRole, setPrimaryRole] = useState(plan.primary_role);
  const [variantsText, setVariantsText] = useState((plan.alternative_titles || []).join(", "));
  const [location, setLocation] = useState(plan.location);
  const [dateRangeDays, setDateRangeDays] = useState(plan.date_range_days);
  const [targetSampleSize, setTargetSampleSize] = useState(plan.target_sample_size);

  const handleApprove = (e: React.FormEvent) => {
    e.preventDefault();
    onApprove({
      ...plan,
      primary_role: primaryRole.trim(),
      alternative_titles: variantsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      location: location.trim(),
      date_range_days: Number(dateRangeDays),
      target_sample_size: Number(targetSampleSize),
    });
  };

  const inputClass =
    "w-full rounded-md border border-slate-300 dark:border-sq-border bg-white dark:bg-sq-input px-3 py-2 text-sm text-slate-900 dark:text-sq-primary placeholder:text-slate-400 dark:placeholder:text-sq-muted focus:border-indigo-500 dark:focus:border-sq-accent focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sq-accent/30 transition-colors";

  return (
    <div className="rounded-lg border border-indigo-200 dark:border-indigo-500/35 bg-white dark:bg-sq-surface p-6 shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-sq-border pb-4">
        <div className="h-9 w-9 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-sq-accent flex items-center justify-center">
          <SlidersHorizontal className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-navy-900 dark:text-sq-primary">Review & Approve Search Plan</h2>
          <p className="text-xs text-slate-500 dark:text-sq-muted">
            Verify or adjust search parameters before ScoutIQ queries the Adzuna Jobs API.
          </p>
        </div>
      </div>

      <form onSubmit={handleApprove} className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-sq-secondary mb-1">Primary Job Title</label>
          <input
            type="text"
            value={primaryRole}
            onChange={(e) => setPrimaryRole(e.target.value)}
            className={inputClass}
            required
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-sq-secondary mb-1">Location</label>
          <input
            type="text"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            className={inputClass}
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-sq-secondary mb-1">
            Job Title Variants (comma-separated)
          </label>
          <input
            type="text"
            value={variantsText}
            onChange={(e) => setVariantsText(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-sq-secondary mb-1">Date Range (Days)</label>
          <input
            type="number"
            min={1}
            max={90}
            value={dateRangeDays}
            onChange={(e) => setDateRangeDays(Number(e.target.value))}
            className={inputClass}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-sq-secondary mb-1">Target Postings</label>
          <input
            type="number"
            min={10}
            max={250}
            value={targetSampleSize}
            onChange={(e) => setTargetSampleSize(Number(e.target.value))}
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2 pt-2 flex justify-end">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 rounded-md bg-indigo-600 dark:bg-sq-accent-hover px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-sq-accent disabled:opacity-50 transition-colors"
          >
            <CheckCircle2 className="h-4 w-4" />
            {isSubmitting ? "Executing Search..." : "Approve & Fetch Postings"}
          </button>
        </div>
      </form>
    </div>
  );
}
