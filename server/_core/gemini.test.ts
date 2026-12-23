import { afterEach, describe, expect, it, vi } from "vitest";
import { invokeGeminiAnalyst } from "./gemini";
describe("Gemini analyst provider", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("fails truthfully if not configured", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    const fetcher = vi.fn();
    await expect(invokeGeminiAnalyst("system", [], fetcher)).rejects.toThrow("not configured");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("calls Gemini with the configured model", async () => {
    vi.stubEnv("GEMINI_API_KEY", "fixture-only"); vi.stubEnv("GEMINI_MODEL", "gemini-2.5-flash");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ choices: [{ message: { content: '{"content":"Observed evidence","focusFindingKey":null}' } }] })));
    expect(await invokeGeminiAnalyst("system", [{ role: "user", content: "summary" }], fetcher)).toContain("Observed evidence");
    expect(fetcher.mock.calls[0][0]).toBe("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    expect(JSON.parse(fetcher.mock.calls[0][1].body).model).toBe("gemini-2.5-flash");
  });
  it("reports quota errors without fabricated content", async () => {
    vi.stubEnv("GEMINI_API_KEY", "fixture-only");
    await expect(invokeGeminiAnalyst("system", [], vi.fn().mockResolvedValue(new Response("", { status: 429 })))).rejects.toThrow("quota");
  });
});
