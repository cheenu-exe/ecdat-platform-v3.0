import { TRPCError } from "@trpc/server";
import type { CopilotMessage } from "../ecdatCopilot";

export async function invokeOpenRouterAnalyst(system:string, messages:CopilotMessage[], fetcher:typeof fetch=fetch, patchMode=false):Promise<string> {
  const key=process.env.OPENROUTER_API_KEY?.trim();
  const model=process.env.OPENROUTER_MODEL?.trim() || "openrouter/free";
  if(!key) throw new TRPCError({code:"PRECONDITION_FAILED",message:"Set OPENROUTER_API_KEY on the server to enable AI."});
  if(!/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(model)) throw new TRPCError({code:"PRECONDITION_FAILED",message:"Invalid OPENROUTER_MODEL. Use a provider/model ID."});
  const fields=patchMode?["before","after","rationale","caveats"]:["content","focusFindingKey"];
  const schema={type:"object",additionalProperties:false,required:fields,
    properties:Object.fromEntries(fields.map(name=>[name,{type:name==="focusFindingKey"?["string","null"]:"string"}]))};
  let response:Response;
  try {
    response=await fetcher("https://openrouter.ai/api/v1/chat/completions",{
      method:"POST",redirect:"error",signal:AbortSignal.timeout(patchMode?90000:45000),
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
      body:JSON.stringify({model,stream:false,max_tokens:patchMode?8192:1400,
        messages:[{role:"system",content:system+" Return only the requested JSON object."},...messages],
        provider:{require_parameters:true,data_collection:"deny"},
        response_format:{type:"json_schema",json_schema:{name:patchMode?"lab_patch":"analyst_reply",strict:true,schema}}})
    });
  } catch { throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"OpenRouter timed out or could not connect."}); }
  const body=await response.json().catch(()=>null);
  if(!response.ok || body?.error){
    const status=response.ok?Number(body.error.code):response.status;
    const detail:Record<number,string>={400:"Check the model and structured output support.",401:"Check the server API key.",402:"Insufficient credits for this request.",403:"Access denied by provider or account policy.",404:"No compatible model route. Check structured output support and provider privacy settings.",429:"Rate limit reached. Retry later."};
    throw new TRPCError({code:status===429?"TOO_MANY_REQUESTS":"SERVICE_UNAVAILABLE",message:"OpenRouter "+(Number.isInteger(status)?status:"error")+". "+(detail[status]??"Generation unavailable. Retry later.")});
  }
  const choice=body?.choices?.[0];
  if(choice?.finish_reason==="length") throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"OpenRouter output was truncated."});
  if(choice?.finish_reason==="stop" && typeof choice.message?.content==="string"){
    const raw=choice.message.content;
    try {
      const value=JSON.parse(raw);
      if(value && Object.keys(value).length===fields.length && fields.every(k=>typeof value[k]==="string" || (k==="focusFindingKey" && value[k]===null)) && (patchMode||value.content.trim())) return raw;
    } catch {}
  }
  throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"OpenRouter returned incomplete or invalid structured output."});
}
