import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const guest: TrpcContext = { req: {headers: {}} as TrpcContext["req"], res: {} as TrpcContext["res"], user: null };
const member: TrpcContext = { ...guest, user: { id: 1, openId: "verified-user", name: "Test", email: "test@example.com", loginMethod: "google", role: "user", createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() } };

describe("Workspace authentication", () => {
  it("allows the anonymous identity check needed by sign-in", async () => {
    expect(await appRouter.createCaller(guest).auth.me()).toBeNull();
  });
  it("returns only a safe authentication failure code", async () => {
    const caller = appRouter.createCaller({ ...guest, authIssue: "DB_SCHEMA" });
    await expect(caller.auth.me()).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: "DB_SCHEMA" });
    await expect(caller.ecdat.scans()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("rejects anonymous requests to all previously public workspace endpoints", async () => {
    const caller = appRouter.createCaller(guest);
    await expect(caller.ecdat.scenarioCatalog()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.ecdat.preview({scenario: "python-web"})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.ecdat.previewExport({scenario: "python-web"})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.ecdat.scans()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.ecdat.updateMigrationPlan({scanKey: "owned-by-others", clear: true})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
  it("retains existing preview and export for signed-in accounts", async () => {
    const caller = appRouter.createCaller(member);
    expect(await caller.ecdat.scenarioCatalog()).not.toHaveLength(0);
    expect(await caller.ecdat.preview({scenario: "python-web"})).toHaveProperty("findings");
    expect(await caller.ecdat.previewExport({scenario: "python-web"})).toBeTruthy();
  });
});
