import { Router } from "express";
import {
  approveSearchPlan,
  compareResearch,
  createResearch,
  exportResearchJson,
  exportResearchMarkdown,
  getResearchById,
  getResearchStatus,
  listResearch,
  rerunResearch,
  resumeResearch,
  toggleSaveResearch,
} from "../controllers/researchController.js";
import { createRateLimiter } from "../middleware/security.js";

const router = Router();
const postLimiter = createRateLimiter(30, 60_000);

router.post("/", postLimiter, createResearch);
router.get("/", listResearch);
router.get("/compare", compareResearch);
router.get("/:id", getResearchById);
router.get("/:id/status", getResearchStatus);
router.post("/:id/resume", postLimiter, resumeResearch);
router.post("/:id/approve", postLimiter, approveSearchPlan);
router.post("/:id/rerun", postLimiter, rerunResearch);
router.patch("/:id/save", toggleSaveResearch);
router.get("/:id/export/json", exportResearchJson);
router.get("/:id/export/markdown", exportResearchMarkdown);

export default router;
