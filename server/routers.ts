import { labRouter } from "./lab/router";
import { COOKIE_NAME } from "@shared/const";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { createRepositoryStaticScan, createScenarioRun, getExportPayload, getScanDetail, listUserScans, saveMoscaAssumptions, updateMigrationPlan } from "./ecdat";
import { buildCryptoAnalystPrompt, parseCopilotReply } from "./ecdatCopilot";
import { buildSeededPreviewExport } from "./ecdatPreviewExport";
import { getSeededScenario, scenarioCatalog, scenarioIds } from "./ecdatSeed";
import { invokeOpenRouterAnalyst } from "./_core/openrouter";
import { RepositoryScanError } from "./scanners/repositoryScanner";

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  lab: labRouter,
  auth: router({
    me: publicProcedure.query(({ ctx }) => {
      if (ctx.authIssue) {
        throw new TRPCError({
          code: ctx.authIssue === "AUTH_TOKEN" ? "UNAUTHORIZED" : "PRECONDITION_FAILED",
          message: ctx.authIssue,
        });
      }
      return ctx.user;
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  ecdat: router({
    scenarioCatalog: protectedProcedure.query(() =>
      scenarioCatalog.map(({ findings, recommendations, relationships, waves, ...scenario }) => ({
        ...scenario,
        sampledFindingCount: findings.length,
      }))
    ),
    preview: protectedProcedure
      .input(z.object({ scenario: z.enum(scenarioIds) }).optional())
      .query(({ input }) => getSeededScenario(input?.scenario ?? "python-web")),
    previewExport: protectedProcedure
      .input(z.object({ scenario: z.enum(scenarioIds) }).optional())
      .query(({ input }) => buildSeededPreviewExport(getSeededScenario(input?.scenario ?? "python-web"))),
    runDemo: protectedProcedure
      .input(z.object({ scenario: z.enum(scenarioIds), repositoryUrl: z.string().url().optional() }))
      .mutation(({ ctx, input }) => createScenarioRun(ctx.user.id, input.scenario, input.repositoryUrl)),
    scanRepository: protectedProcedure
      .input(z.object({ repositoryUrl: z.string().url().max(500) }))
      .mutation(async ({ ctx, input }) => {
        try {
          const detail = await createRepositoryStaticScan(ctx.user.id, input.repositoryUrl);
          return { status: "completed" as const, detail };
        } catch (error) {
          if (error instanceof RepositoryScanError) {
            return { status: "unavailable" as const, message: error.code === "access" ? "That public GitHub repository could not be read. Check that the repository exists and is publicly accessible." : error.message };
          }
          if (error instanceof Error && error.message.startsWith("No supported cryptographic source")) {
            return { status: "unavailable" as const, message: error.message };
          }
          throw error;
        }
      }),
    scans: protectedProcedure.query(({ ctx }) => listUserScans(ctx.user.id)),
    detail: protectedProcedure
      .input(z.object({ scanKey: z.string().min(1) }))
      .query(({ ctx, input }) => getScanDetail(ctx.user.id, input.scanKey)),
    saveMoscaAssumptions: protectedProcedure
      .input(
        z.object({
          scanKey: z.string().min(1),
          dataLifetimeYears: z.number().min(1).max(100),
          migrationMonths: z.number().min(1).max(120),
          crqcHorizonYears: z.number().min(1).max(100),
        })
      )
      .mutation(({ ctx, input }) => saveMoscaAssumptions(ctx.user.id, input)),
    updateMigrationPlan: protectedProcedure
      .input(z.discriminatedUnion("clear", [z.object({ scanKey: z.string().min(1).max(32), clear: z.literal(true) }), z.object({ scanKey: z.string().min(1).max(32), clear: z.literal(false), findingKey: z.string().min(1).max(48), status: z.enum(["Planned", "In Progress", "Complete", "Dismissed", "Remove"]) })]))
      .mutation(({ ctx, input }) => updateMigrationPlan(ctx.user.id, input)),
    export: protectedProcedure
      .input(z.object({ scanKey: z.string().min(1) }))
      .query(({ ctx, input }) => getExportPayload(ctx.user.id, input.scanKey)),
    chat: protectedProcedure
      .input(z.object({
        scanKey: z.string().min(1),
        findingKey: z.string().min(1).max(48).optional(),
        messages: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(1400) })).min(1).max(8),
      }))
      .mutation(async ({ ctx, input }) => {
        const detail = await getScanDetail(ctx.user.id, input.scanKey);
        const findingKeys = detail.findings.map(finding => finding.findingKey);
        if (input.findingKey && !findingKeys.includes(input.findingKey)) throw new TRPCError({ code: "NOT_FOUND", message: "Finding not found in this assessment." });
        const raw = await invokeOpenRouterAnalyst(buildCryptoAnalystPrompt(detail, input.findingKey), input.messages);
        return parseCopilotReply(raw, findingKeys);
      }),
  }),
});

export type AppRouter = typeof appRouter;
