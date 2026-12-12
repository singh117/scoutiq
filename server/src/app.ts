import axios from "axios";
import cors from "cors";
import express from "express";
import mongoose from "mongoose";
import { env } from "./config/env.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { redactedRequestLogger, resolveServerUserId, securityHeaders } from "./middleware/security.js";
import researchRoutes from "./routes/researchRoutes.js";
import { agentClient } from "./services/agentClient.js";

export function createApp() {
  const app = express();

  app.use(securityHeaders);
  app.use(redactedRequestLogger);
  app.use(cors({ origin: env.corsOrigin, credentials: true }));
  app.use(express.json({ limit: "2mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", service: "scoutiq-server" });
  });

  app.get("/api/system/info", async (_req, res) => {
    let agentConnected = false;
    let llmProvider = "unknown";
    try {
      const { data } = await axios.get<{ status: string; provider?: string }>(
        `${env.agentServiceUrl}/health`,
        { timeout: 3000 }
      );
      agentConnected = data?.status === "ok";
      llmProvider = data?.provider || "unknown";
    } catch {
      agentConnected = false;
    }

    res.json({
      service: "scoutiq-server",
      mongoConnected: mongoose.connection.readyState === 1,
      agentConnected,
      llmProvider,
      dataSource: "Adzuna Jobs API",
      features: {
        hitlClarification: true,
        searchPlanApproval: true,
        parallelBatching: true,
      },
    });
  });

  app.use("/api/research", researchRoutes);

  app.get("/api/memory", async (req, res, next) => {
    try {
      const userId = resolveServerUserId(req, res);
      res.json(await agentClient.getMemories(userId));
    } catch (err) {
      next(err);
    }
  });

  app.delete("/api/memory", async (req, res, next) => {
    try {
      const userId = resolveServerUserId(req, res);
      res.json(await agentClient.clearMemories(userId));
    } catch (err) {
      next(err);
    }
  });

  app.use(errorHandler);

  return app;
}
