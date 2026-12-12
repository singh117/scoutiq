import crypto from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { AppError } from "../middleware/errorHandler.js";
import { resolveServerUserId } from "../middleware/security.js";
import { ResearchReport, type IResearchReport } from "../models/ResearchReport.js";
import { agentClient, type AgentResponse, type AgentStartPayload } from "../services/agentClient.js";

const startSchema = z.object({
  original_request: z.string().trim().min(2, "Hiring request must be at least 2 characters"),
  role: z.string().trim().optional(),
  location: z.string().trim().optional(),
  country: z.string().trim().optional(),
  seniority: z.string().trim().optional(),
  work_mode: z.string().trim().optional(),
  currency: z.string().trim().optional(),
  require_plan_approval: z.boolean().optional().default(false),
});

const resumeSchema = z.object({
  answers: z.array(z.string().trim().min(1)).min(1, "At least one clarification answer is required"),
});

const approveSchema = z.object({
  search_plan: z.record(z.unknown()).optional(),
});

async function findReportByIdOrThread(id: string): Promise<IResearchReport> {
  const query = mongoose.isValidObjectId(id) ? { $or: [{ _id: id }, { threadId: id }] } : { threadId: id };
  const doc = await ResearchReport.findOne(query);
  if (!doc) {
    throw new AppError(`Research session '${id}' not found`, 404);
  }
  return doc;
}

function applyAgentResponse(doc: IResearchReport, agentRes: AgentResponse): void {
  doc.status = agentRes.status;
  doc.interruptPayload = agentRes.interrupt;
  doc.searchPlan = agentRes.search_plan;
  doc.executionEvents = agentRes.execution_events;
  doc.finalBrief = agentRes.final_brief;
  doc.agentErrors = agentRes.errors;
}

async function executeAgentStart(doc: IResearchReport, payload: AgentStartPayload): Promise<void> {
  try {
    const agentRes = await agentClient.startResearch(payload);
    applyAgentResponse(doc, agentRes);
    await doc.save();
  } catch (agentErr: unknown) {
    const detail =
      (agentErr as { response?: { data?: { detail?: string } }; message?: string })?.response?.data?.detail ||
      (agentErr instanceof Error ? agentErr.message : "Agent execution failed");
    doc.status = "failed";
    doc.agentErrors = [detail];
    await doc.save();
    throw new AppError(detail, 502);
  }
}

export async function createResearch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = startSchema.parse(req.body);
    const threadId = crypto.randomUUID();

    const doc = await ResearchReport.create({
      threadId,
      originalRequest: parsed.original_request,
      role: parsed.role,
      location: parsed.location,
      country: parsed.country,
      seniority: parsed.seniority,
      workMode: parsed.work_mode,
      currency: parsed.currency,
      requirePlanApproval: parsed.require_plan_approval,
      status: "started",
    });

    const userId = resolveServerUserId(req, res);
    await executeAgentStart(doc, { thread_id: threadId, user_id: userId, ...parsed });

    res.status(201).json(doc);
  } catch (err) {
    next(err);
  }
}

export async function resumeResearch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { answers } = resumeSchema.parse(req.body);
    const doc = await findReportByIdOrThread(String(req.params.id));

    const agentRes = await agentClient.resumeResearch(doc.threadId, answers);
    applyAgentResponse(doc, agentRes);
    await doc.save();

    res.json(doc);
  } catch (err) {
    next(err);
  }
}

export async function approveSearchPlan(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { search_plan } = approveSchema.parse(req.body ?? {});
    const doc = await findReportByIdOrThread(String(req.params.id));

    const agentRes = await agentClient.approvePlan(doc.threadId, search_plan);
    applyAgentResponse(doc, agentRes);
    await doc.save();

    res.json(doc);
  } catch (err) {
    next(err);
  }
}

