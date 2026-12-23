import { supabase } from "@/lib/supabase";
import { toast } from "sonner";

export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

export const startLogin = async () => {
  if (!supabase) {
    toast.error("Sign-in is not configured. Contact the workspace administrator.");
    return;
  }
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/" },
    });
    if (error) throw error;
  } catch {
    toast.error("Google sign-in could not be started. Please try again.");
  }
};
