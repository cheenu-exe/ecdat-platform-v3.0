import { TRPCError } from "@trpc/server";
import type { CopilotMessage } from "../ecdatCopilot";

export async function invokeGeminiAnalyst(system: string, messages: CopilotMessage[], fetcher: typeof fetch = fetch, patchMode = false): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  if (!apiKey) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "AI Analyst is not configured. Set GEMINI_API_KEY on the server." });
  if (!/^gemini-[a-z0-9.-]+$/i.test(model)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Invalid Gemini model configuration." });
  if (patchMode) return generateLabJson(model,apiKey,system,messages,fetcher);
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

async function generateLabJson(model:string,key:string,system:string,messages:CopilotMessage[],fetcher:typeof fetch, allowDiscovery=true):Promise<string> {
  const fields=["before","after","rationale","caveats"];
  const request={
    systemInstruction:{parts:[{text:system}]},
    contents:messages.map(m=>({role:m.role==="assistant"?"model":"user",parts:[{text:m.content}]})),
    generationConfig:{responseMimeType:"application/json",maxOutputTokens:8192,
      responseSchema:{type:"OBJECT",required:fields,properties:Object.fromEntries(fields.map(k=>[k,{type:"STRING"}]))}},
  };
  let response:Response;
  try {
    response=await fetcher("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",{
      method:"POST",headers:{"Content-Type":"application/json","x-goog-api-key":key},
      redirect:"error",signal:AbortSignal.timeout(allowDiscovery?45000:95000),body:JSON.stringify(request)
    });
  } catch(error) { throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:error instanceof Error && error.name==="TimeoutError" ? "Gemini generation timed out. Retry later." : "Gemini connection failed before a response arrived."}); }
  if(!response.ok){
    const status=response.status;
    if(status===404 && allowDiscovery) {
      const replacement=await availableFlashModel(model,key,fetcher);
      if(replacement) return generateLabJson(replacement,key,system,messages,fetcher,false);
    }
    const detail=status===429?"Generation quota reached. Wait before retrying.":
      status===401||status===403?"Check project permissions and API key restrictions.":
      status===404?"The configured model is unavailable for generation.":
      status===400?"Check API credentials and model support for structured output.":
      "Generation unavailable. Retry later.";
    throw new TRPCError({code:status===429?"TOO_MANY_REQUESTS":"SERVICE_UNAVAILABLE",message:"Gemini HTTP "+status+". "+detail});
  }
  const body=await response.json().catch(()=>null);
  const candidate=body?.candidates?.[0];
  if(candidate?.finishReason==="MAX_TOKENS") throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"Gemini output was truncated. Use a smaller manual replacement."});
  if(candidate?.finishReason!=="STOP" || !Array.isArray(candidate.content?.parts)) throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"Gemini did not finish a proposal. No edit was accepted."});
  const text=candidate.content.parts.filter((part:{thought?:boolean})=>!part.thought).map((part:{text?:string})=>part.text??"").join("");
  try {
    const result=JSON.parse(text);
    if(fields.every(k=>typeof result[k]==="string")) return text;
  } catch {}
  throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"Gemini returned invalid structured output. No edit was accepted."});
}

async function availableFlashModel(model:string,key:string,fetcher:typeof fetch):Promise<string|undefined> {
  try {
    const response=await fetcher("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100",{
      headers:{"x-goog-api-key":key},signal:AbortSignal.timeout(6000),redirect:"error"
    });
    if(!response.ok) return;
    const {models}=await response.json();
    if(!Array.isArray(models)) return;
    const names:string[]=models.filter(m=>m?.supportedGenerationMethods?.includes("generateContent"))
      .map(m=>String(m.name).replace(/^models\//,""))
      .filter(name=>name!==model && /^gemini-(?:\d+(?:\.\d+)?-)?flash(?:-lite)?(?:-latest)?$/.test(name));
    const lite=names.filter(name=>name.includes("flash-lite")).sort((a,b)=>b.localeCompare(a,"en",{numeric:true}));
    if(lite.length) return lite[0];
    return names.includes("gemini-flash-latest")?"gemini-flash-latest":names.sort((a,b)=>b.localeCompare(a,"en",{numeric:true}))[0];
  }catch{return;}
}
