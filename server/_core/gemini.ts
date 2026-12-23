import { TRPCError } from "@trpc/server";
import type { CopilotMessage } from "../ecdatCopilot";

export async function invokeGeminiAnalyst(system: string, messages: CopilotMessage[], fetcher: typeof fetch = fetch, patchMode = false): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  if (!apiKey) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "AI Analyst is not configured. Set GEMINI_API_KEY on the server." });
  if (!/^gemini-[a-z0-9.-]+$/i.test(model)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Invalid Gemini model configuration." });
  let response: Response;
  try {
    response = await fetcher("https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
      signal: AbortSignal.timeout(25000),
      body: JSON.stringify({ model, messages: [{ role: "system", content: system + (patchMode ? '' : '\nReturn a JSON object with content (string) and focusFindingKey (string or null).') }, ...messages], response_format: { type: "json_object" }, max_tokens: patchMode ? 5000 : 700 }),
    });
  } catch { throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Gemini could not be reached. Try again later." }); }
  if (response.status === 429) throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Gemini quota is temporarily unavailable." });
  if (!response.ok) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Gemini request failed. Check model and API configuration." });
  let value: unknown;
  try { value = (await response.json()).choices?.[0]?.message?.content; } catch {}
  if (typeof value !== "string" || !value.trim()) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Gemini returned no usable response." });
  return value;
}
