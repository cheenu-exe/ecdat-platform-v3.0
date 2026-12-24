import { configurationReview } from "../../shared/labEligibility";
import { invokeOpenRouterAnalyst } from "../_core/openrouter";
import { randomUUID } from "node:crypto";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { ecdatLabJobs, users } from "../../drizzle/schema";
import type { User } from "../../drizzle/schema";
import { compareLabScans, labStages, nextLabStage, type LabRecord, type LabStage } from "../../shared/remediationEngine";
import { protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import { getScanDetail } from "../ecdat";
import { parsePublicGitHubRepository } from "../scanners/repositoryScanner";
import { allowedPatchPath } from "./patchPolicy";
import { manualProposalSchema, prepareProposal, ruleForJob, type ManualProposal } from "./proposal";
import { compileMigrationTasks, hasBlockingMigrationTasks } from "./compiler";
import { readSource, replayPatch, scanCopy, validateCopy, withSandbox } from "./sandbox";
import { LabFailure } from "./failure";
import { LAB_DRAFT_LIMIT, LAB_EXECUTION_LIMIT, LAB_WINDOW_MS, recentExecutionAttempts, executionBudget, countsAsExecution } from "./quota";

const uid = () => randomUUID().replaceAll("-","");
const ref = z.object({scanKey:z.string().min(1).max(32),findingKey:z.string().min(1).max(48)});
function availability(user:User) {
  if (process.env.ECDAT_LAB_ENABLED !== "true") return "Execution lab is disabled. Configure the execution service and enable ECDAT_LAB_ENABLED.";
  if (user.role !== "admin") return "The execution lab is currently limited to the verified workspace administrator.";
  return null;
}
async function dbRequired(user:User) {
  const reason = availability(user);
  if (reason) throw new TRPCError({code:"PRECONDITION_FAILED",message:reason});
  const db=await getDb();
  if (!db) throw new TRPCError({code:"PRECONDITION_FAILED",message:"Database unavailable."});
  return db;
}
const safeJob = (job:typeof ecdatLabJobs.$inferSelect) => ({id:job.id,busy:job.busy && Date.now()-job.updatedAt.getTime()<300_000,updatedAt:job.updatedAt.toISOString(),interrupted:job.busy && Date.now()-job.updatedAt.getTime()>=300_000,state:job.state,deterministicAvailable:Boolean(ruleForJob(job.state)) && !hasBlockingMigrationTasks(job.state.migrationTasks??[])});
async function executeStage(state:LabRecord,stage:LabStage,allowAI = false,manual?:ManualProposal) {
  switch(stage) {
    case "clone":
      await withSandbox(state,async s => {
        state.baseline=await scanCopy(s,state);
        if (!state.baseline.findings.some(f=>f.findingKey===state.targetKey && f.quantumVulnerable)) throw new LabFailure("Baseline detection", "The original finding was not reproduced at the saved revision. Create a fresh repository assessment.");
        state.source=await readSource(s,state.targetPath);
        if (state.source.length>30_000) throw new LabFailure("Source limit", "Selected source exceeds the 30,000-character proposal limit.");
        const pkg=await s.runCommand("git",["ls-tree","HEAD","package.json"]);
        if (/^100(?:644|755) blob /m.test(await pkg.stdout())) {
          const manifest=JSON.parse(await readSource(s,"package.json"));
          state.manifest=JSON.stringify({dependencies:manifest.dependencies,devDependencies:manifest.devDependencies,engines:manifest.engines}).slice(0,5000);
        }
        if (state.strategy) {
          const relatedSources=await Promise.all(state.baseline.files.filter(path=>path!==state.targetPath).map(async path=>({
            path,
            source:await readSource(s,path),
          })));
          state.migrationTasks=compileMigrationTasks({
            path:state.targetPath,
            source:state.source,
            manifest:state.manifest,
            strategy:state.strategy,
            relatedSources,
            scopeIncomplete:state.baseline.incomplete,
          });
        }
      });break;
    case "plan":
      if (!state.baseline || !state.strategy) throw new LabFailure("Strategy", "A reproduced baseline and a saved Migration Planner strategy are required.");
      state.strategy.approved=true;
      break;
    case "recommend":
      await prepareProposal(state,{allowAI,manual});
      break;
    case "patch":
      if (!state.strategy?.approved || !state.patch || !state.patchSource) throw new LabFailure("Patch approval", "An approved strategy and a reviewed proposal are required.");
      state.approved=true;
      state.diff=await withSandbox(state,s=>replayPatch(s,state));break;
    case "build":
      state.commands=[];
      await withSandbox(state,async s=>{await replayPatch(s,state);await validateCopy(s,state);});
      if(!state.buildOk || !state.testsOk || !state.dependencyOk) {
        throw new LabFailure("Build validation","Build, dependency or test evidence is missing. Review the command results. Retry only after resolving the reported problem.");
      }
      break;
    case "rescan":
      if(!state.baseline) throw new Error("Baseline required.");
      state.after=await withSandbox(state,async s=>{await replayPatch(s,state);return scanCopy(s,state,state.baseline);});break;
    case "verify":
      if(!state.baseline||!state.after) throw new Error("Both scans required.");
      state.comparison=compareLabScans(state.baseline,state.after,state.targetKey,state.buildOk===true&&state.testsOk===true&&state.dependencyOk===true);break;
    default:throw new Error("Invalid stage.");
  }
  state.stage=stage;
}
export const labRouter=router({
  checkGeneration:protectedProcedure.mutation(async({ctx})=>{
    await dbRequired(ctx.user);
    const output=await invokeOpenRouterAnalyst("This is a format check. Echo the supplied JSON object unchanged.",[
      {role:"user",content:JSON.stringify({before:"alpha",after:"beta",rationale:"format check",caveats:"fixture"})}
    ],fetch,true);
    const result=JSON.parse(output);
    if(result.before!=="alpha"||result.after!=="beta") throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"The response failed the format check."});
    return {checkedAt:new Date().toISOString()};
  }),
  status:protectedProcedure.query(async ({ctx})=>{
    const message=availability(ctx.user);
    if(message)return {enabled:false,message,aiAvailable:false};
    try {const db=await dbRequired(ctx.user);await db.select({id:ecdatLabJobs.id}).from(ecdatLabJobs).limit(1);return {enabled:true,message:null,aiAvailable:Boolean(process.env.OPENROUTER_API_KEY?.trim())};}
    catch{return {enabled:false,message:"Lab database unavailable. Apply the remediation lab migration in Supabase.",aiAvailable:false};}
  }),
  current:protectedProcedure.input(ref).query(async({ctx,input})=>{
    const db=await dbRequired(ctx.user);
    const [job]=await db.select().from(ecdatLabJobs).where(and(eq(ecdatLabJobs.userId,ctx.user.id),eq(ecdatLabJobs.scanKey,input.scanKey),eq(ecdatLabJobs.findingKey,input.findingKey))).orderBy(desc(ecdatLabJobs.createdAt)).limit(1);
    return job?safeJob(job):null;
  }),
  start:protectedProcedure.input(ref.extend({consent:z.literal(true)})).mutation(async({ctx,input})=>{
    const db=await dbRequired(ctx.user);
    const detail=await getScanDetail(ctx.user.id,input.scanKey);
    const finding=detail.findings.find(f=>f.findingKey===input.findingKey);
    const commit=detail.assumptions.find(a=>a.assumptionKey==="repository-commit")?.value;
    const config=!!finding && configurationReview(detail.scan.scenario!=="repository-static",finding,commit);
    if(detail.scan.scenario!=="repository-static"||!detail.scan.repositoryUrl||!commit||!/^[a-f0-9]{40}$/i.test(commit)||!finding||(!config && (!finding.quantumVulnerable||!allowedPatchPath(finding.assetName)))) throw new TRPCError({code:"BAD_REQUEST",message:"Select a quantum-vulnerable regular source finding from a pinned public repository scan."});
    const planned=config ? {kind:"review",target:"Review NGINX transport configuration",rationale:"Verify the pinned configuration before manual review.",validationGates:["Review the configuration in its target environment"]} : detail.migrationStrategies.find(item=>item.findingKey===finding.findingKey);
    if(!planned || planned.kind==="monitor") throw new TRPCError({code:"PRECONDITION_FAILED",message:"No actionable migration strategy is available for this finding."});
    const plannedStrategy={target:planned.target,rationale:planned.rationale,validationGates:planned.validationGates,source:"pqc-guidance" as const};
    const repository=parsePublicGitHubRepository(detail.scan.repositoryUrl).canonicalUrl;
    return db.transaction(async tx=>{
      await tx.select({id:users.id}).from(users).where(eq(users.id,ctx.user.id)).for("update");
      const [existing]=await tx.select().from(ecdatLabJobs).where(and(eq(ecdatLabJobs.userId,ctx.user.id),eq(ecdatLabJobs.scanKey,input.scanKey),eq(ecdatLabJobs.findingKey,input.findingKey))).orderBy(desc(ecdatLabJobs.createdAt)).limit(1);
      if(existing)return safeJob(existing);
      const jobs=await tx.select({id:ecdatLabJobs.id}).from(ecdatLabJobs).where(and(eq(ecdatLabJobs.userId,ctx.user.id),gte(ecdatLabJobs.createdAt,new Date(Date.now()-LAB_WINDOW_MS))));
      if(jobs.length>=LAB_DRAFT_LIMIT)throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Saved-job limit: 30 new drafts per rolling 24 hours. You can still resume an existing job."});
      const [job]=await tx.insert(ecdatLabJobs).values({id:uid(),userId:ctx.user.id,scanKey:input.scanKey,findingKey:input.findingKey,state:{configurationReview:config,repository,commit,targetPath:finding.assetName,targetKey:finding.findingKey,stage:"select",strategy:{...plannedStrategy,approved:false},commands:[],attempts:0}}).returning();
      return safeJob(job!);
    });
  }),
  advance:protectedProcedure.input(z.object({jobId:z.string().length(32),stage:z.enum(labStages),approve:z.boolean().optional(),allowAI:z.boolean().optional(),manual:manualProposalSchema.optional(),strategyTarget:z.string().max(1000).optional()})).mutation(async({ctx,input})=>{
    const db=await dbRequired(ctx.user);
    const lease=uid();
    const owned=and(eq(ecdatLabJobs.id,input.jobId),eq(ecdatLabJobs.userId,ctx.user.id));
    const [claimed]=await db.transaction(async tx=>{
      await tx.select({id:users.id}).from(users).where(eq(users.id,ctx.user.id)).for("update");
      const [job]=await tx.select().from(ecdatLabJobs).where(owned).for("update");
      if(!job)throw new TRPCError({code:"NOT_FOUND"});
      if(job.state.configurationReview && input.stage!=="clone") throw new TRPCError({code:"BAD_REQUEST",message:"Configuration review jobs cannot apply source patches."});
      if(nextLabStage(job.state.stage)!==input.stage || ((input.stage==="plan" || input.stage==="patch") && input.approve!==true))throw new TRPCError({code:"BAD_REQUEST",message:"Complete the preceding stage and explicitly approve the migration strategy or exact patch."});
      const attempts = job.state.executionVersion===2 ? (job.state.attempts??0) : job.state.stage==="select" || job.state.stage==="clone" ? 0 : (job.state.attempts??0);
      if(attempts>=14)throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"This job has reached its safety limit of 14 actions. Review the previous error before starting a new assessment."});
      const active=await tx.select({id:ecdatLabJobs.id}).from(ecdatLabJobs).where(and(eq(ecdatLabJobs.userId,ctx.user.id),eq(ecdatLabJobs.busy,true),gte(ecdatLabJobs.updatedAt,new Date(Date.now()-300000))));
      if(active.length)throw new TRPCError({code:"CONFLICT",message:"A lab action is already running."});
      const now=Date.now();
      const executionAttemptsAt=recentExecutionAttempts(job.state.executionAttemptsAt,now);
      if(countsAsExecution(input.stage)){
        // The same owner lock serializes claims across all findings and scans.
        // Count attempts before execution, including failures and timeouts.
        const recent=await tx.select({timestamps:sql<number[] | null>`${ecdatLabJobs.state}->'executionAttemptsAt'`}).from(ecdatLabJobs).where(and(eq(ecdatLabJobs.userId,ctx.user.id),gte(ecdatLabJobs.updatedAt,new Date(now-LAB_WINDOW_MS))));
        const budget=executionBudget(recent.map(row=>row.timestamps),now);
        if(budget.used>=LAB_EXECUTION_LIMIT)throw new TRPCError({code:"TOO_MANY_REQUESTS",message:"Execution allowance used ("+LAB_EXECUTION_LIMIT+" actions in a rolling 24 hours). Retry after "+new Date(budget.retryAt!).toISOString()+". Saved jobs remain available."});
        executionAttemptsAt.push(now);
      }
      return tx.update(ecdatLabJobs).set({busy:true,lease,updatedAt:new Date(now),state:{...job.state,activity:[...(job.state.activity??[]),{stage:input.stage,at:new Date(now).toISOString(),result:"started" as const,actor:ctx.user.id,approval:input.approve ? (input.stage==="plan"?"strategy" as const:input.stage==="patch"?"patch" as const:undefined):undefined}],executionVersion:2,attempts:attempts+1,executionAttemptsAt}}).where(owned).returning();
    });
    const state=structuredClone(claimed!.state);
    delete state.error;
    delete state.errorStep;
    try {
      {
        const detail=await getScanDetail(ctx.user.id,claimed!.scanKey);
        const finding=detail.findings.find(f=>f.findingKey===claimed!.findingKey);
        const strategy=detail.migrationStrategies.find(r=>r.findingKey===claimed!.findingKey);
        const planner=detail.migrationPlan.find(p=>p.findingKey===claimed!.findingKey && p.status==="In Progress");
        if (state.configurationReview) {
          if(!finding || !planner || !configurationReview(detail.scan.scenario!=="repository-static",finding,state.commit) || state.targetPath!==finding.assetName || input.stage!=="clone")
            throw new LabFailure("Configuration review","Mark this pinned configuration finding In Progress before verifying it.");
          await withSandbox(state,async sandbox=>{
            const tree=await sandbox.runCommand("git",["ls-tree","HEAD","--",state.targetPath]);
            const match=/^100(?:644|755) blob ([a-f0-9]{40})\t([^\n]+)\n?$/.exec(await tree.stdout());
            if(tree.exitCode || !match || match[2]!==state.targetPath) throw new LabFailure("Configuration review","The pinned revision does not contain the selected regular file.");
            state.verifiedBlob=match[1];
          });
          state.stage="clone";
        } else {
        if (!finding || !strategy || strategy.kind==="monitor" || !planner) throw new LabFailure("Migration Planner", "Mark this finding In Progress in the Migration Planner before continuing the lab.");
        if(input.stage!=="clone" && input.stage!=="plan" && (!state.strategy?.approved || state.strategy.target!==strategy.target)) {
          throw new LabFailure("Strategy changed","The approved target no longer matches the planner. Stop and review the saved plan.");
        }
        if(input.stage==="clone" || input.stage==="plan") state.strategy={target:strategy.target,rationale:strategy.rationale,validationGates:strategy.validationGates,source:"pqc-guidance",approved:false};
        if(input.stage==="plan" && input.strategyTarget!==strategy.target) throw new LabFailure("Strategy changed", "Review the current migration candidate and approve it again.");
        }
      }
      if(!state.configurationReview) await executeStage(state,input.stage,input.stage==="recommend" && !input.manual && input.allowAI===true && !ruleForJob(state),input.manual);
    }
    catch(error){
      // Do not return provider diagnostics, paths, credentials or SQL.
      state.errorStep=error instanceof LabFailure?error.step:input.stage;
      state.error=error instanceof LabFailure || error instanceof TRPCError?error.message:({clone:"Clone or baseline failed. Check the pinned revision, supported source limits and Sandbox configuration.",recommend:"No valid single-file proposal was generated. Review the source fragment or use a manual proposal.",patch:"Approved patch could not be applied and verified.",build:"Build environment failed or timed out. Retry when Sandbox is available.",rescan:"Patched-source rescan failed.",verify:"Comparison could not be completed.",select:"Invalid action.",plan:"Migration strategy could not be approved."}[input.stage]);
      console.warn("[RemediationLab]", {stage:input.stage, step:state.errorStep, errorType:error instanceof LabFailure?"LabFailure":error instanceof TRPCError?error.code:"Unexpected"});
      state.stage=claimed!.state.stage;
      if(input.stage==="clone"){delete state.baseline;delete state.source;delete state.manifest;}
      if(input.stage==="patch"){state.approved=false;delete state.diff;}
    }
    state.activity=[...(state.activity??[]),{stage:input.stage,at:new Date().toISOString(),result:state.error?"failed":"completed",actor:ctx.user.id}];
    const [saved]=await db.update(ecdatLabJobs).set({state,busy:false,lease:null,updatedAt:new Date()}).where(and(owned,eq(ecdatLabJobs.lease,lease))).returning();
    if(!saved)throw new TRPCError({code:"CONFLICT",message:"Lab action expired. Reload the job."});
    return safeJob(saved);
  }),
});
