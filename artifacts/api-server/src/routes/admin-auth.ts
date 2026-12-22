import { Router, type IRouter } from "express";

const router: IRouter = Router();

// Validates the password at runtime so admin clients do not need to embed
// the current server secret in a build-time frontend environment variable.
router.post("/admin/auth", (req, res) => {
  const expected = process.env.ADMIN_PASSWORD;
  const provided = req.header("x-admin-password");

  if (!expected) {
    res.status(503).json({ error: "Admin password not configured on server" });
    return;
  }

  if (!provided || provided !== expected) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  res.json({ ok: true });
});

export default router;