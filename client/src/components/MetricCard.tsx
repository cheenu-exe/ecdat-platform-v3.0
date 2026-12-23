import type { LucideIcon } from "lucide-react";

type MetricTone = "cyan" | "rose" | "amber" | "emerald" | "violet";

const tones: Record<MetricTone, { icon: string; accent: string }> = {
  cyan: { icon: "bg-cyan-400/10 text-cyan-300 dark:bg-cyan-300/10 dark:text-cyan-200", accent: "bg-cyan-500 dark:bg-cyan-300" },
  rose: { icon: "bg-rose-500/10 text-rose-600 dark:bg-rose-300/10 dark:text-rose-200", accent: "bg-rose-500 dark:bg-rose-300" },
  amber: { icon: "bg-amber-500/10 text-amber-700 dark:bg-amber-200/10 dark:text-amber-100", accent: "bg-amber-500 dark:bg-amber-200" },
  emerald: { icon: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-300/10 dark:text-emerald-200", accent: "bg-emerald-500 dark:bg-emerald-300" },
  violet: { icon: "bg-violet-500/10 text-violet-700 dark:bg-violet-300/10 dark:text-violet-200", accent: "bg-violet-500 dark:bg-violet-300" },
};

export function MetricCard({
  label,
  value,
  note,
  icon: Icon,
  tone = "cyan",
  onClick,
}: {
  label: string;
  value: string | number;
  note: string;
  icon: LucideIcon;
  tone?: MetricTone;
  onClick?: () => void;
}) {
  const palette = tones[tone];
  const content = (
    <>
      <span aria-hidden="true" className={`absolute inset-y-4 left-0 w-1 rounded-r-full ${palette.accent} opacity-80`} />
      <div className="flex items-start justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">{label}</p>
        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${palette.icon}`}>
          <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-4 break-words font-display text-3xl font-semibold leading-none tracking-[-0.045em] text-slate-950 dark:text-white">{value}</p>
      <p className="mt-2 min-h-5 text-xs leading-5 text-slate-500 dark:text-slate-400">{note}</p>
      {onClick ? <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">View evidence <span aria-hidden="true">→</span></span> : null}
    </>
  );

  const className = [
    "group relative min-w-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-4 text-left shadow-sm shadow-slate-950/[0.035]",
    "dark:border-white/10 dark:bg-[#171719] dark:shadow-black/20 sm:p-5",
    onClick ? "cursor-pointer transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#fc4c1f] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:hover:border-[#fc4c1f]/50 dark:focus-visible:ring-offset-[#060606]" : "",
  ].join(" ");

  return onClick ? (
    <button type="button" onClick={onClick} className={className} aria-label={`${label}: ${value}. ${note}. View evidence.`}>
      {content}
    </button>
  ) : (
    <article className={className}>{content}</article>
  );
}
