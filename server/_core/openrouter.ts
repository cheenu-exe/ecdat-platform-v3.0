import { TRPCError } from "@trpc/server";
import type { CopilotMessage } from "../ecdatCopilot";

const MODEL_ID = /^[a-z0-9._-]+\/[a-z0-9._:-]+$/i;
const RETRYABLE_STATUSES = new Set([404, 408, 429, 500, 502, 503, 504]);
const MAX_MODEL_ATTEMPTS = 4;

function configuredModels() {
  const primary = process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
  const fallbacks = (process.env.OPENROUTER_FALLBACK_MODELS ?? "")
    .split(",")
    .map(model => model.trim())
    .filter(Boolean);
  const models = [...new Set([primary, ...fallbacks])];

  if (models.some(model => !MODEL_ID.test(model))) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Invalid OpenRouter model configuration. Use provider/model IDs in OPENROUTER_MODEL and OPENROUTER_FALLBACK_MODELS.",
    });
  }
  if (models.length > MAX_MODEL_ATTEMPTS) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Configure at most three comma-separated OPENROUTER_FALLBACK_MODELS.",
    });
  }
  return models;
}

function outputFields(patchMode: boolean) {
  return patchMode ? ["before", "after", "rationale", "caveats"] : ["content", "focusFindingKey"];
}

function validStructuredOutput(raw: unknown, fields: string[], patchMode: boolean): raw is string {
  if (typeof raw !== "string") return false;
  try {
    const value = JSON.parse(raw);
    return Boolean(
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.keys(value).length === fields.length &&
      fields.every(field =>
        typeof value[field] === "string" ||
        (field === "focusFindingKey" && value[field] === null)
      ) &&
      (patchMode || value.content.trim())
    );
  } catch {
    return false;
  }
}

function statusMessage(status: number, retryAfter?: string | null) {
  const detail: Record<number, string> = {
    400: "The selected model rejected the structured-output request.",
    401: "Check the server-side OpenRouter API key.",
    402: "The OpenRouter account has insufficient credits.",
    403: "The OpenRouter account or provider denied this request.",
    404: "The selected model does not support this request format or is unavailable.",
    408: "The model request timed out.",
    429: "The selected model route is rate-limited.",
  };
  const retry = retryAfter && /^\d+$/.test(retryAfter)
    ? " Provider retry-after: " + retryAfter + " seconds."
    : "";
  return (detail[status] ?? "The model provider is temporarily unavailable.") + retry;
}

/**
 * Shared OpenRouter client for both the AI Crypto Analyst and Remediation Lab.
 * Fallbacks are explicit model IDs configured server-side; no client can select
 * models or cause arbitrary provider routing. Only transient/model-route
 * failures advance to the next configured model.
 */
export async function invokeOpenRouterAnalyst(
  system: string,
  messages: CopilotMessage[],
  fetcher: typeof fetch = fetch,
  patchMode = false,
): Promise<string> {
  const key = process.env.OPENROUTER_API_KEY?.trim();
  if (!key) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Set OPENROUTER_API_KEY on the server to enable AI.",
    });
  }

  const models = configuredModels();
  const fields = outputFields(patchMode);
  const schema = {
    type: "object",
    additionalProperties: false,
    required: fields,
    properties: Object.fromEntries(fields.map(name => [
      name,
      { type: name === "focusFindingKey" ? ["string", "null"] : "string" },
    ])),
  };

  const failures: Array<{ model: string; status?: number; retryAfter?: string | null; network?: boolean }> = [];

  for (const model of models) {
    let response: Response;
    try {
      response = await fetcher("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(patchMode ? 90000 : 45000),
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + key,
        },
        body: JSON.stringify({
          model,
          stream: false,
          max_tokens: patchMode ? 8192 : 1400,
          messages: [
            { role: "system", content: system + " Return only the requested JSON object." },
            ...messages,
          ],
          provider: {
            require_parameters: true,
            data_collection: "deny",
            allow_fallbacks: true,
          },
          response_format: {
            type: "json_schema",
            json_schema: {
              name: patchMode ? "lab_patch" : "analyst_reply",
              strict: true,
              schema,
            },
          },
        }),
      });
    } catch {
      failures.push({ model, network: true });
      continue;
    }

    const body = await response.json().catch(() => null) as {
      error?: { code?: number | string };
      choices?: Array<{ finish_reason?: string; message?: { content?: unknown } }>;
    } | null;
    const status = !response.ok
      ? response.status
      : body?.error
        ? Number(body.error.code) || response.status
        : undefined;

    if (status !== undefined) {
      if (RETRYABLE_STATUSES.has(status) && model !== models[models.length - 1]) {
        failures.push({ model, status, retryAfter: response.headers.get("retry-after") });
        continue;
      }

      failures.push({ model, status, retryAfter: response.headers.get("retry-after") });
      if (status === 429) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "OpenRouter rate limit reached for all available model attempts. Wait for the provider reset or configure alternative model IDs in OPENROUTER_FALLBACK_MODELS. " +
            statusMessage(status, response.headers.get("retry-after")),
        });
      }
      const code = status === 401 || status === 403 || status === 402
        ? "PRECONDITION_FAILED"
        : "SERVICE_UNAVAILABLE";
      throw new TRPCError({
        code,
        message: "OpenRouter " + status + ". " + statusMessage(status, response.headers.get("retry-after")),
      });
    }

    const choice = body?.choices?.[0];
    if (choice?.finish_reason === "length") {
      throw new TRPCError({
        code: "SERVICE_UNAVAILABLE",
        message: "OpenRouter output was truncated. Try a model with a larger output limit.",
      });
    }
    if (choice?.finish_reason === "stop" && validStructuredOutput(choice.message?.content, fields, patchMode)) {
      return choice.message!.content as string;
    }

    // Invalid output is not a rate-limit/provider availability failure. Do not
    // silently send the same potentially sensitive prompt to another model.
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "OpenRouter returned incomplete or invalid structured output.",
    });
  }

  const allRateLimited = failures.length > 0 && failures.every(item => item.status === 429);
  if (allRateLimited) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "All configured OpenRouter model routes are rate-limited. Wait for the provider reset or configure alternative model IDs in OPENROUTER_FALLBACK_MODELS.",
    });
  }

  throw new TRPCError({
    code: "SERVICE_UNAVAILABLE",
    message: "Could not reach an available OpenRouter model route. Tried " + failures.length +
      " configured model(s). Check provider status and server connectivity.",
  });
}
