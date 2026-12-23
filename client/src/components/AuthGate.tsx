import type { ReactNode } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import SignIn from "../pages/SignIn";

export default function AuthGate({ children }: { children: ReactNode }) {
  const { isAuthenticated, loading, error, refresh } = useAuth();
  // Fail closed: this guard runs before any protected route or layout mounts.
  if (loading || error || !isAuthenticated) {
    return <SignIn loading={loading} verificationError={error?.message ?? undefined} onRetry={() => void refresh()} />;
  }
  return <>{children}</>;
}
