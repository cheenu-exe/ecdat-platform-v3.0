import { useEffect, useMemo, useState } from "react";
import { EcdatMark, EcdatWordmark } from "@/components/EcdatLogo";
import { useAuth } from "@/_core/hooks/useAuth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandShortcut } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { startLogin } from "@/const";
import { useTheme } from "@/contexts/ThemeContext";
import { useActiveEcdatScan } from "@/hooks/useActiveEcdatScan";
import { buildGlobalSearchItems } from "@/lib/globalSearch";
import { Bell, ChevronRight, Compass, FileText, FlaskConical, GitBranch, History, LayoutDashboard, LogOut, Moon, Route, ScanSearch, Search, ShieldAlert, ShieldCheck, Sun } from "lucide-react";
import { remediationQueueUrl } from "@/lib/labLaunch";
import { useLocation } from "wouter";


const pageTours: Record<string, Array<{ title: string; description: string }>> = {
  "/": [
    { title: "Your Command Center", description: "This is your starting point. Review the active assessment, key exposure metrics, and the most recent scans from one calm workspace." },
    { title: "Start a new scan", description: "Analyze a public GitHub repository or choose a demonstration scenario. Repository scanning is bounded static analysis; submitted code is never executed." },
    { title: "Recent scans and history", description: "Open a recent assessment here, or use Scan history in the sidebar to browse all scans saved to your account." },
  ],
  "/inventory": [
    { title: "Cryptographic inventory", description: "This page lists cryptographic assets discovered in the active assessment, with their observed algorithms, libraries, roles, and risk context." },
    { title: "Filter and inspect", description: "Use search, severity, quantum-risk, HNDL, library, and confidence filters to narrow the evidence. Select a finding to inspect its source details." },
    { title: "Evidence before action", description: "Treat static-analysis results as evidence to validate against runtime configuration and deployed usage before committing to remediation." },
  ],
  "/graph": [
    { title: "Dependency graph", description: "Explore relationships between services, libraries, cryptographic algorithms, certificates, and assets." },
    { title: "Trace impact", description: "Select a node to inspect its connections and understand potential blast radius. Expand observed neighbors where available." },
    { title: "Use the graph as context", description: "The graph is derived from the selected scan. It helps prioritize investigation; it is not a runtime network map." },
  ],
  "/migration": [
    { title: "Migration planning", description: "Review candidate cryptographic changes and the evidence behind their priority." },
    { title: "Build a migration plan", description: "Inspect each candidate, check dependencies, and add appropriate work to your migration plan." },
    { title: "Validate before committing", description: "Effort and sequencing are indicative. Confirm protocol compatibility, library support, and operational constraints with system owners." },
  ],
  "/pqc-dashboard": [
    { title: "PQC readiness", description: "Review the selected assessment's post-quantum readiness indicators and candidate algorithm replacements." },
    { title: "Compare candidates", description: "Sort the candidate list to compare observed algorithms, PQC alternatives, and relative migration effort." },
    { title: "Export the evidence", description: "Generate a CBOM or assessment report to share the current evidence and planning context." },
  ],
  "/reports": [
    { title: "Evidence and reports", description: "This workspace assembles observed findings, derived risk, relationships, and generated migration guidance." },
    { title: "Inspect the evidence chain", description: "Select a finding to trace how source evidence connects to risk assessment and recommendations." },
    { title: "Export carefully", description: "Choose the report package or CBOM format you need. Review the contents before treating estimates as implementation commitments." },
  ],
  "/history": [
    { title: "Your scan history", description: "This list contains assessments saved by your account. Other users' scans are not shown here." },
    { title: "Reopen an assessment", description: "Choose Open scan to make an earlier assessment active again. Its inventory, graph, migration view, and reports will use that scan." },
    { title: "Keep your work organized", description: "Repository name, scan date, status, and finding counts help you identify the assessment you need." },
  ],
  "/remediation-queue": [
    { title: "Remediation queue", description: "The queue ranks findings that may need attention using the selected scan's risk context." },
    { title: "Filter by severity", description: "Use severity filters to focus the queue on critical, high, medium, or low-priority findings." },
    { title: "Open a scoped lab", description: "A lab provides a guided demonstration workspace for a finding. It does not patch your repository or deploy code." },
  ],
  "/remediation-lab": [
    { title: "Remediation lab", description: "Review the selected finding and its suggested corrective direction in a scoped demonstration workspace." },
    { title: "Validate the proposed change", description: "Check compatibility, tests, key handling, and protocol requirements before applying any real change to your codebase." },
    { title: "Return to the queue", description: "Use the remediation queue to continue reviewing other prioritized findings." },
  ],
};

