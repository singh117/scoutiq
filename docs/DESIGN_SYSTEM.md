# ScoutIQ Design System

## 1. Visual Identity & Color Tokens
ScoutIQ uses a restrained, high-contrast enterprise palette inspired by precision developer & analytics tools:
- **Canvas Background**: `#F8FAFC` (`slate-50`)
- **Elevated Surface**: `#FFFFFF` (`white`) with `1px solid #E2E8F0` (`slate-200`)
- **Primary Ink (Headings)**: `#0F172A` (`navy-900`)
- **Secondary Ink (Body / Labels)**: `#475569` (`slate-600`) and `#64748B` (`slate-500`)
- **Primary Accent**: `#4F46E5` (`indigo-600`), hover `#4338CA` (`indigo-700`), soft tint `#EEF2FF` (`indigo-50`)
- **Semantic Status Tokens**:
  - Success / High Confidence / Favourable: `emerald-50` / `emerald-700` / `emerald-200`
  - Warning / Medium Confidence / Insufficient Data: `amber-50` / `amber-700` / `amber-200`
  - Error / Low Confidence / Hard to fill: `rose-50` / `rose-700` / `rose-200`

## 2. Typography & Numerical Precision
- **Font Family**: `Inter, system-ui, -apple-system, sans-serif`
- **Tabular Figures**: All KPIs, counts, percentages, and salary figures use `.tabular-nums` (`font-variant-numeric: tabular-nums`) for clean vertical alignment.
- **Hierarchy**:
  - Page Title: `text-2xl font-semibold tracking-tight text-navy-900`
  - Section Header: `text-sm font-semibold text-navy-900`
  - KPI Label: `text-xs font-medium uppercase tracking-wider text-slate-500`
  - Monospace Identifiers: `font-mono text-xs` for `thread_id`, node names, and durations.

## 3. Elevation, Radius & Spacing
- **Cards**: `rounded-xl border border-slate-200 bg-white shadow-sm`
- **Inputs & Buttons**: `rounded-lg` with `focus:ring-2 focus:ring-indigo-500/20` and `focus:border-indigo-500`
- **Container Width**: `max-w-[1400px]` with responsive `px-4 sm:px-6 lg:px-8` gutters.

## 4. Data Visualization Standards
- Every chart includes explicit axis labels/units, `allowDecimals={false}` for integer counts, clean `#e2e8f0` gridlines, and an explicit empty/insufficient-data fallback.
- Raw API totals, Python-computed statistics, LLM synthesis, and recruiter recommendations are always visually separated.
