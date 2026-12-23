import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AuthGate from "./AuthGate";

const mock = vi.hoisted(() => ({ useAuth: vi.fn() }));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: mock.useAuth }));
vi.mock("../pages/SignIn", () => ({
  default: ({ loading, verificationError }: { loading?: boolean; verificationError?: boolean }) =>
    <div>{loading ? "Verifying session" : verificationError ? "Verification error" : "Sign in to ECDAT"}</div>,
}));

const render = () => renderToStaticMarkup(<AuthGate><div>Protected dashboard</div></AuthGate>);

describe("ECDAT authentication gate", () => {
  beforeEach(() => mock.useAuth.mockReset());
  it("never renders dashboard content while the session is loading", () => {
    mock.useAuth.mockReturnValue({ loading: true, isAuthenticated: false });
    expect(render()).toContain("Verifying session");
    expect(render()).not.toContain("Protected dashboard");
  });
  it("shows only sign-in when unauthenticated", () => {
    mock.useAuth.mockReturnValue({ loading: false, isAuthenticated: false });
    expect(render()).toContain("Sign in to ECDAT");
    expect(render()).not.toContain("Protected dashboard");
  });
  it("fails closed if verification fails even with cached user data", () => {
    mock.useAuth.mockReturnValue({ loading: false, isAuthenticated: true, error: new Error("network") });
    expect(render()).toContain("Verification error");
    expect(render()).not.toContain("Protected dashboard");
  });
  it("renders the existing dashboard when verified", () => {
    mock.useAuth.mockReturnValue({ loading: false, isAuthenticated: true });
    expect(render()).toContain("Protected dashboard");
    expect(render()).not.toContain("Sign in to ECDAT");
  });
});
