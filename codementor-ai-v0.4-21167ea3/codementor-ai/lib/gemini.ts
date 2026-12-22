import 'server-only';
export function geminiAvailable(){return Boolean(process.env.GEMINI_API_KEY&&process.env.GEMINI_MODEL);}
export async function geminiJSON(instructions:string, input:unknown, maxOutputTokens=4500):Promise<unknown>{
 const key=process.env.GEMINI_API_KEY,model=process.env.GEMINI_MODEL;
 if(!key||!model)throw new Error('Gemini is not configured. Open Settings for the required values.');
 if(!/^gemini-[a-zA-Z0-9._-]+$/.test(model))throw new Error('Set GEMINI_MODEL to a Gemini model ID.');
 let res:Response;
 try{res=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{
  method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},cache:'no-store',signal:AbortSignal.timeout(60_000),
  body:JSON.stringify({systemInstruction:{parts:[{text:instructions}]},contents:[{role:'user',parts:[{text:JSON.stringify(input)}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens}}),
 });}catch{throw new Error('Could not reach Gemini. Try again shortly.');}
 if(!res.ok){if(res.status===429)throw new Error('Gemini rate limit reached. Try again later.');if([400,401,403,404].includes(res.status))throw new Error('Gemini refused the request. Ask the app owner to check the model and server credentials.');throw new Error('Gemini is temporarily unavailable. Try again later.');}
 try{
  const data=await res.json(), candidate=data.candidates?.[0];
  if(candidate?.finishReason&&candidate.finishReason!=='STOP')throw new Error();
  const raw=candidate?.content?.parts?.filter((p:{thought?:boolean})=>!p.thought).map((p:{text?:string})=>p.text??'').join('');
  return JSON.parse(raw);
 }catch{throw new Error('Gemini did not return a complete response. Nothing was saved.');}
}
