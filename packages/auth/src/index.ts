import { expo } from "@better-auth/expo";
import { createDb } from "@laundro/db";
import { DEFAULT_USER_ROLE } from "@laundro/db/roles";
import * as schema from "@laundro/db/schema/auth";
import { env } from "@laundro/env/server";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

export function createAuth() {
  const db = createDb();
  const trustedOrigins = env.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const authUrl = new URL(env.BETTER_AUTH_URL);
  const localDevPorts = [8081, 19006, 3001];
  const localHostnames = Array.from(
    new Set([authUrl.hostname, "localhost", "127.0.0.1"]),
  );
  const developmentTrustedOrigins = env.NODE_ENV === "development"
    ? localHostnames.flatMap((hostname) =>
        localDevPorts.map((port) => `${authUrl.protocol}//${hostname}:${port}`),
      )
    : [];
  const isSecureCookieEnv =
    env.NODE_ENV === "production" || env.BETTER_AUTH_URL.startsWith("https://");

  return betterAuth({
    database: drizzleAdapter(db, {
      provider: "pg",

      schema: schema,
    }),
    trustedOrigins: [
      ...trustedOrigins,
      ...developmentTrustedOrigins,
      "laundro://",
      ...(env.NODE_ENV === "development"
        ? ["exp://", "exp://**", "exp://192.168.*.*:*/**", "http://localhost:8081"]
        : []),
    ],
    emailAndPassword: {
      enabled: true,
    },
    user: {
      additionalFields: {
        role: {
          type: "string",
          required: false,
          defaultValue: DEFAULT_USER_ROLE,
          input: false,
        },
      },
    },
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    advanced: {
      defaultCookieAttributes: {
        sameSite: isSecureCookieEnv ? "none" : "lax",
        secure: isSecureCookieEnv,
        httpOnly: true,
      },
    },
    plugins: [expo()],
  });
}

export const auth = createAuth();