export async function getResearchStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const doc = await findReportByIdOrThread(String(req.params.id));
    if (!["completed", "insufficient_data", "failed"].includes(doc.status)) {
      try {
        const agentRes = await agentClient.getStatus(doc.threadId);
        applyAgentResponse(doc, agentRes);
        await doc.save();
      } catch {
        // Return last persisted state if agent is still busy or unreachable
      }
    }
    res.json({
      _id: doc._id,
      threadId: doc.threadId,
      status: doc.status,
      interruptPayload: doc.interruptPayload,
      searchPlan: doc.searchPlan,
      executionEvents: doc.executionEvents,
      errors: doc.agentErrors,
    });
  } catch (err) {
    next(err);
  }
}

export async function getResearchById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const doc = await findReportByIdOrThread(String(req.params.id));
    res.json(doc);
  } catch (err) {
    next(err);
  }
}

export async function listResearch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status.trim() : "";
    const saved = typeof req.query.saved === "string" ? req.query.saved.trim() : "";

    const filter: Record<string, unknown> = {};
    if (status && status !== "all") {
      filter.status = status;
    }
    if (saved === "true") {
      filter.isSaved = true;
    }
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [
        { originalRequest: regex },
        { role: regex },
        { location: regex },
        { "finalBrief.role": regex },
        { "finalBrief.location": regex },
      ];
    }

    const reports = await ResearchReport.find(filter).sort({ createdAt: -1 }).limit(50).lean();
    res.json({ items: reports, total: reports.length });
  } catch (err) {
    next(err);
  }
}

export async function toggleSaveResearch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const doc = await findReportByIdOrThread(String(req.params.id));
    const explicit = typeof req.body?.isSaved === "boolean" ? req.body.isSaved : !doc.isSaved;
    doc.isSaved = explicit;
    await doc.save();
    res.json(doc);
  } catch (err) {
    next(err);
  }
}

export async function rerunResearch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const source = await findReportByIdOrThread(String(req.params.id));
    const threadId = crypto.randomUUID();

    const doc = await ResearchReport.create({
      threadId,
      originalRequest: source.originalRequest,
      role: source.role,
      location: source.location,
      country: source.country,
      seniority: source.seniority,
      workMode: source.workMode,
      currency: source.currency,
      requirePlanApproval: source.requirePlanApproval,
      parentSessionId: String(source._id),
      status: "started",
    });

    const userId = resolveServerUserId(req, res);
    await executeAgentStart(doc, {
      thread_id: threadId,
      user_id: userId,
      original_request: source.originalRequest,
      role: source.role,
      location: source.location,
      country: source.country,
      seniority: source.seniority,
      work_mode: source.workMode,
      currency: source.currency,
      require_plan_approval: source.requirePlanApproval,
    });

    res.status(201).json(doc);
  } catch (err) {
    next(err);
  }
}

export async function compareResearch(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawIds = typeof req.query.ids === "string" ? req.query.ids : "";
    const ids = rawIds
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 2);

    if (ids.length !== 2) {
      throw new AppError("Provide exactly two comma-separated session IDs via ?ids=id1,id2", 400);
    }

    const [left, right] = await Promise.all([
      findReportByIdOrThread(ids[0]),
      findReportByIdOrThread(ids[1]),
    ]);
    res.json({ left, right });
  } catch (err) {
    next(err);
  }
}

export async function exportResearchJson(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const doc = await findReportByIdOrThread(String(req.params.id));
    if (!doc.finalBrief) {
      throw new AppError("Final market brief is not available yet", 400);
    }
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="scoutiq-${doc.threadId}.json"`);
    res.send(JSON.stringify(doc.finalBrief, null, 2));
  } catch (err) {
    next(err);
  }
}

export async function exportResearchMarkdown(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const doc = await findReportByIdOrThread(String(req.params.id));
    const md = (doc.finalBrief as Record<string, unknown> | null)?.markdown_report;
    if (typeof md !== "string" || !md) {
      throw new AppError("Markdown report is not available yet", 400);
    }
    res.setHeader("Content-Type", "text/markdown; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="scoutiq-${doc.threadId}.md"`);
    res.send(md);
  } catch (err) {
    next(err);
  }
}
