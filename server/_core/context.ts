import { createClient } from "@supabase/supabase-js";
import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { getUserByOpenId, upsertUser } from "../db";
import { ENV } from "./env";

export type AuthIssue = "AUTH_CONFIG" | "AUTH_TOKEN" | "AUTH_SERVICE" | "DB_CONFIG" | "DB_SCHEMA" | "DB_CREDENTIALS" | "DB_CONNECTION" | "DB_PROFILE";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
  authIssue?: AuthIssue;
};

function makeAuthClient() {
  if (!ENV.supabaseUrl || !ENV.supabasePublishableKey) return null;
  try {
    return createClient(ENV.supabaseUrl, ENV.supabasePublishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  } catch {
    console.error("[Auth] Invalid Supabase configuration");
    return null;
  }
}

const authClient = makeAuthClient();

function classifyDatabaseError(error: unknown): AuthIssue {
  // Drizzle often wraps the driver error in a cause. Do not log its raw
  // message, SQL parameters, connection URI, or user information.
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const err = current as { code?: unknown; cause?: unknown };
    if (err.code === "42P01" || err.code === "42703" || err.code === "42883") return "DB_SCHEMA";
    if (err.code === "28P01" || err.code === "28000" || err.code === "42501") return "DB_CREDENTIALS";
    if (typeof err.code === "string" && (err.code.startsWith("08") || ["ENOTFOUND", "ECONNREFUSED", "ETIMEDOUT", "CONNECT_TIMEOUT", "ECONNRESET"].includes(err.code))) return "DB_CONNECTION";
    current = err.cause;
  }
  return "DB_PROFILE";
}

export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  const base = { req: opts.req, res: opts.res, user: null };
  const bearer = opts.req.headers.authorization?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
  if (!bearer) return base;
  const fail = (authIssue: AuthIssue): TrpcContext => {
    console.warn("[Auth]", authIssue);
    return { ...base, authIssue };
  };
  if (!authClient) return fail("AUTH_CONFIG");

  let identity;
  try {
    const { data, error } = await authClient.auth.getUser(bearer);
    if (error) {
      const status = (error as { status?: number }).status;
      return fail(status === 401 || status === 403 || status === 400 ? "AUTH_TOKEN" : "AUTH_SERVICE");
    }
    identity = data.user;
    if (!identity) return fail("AUTH_TOKEN");
  } catch {
    return fail("AUTH_SERVICE");
  }

  // Never admit a user without a verified, persisted profile.
  if (!/^postgres(?:ql)?:\/\//.test(ENV.databaseUrl ?? "")) return fail("DB_CONFIG");
  try {
    const existing = await getUserByOpenId(identity.id);
    const name = typeof identity.user_metadata?.full_name === "string"
      ? identity.user_metadata.full_name
      : typeof identity.user_metadata?.name === "string" ? identity.user_metadata.name : null;
    const email = identity.email ?? null;
    const admin = Boolean(ENV.adminEmail && identity.email_confirmed_at && email &&
      email.toLowerCase() === ENV.adminEmail.trim().toLowerCase());
    const role = admin ? "admin" : "user";
    const stale = !existing || Date.now() - existing.lastSignedIn.getTime() > 5 * 60_000;
    if (!existing || stale || existing.name !== name || existing.email !== email || existing.role !== role) {
      await upsertUser({ openId: identity.id, name, email, loginMethod: "google", role, lastSignedIn: new Date() });
      const user = await getUserByOpenId(identity.id);
      return user ? { ...base, user } : fail("DB_PROFILE");
    }
    return { ...base, user: existing };
  } catch (error) {
    return fail(classifyDatabaseError(error));
  }
}
