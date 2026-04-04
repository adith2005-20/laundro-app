import { trpcServer } from "@hono/trpc-server";
import { createContext } from "@laundro/api/context";
import { appRouter } from "@laundro/api/routers/index";
import { auth } from "@laundro/auth";
import { env } from "@laundro/env/server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { z } from "zod";

async function configureCloudinary() {
  const cloudName = env.CLOUDINARY_CLOUD_NAME;
  const apiKey = env.CLOUDINARY_API_KEY;
  const apiSecret = env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error(
      "Missing Cloudinary configuration. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
    );
  }

  // Cloudinary auto-parses CLOUDINARY_URL on import. Ignore it when explicit fields are present.
  delete process.env.CLOUDINARY_URL;

  const { v2: cloudinary } = await import("cloudinary");
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  return cloudinary;
}

const app = new Hono();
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
    const cloudinary = await configureCloudinary();

    const extension = getExtensionFromMimeType(payload.data.mimeType);
    const safeBaseName = (payload.data.fileName ?? `forum-${Date.now()}`)
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-zA-Z0-9-_]/g, "-")
      .slice(0, 80);
    const fileName = `${safeBaseName || "forum-image"}-${crypto.randomUUID()}.${extension}`;
    const dataUri = payload.data.base64.startsWith("data:")
      ? payload.data.base64
      : `data:${payload.data.mimeType};base64,${payload.data.base64}`;
    const result = await cloudinary.uploader.upload(dataUri, {
      folder: env.CLOUDINARY_UPLOAD_FOLDER ?? "laundro/forum",
      public_id: fileName.replace(/\.[^.]+$/, ""),
      resource_type: "image",
      overwrite: false,
    });

    return c.json({
      imageUrl: result.secure_url,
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
