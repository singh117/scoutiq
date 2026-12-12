import {
  AlertTriangle,
  Bookmark,
  Building2,
  Download,
  FileText,
  Layers,
  Printer,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useState } from "react";
import { researchApi } from "../services/api";
import type { ExecutionEvent, MarketBrief } from "../types/research";
import { getChartTheme } from "../utils/chartTheme";
import { useIsDark } from "../utils/preferences";
import { EvidencePostingsTable } from "./EvidencePostingsTable";
import { ConfidenceBadge, OutlookBadge } from "./StatusBadge";

interface MarketReportViewProps {
  sessionId: string;
  brief: MarketBrief;
  events: ExecutionEvent[];
  isSaved?: boolean;
  onToggleSave?: () => void;
  onRerun?: () => void;
  isRerunning?: boolean;
}

export function MarketReportView({
  sessionId,
  brief,
  events,
  isSaved = false,
  onToggleSave,
  onRerun,
  isRerunning = false,
}: MarketReportViewProps) {
  const isDark = useIsDark();
  const chart = getChartTheme(isDark);

  const sal = brief.salary_statistics;
  const emp = brief.employer_statistics;
  const skills = brief.skill_statistics;
  const [selectedSkill, setSelectedSkill] = useState<{ skill: string; count: number; ids: Set<string> } | null>(null);

  const filteredEvidencePostings = selectedSkill
    ? brief.evidence_postings.filter((p) => selectedSkill.ids.has(p.posting_id))
    : brief.evidence_postings;

  const seniorityData = Object.entries(emp.seniority_distribution || {}).map(([name, count]) => ({
    name,
    count,
  }));
  const experienceData = Object.entries(emp.experience_distribution || {}).map(([name, count]) => ({
    name,
    count,
  }));

  const salaryDistributionData =
    !sal.insufficient_evidence && sal.p25 && sal.median && sal.p75
      ? [
          { label: "25th Pct", value: sal.p25 },
          { label: "Median", value: sal.median },
          { label: "75th Pct", value: sal.p75 },
        ]
      : [];

  const cardCls =
    "rounded-lg border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-5 shadow-sm";
  const actionBtnCls =
    "inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-sq-border bg-white dark:bg-sq-elevated px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-sq-secondary hover:bg-slate-50 dark:hover:text-sq-primary dark:hover:border-sq-border-hover transition-colors";

  return (
    <div className="space-y-6">
      {/* Header & Exports */}
      <div className="rounded-lg border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <ConfidenceBadge level={brief.overall_confidence} />
              <OutlookBadge label={brief.hiring_outlook.label} />
              {brief.status === "insufficient_data" && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-500/12 dark:text-sq-warning dark:border-amber-500/30">
                  Insufficient Data
                </span>
              )}
            </div>
            <h1 className="text-2xl font-semibold text-navy-900 dark:text-sq-primary tracking-tight">
              {brief.role} — {brief.location}
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-sq-secondary leading-relaxed max-w-3xl">
              {brief.summary}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2 shrink-0">
            {onToggleSave && (
              <button
                type="button"
                onClick={onToggleSave}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                  isSaved
                    ? "border-indigo-300 bg-indigo-50 text-indigo-700 dark:border-indigo-500/40 dark:bg-indigo-500/15 dark:text-sq-accent"
                    : "border-slate-300 dark:border-sq-border bg-white dark:bg-sq-elevated text-slate-700 dark:text-sq-secondary hover:bg-slate-50 dark:hover:text-sq-primary dark:hover:border-sq-border-hover"
                }`}
              >
                <Bookmark className="h-3.5 w-3.5" />
                {isSaved ? "Saved" : "Save"}
              </button>
            )}
            {onRerun && (
              <button
                type="button"
                onClick={onRerun}
                disabled={isRerunning}
                className={`${actionBtnCls} disabled:opacity-50`}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRerunning ? "animate-spin" : ""}`} />
                {isRerunning ? "Re-running..." : "Re-run Fresh"}
              </button>
            )}
            <a href={researchApi.getExportJsonUrl(sessionId)} className={actionBtnCls}>
              <Download className="h-3.5 w-3.5" />
              JSON
            </a>
            <a href={researchApi.getExportMarkdownUrl(sessionId)} className={actionBtnCls}>
              <FileText className="h-3.5 w-3.5" />
              Markdown
            </a>
            <button type="button" onClick={() => window.print()} className={actionBtnCls}>
              <Printer className="h-3.5 w-3.5" />
              Print / PDF
            </button>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`${cardCls} transition-colors dark:hover:border-sq-border-hover`}>
          <p className="text-xs font-medium text-slate-500 dark:text-sq-muted uppercase tracking-wider">
            Relevant Postings
          </p>
          <p className="mt-2 text-2xl font-semibold text-navy-900 dark:text-sq-primary tabular-nums">
            {emp.relevant_postings}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-sq-secondary">
            {emp.unique_postings} unique • {emp.api_reported_total} API total
          </p>
        </div>

        <div className={`${cardCls} transition-colors dark:hover:border-sq-border-hover`}>
          <p className="text-xs font-medium text-slate-500 dark:text-sq-muted uppercase tracking-wider">
            Median Annual Salary
          </p>
          <p className="mt-2 text-2xl font-semibold text-navy-900 dark:text-sq-primary tabular-nums">
            {!sal.insufficient_evidence && sal.median
              ? `${sal.currency} ${sal.median.toLocaleString()}`
              : "Insufficient Data"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-sq-secondary">
            {sal.iqr_range ? `IQR: ${sal.iqr_range}` : `${sal.postings_with_salary} postings with salary`}
          </p>
        </div>

        <div className={`${cardCls} transition-colors dark:hover:border-sq-border-hover`}>
          <p className="text-xs font-medium text-slate-500 dark:text-sq-muted uppercase tracking-wider">
            Salary Disclosure Rate
          </p>
          <p className="mt-2 text-2xl font-semibold text-navy-900 dark:text-sq-primary tabular-nums">
            {sal.disclosure_rate_pct}%
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-sq-secondary">
            {sal.employer_disclosed_count} disclosed • {sal.provider_estimated_count} estimated
          </p>
        </div>

        <div className={`${cardCls} transition-colors dark:hover:border-sq-border-hover`}>
          <p className="text-xs font-medium text-slate-500 dark:text-sq-muted uppercase tracking-wider">
            Hiring Outlook
          </p>
          <div className="mt-2 flex items-center gap-2">
            <OutlookBadge label={brief.hiring_outlook.label} />
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-sq-secondary line-clamp-2">
            {brief.hiring_outlook.reason}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Employers */}
        <div className={cardCls}>
          <div className="flex items-center gap-2 mb-4">
            <Building2 className="h-4 w-4 text-indigo-600 dark:text-sq-accent" />
            <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">Top Hiring Employers</h2>
          </div>
          {emp.top_employers.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-sq-muted py-12 text-center">No employer data available.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={emp.top_employers.slice(0, 7)} margin={{ top: 8, right: 16, left: 0, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                  <XAxis
                    dataKey="company"
                    tick={{ fontSize: 11, fill: chart.tickFill }}
                    stroke={chart.axisStroke}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                  />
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
                  <Bar dataKey="count" fill={chart.barPrimary} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Skills Demand Horizontal Bar Chart */}
        <div className={cardCls}>
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="h-4 w-4 text-indigo-600 dark:text-sq-accent" />
            <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">Top Requested Technical Skills</h2>
          </div>
          {skills.top_technical_skills.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-sq-muted py-12 text-center">No extracted skill data available.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={skills.top_technical_skills.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 20, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: chart.tickFill }}
                    stroke={chart.axisStroke}
                  />
                  <YAxis
                    type="category"
                    dataKey="skill"
                    width={110}
                    tick={{ fontSize: 11, fill: chart.tickFill }}
                    stroke={chart.axisStroke}
                  />
                  <Tooltip
                    contentStyle={chart.tooltipContentStyle}
                    labelStyle={chart.tooltipLabelStyle}
                    itemStyle={chart.tooltipItemStyle}
                    cursor={chart.tooltipCursor}
                  />
                  <Bar dataKey="count" fill={chart.barSecondary} radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Salary Distribution */}
        <div className={cardCls}>
          <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary mb-4">
            Salary Percentiles ({sal.currency || "N/A"})
          </h2>
          {salaryDistributionData.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-sq-muted py-12 text-center">
              Insufficient salary disclosures to plot distribution.
            </p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salaryDistributionData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 12, fill: chart.tickFill }}
                    stroke={chart.axisStroke}
                  />
                  <YAxis tick={{ fontSize: 11, fill: chart.tickFill }} stroke={chart.axisStroke} />
                  <Tooltip
                    contentStyle={chart.tooltipContentStyle}
                    labelStyle={chart.tooltipLabelStyle}
                    itemStyle={chart.tooltipItemStyle}
                    cursor={chart.tooltipCursor}
                  />
                  <Bar dataKey="value" fill={chart.barTertiary} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Posting Recency */}
        <div className={cardCls}>
          <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary mb-4">
            Posting Recency Distribution
          </h2>
          {emp.date_distribution.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-sq-muted py-12 text-center">
              No publication date metadata available.
            </p>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={emp.date_distribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                  <XAxis
                    dataKey="bucket"
                    tick={{ fontSize: 11, fill: chart.tickFill }}
                    stroke={chart.axisStroke}
                  />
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
                  <Bar dataKey="count" fill={chart.barPrimary} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Seniority, Experience & Skill Co-occurrence */}
      {(seniorityData.length > 0 || experienceData.length > 0 || (skills.co_occurring_skills?.length ?? 0) > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className={cardCls}>
            <div className="flex items-center gap-2 mb-3">
              <Layers className="h-4 w-4 text-indigo-600 dark:text-sq-accent" />
              <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">Seniority Segmentation</h2>
            </div>
            {seniorityData.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-sq-muted py-8 text-center">
                No seniority metadata detected.
              </p>
            ) : (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={seniorityData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: chart.tickFill }} stroke={chart.axisStroke} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chart.tickFill }} stroke={chart.axisStroke} />
                    <Tooltip
                      contentStyle={chart.tooltipContentStyle}
                      labelStyle={chart.tooltipLabelStyle}
                      itemStyle={chart.tooltipItemStyle}
                      cursor={chart.tooltipCursor}
                    />
                    <Bar dataKey="count" fill={chart.barPrimary} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className={cardCls}>
            <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary mb-3">
              Experience Band Segmentation
            </h2>
            {experienceData.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-sq-muted py-8 text-center">
                No explicit years-of-experience detected.
              </p>
            ) : (
              <div className="h-48">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={experienceData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={chart.gridStroke} />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: chart.tickFill }} stroke={chart.axisStroke} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: chart.tickFill }} stroke={chart.axisStroke} />
                    <Tooltip
                      contentStyle={chart.tooltipContentStyle}
                      labelStyle={chart.tooltipLabelStyle}
                      itemStyle={chart.tooltipItemStyle}
                      cursor={chart.tooltipCursor}
                    />
                    <Bar dataKey="count" fill={chart.barTertiary} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className={cardCls}>
            <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary mb-3">Top Skill Co-occurrences</h2>
            {!skills.co_occurring_skills || skills.co_occurring_skills.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-sq-muted py-8 text-center">
                No co-occurring skill pairs detected.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {skills.co_occurring_skills.slice(0, 7).map((pair, idx) => (
                  <li
                    key={idx}
                    className="flex items-center justify-between border-b border-slate-100 dark:border-sq-border pb-1.5 last:border-0"
                  >
                    <span className="font-medium text-slate-800 dark:text-sq-primary">
                      {pair.skill_a} + {pair.skill_b}
                    </span>
                    <span className="text-slate-500 dark:text-sq-muted tabular-nums">
                      {pair.count}/{emp.relevant_postings} ({pair.percentage}%)
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Recommendations & Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className={cardCls}>
          <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary mb-3">Hiring Recommendations</h2>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-xs text-slate-500 dark:text-sq-muted">Suggested Job Title</dt>
              <dd className="font-medium text-navy-900 dark:text-sq-primary">
                {brief.recommendations.suggested_job_title}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-sq-muted">Recommended Salary Band</dt>
              <dd className="font-medium text-navy-900 dark:text-sq-primary">
                {brief.recommendations.recommended_salary_band}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-sq-muted">Top Skills to Highlight</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {brief.recommendations.top_skills_to_highlight.length > 0 ? (
                  brief.recommendations.top_skills_to_highlight.map((sk) => (
                    <span
                      key={sk}
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-sq-elevated text-slate-700 dark:text-sq-secondary text-xs font-medium border border-slate-200 dark:border-sq-border"
                    >
                      {sk}
                    </span>
                  ))
                ) : (
                  <span className="text-xs text-slate-400 dark:text-sq-muted">None</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500 dark:text-sq-muted">Rationale</dt>
              <dd className="text-slate-600 dark:text-sq-secondary text-xs leading-relaxed">
                {brief.recommendations.rationale}
              </dd>
            </div>
          </dl>
        </div>

        <div className={`lg:col-span-2 ${cardCls}`}>
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-sq-accent" />
            <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">Evidence-Backed Market Insights</h2>
          </div>
          <div className="space-y-3">
            {brief.insights.map((ins, i) => (
              <div
                key={i}
                className="rounded-md border border-slate-200 dark:border-sq-border bg-slate-50/70 dark:bg-sq-elevated/70 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">{ins.title}</h3>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 dark:text-sq-muted">
                      {ins.supporting_posting_count} postings
                    </span>
                    <ConfidenceBadge level={ins.confidence} />
                  </div>
                </div>
                <p className="mt-1.5 text-sm text-slate-700 dark:text-sq-secondary">{ins.finding}</p>
                {ins.caveat && <p className="mt-1 text-xs text-amber-700 dark:text-sq-warning">Caveat: {ins.caveat}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Evidence & Trust Methodology */}
      <div className={cardCls}>
        <div className="flex items-center gap-2 mb-3">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-sq-warning" />
          <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">
            Evidence, Methodology & Audit Trail
          </h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-4 text-xs bg-slate-50 dark:bg-sq-elevated border border-slate-200 dark:border-sq-border rounded-md p-3">
          <div>
            <span className="text-slate-500 dark:text-sq-muted block">Collection Date</span>
            <span className="font-medium text-navy-900 dark:text-sq-primary">
              {new Date(brief.run_notes.generated_at).toLocaleDateString()}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-sq-muted block">Sample Denominator</span>
            <span className="font-medium text-navy-900 dark:text-sq-primary">
              {emp.relevant_postings} relevant postings
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-sq-muted block">Search Attempts</span>
            <span className="font-medium text-navy-900 dark:text-sq-primary">
              {brief.run_notes.search_attempts} attempt(s)
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-sq-muted block">Trust Separation</span>
            <span className="font-medium text-navy-900 dark:text-sq-primary">Python Math + LLM Synthesis</span>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600 dark:text-sq-secondary">
          <div>
            <p className="font-semibold text-slate-800 dark:text-sq-primary mb-1">Confidence Reasoning</p>
            <p>{brief.confidence_reasoning}</p>
            <p className="font-semibold text-slate-800 dark:text-sq-primary mt-3 mb-1">Assumptions</p>
            <ul className="list-disc pl-4 space-y-1">
              {brief.run_notes.assumptions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-semibold text-slate-800 dark:text-sq-primary mb-1">Limitations & Warnings</p>
            <ul className="list-disc pl-4 space-y-1">
              {brief.run_notes.limitations.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
              {brief.run_notes.data_quality_warnings.map((w, i) => (
                <li key={`w-${i}`} className="text-amber-700 dark:text-sq-warning">
                  {w}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Interactive Skill Evidence Drilldown */}
      {skills.top_technical_skills.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-sq-border bg-white dark:bg-sq-surface p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary">Inspect Skill Evidence</h2>
              <p className="text-xs text-slate-500 dark:text-sq-muted">
                Select any skill to filter the supporting job postings below.
              </p>
            </div>
            {selectedSkill && (
              <button
                type="button"
                onClick={() => setSelectedSkill(null)}
                className="text-xs font-medium text-indigo-600 dark:text-sq-accent hover:underline"
              >
                Clear filter ({selectedSkill.skill} — {selectedSkill.count} of {emp.relevant_postings} postings)
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {skills.top_technical_skills.slice(0, 12).map((sk) => {
              const active = selectedSkill?.skill === sk.skill;
              return (
                <button
                  key={sk.skill}
                  type="button"
                  onClick={() =>
                    setSelectedSkill(
                      active
                        ? null
                        : { skill: sk.skill, count: sk.count, ids: new Set(sk.supporting_posting_ids) }
                    )
                  }
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-sq-accent dark:bg-indigo-500/15 dark:text-sq-accent"
                      : "border-slate-200 dark:border-sq-border bg-slate-50 dark:bg-sq-elevated text-slate-700 dark:text-sq-secondary hover:bg-slate-100 dark:hover:text-sq-primary dark:hover:border-sq-border-hover"
                  }`}
                >
                  <span>{sk.skill}</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-sq-muted tabular-nums">
                    {sk.count}/{emp.relevant_postings}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Evidence Postings Table */}
      <EvidencePostingsTable postings={filteredEvidencePostings} />

      {/* Execution History */}
      <div className={cardCls}>
        <h2 className="text-sm font-semibold text-navy-900 dark:text-sq-primary mb-2">
          Agent Execution History ({events.length} events)
        </h2>
        <div className="space-y-1.5 text-xs text-slate-600 dark:text-sq-secondary">
          {events.map((ev, i) => (
            <div
              key={i}
              className="flex items-center justify-between border-b border-slate-100 dark:border-sq-border pb-1 last:border-0"
            >
              <span>
                <span className="font-mono text-slate-400 dark:text-sq-muted mr-2">[{ev.stage}]</span>
                {ev.message}
              </span>
              {ev.timestamp && (
                <span className="text-slate-400 dark:text-sq-muted">
                  {new Date(ev.timestamp).toLocaleTimeString()}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
