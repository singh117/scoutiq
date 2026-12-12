import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AgentExecutionTimeline } from "../components/AgentExecutionTimeline";
import { ClarificationPanel } from "../components/ClarificationPanel";
import { MarketReportView } from "../components/MarketReportView";
import { SearchPlanPreview } from "../components/SearchPlanPreview";
import { SessionStatusBadge } from "../components/StatusBadge";
import { useToast } from "../components/Toast";
import { researchApi } from "../services/api";
import type { SearchPlan } from "../types/research";

const TERMINAL_STATUSES = new Set([
  "completed",
  "insufficient_data",
  "failed",
  "waiting_clarification",
  "waiting_plan_approval",
]);

export function ResearchSessionPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { notify } = useToast();

  const { data: session, isLoading, isError } = useQuery({
    queryKey: ["research-session", id],
    queryFn: () => researchApi.getById(id),
    refetchInterval: (query) => {
      const st = query.state.data?.status;
      return st && !TERMINAL_STATUSES.has(st) ? 2000 : false;
    },
  });

  const resumeMutation = useMutation({
    mutationFn: (answers: string[]) => researchApi.resume(id, answers),
    onSuccess: (updated) => {
      queryClient.setQueryData(["research-session", id], updated);
      notify("Clarification submitted; agent resumed on same thread.", "success");
    },
    onError: () => notify("Failed to resume research session.", "error"),
  });

  const approveMutation = useMutation({
    mutationFn: (plan: SearchPlan) => researchApi.approvePlan(id, plan),
    onSuccess: (updated) => {
      queryClient.setQueryData(["research-session", id], updated);
      notify("Search plan approved.", "success");
    },
    onError: () => notify("Failed to approve search plan.", "error"),
  });

  const saveMutation = useMutation({
    mutationFn: () => researchApi.toggleSave(id),
    onSuccess: (updated) => {
      queryClient.setQueryData(["research-session", id], updated);
      notify(updated.isSaved ? "Report saved to bookmarks." : "Removed from saved reports.", "success");
    },
    onError: () => notify("Failed to update saved state.", "error"),
  });

  const rerunMutation = useMutation({
    mutationFn: () => researchApi.rerun(id),
    onSuccess: (created) => {
      notify("Re-run started with fresh job postings.", "success");
      navigate(`/research/${created._id}`);
    },
    onError: () => notify("Failed to re-run research.", "error"),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 bg-slate-200 dark:bg-sq-elevated rounded animate-pulse" />
        <div className="h-48 bg-white dark:bg-sq-surface border border-slate-200 dark:border-sq-border rounded-lg animate-pulse" />
      </div>
    );
  }

  if (isError || !session) {
    return (
      <div className="rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-500/12 p-6 text-sm text-rose-700 dark:text-sq-error">
        Research session not found.{" "}
        <Link to="/" className="underline font-medium">
          Return to Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-sq-secondary hover:text-navy-900 dark:hover:text-sq-primary transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <span className="text-slate-300 dark:text-sq-border">/</span>
          <span className="text-xs font-mono text-slate-500 dark:text-sq-muted">Thread {session.threadId}</span>
        </div>
        <SessionStatusBadge status={session.status} />
      </div>

      {session.status === "waiting_clarification" && session.interruptPayload?.questions && (
        <ClarificationPanel
          questions={session.interruptPayload.questions}
          reasoning={session.interruptPayload.reasoning}
          round={session.interruptPayload.round}
          threadId={session.threadId}
          isSubmitting={resumeMutation.isPending}
          onSubmit={(answers) => resumeMutation.mutate(answers)}
        />
      )}

      {session.status === "waiting_plan_approval" && session.interruptPayload?.search_plan && (
        <SearchPlanPreview
          plan={session.interruptPayload.search_plan}
          isSubmitting={approveMutation.isPending}
          onApprove={(plan) => approveMutation.mutate(plan)}
        />
      )}

      {!session.finalBrief && (
        <AgentExecutionTimeline events={session.executionEvents || []} status={session.status} />
      )}

      {session.finalBrief && (
        <MarketReportView
          sessionId={session._id}
          brief={session.finalBrief}
          events={session.executionEvents || []}
          isSaved={Boolean(session.isSaved)}
          onToggleSave={() => saveMutation.mutate()}
          onRerun={() => rerunMutation.mutate()}
          isRerunning={rerunMutation.isPending}
        />
      )}
    </div>
  );
}
