import { getDb } from "../db";
import { ecdatScans } from "../../drizzle/schema";
import { z } from "zod";
import { notifyOwner } from "./notification";
import { adminProcedure, publicProcedure, router } from "./trpc";

export const systemRouter = router({
  health: publicProcedure
    .input(
      z.object({
        timestamp: z.number().min(0, "timestamp cannot be negative"),
      })
    )
    .query(async () => {
      try {
        const db = await getDb();
        if (!db) return { ok: false };
        // A successful empty read is healthy. Never include scan data in the response.
        await db.select({ scanKey: ecdatScans.scanKey }).from(ecdatScans).limit(1);
        return { ok: true };
      } catch {
        return { ok: false };
      }
    }),

  notifyOwner: adminProcedure
    .input(
      z.object({
        title: z.string().min(1, "title is required"),
        content: z.string().min(1, "content is required"),
      })
    )
    .mutation(async ({ input }) => {
      const delivered = await notifyOwner(input);
      return {
        success: delivered,
      } as const;
    }),
});
