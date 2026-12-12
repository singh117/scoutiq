import type { CSSProperties } from "react";

export interface ChartTheme {
  gridStroke: string;
  axisStroke: string;
  tickFill: string;
  barPrimary: string;
  barSecondary: string;
  barTertiary: string;
  tooltipContentStyle: CSSProperties;
  tooltipLabelStyle: CSSProperties;
  tooltipItemStyle: CSSProperties;
  tooltipCursor: { fill: string };
}

export function getChartTheme(isDark: boolean): ChartTheme {
  if (!isDark) {
    return {
      gridStroke: "#e2e8f0",
      axisStroke: "#cbd5e1",
      tickFill: "#64748b",
      barPrimary: "#4f46e5",
      barSecondary: "#2563eb",
      barTertiary: "#0f172a",
      tooltipContentStyle: {
        backgroundColor: "#ffffff",
        borderColor: "#e2e8f0",
        borderRadius: "8px",
        color: "#0f172a",
        fontSize: "12px",
      },
      tooltipLabelStyle: { color: "#0f172a", fontWeight: 600 },
      tooltipItemStyle: { color: "#334155" },
      tooltipCursor: { fill: "rgba(15, 23, 42, 0.04)" },
    };
  }

  return {
    gridStroke: "#1E293B",
    axisStroke: "#253247",
    tickFill: "#A1AEC0",
    barPrimary: "#818CF8",
    barSecondary: "#6366F1",
    barTertiary: "#34D399",
    tooltipContentStyle: {
      backgroundColor: "#172033",
      borderColor: "#253247",
      borderRadius: "8px",
      color: "#F1F5F9",
      fontSize: "12px",
      boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.55)",
    },
    tooltipLabelStyle: { color: "#F1F5F9", fontWeight: 600, marginBottom: "2px" },
    tooltipItemStyle: { color: "#A1AEC0" },
    tooltipCursor: { fill: "rgba(129, 140, 248, 0.08)" },
  };
}
