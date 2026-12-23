import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// PKCE protects the authorization-code exchange. The SDK manages session
// refresh and exchanges the callback code before getSession() resolves.
function makeClient() {
  if (!url || !key) return null;
  try {
    return createClient(url, key, {
      auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  } catch {
    console.error("[Auth] Invalid Supabase configuration");
    return null;
  }
}
export const supabase = makeClient();
