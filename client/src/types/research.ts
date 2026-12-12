export type ConfidenceLevel = "High" | "Medium" | "Low";
export type OutlookLabel = "Favourable" | "Competitive" | "Hard to fill";

export interface ExecutionEvent {
  stage: string;
  node?: string;
  status?: string;
  duration_ms?: number | null;
  message: string;
  detail?: Record<string, unknown>;
  timestamp?: string;
}

export interface SearchPlan {
  primary_role: string;
  alternative_titles: string[];
  location: string;
  country: string;
  keywords: string[];
  date_range_days: number;
  target_sample_size: number;
  min_relevant_threshold: number;
  reasoning?: string;
}

export interface SalaryStatistics {
  currency: string | null;
  mixed_currencies_detected: boolean;
  currencies_seen: string[];
  total_postings: number;
  postings_with_salary: number;
  employer_disclosed_count: number;
  provider_estimated_count: number;
  disclosure_rate_pct: number;
  median: number | null;
  p25: number | null;
  p75: number | null;
  min_salary: number | null;
  max_salary: number | null;
  iqr_range: string | null;
  hourly_converted_count: number;
  normalization_notes: string[];
  insufficient_evidence: boolean;
}

export interface SkillItem {
  skill: string;
  category: "technical" | "soft";
  count: number;
  percentage: number;
  supporting_posting_ids: string[];
}

export interface SkillCooccurrenceItem {
  skill_a: string;
  skill_b: string;
  count: number;
  percentage: number;
}

export interface SkillStatistics {
  total_postings_analysed: number;
  top_technical_skills: SkillItem[];
  top_soft_skills: SkillItem[];
  co_occurring_skills?: SkillCooccurrenceItem[];
}

export interface EmployerItem {
  company: string;
  count: number;
  share_pct: number;
}

export interface DateBucket {
  bucket: string;
  count: number;
}

export interface EmployerStatistics {
  api_reported_total: number;
  retrieved_postings: number;
  unique_postings: number;
  relevant_postings: number;
  recently_published_7d: number;
  top_employers: EmployerItem[];
  employer_concentration_top3_pct: number;
  date_distribution: DateBucket[];
  work_mode_distribution: Record<string, number>;
  seniority_distribution?: Record<string, number>;
  experience_distribution?: Record<string, number>;
}

export interface MarketInsight {
  title: string;
  finding: string;
  confidence: ConfidenceLevel;
  supporting_posting_count: number;
  evidence_references: string[];
  caveat?: string | null;
}

export interface Recommendation {
  suggested_job_title: string;
  recommended_salary_band: string;
  salary_band_supported: boolean;
  top_skills_to_highlight: string[];
  rationale: string;
}

export interface HiringOutlook {
  label: OutlookLabel;
  reason: string;
  demand_score: number;
  limitation_disclosure: string;
}

export interface RunNotes {
  thread_id: string;
  questions_asked: string[];
  answers_received: string[];
  search_attempts: number;
  search_queries_executed: string[];
  api_reported_total: number;
  retrieved_postings: number;
  unique_postings: number;
  postings_analysed: number;
  assumptions: string[];
  limitations: string[];
  data_quality_warnings: string[];
  generated_at: string;
}

export interface EvidencePosting {
  posting_id: string;
  title: string;
  company: string;
  location: string;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_is_predicted?: boolean;
  currency?: string;
  created_at?: string;
  canonical_url?: string;
}

export interface MarketBrief {
  status: "completed" | "insufficient_data";
  role: string;
  location: string;
  country: string;
  summary: string;
  overall_confidence: ConfidenceLevel;
  confidence_reasoning: string;
  insights: MarketInsight[];
  recommendations: Recommendation;
  hiring_outlook: HiringOutlook;
  salary_statistics: SalaryStatistics;
  skill_statistics: SkillStatistics;
  employer_statistics: EmployerStatistics;
  run_notes: RunNotes;
  evidence_postings: EvidencePosting[];
  markdown_report: string;
}

export interface ResearchSession {
  _id: string;
  threadId: string;
  originalRequest: string;
  role?: string;
  location?: string;
  country?: string;
  seniority?: string;
  workMode?: string;
  currency?: string;
  requirePlanApproval: boolean;
  status: string;
  interruptPayload?: {
    type: "clarification" | "plan_approval";
    round?: number;
    questions?: string[];
    reasoning?: string;
    search_plan?: SearchPlan;
  } | null;
  searchPlan?: SearchPlan | null;
  executionEvents: ExecutionEvent[];
  finalBrief?: MarketBrief | null;
  errors: string[];
  isSaved?: boolean;
  parentSessionId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StartResearchInput {
  original_request: string;
  role?: string;
  location?: string;
  country?: string;
  seniority?: string;
  work_mode?: string;
  currency?: string;
  require_plan_approval?: boolean;
}
