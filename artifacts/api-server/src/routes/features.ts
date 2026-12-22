import { Router } from "express";
import { getQuizSocialProofToast, setQuizSocialProofToast } from "@workspace/db/feature-store";

const router = Router();

router.get("/features", async (req, res) => {
  try {
    const quizSocialProofToast = await getQuizSocialProofToast();
    res.json({ quizSocialProofToast });
  } catch (err) {
    req.log.error({ err }, "Failed to get features");
    res.json({ quizSocialProofToast: true });
  }
});

router.put("/admin/features", async (req, res) => {
  const adminPassword = process.env["ADMIN_PASSWORD"];
  if (adminPassword && req.headers["x-admin-password"] !== adminPassword) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const { quizSocialProofToast } = req.body as { quizSocialProofToast?: boolean };
  if (typeof quizSocialProofToast !== "boolean") {
    res.status(400).json({ error: "quizSocialProofToast must be boolean" });
    return;
  }
  try {
    await setQuizSocialProofToast(quizSocialProofToast);
    res.json({ ok: true, quizSocialProofToast });
  } catch (err) {
    req.log.error({ err }, "Failed to set features");
    res.status(500).json({ error: "Failed to save feature flag" });
  }
});

export default router;
