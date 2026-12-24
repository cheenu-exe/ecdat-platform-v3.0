import { withinBudget } from "../requestBudget";
import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

const monitored = t.middleware(async ({ctx,path,type,next}) => {
  if (ctx.user && !withinBudget(ctx.user.id,path)) {
    throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Too many requests. Wait a minute before retrying."});
  }
  const start = Date.now();
  const result = await next();
  if(type==="mutation" || !result.ok) console.info(JSON.stringify({
    event:"ecdat.request",path,type,actor:ctx.user?.id,elapsedMs:Date.now()-start,
    result:result.ok?"ok":result.error.code,
  }));
  return result;
});
export const protectedProcedure = t.procedure.use(requireUser).use(monitored);

export const adminProcedure = t.procedure.use(monitored).use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);
