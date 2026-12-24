import { getDb } from "../db";
import { ecdatScans, ecdatLabJobs } from "../../drizzle/schema";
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

  diagnostics: adminProcedure.query(async () => {
    const probe = async (url: string, headers: Record<string, string> = {}) => {
      try {
        const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(4000) });
        await response.body?.cancel();
        return response.ok ? "reachable" : "HTTP " + response.status;
      } catch { return "unreachable"; }
    };
    const table = async (lab: boolean) => {
      try {
        const db = await getDb();
        if (!db) return "unconfigured";
        if (lab) await db.select({ id: ecdatLabJobs.id }).from(ecdatLabJobs).limit(1);
        else await db.select({ id: ecdatScans.id }).from(ecdatScans).limit(1);
        return "readable";
      } catch { return "unavailable"; }
    };
    const key = process.env.GEMINI_API_KEY?.trim();
    const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
    const [database, jobs, github, gemini] = await Promise.all([
      table(false), table(true), probe("https://api.github.com/", {"User-Agent":"ECDAT-service-check"}),
      !key ? "unconfigured" : !/^gemini-[a-z0-9.-]+$/i.test(model) ? "invalid model" :
        probe("https://generativelanguage.googleapis.com/v1beta/models/" + model, {"x-goog-api-key":key}),
    ]);
    return { database, jobs, github, gemini, lab: process.env.ECDAT_LAB_ENABLED === "true" ? "enabled" : "disabled" };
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
