import { trpcServer } from "@hono/trpc-server";
import { createContext } from "@laundro/api/context";
import { runNotificationSweep } from "@laundro/api/notifications";
import { appRouter } from "@laundro/api/routers/index";
import { auth } from "@laundro/auth";
import { env } from "@laundro/env/server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";

const app = new Hono();
const NOTIFICATION_SWEEP_INTERVAL_MS = 5 * 60 * 1000;
let isNotificationSweepRunning = false;

app.use(logger());
app.use(
  "/*",
  cors({
    origin: env.CORS_ORIGIN,
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

app.use(
  "/trpc/*",
  trpcServer({
    router: appRouter,
    createContext: (_opts, context) => {
      return createContext({ context });
    },
  }),
);

app.get("/", (c) => {
  return c.text("OK");
});

import { serve } from "@hono/node-server";

async function runNotificationSweepSafely() {
  if (isNotificationSweepRunning) {
    return;
  }

  isNotificationSweepRunning = true;

  try {
    const summary = await runNotificationSweep();
    if (
      summary.pendingDrop.sent > 0 ||
      summary.washedReady.sent > 0
    ) {
      console.log("Notification sweep summary", summary);
    }
  } catch (error) {
    console.error("Notification sweep failed", error);
  } finally {
    isNotificationSweepRunning = false;
  }
}

serve(
  {
    fetch: app.fetch,
    port: 3000,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`);
    void runNotificationSweepSafely();
    setInterval(() => {
      void runNotificationSweepSafely();
    }, NOTIFICATION_SWEEP_INTERVAL_MS);
  },
);
