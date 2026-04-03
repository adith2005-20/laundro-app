import { initTRPC, TRPCError } from "@trpc/server";
import type { UserRole } from "@laundro/db/roles";

import type { Context } from "./context";

export const t = initTRPC.context<Context>().create();

export const router = t.router;

export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Authentication required",
      cause: "No session",
    });
  }
  return next({
    ctx: {
      ...ctx,
      session: ctx.session,
    },
  });
});

function createRoleProcedure(allowedRoles: readonly UserRole[]) {
  return protectedProcedure.use(({ ctx, next }) => {
    if (!allowedRoles.includes(ctx.session.user.role)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: `Requires one of: ${allowedRoles.join(", ")}`,
      });
    }

    return next({
      ctx,
    });
  });
}

export const studentProcedure = createRoleProcedure(["student", "admin"]);
export const workerProcedure = createRoleProcedure(["worker", "admin"]);
export const adminProcedure = createRoleProcedure(["admin"]);
