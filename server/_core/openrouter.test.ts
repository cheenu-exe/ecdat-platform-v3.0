import { afterEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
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
  it("moves to the configured fallback model after a 429", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    process.env.OPENROUTER_MODEL = "provider/primary";
    process.env.OPENROUTER_FALLBACK_MODELS = "provider/fallback-one,provider/fallback-two";
    const models: string[] = [];
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      models.push(JSON.parse(String(init?.body)).model);
      return models.length === 1
        ? jsonResponse({ error: { message: "rate limited" } }, 429, { "retry-after": "30" })
        : jsonResponse(validAnalyst);
    }) as unknown as typeof fetch;

    const result = await invokeOpenRouterAnalyst("system", [{ role: "user", content: "Explain." }], fetcher);

    expect(JSON.parse(result).content).toBe("Evidence-backed answer.");
    expect(models).toEqual(["provider/primary", "provider/fallback-one"]);
  });

  it("does not retry invalid credentials against every fallback model", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    process.env.OPENROUTER_MODEL = "provider/primary";
    process.env.OPENROUTER_FALLBACK_MODELS = "provider/fallback";
    const fetcher = vi.fn(async () => jsonResponse({ error: { message: "unauthorized" } }, 401)) as unknown as typeof fetch;

    await expect(invokeOpenRouterAnalyst("system", [{ role: "user", content: "Explain." }], fetcher))
      .rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("returns a clear rate-limit error when every configured model returns 429", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    process.env.OPENROUTER_MODEL = "provider/primary";
    process.env.OPENROUTER_FALLBACK_MODELS = "provider/fallback";
    const fetcher = vi.fn(async () => jsonResponse({ error: { message: "rate limited" } }, 429)) as unknown as typeof fetch;

    try {
      await invokeOpenRouterAnalyst("system", [{ role: "user", content: "Explain." }], fetcher);
      throw new Error("Expected the request to fail.");
    } catch (error) {
      expect(error).toBeInstanceOf(TRPCError);
      expect((error as Error).message).toContain("all available model attempts");
      expect(fetcher).toHaveBeenCalledTimes(2);
    }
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

  it("preserves patch-mode structured output while using fallback models", async () => {
    process.env.OPENROUTER_API_KEY = "test-key";
    process.env.OPENROUTER_MODEL = "provider/primary";
    process.env.OPENROUTER_FALLBACK_MODELS = "provider/fallback";
    const patch = { before: "old()", after: "new()", rationale: "approved target", caveats: "review required" };
    const fetcher = vi.fn()
      .mockResolvedValueOnce(jsonResponse({ error: { message: "rate limited" } }, 429))
      .mockResolvedValueOnce(jsonResponse({
        choices: [{ finish_reason: "stop", message: { content: JSON.stringify(patch) } }],
      })) as unknown as typeof fetch;

    const result = await invokeOpenRouterAnalyst("system", [{ role: "user", content: "Prepare patch." }], fetcher, true);
    expect(JSON.parse(result)).toEqual(patch);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
