import { useMemo, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { EcdatHeader } from "@/components/EcdatHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { startLogin } from "@/const";
import { useActiveEcdatScan } from "@/hooks/useActiveEcdatScan";
import { type ScenarioId } from "@/lib/ecdatUi";
import { isStaticDeployment } from "@/lib/staticDemo";
import { staticScenarioCatalog } from "@/lib/staticDemoData";
import { trpc } from "@/lib/trpc";
import { Activity, ArrowRight, Clock3, GitBranch, History, LoaderCircle, Play, ScanSearch, ShieldAlert } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";

export default function Home() {
  const [scenario, setScenario] = useState<ScenarioId>("python-web");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [scanError, setScanError] = useState("");
  const [showNewScan, setShowNewScan] = useState(false);
  const { isAuthenticated, loading: authLoading } = useAuth();
  const active = useActiveEcdatScan();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const { data: remoteCatalog = [] } = trpc.ecdat.scenarioCatalog.useQuery(undefined, { enabled: !isStaticDeployment && isAuthenticated });
  const catalog = isStaticDeployment ? staticScenarioCatalog : remoteCatalog;
  const scenarios = useMemo(() => catalog, [catalog]);
  const recent = active.recentScans.slice(0, 5);
  const onScanSaved = async (detail: { scan: { scanKey: string } }) => {
    window.localStorage.setItem("ecdat-last-scan", detail.scan.scanKey);
    await utils.ecdat.scans.invalidate();
    await utils.ecdat.detail.invalidate();
    toast.success("Scan saved to your history.");
    setLocation("/inventory");
  };
  const demo = trpc.ecdat.runDemo.useMutation({ onSuccess: onScanSaved, onError: error => setScanError(error.message) });
  const repository = trpc.ecdat.scanRepository.useMutation({
    onSuccess: result => result.status === "completed" ? void onScanSaved(result.detail) : setScanError(result.message),
    onError: error => setScanError(error.message),
  });
  const busy = demo.isPending || repository.isPending;
  const hasUrl = repositoryUrl.trim().length > 0;
  const validRepository = /^https:\/\/github\.com\/[^/]+\/[^/]+\/?$/i.test(repositoryUrl.trim());
  const activity = [
    ...(active.repositoryOutcome?.coverageIncomplete ? [{ tone: "warning", title: "Discovery coverage is incomplete", detail: "Review the inspected scope before relying on the assessment." }] : []),
    ...(active.hndlCount > 0 ? [{ tone: "warning", title: "Potential HNDL signals need review", detail: `${active.hndlCount} findings qualify under the current planning inputs.` }] : []),
    ...(active.recommendations.length > 0 ? [{ tone: "signal", title: "Migration candidates available", detail: `${active.recommendations.length} candidate paths generated from observed findings.` }] : []),
    ...(active.totalAssets > 0 ? [{ tone: "success", title: "Saved scan context active", detail: `${active.displayName} · ${active.totalAssets} observed assets · ${active.findings.length} findings` }] : []),
  ].slice(0, 3);

  function startScan() {
    if (!isAuthenticated) return startLogin();
    setScanError("");
    if (hasUrl) {
      if (!validRepository) return setScanError("Enter a public GitHub repository URL in the format https://github.com/owner/repository.");
      repository.mutate({ repositoryUrl: repositoryUrl.trim() });
      return;
    }
    demo.mutate({ scenario });
  }

  function reopen(scanKey: string) {
    window.localStorage.setItem("ecdat-last-scan", scanKey);
    setLocation("/inventory");
  }

  if (active.isLoading && !active.recentScans.length) {
    return <div className="mx-auto max-w-6xl"><EcdatHeader eyebrow="Enterprise cryptographic discovery & analysis" title="Command Center" description="Your saved cryptographic assessments and current workspace." /><div className="mt-5 rounded-xl border border-white/10 bg-[#171719] p-5 text-sm text-slate-400">Loading your workspace…</div></div>;
  }

  return <div className="mx-auto max-w-6xl space-y-5">
    <EcdatHeader eyebrow="Enterprise cryptographic discovery & analysis" title="Command Center" description="A concise overview of your active assessment and recent workspace activity." />

    <section className="rounded-xl border border-white/10 bg-[#171719] px-4 py-4 md:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><p className="text-sm text-slate-400">{isAuthenticated ? "Active assessment" : "Workspace preview"}</p><h2 className="mt-1 truncate font-display text-xl font-semibold text-white">{active.displayName}</h2><p className="mt-1 text-sm text-slate-400">{active.usingSavedScan ? "Your most recently selected saved assessment." : "Review the sample assessment or start a scan of your own."}</p></div>
        <div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="border-emerald-300/20 text-sm text-emerald-200">{active.usingSavedScan ? "Saved scan" : "Preview"}</Badge><Button onClick={() => setLocation("/inventory")} className="h-10 px-4">Open CBOM inventory <ArrowRight className="ml-2 h-4 w-4" /></Button></div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "Cryptographic assets", value: active.totalAssets, tone: "text-white" },
          { label: "Critical findings", value: active.criticalCount, tone: "text-rose-300" },
          { label: "Quantum-vulnerable", value: active.quantumVulnerableCount, tone: "text-orange-300" },
          { label: "PQC readiness", value: `${active.quantumReadiness}%`, tone: "text-emerald-300" },
        ].map(metric => <div key={metric.label} className="rounded-lg border border-white/10 bg-black/15 px-3 py-3"><p className="text-sm text-slate-400">{metric.label}</p><p className={`mt-1 font-display text-2xl font-semibold ${metric.tone}`}>{metric.value}</p></div>)}
      </div>
    </section>

    <section className="grid gap-4 xl:grid-cols-[1.15fr_.85fr]">
      <div className="rounded-xl border border-white/10 bg-[#171719] p-4 md:p-5">
        <div className="flex items-center justify-between gap-3"><div><h2 className="font-display text-lg font-semibold text-white">Recent scans</h2><p className="mt-1 text-sm text-slate-400">Saved assessments in this account.</p></div><div className="flex items-center gap-2"><Button onClick={() => setShowNewScan(value => !value)} variant="outline" className="h-9 border-white/15 bg-white/[0.03] px-3 text-sm text-white"><ScanSearch className="mr-2 h-4 w-4" />New scan</Button><Button onClick={() => setLocation("/history")} variant="ghost" className="h-9 px-2 text-sm text-slate-300">View all <ArrowRight className="ml-1 h-4 w-4" /></Button></div></div>
        {recent.length ? <div className="mt-3 divide-y divide-white/10">{recent.map((scan, index) => <button type="button" key={scan.scanKey} onClick={() => reopen(scan.scanKey)} className={`flex w-full items-center justify-between gap-3 rounded-md px-2 py-3 text-left transition hover:bg-white/[0.035] ${index === 0 ? "bg-white/[0.025]" : ""}`}><span className="flex min-w-0 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.035] text-[#fdc448]"><GitBranch className="h-4 w-4" /></span><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-100">{scan.displayName}</span><span className="mt-1 block text-sm text-slate-400">{new Date(scan.createdAt).toLocaleDateString()} · {scan.totalAssets} assets · {scan.criticalCount} critical</span></span></span><span className="flex shrink-0 items-center gap-2"><Badge variant="outline" className="border-emerald-300/20 text-emerald-200">{scan.status}</Badge><ArrowRight className="h-4 w-4 text-slate-500" /></span></button>)}</div> : <div className="mt-4 rounded-lg border border-dashed border-white/15 px-4 py-8 text-center"><History className="mx-auto h-6 w-6 text-slate-500" /><p className="mt-2 text-sm font-medium text-white">No saved scans yet</p><p className="mt-1 text-sm text-slate-400">Start a scan to build your assessment history.</p></div>}
      </div>

      <div className="rounded-xl border border-white/10 bg-[#171719] p-4 md:p-5">
        <div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-lg bg-[#fc4c1f]/15 text-orange-200"><Activity className="h-4 w-4" /></span><div><h2 className="font-display text-lg font-semibold text-white">Recent activity</h2><p className="mt-1 text-sm text-slate-400">Signals from the active assessment.</p></div></div>
        {activity.length ? <div className="mt-5 space-y-4">{activity.map(item => <div key={item.title} className="flex gap-3"><span className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${item.tone === "warning" ? "bg-amber-300" : item.tone === "success" ? "bg-emerald-300" : "bg-[#fc4c1f]"}`} /><div className="min-w-0"><p className="text-sm font-semibold text-slate-100">{item.title}</p><p className="mt-1 text-sm leading-5 text-slate-400">{item.detail}</p></div></div>)}</div> : <p className="mt-5 rounded-lg border border-dashed border-white/15 p-4 text-sm text-slate-400">No recent assessment activity is available.</p>}
        {active.repositoryOutcome?.coverageIncomplete ? <div className="mt-5 flex gap-2 rounded-lg border border-amber-300/20 bg-amber-200/[0.05] p-3 text-sm text-amber-100"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /><span>Discovery coverage is incomplete. Review scan scope in the inventory.</span></div> : null}
      </div>
    </section>

    {showNewScan ? <section className="rounded-xl border border-white/10 bg-[#171719] p-4 md:p-5">
      <div className="flex items-center gap-2"><ScanSearch className="h-5 w-5 text-[#fdc448]" /><h2 className="font-display text-lg font-semibold text-white">Start a new scan</h2></div>
      <p className="mt-1 text-sm text-slate-400">Analyze a public GitHub repository or choose a demonstration scenario. Submitted code is not executed.</p>
      <label className="mt-4 block text-sm font-medium text-slate-300" htmlFor="repository-url">GitHub repository URL <span className="font-normal text-slate-500">(optional)</span></label>
      <Input id="repository-url" value={repositoryUrl} onChange={event => setRepositoryUrl(event.target.value)} placeholder="https://github.com/owner/repository" className="mt-2 h-11 border-white/15 bg-black/20 text-sm text-white placeholder:text-slate-500" />
      {!hasUrl ? <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{scenarios.map(item => <button type="button" key={item.id} onClick={() => setScenario(item.id as ScenarioId)} aria-pressed={scenario === item.id} className={`rounded-lg border px-3 py-3 text-left text-sm transition ${scenario === item.id ? "border-[#fdc448]/45 bg-[#fdc448]/10 text-white" : "border-white/10 bg-white/[0.02] text-slate-400 hover:bg-white/[0.05]"}`}><span className="font-medium">{item.label}</span></button>)}</div> : null}
      {scanError ? <p role="alert" className="mt-3 rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{scanError}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2"><Button onClick={startScan} disabled={busy || authLoading} className="h-10 px-5">{busy ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" />Scanning…</> : <><Play className="mr-2 h-4 w-4" />{isAuthenticated ? "Start scan" : "Sign in to scan"}</>}</Button><Button variant="ghost" onClick={() => setShowNewScan(false)} className="h-10 text-slate-400">Cancel</Button></div>
    </section> : null}
  </div>;
}
