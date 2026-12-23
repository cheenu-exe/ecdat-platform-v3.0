import { trpc } from "@/lib/trpc";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { supabase } from "@/lib/supabase";
import "./index.css";

const queryClient = new QueryClient();

// Supabase synchronizes auth events across tabs. Reload on identity changes
// so protected query data is never reused by another signed-in account.
let lastIdentity: string | null | undefined;
supabase?.auth.onAuthStateChange((event, session) => {
  const identity = session?.user.id ?? null;
  if (event === "INITIAL_SESSION") {
    lastIdentity = identity;
    return;
  }
  if (lastIdentity !== undefined && identity !== lastIdentity) {
    window.location.replace(import.meta.env.BASE_URL);
  }
  lastIdentity = identity;
  if (event === "TOKEN_REFRESHED") {
    // Avoid calling Supabase methods inside its own auth event callback.
    setTimeout(() => void queryClient.invalidateQueries({ queryKey: [["auth", "me"]] }), 0);
  }
});


queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    console.error("[API Query Error]", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    console.error("[API Mutation Error]", error);
  }
});

const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: "/api/trpc",
      transformer: superjson,
      async headers() {
        const session = await supabase?.auth.getSession();
        const token = session?.data.session?.access_token;
        return token ? { Authorization: `Bearer ${token}` } : {};
      },
      fetch(input, init) {
        return globalThis.fetch(input, {
          ...(init ?? {}),
          credentials: "include",
        });
      },
    }),
  ],
});

createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={trpcClient} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </trpc.Provider>
);
