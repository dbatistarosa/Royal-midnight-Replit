import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  // No commit SHA (third audit info #4): the repository is public, so the
  // deployed revision tells anyone exactly which code — and which unfixed
  // issues — are live. Vercel's dashboard shows it to the people who need it.
  res.json(data);
});

export default router;
