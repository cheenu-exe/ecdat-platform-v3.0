import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { clampWorkspaceWidth, WorkspaceResizeHandle } from "./WorkspaceResizeHandle";

describe("workspace panel resizing", () => {
  it("clamps panel widths to the configured bounds", () => {
    expect(clampWorkspaceWidth(50, 184, 300)).toBe(184);
    expect(clampWorkspaceWidth(400, 184, 300)).toBe(300);
    expect(clampWorkspaceWidth(216.4, 184, 300)).toBe(216);
  });
  it("exposes keyboard-focusable and descriptive separator semantics", () => {
    const html = renderToStaticMarkup(<WorkspaceResizeHandle label="Resize inventory inspector" width={360} min={300} max={560} onResize={vi.fn()} />);
    expect(html).toContain('role="separator"');
    expect(html).toContain('tabindex="0"');
    expect(html).toContain('aria-valuemin="300"');
    expect(html).toContain('aria-valuemax="560"');
    expect(html).toContain('aria-valuenow="360"');
    expect(html).toContain('Resize inventory inspector');
  });
});
