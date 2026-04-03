import { auth } from "@laundro/auth";
import type { UserRole } from "@laundro/db/roles";
import type { Context as HonoContext } from "hono";

export type CreateContextOptions = {
  context: HonoContext;
};

type AuthSession = Awaited<ReturnType<typeof auth.api.getSession>>;
type SessionWithRole = AuthSession extends null
  ? never
  : Omit<NonNullable<AuthSession>, "user"> & {
      user: NonNullable<AuthSession>["user"] & {
        role: UserRole;
      };
    };

export async function createContext({ context }: CreateContextOptions) {
  const session = await auth.api.getSession({
    headers: context.req.raw.headers,
  });

  return {
    auth: session?.user ?? null,
    session: session as SessionWithRole | null,
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
