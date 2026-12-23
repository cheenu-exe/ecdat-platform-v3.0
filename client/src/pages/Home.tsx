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
import { ArrowRight, Clock3, GitBranch, History, LoaderCircle, Play, ScanSearch, ShieldAlert } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";

export default function Home() {
  const [scenario, setScenario] = useState<ScenarioId>("python-web");
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [scanError, setScanError] = useState("");
  const { isAuthenticated, loading: authLoading } = useAuth();
  const active = useActiveEcdatScan();
  const [, setLocation] = useLocation();
  const utils = trpc.useUtils();
  const { data: remoteCatalog = [] } = trpc.ecdat.scenarioCatalog.useQuery(undefined, { enabled: !isStaticDeployment && isAuthenticated });
  const catalog = isStaticDeployment ? staticScenarioCatalog : remoteCatalog;
  const scenarios = useMemo(() => catalog, [catalog]);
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
  const recent = active.recentScans.slice(0, 5);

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
    return <div className="mx-auto max-w-6xl"><EcdatHeader eyebrow="Enterprise cryptographic discovery & analysis" title="Command Center" description="Your saved cryptographic assessments and current workspace." /><div className="mt-6 rounded-2xl border border-white/10 bg-[#171719] p-6 text-sm text-slate-400">Loading your workspace…</div></div>;
  }

  return <div className="mx-auto max-w-6xl space-y-6">
    <EcdatHeader eyebrow="Enterprise cryptographic discovery & analysis" title="Command Center" description="A focused view of your latest assessment, saved scans and next action." />

    <section className="rounded-2xl border border-white/10 bg-[#171719] p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="text-sm font-medium text-slate-400">{isAuthenticated ? "Welcome back" : "Workspace preview"}</p><h2 className="mt-1 font-display text-2xl font-semibold text-white">{active.displayName}</h2><p className="mt-1 text-sm text-slate-400">{active.usingSavedScan ? "Showing your most recently selected saved assessment." : "Explore the sample assessment or sign in to save your own scans."}</p></div>
        <Badge variant="outline" className="border-white/15 px-3 py-1 text-sm">{active.usingSavedScan ? "Saved assessment" : "Preview"}</Badge>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-white/10 bg-black/15 p-4"><p className="text-sm text-slate-400">Cryptographic assets</p><p className="mt-1 font-display text-2xl font-semibold text-white">{active.totalAssets}</p></div>
        <div className="rounded-xl border border-white/10 bg-black/15 p-4"><p className="text-sm text-slate-400">Critical findings</p><p className="mt-1 font-display text-2xl font-semibold text-white">{active.criticalCount}</p></div>
        <div className="rounded-xl border border-white/10 bg-black/15 p-4"><p className="text-sm text-slate-400">Quantum-vulnerable</p><p className="mt-1 font-display text-2xl font-semibold text-white">{active.quantumVulnerableCount}</p></div>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={() => setLocation("/inventory")} className="h-10 px-4">Open latest assessment <ArrowRight className="ml-2 h-4 w-4" /></Button>
        <Button onClick={() => setLocation("/history")} variant="outline" className="h-10 border-white/15 bg-white/[0.03] px-4 text-white">Scan history <History className="ml-2 h-4 w-4" /></Button>
      </div>
    </section>

    {active.repositoryOutcome ? <section className="rounded-xl border border-white/10 bg-[#171719] px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline" className="border-white/15 text-sm">Repository outcome</Badge><span className="text-sm text-slate-400">{active.repositoryOutcome.outcome.label}</span></div><h2 className="mt-2 text-lg font-semibold text-white">{active.repositoryOutcome.outcome.title}</h2><p className="mt-1 text-sm text-slate-400">{active.repositoryOutcome.outcome.subtitle}</p></div>
        <Button onClick={() => setLocation("/reports")} variant="outline" className="h-10 border-white/15 bg-white/[0.03] px-4 text-white">View evidence <ArrowRight className="ml-2 h-4 w-4" /></Button>
      </div>
      {active.repositoryOutcome.coverageIncomplete ? <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300/20 bg-amber-200/[0.05] px-3 py-2.5 text-sm text-amber-100"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /><span><strong>Discovery coverage incomplete.</strong> The result applies only to inspected files.</span></div> : null}
    </section> : null}

    <section className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
      <div className="rounded-2xl border border-white/10 bg-[#171719] p-5 md:p-6">
        <div className="flex items-center gap-2"><ScanSearch className="h-5 w-5 text-[#fdc448]" /><h2 className="font-display text-xl font-semibold text-white">New scan</h2></div>
        <p className="mt-1 text-sm leading-6 text-slate-400">Analyze a public GitHub repository or run a deterministic demonstration scenario.</p>
        <label className="mt-5 block text-sm font-medium text-slate-300" htmlFor="repository-url">GitHub repository URL <span className="font-normal text-slate-500">(optional)</span></label>
        <Input id="repository-url" value={repositoryUrl} onChange={event => setRepositoryUrl(event.target.value)} placeholder="https://github.com/owner/repository" className="mt-2 h-11 border-white/15 bg-black/20 text-sm text-white placeholder:text-slate-500" />
        {!hasUrl ? <div className="mt-4 grid grid-cols-2 gap-2">{scenarios.map(item => <button type="button" key={item.id} onClick={() => setScenario(item.id as ScenarioId)} aria-pressed={scenario === item.id} className={`rounded-xl border px-3 py-3 text-left text-sm transition ${scenario === item.id ? "border-[#fdc448]/45 bg-[#fdc448]/10 text-white" : "border-white/10 bg-white/[0.02] text-slate-400 hover:bg-white/[0.05]"}`}><span className="font-medium">{item.label}</span><span className="mt-1 block text-xs text-slate-500">{item.badges.slice(0, 2).join(" · ")}</span></button>)}</div> : <p className="mt-3 text-sm text-slate-400">Repository scans use bounded static analysis. Submitted code is not executed.</p>}
        {scanError ? <p role="alert" className="mt-4 rounded-lg border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-200">{scanError}</p> : null}
        <Button onClick={startScan} disabled={busy || authLoading} className="mt-5 h-11 px-5">{busy ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" />Scanning…</> : <><Play className="mr-2 h-4 w-4" />{isAuthenticated ? "Start scan" : "Sign in to scan"}</>}</Button>
      </div>

      <div className="rounded-2xl border border-white/10 bg-[#171719] p-5 md:p-6">
        <div className="flex items-center justify-between gap-3"><div><h2 className="font-display text-xl font-semibold text-white">Recent scans</h2><p className="mt-1 text-sm text-slate-400">Your latest saved assessments.</p></div><Button variant="ghost" onClick={() => setLocation("/history")} className="text-sm text-slate-300">View all <ArrowRight className="ml-1 h-4 w-4" /></Button></div>
        {recent.length ? <div className="mt-4 divide-y divide-white/10">{recent.map(scan => <button type="button" key={scan.scanKey} onClick={() => reopen(scan.scanKey)} className="flex w-full items-center justify-between gap-3 py-4 text-left hover:bg-white/[0.025]"><span className="flex min-w-0 items-center gap-3"><GitBranch className="h-4 w-4 shrink-0 text-[#fdc448]" /><span className="min-w-0"><span className="block truncate text-sm font-semibold text-slate-100">{scan.displayName}</span><span className="mt-1 flex items-center gap-1 text-sm text-slate-400"><Clock3 className="h-3.5 w-3.5" />{new Date(scan.createdAt).toLocaleDateString()} · {scan.totalAssets} assets</span></span></span><ArrowRight className="h-4 w-4 shrink-0 text-slate-500" /></button>)}</div> : <div className="mt-5 rounded-xl border border-dashed border-white/15 p-6 text-center"><History className="mx-auto h-7 w-7 text-slate-500" /><p className="mt-3 text-sm font-medium text-white">No scan history yet</p><p className="mt-1 text-sm text-slate-400">Your completed scans will appear here.</p></div>}
      </div>
    </section>
    {active.hndlCount > 0 ? <div className="flex items-start gap-3 rounded-xl border border-amber-300/20 bg-amber-200/[0.05] p-4 text-sm text-amber-100"><ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" /><p>{active.hndlCount} potential harvest-now-decrypt-later exposure signals are present in the selected assessment. Review the evidence before prioritizing migration.</p></div> : null}
  </div>;
}
