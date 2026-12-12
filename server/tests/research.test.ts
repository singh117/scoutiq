import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { ResearchReport } from "../src/models/ResearchReport.js";
import { agentClient } from "../src/services/agentClient.js";

describe("ScoutIQ Express API Gateway", () => {
  const app = createApp();

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("validates empty hiring request with 400", async () => {
    const res = await request(app).post("/api/research").send({ original_request: "" });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("Validation error");
  });

  it("creates research session and handles HITL clarification + resume", async () => {
    const fakeDoc: any = {
      _id: "507f1f77bcf86cd799439011",
      threadId: "thread-123",
      originalRequest: "Engineer, Texas",
      status: "started",
      save: vi.fn().mockResolvedValue(true),
    };

    vi.spyOn(ResearchReport, "create").mockResolvedValue(fakeDoc);
    vi.spyOn(ResearchReport, "findOne").mockResolvedValue(fakeDoc);

    vi.spyOn(agentClient, "startResearch").mockResolvedValue({
      thread_id: "thread-123",
      status: "waiting_clarification",
      interrupt: { type: "clarification", questions: ["What type of engineer?"] },
      search_plan: null,
      execution_events: [{ stage: "assess_clarity", message: "Needs clarification" }],
      final_brief: null,
      errors: [],
    });

    const startRes = await request(app)
      .post("/api/research")
      .send({ original_request: "Engineer, Texas" });

    expect(startRes.status).toBe(201);
    expect(startRes.body.status).toBe("waiting_clarification");
    expect(startRes.body.interruptPayload.questions).toHaveLength(1);

    vi.spyOn(agentClient, "resumeResearch").mockResolvedValue({
      thread_id: "thread-123",
      status: "completed",
      interrupt: null,
      search_plan: { primary_role: "Backend Engineer" },
      execution_events: [{ stage: "completed", message: "Done" }],
      final_brief: { role: "Backend Engineer", markdown_report: "# ScoutIQ Report" },
      errors: [],
    });

    const resumeRes = await request(app)
      .post("/api/research/507f1f77bcf86cd799439011/resume")
      .send({ answers: ["Backend Engineer in Austin, TX"] });

    expect(resumeRes.status).toBe(200);
    expect(resumeRes.body.status).toBe("completed");
    expect(agentClient.resumeResearch).toHaveBeenCalledWith("thread-123", ["Backend Engineer in Austin, TX"]);
  });

  it("exports JSON and Markdown from validated finalBrief", async () => {
    const fakeDoc: any = {
      _id: "507f1f77bcf86cd799439011",
      threadId: "thread-123",
      finalBrief: {
        role: "Data Analyst",
        markdown_report: "# ScoutIQ Talent Market Intelligence Report: Data Analyst",
      },
    };
    vi.spyOn(ResearchReport, "findOne").mockResolvedValue(fakeDoc);

    const jsonRes = await request(app).get("/api/research/thread-123/export/json");
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.text).toContain("Data Analyst");

    const mdRes = await request(app).get("/api/research/thread-123/export/markdown");
    expect(mdRes.status).toBe(200);
    expect(mdRes.text).toContain("# ScoutIQ Talent Market Intelligence Report");
  });

  it("toggles saved state and compares two reports", async () => {
    const docA: any = {
      _id: "507f1f77bcf86cd799439011",
      threadId: "t-a",
      originalRequest: "Data Analyst, Bangalore",
      isSaved: false,
      save: vi.fn().mockResolvedValue(true),
    };
    const docB: any = {
      _id: "507f1f77bcf86cd799439012",
      threadId: "t-b",
      originalRequest: "Backend Engineer, Austin",
      isSaved: true,
    };
    vi.spyOn(ResearchReport, "findOne")
      .mockResolvedValueOnce(docA)
      .mockResolvedValueOnce(docA)
      .mockResolvedValueOnce(docB);

    const saveRes = await request(app).patch("/api/research/t-a/save").send({ isSaved: true });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.isSaved).toBe(true);

    const cmpRes = await request(app).get("/api/research/compare?ids=t-a,t-b");
    expect(cmpRes.status).toBe(200);
    expect(cmpRes.body.left.threadId).toBe("t-a");
    expect(cmpRes.body.right.threadId).toBe("t-b");
  });

  it("exposes security headers and secret-free /api/system/info", async () => {
    const infoRes = await request(app).get("/api/system/info");
    expect(infoRes.status).toBe(200);
    expect(infoRes.headers["x-content-type-options"]).toBe("nosniff");
    expect(infoRes.headers["x-frame-options"]).toBe("DENY");
    expect(infoRes.body.dataSource).toBe("Adzuna Jobs API");
    expect(JSON.stringify(infoRes.body)).not.toContain("API_KEY");
  });
});
