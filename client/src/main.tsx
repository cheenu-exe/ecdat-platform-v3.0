import { trpc } from "@/lib/trpc";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { supabase } from "@/lib/supabase";
import "./index.css";

function apiCode(error: unknown) {
  return (error as { data?: { code?: string } } | null)?.data?.code;
}
const queryClient = new QueryClient({ defaultOptions: {
  queries: { retry: (count,error) => count < 2 && !["UNAUTHORIZED","FORBIDDEN","BAD_REQUEST","NOT_FOUND","TOO_MANY_REQUESTS","PRECONDITION_FAILED"].includes(apiCode(error) ?? "") },
  mutations: { retry:false },
} });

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
    if (apiCode(error)==="UNAUTHORIZED" && JSON.stringify(event.query.queryKey[0]) !== '["auth","me"]') {
      void queryClient.invalidateQueries({queryKey:[["auth","me"]]});
    }
    console.error("[API Query Error]", apiCode(error) ?? "NETWORK");
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    if (apiCode(error)==="UNAUTHORIZED") void queryClient.invalidateQueries({queryKey:[["auth","me"]]});
    console.error("[API Mutation Error]", apiCode(error) ?? "NETWORK");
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
          ...(typeof AbortSignal.any === "function" && typeof AbortSignal.timeout === "function"
            ? {signal: AbortSignal.any([...(init?.signal ? [init.signal] : []), AbortSignal.timeout(185000)])}
            : {}),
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
