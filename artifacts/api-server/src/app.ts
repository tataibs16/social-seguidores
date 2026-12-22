import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { getActiveFunnel } from "@workspace/db/active-funnel-store";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// /admin redirect — convenience shortcut to the actual admin SPA
app.get("/admin", (_req, res) => { res.redirect(301, "/v2/admin"); });

// Root redirect — sends bare "/" to the active funnel path
app.get("/", (req, res) => {
  void (async () => {
    try {
      const funnel = await getActiveFunnel();
      const paths: Record<string, string> = { v1: "/v1/", v2: "/v2/", v3: "/quiz/" };
      res.redirect(302, paths[funnel] ?? "/quiz/");
    } catch {
      res.redirect(302, "/quiz/");
    }
  })();
});

app.use("/api", router);

export default app;
