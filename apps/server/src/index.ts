import { trpcServer } from "@hono/trpc-server";
import { createContext } from "@laundro/api/context";
import { appRouter } from "@laundro/api/routers/index";
import { auth } from "@laundro/auth";
import { env } from "@laundro/env/server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const app = new Hono();
const serverDir = dirname(fileURLToPath(import.meta.url));
const uploadDir = join(serverDir, "../uploads/forum");

const uploadSchema = z.object({
  base64: z.string().min(1),
  mimeType: z.string().min(1),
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

function getMimeTypeFromExtension(extension: string) {
  switch (extension.toLowerCase()) {
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".png":
      return "image/png";
    case ".webp":
      return "image/webp";
    case ".heic":
      return "image/heic";
    default:
      return "application/octet-stream";
  }
}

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
    const fileName = `${Date.now()}-${crypto.randomUUID()}.${extension}`;
    const base64 = payload.data.base64.includes(",")
      ? payload.data.base64.split(",").at(-1) ?? payload.data.base64
      : payload.data.base64;

    await mkdir(uploadDir, { recursive: true });
    await writeFile(join(uploadDir, fileName), Buffer.from(base64, "base64"));

    return c.json({
      imageUrl: `${new URL(c.req.url).origin}/uploads/forum/${fileName}`,
    });
  } catch {
    return c.json({ message: "Unable to store image" }, 400);
  }
});

app.get("/uploads/forum/:fileName", async (c) => {
  const fileName = c.req.param("fileName");
  if (!fileName || fileName.includes("/") || fileName.includes("\\")) {
    return c.notFound();
  }

  const filePath = join(uploadDir, fileName);

  try {
    const file = await readFile(filePath);
    return new Response(file, {
      headers: {
        "Content-Type": getMimeTypeFromExtension(extname(fileName)),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return c.notFound();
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
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`);
  },
);
