import { lazy, Suspense, useEffect } from "react";
import AuthGate from "./components/AuthGate";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import DashboardLayout from "./components/DashboardLayout";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
const Graph = lazy(() => import("./pages/Graph"));
const Home = lazy(() => import("./pages/Home"));
const Inventory = lazy(() => import("./pages/Inventory"));
const Migration = lazy(() => import("./pages/Migration"));
import NotFound from "./pages/NotFound";
const PqcDashboard = lazy(() => import("./pages/PqcDashboard"));
const RemediationLab = lazy(() => import("./pages/RemediationLab"));
const RemediationQueue = lazy(() => import("./pages/RemediationQueue"));
const Reports = lazy(() => import("./pages/Reports"));
const ScanHistory = lazy(() => import("./pages/ScanHistory"));
import { Route, Switch, Router as WouterRouter } from "wouter";

const appBase = import.meta.env.BASE_URL.replace(/\/$/, "");

function LegacyDescentRedirect() {
  useEffect(() => { window.location.replace(`${appBase}/remediation-queue`); }, []);
  return <div className="mx-auto max-w-md rounded-3xl border border-white/10 bg-[#1b1b1c] p-6 text-center text-sm text-slate-400">Opening the Remediation Queue…</div>;
}

function LegacyPqcDemoRedirect() {
  useEffect(() => { window.location.replace(`${appBase}/pqc-dashboard`); }, []);
  return <div className="mx-auto max-w-md rounded-3xl border border-white/10 bg-[#1b1b1c] p-6 text-center text-sm text-slate-400">Opening the PQC dashboard…</div>;
}

function Router() {
  return <WouterRouter base={appBase}><DashboardLayout><Suspense fallback={<div role="status" className="p-6 text-sm text-muted-foreground">Loading workspace page…</div>}><Switch>
    <Route path="/" component={Home} />
    <Route path="/inventory" component={Inventory} />
    <Route path="/graph" component={Graph} />
    <Route path="/migration" component={Migration} />
    <Route path="/pqc-dashboard" component={PqcDashboard} />
    <Route path="/pqc-demo/ml-kem" component={LegacyPqcDemoRedirect} />
    <Route path="/pqc-demo/ml-dsa" component={LegacyPqcDemoRedirect} />
    <Route path="/pqc-demo/hybrid" component={LegacyPqcDemoRedirect} />
    <Route path="/recommendations" component={Migration} />
    <Route path="/roadmap" component={Migration} />
    <Route path="/reports" component={Reports} />
    <Route path="/history" component={ScanHistory} />
    <Route path="/remediation-queue/:scanId" component={RemediationQueue} />
    <Route path="/remediation-queue" component={RemediationQueue} />
    <Route path="/remediation-lab/:scanId/:findingId" component={RemediationLab} />
    <Route path="/remediation-lab" component={LegacyDescentRedirect} />
    <Route path="/descent" component={LegacyDescentRedirect} />
    <Route path="/404" component={NotFound} />
    <Route component={NotFound} />
  </Switch></Suspense></DashboardLayout></WouterRouter>;
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="dark" switchable><TooltipProvider><Toaster /><AuthGate><Router /></AuthGate></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
