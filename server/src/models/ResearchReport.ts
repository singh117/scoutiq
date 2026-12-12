import mongoose, { Document, Schema } from "mongoose";

export interface IResearchReport extends Document {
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
  interruptPayload?: Record<string, unknown> | null;
  searchPlan?: Record<string, unknown> | null;
  executionEvents: Array<Record<string, unknown>>;
  finalBrief?: Record<string, unknown> | null;
  agentErrors: string[];
  isSaved: boolean;
  parentSessionId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const ResearchReportSchema = new Schema<IResearchReport>(
  {
    threadId: { type: String, required: true, unique: true, index: true },
    originalRequest: { type: String, required: true },
    role: { type: String },
    location: { type: String },
    country: { type: String },
    seniority: { type: String },
    workMode: { type: String },
    currency: { type: String },
    requirePlanApproval: { type: Boolean, default: false },
    status: { type: String, default: "started", index: true },
    interruptPayload: { type: Schema.Types.Mixed, default: null },
    searchPlan: { type: Schema.Types.Mixed, default: null },
    executionEvents: { type: [Object], default: [] },
    finalBrief: { type: Schema.Types.Mixed, default: null },
    agentErrors: { type: [String], default: [] },
    isSaved: { type: Boolean, default: false, index: true },
    parentSessionId: { type: String, default: null },
  },
  { timestamps: true }
);

ResearchReportSchema.index({ createdAt: -1 });
ResearchReportSchema.index({ status: 1, createdAt: -1 });
ResearchReportSchema.index({ originalRequest: "text", role: "text", location: "text" });

export const ResearchReport = mongoose.model<IResearchReport>("ResearchReport", ResearchReportSchema);
