import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  upsertUser: vi.fn(),
  getUserByOpenId: vi.fn(),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getUser: mocks.getUser } }) }));
vi.mock("../db", () => ({ upsertUser: mocks.upsertUser, getUserByOpenId: mocks.getUserByOpenId }));
vi.mock("./env", () => ({ ENV: { supabaseUrl: "https://example.supabase.co", supabasePublishableKey: "publishable", adminEmail: "admin@example.com", databaseUrl: "postgresql://test:placeholder@localhost/postgres" } }));
import { createContext } from "./context";

const options = (authorization?: string) => ({ req: { headers: { authorization } }, res: {} }) as CreateExpressContextOptions;
const identity = { id: "test-user-id", email: "user@example.com", user_metadata: { full_name: "Test User" } };
const profile = { id: 1, openId: identity.id, name: "Test User", email: identity.email, role: "user", lastSignedIn: new Date() };

describe("Supabase authentication", () => {
  beforeEach(() => vi.resetAllMocks());
  it("allows anonymous identity checks without contacting Supabase", async () => {
    expect((await createContext(options())).user).toBeNull();
    expect(mocks.getUser).not.toHaveBeenCalled();
  });
  it("rejects invalid bearer tokens", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null }, error: new Error("invalid") });
    expect((await createContext(options("Bearer invalid-token"))).user).toBeNull();
    expect(mocks.upsertUser).not.toHaveBeenCalled();
  });
  it("creates a profile using a verified identity", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: identity }, error: null });
    mocks.getUserByOpenId.mockResolvedValueOnce(undefined).mockResolvedValueOnce(profile);
    expect((await createContext(options("Bearer verified-token"))).user).toEqual(profile);
    expect(mocks.getUser).toHaveBeenCalledWith("verified-token");
    expect(mocks.upsertUser).toHaveBeenCalledWith(expect.objectContaining({ openId: identity.id, role: "user", name: "Test User" }));
  });
  it("does not grant admin to an unverified email", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: { ...identity, email: "admin@example.com" } }, error: null });
    mocks.getUserByOpenId.mockResolvedValue(undefined);
    await createContext(options("Bearer token"));
    expect(mocks.upsertUser).toHaveBeenCalledWith(expect.objectContaining({ role: "user" }));
  });
  it("reports missing schema without exposing driver details", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: identity }, error: null });
    mocks.getUserByOpenId.mockRejectedValue({ cause: { code: "42P01", message: "sensitive driver details" } });
    const ctx = await createContext(options("Bearer token"));
    expect(ctx).toMatchObject({ user: null, authIssue: "DB_SCHEMA" });
    expect(JSON.stringify(ctx)).not.toContain("sensitive driver details");
  });
  it("fails closed if the profile database is unavailable", async () => {
    mocks.getUser.mockResolvedValue({ data: { user: identity }, error: null });
    mocks.getUserByOpenId.mockRejectedValue(new Error("database unavailable"));
    expect(await createContext(options("Bearer token"))).toMatchObject({ user: null, authIssue: "DB_PROFILE" });
  });
});