function WorkspacePageTour({ userKey, routeKey }: { userKey: string; routeKey: string }) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  const steps = pageTours[routeKey] ?? pageTours["/"];
  const storageKey = `ecdat-page-tour:v1:${userKey}:${routeKey}`;

  useEffect(() => {
    setOpen(false);
    setStep(0);
    if (!userKey) return;
    let seen = false;
    try { seen = window.localStorage.getItem(storageKey) === "done"; } catch { seen = true; }
    if (seen) return;
    const timer = window.setTimeout(() => setOpen(true), 650);
    return () => window.clearTimeout(timer);
  }, [storageKey, userKey]);

  const finish = () => {
    try { window.localStorage.setItem(storageKey, "done"); } catch { /* Keep the tour usable when storage is blocked. */ }
    setOpen(false);
    setStep(0);
  };
  const replay = () => { setStep(0); setOpen(true); };

  return <>
    <Button type="button" variant="outline" size="icon" onClick={replay} aria-label="Replay this page tour" title="Page tour" className="fixed bottom-5 right-5 z-40 h-11 w-11 rounded-full border-white/15 bg-[#171719] text-[#fdc448] shadow-lg hover:bg-[#252527]">
      <Compass className="h-5 w-5" />
    </Button>
    <Dialog open={open} onOpenChange={next => { if (!next) finish(); }}>
      <DialogContent className="sih-demo-dialog max-w-lg border-white/10 bg-[#171719] text-slate-100">
        <DialogHeader>
          <div className="mb-2 flex items-center justify-between gap-3"><Badge variant="outline" className="border-[#fdc448]/30 text-[#fdc448]">Page tour</Badge><span className="text-sm text-slate-400">Step {step + 1} of {steps.length}</span></div>
          <DialogTitle className="font-display text-2xl text-white">{steps[step]?.title}</DialogTitle>
          <DialogDescription className="text-base leading-7 text-slate-300">{steps[step]?.description}</DialogDescription>
        </DialogHeader>
        <div className="flex gap-1.5" aria-label={`Tour progress: step ${step + 1} of ${steps.length}`}>{steps.map((item, index) => <span key={item.title} className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-[#fdc448]" : "bg-white/10"}`} />)}</div>
        <div className="flex items-center justify-between gap-3">
          <Button type="button" variant="ghost" onClick={finish} className="text-sm text-slate-400 hover:text-white">Skip tour</Button>
          <div className="flex items-center gap-2">
            {step > 0 ? <Button type="button" variant="outline" onClick={() => setStep(value => value - 1)} className="border-white/15 bg-transparent text-white">Back</Button> : null}
            <Button type="button" onClick={() => step === steps.length - 1 ? finish() : setStep(value => value + 1)} className="bg-[#fc4c1f] text-white hover:bg-[#e7441d]">{step === steps.length - 1 ? "Finish" : "Next"} <ChevronRight className="ml-1 h-4 w-4" /></Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}

const menuItems = [
  { icon: LayoutDashboard, label: "Command center", path: "/" },
  { icon: ScanSearch, label: "CBOM inventory", path: "/inventory" },
  { icon: GitBranch, label: "Dependency graph", path: "/graph" },
  { icon: Route, label: "Migration", path: "/migration" },
  { icon: ShieldCheck, label: "PQC dashboard", path: "/pqc-dashboard" },
  { icon: FileText, label: "Evidence & Reports", path: "/reports" },
  { icon: History, label: "Scan history", path: "/history" },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { user, logout, loading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const workspace = useActiveEcdatScan();
  const [location, setLocation] = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const searchItems = useMemo(() => buildGlobalSearchItems(workspace.findings, workspace.recommendations), [workspace.findings, workspace.recommendations]);
  const notifications = useMemo(() => workspace.findings.filter(finding => finding.hndlExposure || finding.riskLevel === "Critical").slice(0, 4), [workspace.findings]);
  const baseLocation = location.split("?")[0];
  const tourRoute = baseLocation.startsWith("/remediation-lab") ? "/remediation-lab" : baseLocation.startsWith("/remediation-queue") ? "/remediation-queue" : baseLocation;
  const tourUserKey = user ? String(user.openId ?? user.id ?? "account") : "";

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV && new URLSearchParams(window.location.search).get("qaCommand") === "1") setSearchOpen(true);
  }, []);

  useEffect(() => {
    const qaReducedMotion = import.meta.env.DEV && new URLSearchParams(window.location.search).get("qaReduced") === "1";
    const reducedMotion = qaReducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hasInitialized = sessionStorage.getItem("ecdat-workspace-initialized") === "1";
    const qaBootPreview = import.meta.env.DEV && new URLSearchParams(window.location.search).get("qaBoot") === "1";
    const timer = window.setTimeout(() => {
      sessionStorage.setItem("ecdat-workspace-initialized", "1");
      setInitializing(false);
    }, qaBootPreview && !reducedMotion && !hasInitialized ? 2200 : reducedMotion || hasInitialized ? 0 : 520);
    return () => window.clearTimeout(timer);
  }, []);

  const navigate = (path: string) => {
    setLocation(path);
    setSearchOpen(false);
    setNotificationOpen(false);
  };

  const openRemediationQueue = () => navigate(remediationQueueUrl(workspace.scanKey));

  return <SidebarProvider defaultOpen>
    <Sidebar collapsible="icon" className="sih-demo-sidebar border-r text-slate-100">
      <SidebarHeader className="sih-demo-sidebar-header">
        <button onClick={() => navigate("/")} className="sih-demo-brand" aria-label="Go to ECDAT Command Center">
          <span className="sih-demo-brand-mark"><EcdatMark decorative /></span>
          <span className="group-data-[collapsible=icon]:hidden"><EcdatWordmark decorative className="sih-demo-brand-name" /><span className="sih-demo-brand-subtitle">Cryptographic intelligence</span></span>
        </button>
      </SidebarHeader>
      <SidebarContent className="sih-demo-sidebar-content">
        <div className="sih-demo-mission group-data-[collapsible=icon]:hidden"><span className="sih-demo-eyebrow">Active workspace</span><strong>Crypto assurance<br />mission control</strong><span>DISCOVER · ASSESS · MIGRATE</span></div>
        <div className="sih-demo-nav-title group-data-[collapsible=icon]:hidden">Evidence workspaces</div>
        <Button onClick={() => setSearchOpen(true)} variant="outline" className="sih-demo-search mb-4 w-full justify-start group-data-[collapsible=icon]:justify-center" aria-label="Search workspace"><Search className="h-4 w-4 shrink-0" /><span className="group-data-[collapsible=icon]:hidden">Search evidence</span><kbd className="ml-auto rounded border px-1.5 py-0.5 text-[10px] group-data-[collapsible=icon]:hidden">⌘K</kbd></Button>
        <SidebarMenu className="sih-demo-nav">{menuItems.map((item, index) => <SidebarMenuItem key={item.path}><SidebarMenuButton isActive={baseLocation === item.path} onClick={() => navigate(item.path)} tooltip={item.label} className="sih-demo-nav-item"><span className="sih-demo-nav-index group-data-[collapsible=icon]:hidden">{String(index + 1).padStart(2, "0")}</span><item.icon className="h-4 w-4 shrink-0" /><span>{item.label}</span></SidebarMenuButton></SidebarMenuItem>)}</SidebarMenu>
        <div className="sih-demo-sidebar-rule" />
        <SidebarMenu><SidebarMenuItem><SidebarMenuButton onClick={openRemediationQueue} tooltip="Open Remediation Queue" className="sih-demo-queue-link"><FlaskConical className="h-4 w-4 shrink-0" /><span>Remediation Queue</span></SidebarMenuButton></SidebarMenuItem></SidebarMenu>
      </SidebarContent>
      <SidebarFooter className="sih-demo-sidebar-footer">
        <div className="flex gap-2"><Button onClick={toggleTheme} variant="outline" className="sih-demo-theme flex-1 group-data-[collapsible=icon]:justify-center" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>{theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}<span className="group-data-[collapsible=icon]:hidden">{theme === "dark" ? "Light theme" : "Dark theme"}</span></Button><Button onClick={() => setNotificationOpen(true)} variant="outline" size="icon" className="sih-demo-icon-button relative" aria-label="Open active risk notifications"><Bell className="h-4 w-4" />{notifications.length ? <span className="sih-demo-notification-count">{notifications.length}</span> : null}</Button></div>
        <div className="sih-demo-account">{loading ? <div className="h-9 animate-pulse rounded-md bg-white/5" /> : user ? <><Avatar className="h-8 w-8 border border-[#fdc448]/40"><AvatarFallback className="bg-[#fc4c1f] text-xs font-bold text-white">{user.name?.slice(0, 1).toUpperCase() ?? "E"}</AvatarFallback></Avatar><div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden"><p className="truncate text-xs font-semibold text-white">{user.name ?? "ECDAT user"}</p><p className="truncate text-[10px] uppercase tracking-[.12em] text-slate-500">Protected history</p></div><button onClick={logout} className="text-slate-500 transition hover:text-white group-data-[collapsible=icon]:hidden" aria-label="Sign out"><LogOut className="h-4 w-4" /></button></> : <Button onClick={() => startLogin()} variant="outline" className="sih-demo-signin w-full group-data-[collapsible=icon]:justify-center"><ShieldCheck className="h-4 w-4" /><span className="group-data-[collapsible=icon]:hidden">Sign in with Google</span></Button>}</div>
      </SidebarFooter>
    </Sidebar>
    <SidebarInset className="min-h-screen bg-[#060606] text-slate-100">
      <header className="sih-demo-mobile-header sticky top-0 z-30 flex h-16 items-center justify-between px-3 md:hidden"><div className="flex items-center gap-3"><SidebarTrigger /><span className="flex items-center gap-1.5"><EcdatMark decorative className="h-8 w-8" /><EcdatWordmark className="w-24" /></span></div><div className="flex items-center gap-2"><Button onClick={() => setSearchOpen(true)} variant="outline" size="icon" className="sih-demo-icon-button h-9 w-9" aria-label="Search workspace"><Search className="h-3.5 w-3.5" /></Button><Button onClick={toggleTheme} variant="outline" size="icon" className="sih-demo-theme h-9 w-9 p-0" aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>{theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}</Button></div></header>
      <main className="sih-demo-main min-h-screen p-4 md:p-7 lg:p-9">{children}</main>
    </SidebarInset>
    <CommandDialog open={searchOpen} onOpenChange={setSearchOpen} title="Search ECDAT workspace" description="Search routes, observed scan evidence, and generated guidance." className="sih-demo-dialog sih-demo-command-dialog max-w-2xl text-slate-100"><CommandInput placeholder="Search routes, evidence, or PQC guidance…" /><CommandList><CommandEmpty className="text-slate-500">No workspace result found.</CommandEmpty>{(["Navigate", "Observed evidence", "Generated guidance"] as const).map(group => { const items = searchItems.filter(item => item.group === group); return items.length ? <CommandGroup key={group} heading={group}>{items.map(item => <CommandItem key={`${item.group}-${item.path}-${item.label}`} value={item.value} onSelect={() => navigate(item.path)} className="items-start py-3.5 text-slate-300 data-[selected=true]:bg-[#fc4c1f]/15 data-[selected=true]:text-white"><Search className="mt-0.5 h-3.5 w-3.5 text-[#fdc448]" /><span className="min-w-0"><span className="block truncate text-xs font-medium">{item.label}</span><span className="mt-0.5 block truncate text-[10px] text-slate-500">{item.detail}</span></span>{item.group === "Navigate" ? <CommandShortcut className="shrink-0 self-center">GO</CommandShortcut> : null}</CommandItem>)}</CommandGroup> : null; })}</CommandList></CommandDialog>
    <Dialog open={notificationOpen} onOpenChange={setNotificationOpen}><DialogContent className="sih-demo-dialog max-w-md text-slate-100"><DialogHeader><DialogTitle className="flex items-center gap-2"><Bell className="h-4 w-4 text-[#fdc448]" />Active risk signals</DialogTitle><DialogDescription className="text-slate-500">Derived from the current scan’s critical or HNDL-qualified findings.</DialogDescription></DialogHeader><div className="space-y-2">{notifications.length ? notifications.map(finding => <button type="button" key={finding.findingKey} onClick={() => navigate(`/inventory?finding=${encodeURIComponent(finding.findingKey)}`)} className="sih-demo-notification-row"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#ff0003]" /><span><span className="block text-sm font-medium text-slate-100">{finding.assetName}</span><span className="mt-1 block text-xs text-slate-500">{finding.algorithm} · {finding.riskLevel} risk{finding.hndlExposure ? " · potential HNDL" : ""}</span></span></button>) : <p className="rounded-md border border-white/8 bg-white/[0.025] p-4 text-sm text-slate-500">No critical or HNDL-qualified signals are present in the active scan.</p>}</div></DialogContent></Dialog>
    {user ? <WorkspacePageTour userKey={tourUserKey} routeKey={tourRoute} /> : null}
    {initializing ? <div aria-hidden="true" className="sih-demo-boot pointer-events-none fixed inset-0 z-[80] grid place-items-center"><div className="flex flex-col items-center"><span className="sih-demo-boot-mark"><EcdatMark decorative /></span><EcdatWordmark className="mt-5 w-36" /><p className="mt-2 text-[10px] font-bold uppercase tracking-[.26em] text-[#fdc448]">Cryptographic intelligence workspace</p><span className="sih-demo-boot-line"><span /></span><p className="mt-3 text-[11px] text-slate-500">Establishing the evidence command deck</p></div></div> : null}
  </SidebarProvider>;
}
