export const scenarioIds = ["python-web", "java-enterprise", "container-mesh", "compliance-heavy"] as const;
export type ScenarioId = (typeof scenarioIds)[number];
export const riskTone: Record<string, string> = { Critical: "bg-rose-400/12 text-rose-200 ring-rose-300/25", High: "bg-orange-300/12 text-orange-100 ring-orange-200/25", Medium: "bg-amber-300/10 text-amber-100 ring-amber-200/20", Low: "bg-emerald-300/10 text-emerald-100 ring-emerald-200/20" };
export const riskDot: Record<string, string> = { Critical: "bg-rose-300", High: "bg-orange-300", Medium: "bg-amber-200", Low: "bg-emerald-300" };
export const defaultScenario = "python-web" as ScenarioId;
export function downloadText(filename: string, content: string, type: string) {
  const objectUrl = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    // Give the browser time to start reading the Blob before releasing it.
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
  }
}
