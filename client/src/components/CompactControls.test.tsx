import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ApprovalCheckbox } from "./ApprovalCheckbox";
import { DetailDisclosure } from "./DetailDisclosure";
import { Checkbox } from "./ui/checkbox";

describe("compact accessible workspace controls", () => {
  it("keeps the whole approval explanation visible and does not preselect consent", () => {
    const html = renderToStaticMarkup(<ApprovalCheckbox title="Approve patch" detail="Isolated only" checked={false} onChange={vi.fn()}/>);
    expect(html).toContain("<label");
    expect(html).toContain('type="checkbox"');
    expect(html).not.toContain('checked=""');
    expect(html).toContain("Approve patch");
    expect(html).toContain("Isolated only");
    expect(html).not.toContain("<details");
  });
  it("renders checked and disabled approval states with native semantics", () => {
    const html = renderToStaticMarkup(<ApprovalCheckbox title="Approve" checked disabled onChange={vi.fn()}/>);
    expect(html).toContain('checked=""');
    expect(html).toContain('disabled=""');
    expect(html).toContain('data-checked="true"');
  });
  it("keeps long evidence fully available through native collapsed details", () => {
    const html = renderToStaticMarkup(<DetailDisclosure label="Source evidence">Complete evidence and validation caveats</DetailDisclosure>);
    expect(html).toContain("<details");
    expect(html).toContain("<summary>");
    expect(html).not.toContain('open=""');
    expect(html).toContain("Complete evidence and validation caveats");
  });
  it("shares checkbox styling and preserves the indeterminate ARIA state", () => {
    const html = renderToStaticMarkup(<Checkbox checked="indeterminate" aria-label="Select columns"/>);
    expect(html).toContain('role="checkbox"');
    expect(html).toContain('aria-checked="mixed"');
    expect(html).toContain('ecdat-checkbox');
  });
});
