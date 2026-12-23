import { Button } from "@/components/ui/button";
import { AlertTriangle, LoaderCircle, SearchX } from "lucide-react";

export function WorkspaceState({ state, title, description, onRetry }: { state: "loading" | "error" | "empty"; title: string; description: string; onRetry?: () => void }) {
  const Icon = state === "loading" ? LoaderCircle : state === "error" ? AlertTriangle : SearchX;
  const stateLabel = state === "loading" ? "Loading workspace" : state === "error" ? "Workspace issue" : "No scan data";
  const nextStep = state === "empty"
    ? "Start a demo scan from Command Center to populate this workspace with sample cryptographic evidence."
    : state === "error"
      ? "Your saved scan has not been changed. Retry the request; if the issue continues, check the workspace connection."
      : "Loading the active scan, relationships, and generated guidance.";

  return (
    <section className="mx-auto grid min-h-[320px] max-w-2xl place-items-center px-4 py-8" aria-label={stateLabel}>
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm shadow-slate-950/[0.04] dark:border-white/10 dark:bg-[#171719] dark:shadow-black/20 sm:p-8" role="status" aria-live="polite">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-700 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200">
          <Icon className={`h-5 w-5 ${state === "loading" ? "animate-spin" : ""} ${state === "error" ? "text-rose-600 dark:text-rose-300" : ""}`} aria-hidden="true" />
        </div>
        <p className="mt-5 text-center text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">{stateLabel}</p>
        <h2 className="mt-2 text-center font-display text-xl font-semibold tracking-tight text-slate-950 dark:text-white">{title}</h2>
        <p className="mx-auto mt-2 max-w-lg text-center text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>
        {state === "loading" ? (
          <div className="mx-auto mt-6 flex max-w-xs gap-2" aria-hidden="true">
            <span className="h-1 flex-1 rounded-full bg-slate-200 dark:bg-white/10" />
            <span className="h-1 flex-1 rounded-full bg-slate-300 dark:bg-white/15" />
            <span className="h-1 flex-1 rounded-full bg-slate-200 dark:bg-white/10" />
          </div>
        ) : null}
        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-white/10 dark:bg-white/[0.025]">
          <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-slate-500 dark:text-slate-400">Recommended next step</p>
          <p className="mt-1.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{nextStep}</p>
        </div>
        {onRetry ? <div className="mt-5 flex justify-center"><Button variant="outline" onClick={onRetry}>Retry</Button></div> : null}
      </div>
    </section>
  );
}
