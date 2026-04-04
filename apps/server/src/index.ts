import { trpcServer } from "@hono/trpc-server";
import { createContext } from "@laundro/api/context";
import { appRouter } from "@laundro/api/routers/index";
import { auth } from "@laundro/auth";
import { env } from "@laundro/env/server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { UTApi, UTFile } from "uploadthing/server";
import { z } from "zod";

const app = new Hono();
const utapi = new UTApi({
  token: env.UPLOADTHING_TOKEN,
});
const allowedOrigins = env.CORS_ORIGIN.split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const uploadSchema = z.object({
  base64: z.string().min(1),
  mimeType: z.string().min(1),
  fileName: z.string().min(1).max(255).optional(),
});

function getExtensionFromMimeType(mimeType: string) {
  switch (mimeType.toLowerCase()) {
    case "image/jpeg":
    case "image/jpg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/heic":
      return "heic";
    default:
      throw new Error("Unsupported image type");
  }
}

app.use(logger());
app.use(
  "/*",
  cors({
    origin: (origin) => {
      if (!origin) {
        return allowedOrigins[0] ?? "";
      }

      if (allowedOrigins.includes(origin)) {
        return origin;
      }

      if (env.NODE_ENV === "development") {
        return origin;
      }

      return "";
    },
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    credentials: true,
  }),
);

app.on(["POST", "GET"], "/api/auth/*", (c) => auth.handler(c.req.raw));

app.post("/api/uploads/forum-image", async (c) => {
  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!session?.user) {
    return c.json({ message: "Authentication required" }, 401);
  }

  const payload = uploadSchema.safeParse(await c.req.json());
  if (!payload.success) {
    return c.json({ message: "Invalid upload payload" }, 400);
  }

  try {
    const extension = getExtensionFromMimeType(payload.data.mimeType);
    const safeBaseName = (payload.data.fileName ?? `forum-${Date.now()}`)
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9-_]/g, "-")
      .slice(0, 80);
    const fileName = `${safeBaseName || "forum-image"}-${crypto.randomUUID()}.${extension}`;
    const base64 = payload.data.base64.includes(",")
      ? (payload.data.base64.split(",").at(-1) ?? payload.data.base64)
      : payload.data.base64;
    const file = new UTFile([Buffer.from(base64, "base64")], fileName, {
      lastModified: Date.now(),
    });
    const result = await utapi.uploadFiles(file);
    if (result.error || !result.data) {
      return c.json(
        { message: result.error?.message ?? "Unable to upload image" },
        400,
      );
    }

    return c.json({
      imageUrl: result.data.ufsUrl,
    });
  } catch (error) {
    const message =
      error instanceof Error && error.message.trim()
        ? error.message
        : "Unable to store image";

    console.error("Forum image upload failed", {
      userId: session.user.id,
      fileName: payload.data.fileName ?? null,
      mimeType: payload.data.mimeType,
      message,
    });

    return c.json({ message }, 400);
  }
});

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

serve(
  {
    fetch: app.fetch,
    port: 3000,
    hostname: "0.0.0.0",
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`);
  },
);
