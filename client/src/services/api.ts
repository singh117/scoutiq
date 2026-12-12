import axios from "axios";
import type { ResearchSession, SearchPlan, StartResearchInput } from "../types/research";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api";

const api = axios.create({
  baseURL: API_BASE,
  timeout: 120000,
  withCredentials: true,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error)) {
      const serverMsg =
        (error.response?.data as { error?: { message?: string }; message?: string } | undefined)?.error?.message ||
        (error.response?.data as { message?: string } | undefined)?.message;
      const status = error.response?.status;
      if (serverMsg) {
        return Promise.reject(new Error(status ? `HTTP ${status}: ${serverMsg}` : serverMsg));
      }
      if (!error.response) {
        const target = error.config?.url ? `${API_BASE}${error.config.url}` : API_BASE;
        return Promise.reject(new Error(`Unable to reach API (${target}): ${error.message}`));
      }
    }
    return Promise.reject(error);
  }
);

export const researchApi = {
  async list(params?: { q?: string; status?: string; saved?: boolean }): Promise<{ items: ResearchSession[]; total: number }> {
    const query: Record<string, string> = {};
    if (params?.q) query.q = params.q;
    if (params?.status && params.status !== "all") query.status = params.status;
    if (params?.saved) query.saved = "true";
    const { data } = await api.get("/research", { params: query });
    return data;
  },

  async toggleSave(id: string, isSaved?: boolean): Promise<ResearchSession> {
    const { data } = await api.patch(`/research/${id}/save`, isSaved === undefined ? {} : { isSaved });
    return data;
  },

  async rerun(id: string): Promise<ResearchSession> {
    const { data } = await api.post(`/research/${id}/rerun`);
    return data;
  },

  async compare(leftId: string, rightId: string): Promise<{ left: ResearchSession; right: ResearchSession }> {
    const { data } = await api.get("/research/compare", { params: { ids: `${leftId},${rightId}` } });
    return data;
  },

  async getById(id: string): Promise<ResearchSession> {
    const { data } = await api.get(`/research/${id}`);
    return data;
  },

  async getStatus(id: string): Promise<Partial<ResearchSession>> {
    const { data } = await api.get(`/research/${id}/status`);
    return data;
  },

  async start(payload: StartResearchInput): Promise<ResearchSession> {
    const { data } = await api.post("/research", payload);
    return data;
  },

  async resume(id: string, answers: string[]): Promise<ResearchSession> {
    const { data } = await api.post(`/research/${id}/resume`, { answers });
    return data;
  },

  async approvePlan(id: string, searchPlan?: SearchPlan): Promise<ResearchSession> {
    const { data } = await api.post(`/research/${id}/approve`, { search_plan: searchPlan });
    return data;
  },

  getExportJsonUrl(id: string): string {
    return `${API_BASE}/research/${id}/export/json`;
  },

  getExportMarkdownUrl(id: string): string {
    return `${API_BASE}/research/${id}/export/markdown`;
  },
};
