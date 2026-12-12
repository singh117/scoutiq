import { HelpCircle, Send } from "lucide-react";
import { useState } from "react";

interface ClarificationPanelProps {
  questions: string[];
  reasoning?: string;
  round?: number;
  threadId: string;
  isSubmitting: boolean;
  onSubmit: (answers: string[]) => void;
}

export function ClarificationPanel({
  questions,
  reasoning,
  round = 1,
  threadId,
  isSubmitting,
  onSubmit,
}: ClarificationPanelProps) {
  const [answers, setAnswers] = useState<string[]>(questions.map(() => ""));

  const handleChange = (idx: number, val: string) => {
    setAnswers((prev) => prev.map((item, i) => (i === idx ? val : item)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = answers.map((a) => a.trim() || "No specific preference");
    onSubmit(cleaned);
  };

  return (
    <div className="rounded-lg border border-indigo-200 dark:border-indigo-500/35 bg-white dark:bg-sq-surface p-6 shadow-sm">
      <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-sq-border pb-4">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-md bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-sq-accent flex items-center justify-center">
            <HelpCircle className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-navy-900 dark:text-sq-primary">
              Clarification Required (Round {round})
            </h2>
            <p className="text-xs text-slate-500 dark:text-sq-muted">
              Thread <code className="font-mono text-slate-700 dark:text-sq-secondary">{threadId}</code> is paused and will resume from its checkpoint.
            </p>
          </div>
        </div>
      </div>

      {reasoning && (
        <p className="mt-4 text-sm text-slate-600 dark:text-sq-secondary bg-slate-50 dark:bg-sq-elevated border border-slate-200 dark:border-sq-border rounded-md px-3.5 py-2.5">
          {reasoning}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        {questions.map((q, idx) => (
          <div key={idx}>
            <label className="block text-sm font-medium text-slate-800 dark:text-sq-primary mb-1.5">
              {idx + 1}. {q}
            </label>
            <input
              type="text"
              value={answers[idx] || ""}
              onChange={(e) => handleChange(idx, e.target.value)}
              placeholder="Enter your clarification..."
              className="w-full rounded-md border border-slate-300 dark:border-sq-border bg-white dark:bg-sq-input px-3.5 py-2 text-sm text-slate-900 dark:text-sq-primary placeholder:text-slate-400 dark:placeholder:text-sq-muted focus:border-indigo-500 dark:focus:border-sq-accent focus:outline-none focus:ring-1 focus:ring-indigo-500 dark:focus:ring-sq-accent/30 transition-colors"
              required
            />
          </div>
        ))}

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 rounded-md bg-indigo-600 dark:bg-sq-accent-hover px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 dark:hover:bg-sq-accent disabled:opacity-50 transition-colors"
          >
            <Send className="h-4 w-4" />
            {isSubmitting ? "Resuming Agent..." : "Resume Analysis"}
          </button>
        </div>
      </form>
    </div>
  );
}
