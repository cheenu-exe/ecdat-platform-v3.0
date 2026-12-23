import { createClient } from "@supabase/supabase-js";
import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { getUserByOpenId, upsertUser } from "../db";
import { ENV } from "./env";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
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

export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  let user: User | null = null;
  const bearer = opts.req.headers.authorization?.match(/^Bearer\s+([^\s]+)$/i)?.[1];
  if (authClient && bearer) {
    // Validate the token against the configured Supabase project, not client claims.
    try {
      const { data, error } = await authClient.auth.getUser(bearer);
      const identity = data.user;
      if (!error && identity) {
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
          user = await getUserByOpenId(identity.id) ?? null;
        } else {
          user = existing;
        }
      }
    } catch {
      // Fail closed on auth/database errors; public demo remains accessible.
      console.error("[Auth] Supabase user verification or profile lookup failed");
    }
  }
  return { req: opts.req, res: opts.res, user };
}
