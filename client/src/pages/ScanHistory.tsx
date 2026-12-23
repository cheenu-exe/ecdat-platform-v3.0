import { useState } from "react";
import { EcdatHeader } from "@/components/EcdatHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { WorkspaceState } from "@/components/WorkspaceState";
import { trpc } from "@/lib/trpc";
import { ArrowUpRight, Clock3, GitBranch, History, ScanSearch } from "lucide-react";
import { useLocation } from "wouter";

export default function ScanHistory() {
  const { data: scans = [], isLoading, isError, refetch } = trpc.ecdat.scans.useQuery();
  const [, setLocation] = useLocation();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const filtered = scans.filter(scan => [scan.displayName, scan.repositoryUrl, scan.status, scan.scenario].some(value => value?.toLowerCase().includes(query.toLowerCase()))).sort((a,b) => sort === "oldest" ? +new Date(a.createdAt) - +new Date(b.createdAt) : +new Date(b.createdAt) - +new Date(a.createdAt));

  function openScan(scanKey: string) {
    window.localStorage.setItem("ecdat-last-scan", scanKey);
    setLocation("/inventory");
  }

  if (isLoading) return <div className="mx-auto max-w-6xl"><EcdatHeader eyebrow="Workspace" title="Scan history" description="Your saved repository assessments, available across sessions." /><div className="mt-6"><WorkspaceState state="loading" title="Loading saved scans" description="Retrieving scan records for this account." /></div></div>;
  if (isError) return <div className="mx-auto max-w-6xl"><EcdatHeader eyebrow="Workspace" title="Scan history" description="Your saved repository assessments, available across sessions." /><div className="mt-6"><WorkspaceState state="error" title="Scan history is unavailable" description="The saved scan list could not be retrieved. Your records have not been changed." onRetry={() => void refetch()} /></div></div>;

  return <div className="mx-auto max-w-6xl space-y-6">
    <EcdatHeader eyebrow="Workspace" title="Scan history" description="Review previous assessments and reopen their evidence without running another scan." />
    <section data-tour="history-list" className="rounded-2xl border border-white/10 bg-[#171719] p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-xl font-semibold text-white">Saved assessments</h2><p className="mt-1 text-sm text-slate-400">Only scans belonging to your signed-in account are shown.</p></div>
        <Badge variant="outline" className="border-white/15 px-3 py-1 text-sm">{scans.length} {scans.length === 1 ? "scan" : "scans"}</Badge>
      </div>
      <div data-tour="history-filter" className="mt-4 flex flex-wrap gap-2"><input aria-label="Search assessments" placeholder="Search assessments" value={query} onChange={event => setQuery(event.target.value)} className="border rounded-md px-3 flex-1 min-w-40" /><select aria-label="Sort assessments" className="border rounded-md px-3" value={sort} onChange={event => setSort(event.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option></select></div>
      {filtered.length ? <div className="mt-5 divide-y divide-white/10">
        {filtered.map(scan => <div key={scan.scanKey} className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-[#fdc448]"><GitBranch className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-white">{scan.displayName}</p>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-400">
                <span className="inline-flex items-center gap-1.5"><Clock3 className="h-4 w-4" />{new Date(scan.createdAt).toLocaleString()}</span>
                <span>{scan.totalAssets} assets</span><span>{scan.scenario === "repository-static" ? "Repository scan" : "Demonstration"}</span>
                <span>{scan.quantumVulnerableCount} quantum-vulnerable</span>
                <span>{scan.criticalCount} critical</span>
              </div>
              {scan.repositoryUrl ? <p className="mt-1 truncate text-sm text-slate-500">{scan.repositoryUrl}</p> : null}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <Badge variant="outline" className={scan.status === "completed" ? "border-emerald-400/25 text-emerald-300" : scan.status === "failed" ? "border-rose-400/25 text-rose-300" : "border-amber-300/25 text-amber-200"}>{scan.status}</Badge>
            <Button data-tour="history-open" onClick={() => openScan(scan.scanKey)} variant="outline" className="h-10 border-white/15 bg-white/[0.03] px-4 text-sm text-white hover:bg-white/[0.08]">Open scan <ArrowUpRight className="ml-2 h-4 w-4" /></Button>
          </div>
        </div>)}
      </div> : <div className="mt-6 rounded-xl border border-dashed border-white/15 px-6 py-12 text-center">
        <History className="mx-auto h-8 w-8 text-slate-500" />
        <h3 className="mt-4 text-lg font-semibold text-white">{scans.length ? "No matching assessments" : "No saved scans yet"}</h3>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-400">Run a repository analysis or a demo scenario. Completed scans will appear here and remain available after you sign out.</p>
        <Button onClick={() => setLocation("/")} className="mt-5 h-10 px-5">Start a scan <ScanSearch className="ml-2 h-4 w-4" /></Button>
      </div>}
    </section>
  </div>;
}
