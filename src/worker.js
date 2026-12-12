const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const reply=(body,status=200)=>Response.json(body,{status,headers});
const BASE="https://cztirlcvqeprjxvpornv.supabase.co";
const WORKSPACE="e42a8a7f-0042-4ab7-bf62-9427dcf9bc69";
const secretKey=e=>String(e.SUPABASE_SECRET_KEY||"").trim();
const ready=e=>Boolean(/^sb_secret_[A-Za-z0-9_-]+$/.test(secretKey(e))&&e.TURNSTILE_SITE_KEY&&e.TURNSTILE_SECRET_KEY);
async function databaseReady(env){
 if(!ready(env))return false;
 try{const r=await fetch(BASE+"/rest/v1/event_requests?select=id&limit=0",{method:"GET",headers:{apikey:secretKey(env),"User-Agent":"EmaniaEvents-Worker"},signal:AbortSignal.timeout(5000)});return r.ok}catch{return false}
}
const clean=(v,n,required=false)=>{if(v==null)v="";if(typeof v!=="string"||v.length>n)throw Error("invalid");v=v.trim();if(required&&!v)throw Error("invalid");return v};
const num=(v,min,max,integer=false)=>{if(v===null||v==="")return null;if(typeof v!=="number"||!Number.isFinite(v)||v<min||v>max||(integer&&!Number.isInteger(v)))throw Error("invalid");return v};
export default {async fetch(request,env){
 const url=new URL(request.url);
 if(url.pathname==="/api/health"&&request.method==="GET"){const database=await databaseReady(env);return reply({status:"ok",backend:"emania-v0.8.6",requestIntake:ready(env)&&database,databaseConnected:database})}
 if(url.pathname==="/api/request-config"&&request.method==="GET")return reply({enabled:ready(env),siteKey:ready(env)?env.TURNSTILE_SITE_KEY:null});
 if(url.pathname==="/api/event-request"&&request.method==="POST"){
   if(!ready(env))return reply({error:"Intake not enabled"},503);
   if(request.headers.get("Origin")!==url.origin||!request.headers.get("Content-Type")?.startsWith("application/json"))return reply({error:"Invalid request"},403);
   let b,row,token;
   try{
     if(Number(request.headers.get("Content-Length")||0)>24000)return reply({error:"Too large"},413);
     const raw=await request.text();if(raw.length>12000)return reply({error:"Too large"},413);
     b=JSON.parse(raw);if(!b||typeof b!=="object"||Array.isArray(b)||b.website)throw Error("invalid");
     token=clean(b.token,2048,true);
     const date=clean(b.event_date,10);
     if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))throw Error("invalid");
     const currency=clean(b.currency,5,true);if(!["SAR","USD","SYP","EUR","AED","JOD","TRY","other"].includes(currency))throw Error("invalid");
     row={id:crypto.randomUUID(),workspace_id:WORKSPACE,customer_name:clean(b.customer_name,100,true),contact:clean(b.contact,150,true),event_type:clean(b.event_type,100,true),city:clean(b.city,100,true),event_date:date||null,venue:clean(b.venue,160)||null,guest_count:num(b.guest_count,1,100000,true),budget:num(b.budget,0,100000000),currency,brief:clean(b.brief,6500,true)};
   }catch{return reply({error:"Invalid details"},400)}
   try{
     const check=await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",body:new URLSearchParams({secret:env.TURNSTILE_SECRET_KEY,response:token,remoteip:request.headers.get("CF-Connecting-IP")||""})});
     const verification=await check.json();if(!check.ok||!verification.success||verification.action!=="event_request"||verification.hostname!==url.hostname)return reply({error:"Verification failed"},403);
     const save=await fetch(BASE+"/rest/v1/event_requests",{method:"POST",headers:{apikey:secretKey(env),"User-Agent":"EmaniaEvents-Worker","Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify(row)});
     if(!save.ok)return reply({error:"Could not save request"},502);
     return reply({reference:row.id},201);
   }catch{return reply({error:"Service unavailable"},503)}
 }
 if(url.pathname.startsWith("/api/"))return reply({error:"Not found"},404);
 return env.ASSETS.fetch(request);
}};
