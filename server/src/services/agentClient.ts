import axios from "axios";
import { env } from "../config/env.js";

const http = axios.create({
  baseURL: env.agentServiceUrl,
  timeout: 120000,
  headers: env.internalServiceSecret
    ? { "x-internal-secret": env.internalServiceSecret }
    : undefined,
});

export interface AgentStartPayload {
  thread_id?: string;
  user_id?: string;
  original_request: string;
  role?: string;
  location?: string;
  country?: string;
  seniority?: string;
  work_mode?: string;
  currency?: string;
  require_plan_approval?: boolean;
}

export interface AgentResponse {
  thread_id: string;
  status: string;
  interrupt: Record<string, unknown> | null;
  search_plan: Record<string, unknown> | null;
  execution_events: Array<Record<string, unknown>>;
  final_brief: Record<string, unknown> | null;
  errors: string[];
}

export const agentClient = {
  async startResearch(payload: AgentStartPayload): Promise<AgentResponse> {
    const { data } = await http.post<AgentResponse>("/internal/research/start", payload);
    return data;
  },

  async resumeResearch(threadId: string, answers: string[]): Promise<AgentResponse> {
    const { data } = await http.post<AgentResponse>(`/internal/research/${threadId}/resume`, { answers });
    return data;
  },

  async approvePlan(threadId: string, searchPlan?: Record<string, unknown>): Promise<AgentResponse> {
    const { data } = await http.post<AgentResponse>(`/internal/research/${threadId}/approve`, {
      search_plan: searchPlan ?? null,
    });
    return data;
  },

  async getStatus(threadId: string): Promise<AgentResponse> {
    const { data } = await http.get<AgentResponse>(`/internal/research/${threadId}/status`);
    return data;
  },

  async getMemories(userId?: string): Promise<Record<string, unknown>> {
    const { data } = await http.get<Record<string, unknown>>("/internal/research/memory", {
      params: userId ? { user_id: userId } : undefined,
    });
    return data;
  },

  async clearMemories(userId?: string): Promise<{ deleted: number }> {
    const { data } = await http.delete<{ deleted: number }>("/internal/research/memory", {
      params: userId ? { user_id: userId } : undefined,
    });
    return data;
  },
};
