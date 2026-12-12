import dotenv from "dotenv";
dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 5000),
  mongodbUri: process.env.MONGODB_URI || "mongodb://localhost:27017/scoutiq",
  agentServiceUrl: process.env.AGENT_SERVICE_URL || "http://localhost:8000",
  internalServiceSecret: process.env.INTERNAL_SERVICE_SECRET || "",
  corsOrigin: process.env.CORS_ORIGIN || "http://localhost:5173",
};
