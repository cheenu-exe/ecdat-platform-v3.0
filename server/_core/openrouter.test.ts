import { afterEach, describe, expect, it, vi } from "vitest";
import { invokeOpenRouterAnalyst } from "./openrouter";

const original = {
  key: process.env.OPENROUTER_API_KEY,
  model: process.env.OPENROUTER_MODEL,
  fallbacks: process.env.OPENROUTER_FALLBACK_MODELS,
};

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers });
}

const validAnalyst = {
  choices: [{
    finish_reason: "stop",
    message: { content: JSON.stringify({ content: "Evidence-backed answer.", focusFindingKey: null }) },
  }],
};

afterEach(() => {
  if (original.key === undefined) delete process.env.OPENROUTER_API_KEY;
  else process.env.OPENROUTER_API_KEY = original.key;
  if (original.model === undefined) delete process.env.OPENROUTER_MODEL;
  else process.env.OPENROUTER_MODEL = original.model;
  if (original.fallbacks === undefined) delete process.env.OPENROUTER_FALLBACK_MODELS;
  else process.env.OPENROUTER_FALLBACK_MODELS = original.fallbacks;
  vi.restoreAllMocks();
});

describe("OpenRouter model fallback", () => {
  it("sends the ordered fallback model list to OpenRouter for rate-limit failover", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    process.env.OPENROUTER_MODEL = "provider/primary";
    process.env.OPENROUTER_FALLBACK_MODELS = "provider/fallback-one,provider/fallback-two";
    let requestBody: Record<string, unknown> | undefined;
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      requestBody = JSON.parse(String(init?.body));
      return jsonResponse(validAnalyst);
    }) as unknown as typeof fetch;

    const result = await invokeOpenRouterAnalyst("system", [{ role: "user", content: "Explain." }], fetcher);

    expect(JSON.parse(result).content).toBe("Evidence-backed answer.");
    expect(requestBody?.models).toEqual([
      "provider/primary",
      "provider/fallback-one",
      "provider/fallback-two",
    ]);
    expect(requestBody?.provider).toMatchObject({
      allow_fallbacks: true,
      data_collection: "deny",
      require_parameters: true,
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("returns a clear rate-limit error and retry-after hint when all configured routes are exhausted", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    process.env.OPENROUTER_MODEL = "provider/primary";
    process.env.OPENROUTER_FALLBACK_MODELS = "provider/fallback";
    const fetcher = vi.fn(async () => jsonResponse({ error: { message: "rate limited" } }, 429, { "retry-after": "30" })) as unknown as typeof fetch;

    await expect(invokeOpenRouterAnalyst("system", [{ role: "user", content: "Explain." }], fetcher))
      .rejects.toMatchObject({
        code: "TOO_MANY_REQUESTS",
        message: expect.stringContaining("Provider retry-after: 30 seconds."),
      });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("does not mask invalid credentials as a model rate limit", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    process.env.OPENROUTER_MODEL = "provider/primary";
    process.env.OPENROUTER_FALLBACK_MODELS = "provider/fallback";
    const fetcher = vi.fn(async () => jsonResponse({ error: { message: "unauthorized" } }, 401)) as unknown as typeof fetch;

    await expect(invokeOpenRouterAnalyst("system", [{ role: "user", content: "Explain." }], fetcher))
      .rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("rejects malformed or excessive fallback configuration before making a request", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    process.env.OPENROUTER_MODEL = "provider/primary";
    process.env.OPENROUTER_FALLBACK_MODELS = "invalid-model-id";
    const fetcher = vi.fn() as unknown as typeof fetch;

    await expect(invokeOpenRouterAnalyst("system", [{ role: "user", content: "Explain." }], fetcher))
      .rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("preserves patch-mode structured output and privacy settings", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    process.env.OPENROUTER_MODEL = "provider/primary";
    process.env.OPENROUTER_FALLBACK_MODELS = "provider/fallback";
    const patch = { before: "old()", after: "new()", rationale: "approved target", caveats: "review required" };
    let requestBody: Record<string, unknown> | undefined;
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      requestBody = JSON.parse(String(init?.body));
      return jsonResponse({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(patch) } }],
      });
    }) as unknown as typeof fetch;

    const result = await invokeOpenRouterAnalyst("system", [{ role: "user", content: "Prepare patch." }], fetcher, true);
    expect(JSON.parse(result)).toEqual(patch);
    expect(requestBody?.models).toEqual(["provider/primary", "provider/fallback"]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
